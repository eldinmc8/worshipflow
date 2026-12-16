import { createClient } from "jsr:@supabase/supabase-js@2";
import { armarCorreoReto } from "../_shared/correoReto.js";

// Correo del Reto de diciembre (Eldin, 2026-12-16). Envío único: la lista de iglesias la arma el SQL (las mismas que
// reto_diciembre() deja participar) y llega en solo_ids. Header x-bienvenida-secret.
//   { prueba: "correo", iglesia_id }  → una prueba a ese correo.
//   { contar: true, solo_ids }        → cuántas y cuántas sin admin.
//   { enviar: true, solo_ids }        → lo manda al admin activo más antiguo de cada una.
const REMITENTE = "Eldin de WorshipFlow <acceso@worshipflowapp.com>";
const RESPONDER_A = "worshipflowiglesia@gmail.com";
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

  const ids: string[] = body.prueba ? [body.iglesia_id] : Array.isArray(body.solo_ids) ? body.solo_ids : [];
  if (!ids.length) return json({ error: "Faltan solo_ids" }, 400);
  const { data: iglesias, error } = await admin.from("iglesias").select("id, nombre").in("id", ids);
  if (error) return json({ error: error.message }, 500);

  const destinos = [];
  for (const ig of iglesias ?? []) {
    const { data: ad } = await admin.from("usuarios").select("email, nombre").eq("iglesia_id", ig.id)
      .eq("rol", "admin").eq("estado", "activo").order("created_at", { ascending: true }).limit(1);
    destinos.push({ ig, ad: ad?.[0] });
  }
  const correoDe = (ig: any, ad: any) => armarCorreoReto({
    nombre: String(ad?.nombre || "").trim().split(/\s+/)[0] || "", iglesia: ig?.nombre || "",
  });

  if (body.prueba) {
    const d = destinos[0];
    const c = correoDe(d?.ig, d?.ad);
    c.asunto = "[Prueba] " + c.asunto;
    try { await mandar(apiKey, String(body.prueba), c); return json({ enviado: true }); }
    catch (e) { return json({ error: String(e) }, 500); }
  }
  if (!body.enviar) return json({ total: destinos.length, sin_admin: destinos.filter((d) => !d.ad?.email).length });

  const enviados: string[] = [];
  const errores: string[] = [];
  for (const { ig, ad } of destinos) {
    if (!ad?.email) continue;
    try { await mandar(apiKey, ad.email, correoDe(ig, ad)); enviados.push(ig.id); }
    catch (e) { errores.push(`${ig.id}: ${String(e)}`); }
    await esperar(600); // Resend deja 2 correos por segundo
  }
  return json({ enviados: enviados.length, errores, ids_enviados: enviados });
});
