// Correo del "Reto de diciembre" (Eldin, 2026-12-16): 5 pasos y un culto de aquí al 31-dic → 3 meses del plan Iglesia
// a $9.99. Lo manda la función reto-correo, una sola vez, a las iglesias en Gratis que se quedaron atrás.
import { esc } from "./recordatorioBeneficio.js";

// WhatsApp de Eldin (el mismo de correoPrimerCulto.js), con un mensaje propio del reto.
const WHATSAPP_AYUDA = "50239816407";
const WHATSAPP_AYUDA_TEXTO = "+502 3981 6407";
export const ENLACE_RETO = "https://app.worshipflowapp.com/?reto";

export function enlaceWhatsAppReto(iglesia) {
  const texto = `Hola Eldin, quiero ayuda con el Reto de diciembre de WorshipFlow${iglesia ? ` (${iglesia})` : ""}.`;
  return `https://wa.me/${WHATSAPP_AYUDA}?text=${encodeURIComponent(texto)}`;
}

export const PASOS_RETO = [
  ["Agrega tus propias canciones.", "Las que cantan en tu iglesia, con su letra."],
  ["5 personas usan el Modo Músico.", "Invita a tu equipo y que cada uno abra una canción en su celular. Mientras dure el reto, el Modo Músico está abierto para ustedes."],
  ["Arma tus grupos.", "Alabanza, Jóvenes, Multimedia…"],
  ["Prepara un culto.", "Un evento de aquí al 31 de diciembre, el día que tengan culto, con todas las canciones que van a cantar (al menos 3)."],
  ["Úsalo en vivo en ese culto.", "Ese mismo día, desde la computadora, transmite el culto y pasa las diapositivas durante el servicio."],
];

export function armarCorreoReto({ nombre, iglesia }) {
  const saludo = nombre ? `Hola ${nombre}:` : "Hola:";
  const ig = iglesia || "tu iglesia";
  const wa = enlaceWhatsAppReto(iglesia);
  const asunto = "Reto de diciembre: 3 meses del plan Iglesia a $9.99";
  const html = `<!DOCTYPE html><html><body style="margin:0;background:#F4F6FA;font-family:Inter,Arial,sans-serif;color:#16324F">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F6FA"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:14px;border:1px solid #E7ECF3"><tr><td style="padding:28px 24px;font-size:16px;line-height:1.55">
<p style="margin:0 0 14px">${esc(saludo)}</p>
<p style="margin:0 0 14px">Este diciembre queremos ayudar a <b>${esc(ig)}</b> a usar WorshipFlow en un culto de verdad. Si completan estos 5 pasos con un culto de aquí al <b>31 de diciembre</b>, les damos <b>3 meses del plan Iglesia a $9.99 al mes</b> (el precio normal es $29.99).</p>
<p style="margin:0 0 10px"><b>Los 5 pasos:</b></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${PASOS_RETO.map(([t, x], i) => `<tr><td valign="top" style="width:34px;padding:0 0 12px"><div style="width:26px;height:26px;border-radius:13px;background:#E8821E;color:#FFFFFF;font-weight:700;font-size:14px;line-height:26px;text-align:center">${i + 1}</div></td><td style="padding:0 0 12px"><b>${esc(t)}</b> ${esc(x)}</td></tr>`).join("")}</table>
<p style="margin:0 0 14px">En la app verás arriba una barra azul con tu avance. No tienen que hacerlo todo hoy: pueden ir completando los pasos y la barra se va llenando.</p>
<p style="margin:22px 0;text-align:center"><a href="${ENLACE_RETO}" style="display:inline-block;background:#E8821E;color:#FFFFFF;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:12px">Ver mi reto</a></p>
<p style="margin:0 0 14px">¿Te trabas en algún paso? Escríbeme por WhatsApp y lo vemos juntos.</p>
<p style="margin:0 0 22px;text-align:center"><a href="${wa}" style="display:inline-block;background:#1F8A73;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px">Escribirle a Eldin por WhatsApp</a></p>
<p style="margin:0">Bendiciones,<br>Eldin, WorshipFlow<br><span style="color:#6B7A8F;font-size:14px">WhatsApp ${WHATSAPP_AYUDA_TEXTO}</span></p>
</td></tr></table></td></tr></table></body></html>`;
  const texto = [saludo, "",
    `Este diciembre queremos ayudar a ${ig} a usar WorshipFlow en un culto de verdad. Si completan estos 5 pasos con un culto de aquí al 31 de diciembre, les damos 3 meses del plan Iglesia a $9.99 al mes (el precio normal es $29.99).`, "",
    "Los 5 pasos:", ...PASOS_RETO.map(([t, x], i) => `${i + 1}. ${t} ${x}`), "",
    "En la app verás arriba una barra azul con tu avance. No tienen que hacerlo todo hoy: pueden ir completando los pasos y la barra se va llenando.", "",
    `Ver mi reto: ${ENLACE_RETO}`, "",
    "¿Te trabas en algún paso? Escríbeme por WhatsApp y lo vemos juntos.", `WhatsApp: ${wa}`, "",
    "Bendiciones,", "Eldin, WorshipFlow"].join("\n");
  return { asunto, html, texto };
}
