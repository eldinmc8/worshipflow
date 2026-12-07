import { createClient } from "jsr:@supabase/supabase-js@2";
import { armarCorreoPrimerCulto } from "../_shared/correoPrimerCulto.js";

// "¿Te ayudo con tu primer culto?" (Eldin, 2026-12-07). Una sola vez por iglesia (iglesias.ayuda_enviada_en), a las
// iglesias activas creadas hace entre 3 y 10 días que todavía no han proyectado (sin fila en sesiones_en_vivo ni en
// transmisiones). Lo llama un cron diario (migración 20261207000000_prueba_sin_tarjeta.sql) con el header
// x-bienvenida-secret.
//   { contar: true }                 → cuántas recibirían el correo hoy (y cuáles).
//   { prueba: "correo", iglesia_id } → una prueba a ese correo (no marca nada).
//   { enviar: true }                 → lo manda al admin activo más antiguo de cada una y la marca.
const REMITENTE = "Eldin de WorshipFlow <acceso@worshipflowapp.com>";
const RESPONDER_A = "worshipflowiglesia@gmail.com";
const DIA = 86400000;
function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function mandar(apiKey: string, destino: string, c: { asunto: string; html: string; texto: string }) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: REMITENTE, to: [destino], reply_to: RESPONDER_A, subject: c.asunto, html: c.html, text: c.texto }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "No permitido" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const secreto = req.headers.get("x-bienvenida-secret");
  const { data: valido } = secreto ? await admin.rpc("verificar_secreto_bienvenida", { p_secreto: secreto }) : { data: false };
  if (valido !== true) return json({ error: "No autorizado" }, 401);
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) return json({ error: "Falta RESEND_API_KEY" }, 500);
  const body = await req.json().catch(() => ({}));

  const ahora = Date.now();
  let q = admin.from("iglesias").select("id, nombre").eq("activa", true).is("ayuda_enviada_en", null)
    .lte("created_at", new Date(ahora - 3 * DIA).toISOString()).gte("created_at", new Date(ahora - 10 * DIA).toISOString());
  if (body.prueba) q = admin.from("iglesias").select("id, nombre").eq("id", body.iglesia_id);
  const { data: candidatas, error } = await q;
  if (error) return json({ error: error.message }, 500);

  let iglesias = candidatas ?? [];
  if (!body.prueba && iglesias.length) {
    const ids = iglesias.map((i) => i.id);
    const [{ data: ses }, { data: tra }] = await Promise.all([
      admin.from("sesiones_en_vivo").select("iglesia_id").in("iglesia_id", ids),
      admin.from("transmisiones").select("iglesia_id").in("iglesia_id", ids),
    ]);
    const proyectaron = new Set([...(ses ?? []), ...(tra ?? [])].map((r) => r.iglesia_id));
    iglesias = iglesias.filter((i) => !proyectaron.has(i.id));
  }

  const destinos = [];
  for (const ig of iglesias) {
    const { data: ad } = await admin.from("usuarios").select("email, nombre").eq("iglesia_id", ig.id)
      .eq("rol", "admin").eq("estado", "activo").order("created_at", { ascending: true }).limit(1);
    destinos.push({ ig, ad: ad?.[0] });
  }
  const correoDe = (ig: any, ad: any) => armarCorreoPrimerCulto({
    nombre: String(ad?.nombre || "").trim().split(/\s+/)[0] || "", iglesia: ig?.nombre || "",
  });

  if (body.prueba) {
    const d = destinos[0];
    const c = correoDe(d?.ig, d?.ad);
    c.asunto = "[Prueba] " + c.asunto;
    try { await mandar(apiKey, String(body.prueba), c); return json({ enviado: true }); }
    catch (e) { return json({ error: String(e) }, 500); }
  }
  if (!body.enviar) {
    return json({ total: destinos.length, sin_admin: destinos.filter((d) => !d.ad?.email).length, iglesias: destinos.map((d) => d.ig.nombre) });
  }

  const enviados: string[] = [];
  const errores: string[] = [];
  for (const { ig, ad } of destinos) {
    if (!ad?.email) continue;
    // Se marca antes de enviar (dos llamadas a la vez no la mandan dos veces) y se libera si falla.
    const { data: marcada } = await admin.from("iglesias").update({ ayuda_enviada_en: new Date().toISOString() })
      .eq("id", ig.id).is("ayuda_enviada_en", null).select("id");
    if (!marcada?.length) continue;
    try { await mandar(apiKey, ad.email, correoDe(ig, ad)); enviados.push(ig.id); }
    catch (e) {
      errores.push(`${ig.id}: ${String(e)}`);
      await admin.from("iglesias").update({ ayuda_enviada_en: null }).eq("id", ig.id);
    }
    await esperar(600); // Resend deja 2 correos por segundo
  }
  return json({ enviados: enviados.length, errores });
});
