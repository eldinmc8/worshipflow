import { createClient } from "jsr:@supabase/supabase-js@2";
import { armarCorreoProyectaDomingo } from "../_shared/correoProyectaDomingo.js";

// "Te quedan X días de prueba: proyecta tu primer culto este domingo" (Eldin, 2026-12-15). Una sola vez por iglesia
// (iglesias.domingo_enviado_en), a iglesias activas en prueba (en_prueba, plan_vence en el futuro) que todavía no han
// proyectado (sin fila en sesiones_en_vivo ni en transmisiones). Header x-bienvenida-secret.
//   { contar: true, max_dias? }       → cuántas lo recibirían (y cuáles, con los días que les quedan).
//   { prueba: "correo", iglesia_id }  → una prueba a ese correo (no marca nada).
//   { enviar: true, max_dias? }       → lo manda al admin activo más antiguo de cada una y la marca.
// max_dias (por defecto 5): solo a las que les quedan esos días o menos. El primer envío usó max_dias alto.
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
  const maxDias = Number(body.max_dias) > 0 ? Number(body.max_dias) : 5;
  let q = admin.from("iglesias").select("id, nombre, plan_vence").eq("activa", true).eq("en_prueba", true)
    .is("domingo_enviado_en", null).gt("plan_vence", new Date(ahora).toISOString())
    .lte("plan_vence", new Date(ahora + maxDias * DIA).toISOString());
  if (body.prueba) q = admin.from("iglesias").select("id, nombre, plan_vence").eq("id", body.iglesia_id);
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

  const diasDe = (ig: any) => ig?.plan_vence ? Math.max(1, Math.ceil((new Date(ig.plan_vence).getTime() - ahora) / DIA)) : 7;
  const destinos = [];
  for (const ig of iglesias) {
    const { data: ad } = await admin.from("usuarios").select("email, nombre").eq("iglesia_id", ig.id)
      .eq("rol", "admin").eq("estado", "activo").order("created_at", { ascending: true }).limit(1);
    destinos.push({ ig, ad: ad?.[0] });
  }
  const correoDe = (ig: any, ad: any) => armarCorreoProyectaDomingo({
    nombre: String(ad?.nombre || "").trim().split(/\s+/)[0] || "", iglesia: ig?.nombre || "", dias: diasDe(ig),
  });

  if (body.prueba) {
    const d = destinos[0];
    const c = correoDe(d?.ig, d?.ad);
    c.asunto = "[Prueba] " + c.asunto;
    try { await mandar(apiKey, String(body.prueba), c); return json({ enviado: true }); }
    catch (e) { return json({ error: String(e) }, 500); }
  }
  if (!body.enviar) {
    return json({ total: destinos.length, sin_admin: destinos.filter((d) => !d.ad?.email).length,
      iglesias: destinos.map((d) => `${d.ig.nombre} (${diasDe(d.ig)} días)`) });
  }

  const enviados: string[] = [];
  const errores: string[] = [];
  for (const { ig, ad } of destinos) {
    if (!ad?.email) continue;
    // Se marca antes de enviar (dos llamadas a la vez no la mandan dos veces) y se libera si falla.
    const { data: marcada } = await admin.from("iglesias").update({ domingo_enviado_en: new Date().toISOString() })
      .eq("id", ig.id).is("domingo_enviado_en", null).select("id");
    if (!marcada?.length) continue;
    try { await mandar(apiKey, ad.email, correoDe(ig, ad)); enviados.push(ig.id); }
    catch (e) {
      errores.push(`${ig.id}: ${String(e)}`);
      await admin.from("iglesias").update({ domingo_enviado_en: null }).eq("id", ig.id);
    }
    await esperar(600); // Resend deja 2 correos por segundo
  }
  return json({ enviados: enviados.length, errores });
});
