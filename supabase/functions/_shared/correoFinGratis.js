// Correos del fin del plan Gratis (Eldin, 2026-12-30; textos aprobados por él ese día; el 2026-12-31 pasó de 1 a 3 meses: hasta el 31 de marzo).
// "aviso": sale al publicar los precios nuevos. "recordatorio": el 24 de marzo de 2027. Los manda la función
// aviso-fin-gratis a las iglesias que siguen en Gratis (versión 1 o 2) y no tienen una suscripción viva.
import { esc } from "./recordatorioBeneficio.js";

const PARRAFOS = {
  aviso: {
    asunto: "Cambios en los planes de WorshipFlow",
    cuerpo: [
      "Hola, ¡Dios te bendiga!",
      "Te escribe Eldin, de WorshipFlow. Te cuento un cambio que afecta a tu iglesia.",
      "Desde hoy WorshipFlow ya no tiene plan Gratis. Tu iglesia lo conserva hasta el 31 de marzo de 2027, y hasta esa fecha puedes seguir usándola como siempre.",
      ["Después del 31 de marzo, para transmitir tus cultos vas a necesitar un plan:", [
        "Ministerio: $17.99 (USD) al mes, para una iglesia pequeña.",
        "Crecimiento: $39.99 (USD) al mes, para varios cultos y grupos.",
        "Iglesia: $63.99 (USD) al mes, todo sin límites.",
      ]],
      "No se borra nada. Si no eliges un plan, tus canciones, eventos y miembros se quedan guardados, y puedes seguir preparando y ensayando en modo práctica.",
      "El plan lo eliges en la app, en Ajustes → Plan. Tienes 14 días después de cualquier pago para pedir el reembolso completo.",
      "Si tienes dudas, responde este correo o escríbeme al WhatsApp +502 3981 6407 y lo vemos juntos.",
    ],
  },
  recordatorio: {
    asunto: "Tu plan Gratis de WorshipFlow termina el 31 de marzo",
    cuerpo: [
      "Hola, ¡Dios te bendiga!",
      "Te recuerdo que el plan Gratis de tu iglesia en WorshipFlow termina el miércoles 31 de marzo.",
      "Desde el jueves 1 de abril, para transmitir tus cultos vas a necesitar un plan. El más pequeño, Ministerio, cuesta $17.99 (USD) al mes, y lo eliges en la app, en Ajustes → Plan.",
      "No se borra nada de lo que tienes guardado.",
      "¿Te ayudo a elegir el que le sirve a tu iglesia? Responde este correo o escríbeme al WhatsApp +502 3981 6407.",
    ],
  },
};
const FIRMA = ["Bendiciones,", "Eldin Mcfarlane", "WorshipFlow"];

export const TIPOS_FIN_GRATIS = Object.keys(PARRAFOS);

export function armarCorreoFinGratis(tipo) {
  const c = PARRAFOS[tipo];
  if (!c) throw new Error(`Tipo de correo desconocido: ${tipo}`);
  const html = `<!DOCTYPE html><html><body style="margin:0;background:#F4F6FA;font-family:Inter,Arial,sans-serif;color:#16324F">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F6FA"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:14px;border:1px solid #E7ECF3"><tr><td style="padding:28px 24px;font-size:16px;line-height:1.55">
${c.cuerpo.map((p) => (Array.isArray(p)
    ? `<p style="margin:0 0 8px">${esc(p[0])}</p><ol style="margin:0 0 14px;padding-left:22px">${p[1].map((x) => `<li style="margin:0 0 4px">${esc(x)}</li>`).join("")}</ol>`
    : `<p style="margin:0 0 14px">${esc(p)}</p>`)).join("\n")}
<p style="margin:8px 0 0">${FIRMA.map(esc).join("<br>")}</p>
</td></tr></table></td></tr></table></body></html>`;
  const texto = [...c.cuerpo.flatMap((p) => (Array.isArray(p) ? [p[0], ...p[1].map((x, i) => `${i + 1}. ${x}`), ""] : [p, ""])), ...FIRMA].join("\n");
  return { asunto: c.asunto, html, texto };
}
