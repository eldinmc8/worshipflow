import { createClient } from "jsr:@supabase/supabase-js@2";
import { armarCorreoFinGratis, TIPOS_FIN_GRATIS } from "../_shared/correoFinGratis.js";

// Correos del fin del plan Gratis (Eldin, 2026-12-30). Header x-bienvenida-secret (mismo secreto que reto-correo).
// La lista la arma la base (iglesias_fin_gratis: Gratis de las versiones 1 y 2, sin suscripción viva), así el
// recordatorio no le llega a quien ya eligió plan. tipo = "aviso" (al publicar) o "recordatorio" (23 de enero).
//   { tipo, prueba: "correo" }       → una prueba a ese correo.
//   { tipo, contar: true }           → cuántas iglesias y cuántas sin admin.
//   { tipo, enviar: true, solo_ids?} → lo manda al admin activo más antiguo de cada una (solo_ids para reintentar).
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
  if (!TIPOS_FIN_GRATIS.includes(body.tipo)) return json({ error: "tipo debe ser aviso o recordatorio" }, 400);
  const correo = armarCorreoFinGratis(body.tipo);

  if (body.prueba) {
    try { await mandar(apiKey, String(body.prueba), { ...correo, asunto: "[Prueba] " + correo.asunto }); return json({ enviado: true }); }
    catch (e) { return json({ error: String(e) }, 500); }
  }

  const { data: filas, error } = await admin.rpc("iglesias_fin_gratis");
  if (error) return json({ error: error.message }, 500);
  let lista = (filas ?? []) as { iglesia_id: string; email: string | null }[];
  if (Array.isArray(body.solo_ids)) lista = lista.filter((f) => body.solo_ids.includes(f.iglesia_id));
  if (!body.enviar) return json({ total: lista.length, sin_admin: lista.filter((f) => !f.email).length });

  const enviados: string[] = [];
  const errores: string[] = [];
  for (const f of lista) {
    if (!f.email) continue;
    try { await mandar(apiKey, f.email, correo); enviados.push(f.iglesia_id); }
    catch (e) { errores.push(`${f.iglesia_id}: ${String(e)}`); }
    await esperar(600); // Resend deja 2 correos por segundo
  }
  return json({ enviados: enviados.length, errores, ids_enviados: enviados });
});
