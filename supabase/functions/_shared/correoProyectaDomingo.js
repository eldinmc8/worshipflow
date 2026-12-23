// Correo "Te quedan X días de prueba: proyecta tu primer culto este domingo" (Eldin, 2026-12-15). Lo manda la función
// proyecta-domingo una sola vez (iglesias.domingo_enviado_en) a iglesias en la prueba de 14 días que todavía no han
// proyectado. Guía corta de 4 pasos con el Culto de ejemplo que ya tienen.
import { esc } from "./recordatorioBeneficio.js";
import { WHATSAPP_AYUDA_TEXTO, ENLACE_APP, ENLACE_TUTORIALES, enlaceWhatsAppAyuda } from "./correoPrimerCulto.js";

export const VIDEO_EN_VIVO = "https://youtube.com/shorts/nfbdwABIyEw";

export function armarCorreoProyectaDomingo({ nombre, iglesia, dias }) {
  const saludo = nombre ? `Hola ${nombre}:` : "Hola:";
  const ig = iglesia || "tu iglesia";
  const d = Math.max(1, Math.round(Number(dias) || 1));
  const quedan = d === 1 ? "1 día" : `${d} días`;
  const wa = enlaceWhatsAppAyuda(iglesia);
  const asunto = `Te quedan ${quedan} de prueba: proyecta tu primer culto este domingo`;
  const pasos = [
    ["Arma el culto desde tu celular.", "En Eventos abre \"Culto de ejemplo\". Cambia la fecha, las canciones, la lectura y el sermón por los de tu iglesia."],
    ["Invita a tu equipo.", "En Ajustes, Miembros, copia el \"Enlace para unirse\" y mándalo por WhatsApp. Los músicos ven la letra y los acordes en su celular."],
    ["Conecta la computadora al proyector o al televisor.", "Abre WorshipFlow en esa computadora, entra al culto y toca \"Proyectar este culto\". Luego \"Abrir proyección\", lleva esa ventana a la pantalla del proyector y ponla en pantalla completa."],
    ["Pasa las diapositivas.", "Con las flechas del teclado, o desde tu celular con \"Controlar diapositivas desde aquí\" en Inicio."],
  ];
  const html = `<!DOCTYPE html><html><body style="margin:0;background:#F4F6FA;font-family:Inter,Arial,sans-serif;color:#16324F">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F6FA"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:14px;border:1px solid #E7ECF3"><tr><td style="padding:28px 24px;font-size:16px;line-height:1.55">
<p style="margin:0 0 14px">${esc(saludo)}</p>
<p style="margin:0 0 14px">A <b>${esc(ig)}</b> le quedan <b>${esc(quedan)}</b> de prueba gratis del plan Iglesia. La mejor forma de saber si WorshipFlow les sirve es usarlo un domingo de verdad, y ya les dejamos un <b>Culto de ejemplo</b> listo. Solo falta ponerle lo suyo.</p>
<p style="margin:0 0 10px"><b>Tu primer culto en 4 pasos:</b></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${pasos.map(([t, x], i) => `<tr><td valign="top" style="width:34px;padding:0 0 12px"><div style="width:26px;height:26px;border-radius:13px;background:#E8821E;color:#FFFFFF;font-weight:700;font-size:14px;line-height:26px;text-align:center">${i + 1}</div></td><td style="padding:0 0 12px"><b>${esc(t)}</b> ${esc(x)}</td></tr>`).join("")}</table>
<p style="margin:22px 0 10px;text-align:center"><a href="${ENLACE_APP}" style="display:inline-block;background:#E8821E;color:#FFFFFF;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:12px">Abrir WorshipFlow</a></p>
<p style="margin:0 0 18px;text-align:center;font-size:14px"><a href="${VIDEO_EN_VIVO}" style="color:#2F5FA8;font-weight:700">Ver el video "El culto en vivo" (1 min)</a> · <a href="${ENLACE_TUTORIALES}" style="color:#2F5FA8;font-weight:700">Todos los tutoriales</a></p>
<p style="margin:0 0 14px">¿Te trabas en algún paso? Escríbeme por WhatsApp y lo dejamos listo juntos antes del domingo.</p>
<p style="margin:0 0 22px;text-align:center"><a href="${wa}" style="display:inline-block;background:#1F8A73;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px">Escribirle a Eldin por WhatsApp</a></p>
<p style="margin:0">Bendiciones,<br>Eldin, WorshipFlow<br><span style="color:#6B7A8F;font-size:14px">WhatsApp ${WHATSAPP_AYUDA_TEXTO}</span></p>
</td></tr></table></td></tr></table></body></html>`;
  const texto = [saludo, "",
    `A ${ig} le quedan ${quedan} de prueba gratis del plan Iglesia. La mejor forma de saber si WorshipFlow les sirve es usarlo un domingo de verdad, y ya les dejamos un Culto de ejemplo listo. Solo falta ponerle lo suyo.`, "",
    "Tu primer culto en 4 pasos:", ...pasos.map(([t, x], i) => `${i + 1}. ${t} ${x}`), "",
    `Abrir WorshipFlow: ${ENLACE_APP}`, `Video "El culto en vivo": ${VIDEO_EN_VIVO}`, `Tutoriales: ${ENLACE_TUTORIALES}`, "",
    "¿Te trabas en algún paso? Escríbeme por WhatsApp y lo dejamos listo juntos antes del domingo.", `WhatsApp: ${wa}`, "",
    "Bendiciones,", "Eldin, WorshipFlow"].join("\n");
  return { asunto, html, texto };
}
