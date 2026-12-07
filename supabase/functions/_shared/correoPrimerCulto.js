// Correo "¿Te ayudo con tu primer culto?" (Eldin, 2026-12-07). Lo manda la función ayuda-primer-culto una sola vez, al
// día 3, a las iglesias nuevas que todavía no han proyectado. WhatsApp personal de Eldin para ayudarles.
import { esc } from "./recordatorioBeneficio.js";

export const WHATSAPP_AYUDA = "50239816407";
export const WHATSAPP_AYUDA_TEXTO = "+502 3981 6407";
export const ENLACE_APP = "https://app.worshipflowapp.com";
export const ENLACE_TUTORIALES = "https://worshipflowapp.com/web/tutoriales";

export function enlaceWhatsAppAyuda(iglesia) {
  const texto = `Hola Eldin, quiero ayuda para preparar mi primer culto en WorshipFlow${iglesia ? ` (${iglesia})` : ""}.`;
  return `https://wa.me/${WHATSAPP_AYUDA}?text=${encodeURIComponent(texto)}`;
}

export function armarCorreoPrimerCulto({ nombre, iglesia }) {
  const saludo = nombre ? `Hola ${nombre}:` : "Hola:";
  const ig = iglesia || "tu iglesia";
  const wa = enlaceWhatsAppAyuda(iglesia);
  const asunto = "¿Te ayudo con tu primer culto en WorshipFlow?";
  const pasos = [
    "Abre WorshipFlow en la computadora que va conectada al proyector o al televisor.",
    "En Inicio toca \"Prueba la proyección ahora\": se abre la pantalla con una canción de ejemplo.",
    "Arrastra esa ventana a la pantalla del proyector, ponla en pantalla completa y pasa la letra con las flechas.",
  ];
  const html = `<!DOCTYPE html><html><body style="margin:0;background:#F4F6FA;font-family:Inter,Arial,sans-serif;color:#16324F">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F6FA"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:14px;border:1px solid #E7ECF3"><tr><td style="padding:28px 24px;font-size:16px;line-height:1.55">
<p style="margin:0 0 14px">${esc(saludo)}</p>
<p style="margin:0 0 14px">Soy Eldin, de WorshipFlow. Vi que <b>${esc(ig)}</b> ya tiene su cuenta, pero todavía no ha proyectado su primer culto. Quiero ayudarte a que lo logres esta semana.</p>
<p style="margin:0 0 8px"><b>Para verlo funcionar en un minuto:</b></p>
<ol style="margin:0 0 16px;padding-left:22px">${pasos.map((p) => `<li style="margin:0 0 6px">${esc(p)}</li>`).join("")}</ol>
<p style="margin:0 0 14px">Si prefieres que te acompañe, escríbeme por WhatsApp y lo dejamos listo juntos: tu primer culto, tus canciones y la pantalla.</p>
<p style="margin:22px 0;text-align:center"><a href="${wa}" style="display:inline-block;background:#1F8A73;color:#FFFFFF;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:12px">Escribirle a Eldin por WhatsApp</a></p>
<p style="margin:0 0 14px;text-align:center;font-size:14px"><a href="${ENLACE_APP}" style="color:#E8821E;font-weight:700">Abrir WorshipFlow</a> · <a href="${ENLACE_TUTORIALES}" style="color:#2F5FA8;font-weight:700">Ver los tutoriales</a></p>
<p style="margin:0 0 14px">También puedes responder este correo.</p>
<p style="margin:0">Eldin, WorshipFlow<br><span style="color:#6B7A8F;font-size:14px">WhatsApp ${WHATSAPP_AYUDA_TEXTO}</span></p>
</td></tr></table></td></tr></table></body></html>`;
  const texto = [saludo, "",
    `Soy Eldin, de WorshipFlow. Vi que ${ig} ya tiene su cuenta, pero todavía no ha proyectado su primer culto. Quiero ayudarte a que lo logres esta semana.`, "",
    "Para verlo funcionar en un minuto:", ...pasos.map((p, i) => `${i + 1}. ${p}`), "",
    "Si prefieres que te acompañe, escríbeme por WhatsApp y lo dejamos listo juntos: tu primer culto, tus canciones y la pantalla.", "",
    `WhatsApp: ${wa}`, `Abrir WorshipFlow: ${ENLACE_APP}`, `Tutoriales: ${ENLACE_TUTORIALES}`, "",
    "También puedes responder este correo.", "Eldin, WorshipFlow", `WhatsApp ${WHATSAPP_AYUDA_TEXTO}`].join("\n");
  return { asunto, html, texto };
}
