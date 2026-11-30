import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";

// Correos de acceso de WorshipFlow (confirmar correo, cambio de correo, recuperar contraseña, invitación) enviados
// por nosotros en vez del correo por defecto de Supabase (Authentication → Hooks → Send Email).
// Se envían con Resend desde un remitente de worshipflowapp.com (dominio verificado en Resend con SPF, DKIM y DMARC,
// que es lo que más ayuda a no caer en spam). Secretos (solo en Supabase): RESEND_API_KEY, SEND_EMAIL_HOOK_SECRET.
// Opcional: CORREO_REMITENTE (por defecto "WorshipFlow <acceso@worshipflowapp.com>") y CORREO_RESPONDER_A.
// Esta función se despliega SIN verificar JWT (el aviso viene firmado por Supabase y aquí se comprueba la firma).

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const REMITENTE = Deno.env.get("CORREO_REMITENTE") || "WorshipFlow <acceso@worshipflowapp.com>";
const RESPONDER_A = Deno.env.get("CORREO_RESPONDER_A") || "";
const HOOK_SECRET = (Deno.env.get("SEND_EMAIL_HOOK_SECRET") ?? "").replace("v1,whsec_", "");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const MARCA = "WorshipFlow";

type Plantilla = { asunto: string; titulo: string; texto: string; boton: string };

const PLANTILLAS: Record<string, Plantilla> = {
  signup: { asunto: "Confirma tu correo en WorshipFlow", titulo: "Confirma tu correo", texto: "Gracias por registrarte en WorshipFlow. Toca el botón para confirmar tu correo y terminar de crear tu iglesia.", boton: "Confirmar mi correo" },
  email_change: { asunto: "Confirma tu correo nuevo en WorshipFlow", titulo: "Confirma tu correo nuevo", texto: "Pediste cambiar el correo de tu cuenta de WorshipFlow a este. Toca el botón para confirmarlo.", boton: "Confirmar el cambio" },
  recovery: { asunto: "Elige una contraseña nueva en WorshipFlow", titulo: "Elige una contraseña nueva", texto: "Pediste cambiar tu contraseña de WorshipFlow. Toca el botón para elegir una nueva.", boton: "Elegir contraseña nueva" },
  invite: { asunto: "Te invitaron a WorshipFlow", titulo: "Te invitaron a WorshipFlow", texto: "Te invitaron a usar WorshipFlow con tu iglesia. Toca el botón para aceptar y crear tu acceso.", boton: "Aceptar invitación" },
  magiclink: { asunto: "Tu enlace para entrar a WorshipFlow", titulo: "Entra a WorshipFlow", texto: "Toca el botón para entrar a tu cuenta.", boton: "Entrar" },
};

function esc(s: string) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

function armar(p: Plantilla, enlace: string, codigo: string) {
  const cod = codigo ? `<p style="margin:16px 0 0;font-size:13px;color:#5b6b7d">¿El botón no abre? Usa este código: <b style="letter-spacing:2px">${esc(codigo)}</b></p>` : "";
  const html = `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#F4F6FA;font-family:Arial,Helvetica,sans-serif;color:#16324F">
<div style="max-width:480px;margin:0 auto;background:#fff;border-radius:14px;padding:28px">
<div style="font-size:18px;font-weight:700;color:#16324F;margin-bottom:14px">${MARCA}</div>
<h1 style="font-size:20px;margin:0 0 10px">${esc(p.titulo)}</h1>
<p style="font-size:15px;line-height:1.5;margin:0 0 20px">${esc(p.texto)}</p>
<a href="${esc(enlace)}" style="display:inline-block;background:#E8821E;color:#16324F;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:8px">${esc(p.boton)}</a>
${cod}
<p style="font-size:12px;color:#5b6b7d;margin:22px 0 0;line-height:1.5">Si no fuiste tú, puedes ignorar este mensaje; no pasa nada.</p>
</div></body></html>`;
  const texto = `${p.titulo}\n\n${p.texto}\n\n${enlace}\n\n${codigo ? `Código: ${codigo}\n\n` : ""}Si no fuiste tú, ignora este mensaje.\n${MARCA}`;
  return { html, texto };
}

function error(status: number, message: string) {
  return new Response(JSON.stringify({ error: { http_code: status, message } }), { status, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return error(405, "No permitido");
  if (!RESEND_API_KEY || !HOOK_SECRET) return error(500, "Faltan secretos del correo");
  const payload = await req.text();
  const headers = Object.fromEntries(req.headers);
  let datos: any;
  try {
    datos = new Webhook(HOOK_SECRET).verify(payload, headers);
  } catch (_e) {
    return error(401, "Firma inválida");
  }
  const { user, email_data: ed } = datos;
  const tipo = String(ed?.email_action_type || "");
  const plantilla = PLANTILLAS[tipo];
  // Avisos opcionales de Supabase (cambió la contraseña, etc.): no se mandan. Se responde bien para no frenar nada.
  if (!plantilla) return new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } });

  // Cambio de correo. Ojo: Supabase tiene los nombres al revés (así lo dice su documentación):
  //   token_hash      → va al correo NUEVO (user.new_email), con token_new (o token si solo hay uno)
  //   token_hash_new  → va al correo ACTUAL (user.email), con token; solo existe si "Secure email change" está prendido.
  // Con "Secure email change" apagado (lo recomendado) sale un solo correo, al nuevo.
  const envios: { destino: string; hash: string; codigo: string }[] = [];
  if (tipo === "email_change") {
    const nuevo = String(user?.new_email || "").trim();
    const actual = String(user?.email || "").trim();
    if (nuevo && ed.token_hash) envios.push({ destino: nuevo, hash: String(ed.token_hash), codigo: String(ed.token_new || ed.token || "") });
    if (actual && ed.token_hash_new) envios.push({ destino: actual, hash: String(ed.token_hash_new), codigo: String(ed.token || "") });
  } else {
    const destino = String(user?.email || "").trim();
    if (destino && ed.token_hash) envios.push({ destino, hash: String(ed.token_hash), codigo: String(ed.token || "") });
  }
  if (!envios.length) return error(400, "Falta el correo o el enlace");

  const volverA = encodeURIComponent(String(ed.redirect_to || ed.site_url || ""));
  for (const { destino, hash, codigo } of envios) {
    const enlace = `${SUPABASE_URL}/auth/v1/verify?token=${encodeURIComponent(hash)}&type=${encodeURIComponent(tipo)}&redirect_to=${volverA}`;
    const { html, texto } = armar(plantilla, enlace, codigo);
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: REMITENTE, to: [destino], subject: plantilla.asunto, html, text: texto, ...(RESPONDER_A ? { reply_to: RESPONDER_A } : {}) }),
      });
      if (!r.ok) {
        console.error("Resend rechazó el correo:", r.status, await r.text());
        return error(500, "No se pudo enviar el correo");
      }
    } catch (e) {
      console.error("No se pudo enviar el correo:", e);
      return error(500, "No se pudo enviar el correo");
    }
  }
  return new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } });
});
