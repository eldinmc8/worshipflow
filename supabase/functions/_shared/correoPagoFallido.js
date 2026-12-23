// Correo "tu pago no pasó" (Eldin, 2026-12-22). Lo manda paddle-webhook cuando Paddle avisa que un cobro falló
// (subscription.past_due), una sola vez por cobro fallido. No lleva el monto: con un beneficio el cobro real es otro.
import { esc } from "./recordatorioBeneficio.js";

// Portal general de Paddle: pide el correo con el que se pagó y manda un enlace para entrar.
export const PORTAL_PAGOS = "https://customer-portal.paddle.com/cpl_01m7b36v256sm1b4aadhbn29t1";
export const WHATSAPP_SOPORTE = "https://wa.me/50239816407";
const PLANES = { ministerio: "Ministerio", crecimiento: "Crecimiento", iglesia: "Iglesia" };

// Días en que un segundo aviso de la misma iglesia cuenta como el mismo cobro (los reintentos, o dos suscripciones a la vez).
export const DIAS_SIN_REPETIR = 20;
// Un aviso que Paddle entrega muy tarde ya no se manda.
const DIAS_VIGENTE = 3;

export function tocaAvisarPagoFallido(tipo, sub, ocurrido, ahora = Date.now()) {
  if (tipo !== "subscription.past_due" || sub?.status !== "past_due") return false;
  const t = new Date(ocurrido).getTime();
  return Number.isFinite(t) && ahora - t < DIAS_VIGENTE * 86400000;
}

export function armarCorreoPagoFallido({ nombre, iglesia, plan, enGratis }) {
  const nombrePlan = PLANES[plan] ? `plan ${PLANES[plan]}` : "plan";
  const saludo = `Hola${nombre ? ` ${nombre}` : ""}, ¡Dios te bendiga!`;
  const asunto = "Tu pago de WorshipFlow no pasó";
  const que = `Intentamos cobrar el ${nombrePlan} de `;
  const estado = enGratis
    ? "Mientras tanto, tu iglesia queda en el plan Gratis. No se borra nada, y al pasar el pago tu plan vuelve solo."
    : "Por ahora tu iglesia sigue con su plan. Si el pago no se arregla, pasará al plan Gratis, pero no se borra nada.";
  const causa = "Suele ser por falta de saldo, una tarjeta vencida o porque el banco o PayPal pide confirmar el pago.";
  const como = "Ahí escribes el correo con el que te suscribiste y Paddle, la empresa que maneja nuestros cobros, te manda un enlace para entrar.";
  const salir = "Si prefieres no continuar, ahí mismo puedes cancelar.";
  const p = (t) => `<p style="margin:0 0 14px">${t}</p>`;
  const html = `<!DOCTYPE html><html lang="es"><body style="margin:0;background:#F4F6FA;font-family:Inter,Arial,sans-serif;color:#16324F">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F6FA"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:14px;border:1px solid #E7ECF3"><tr><td style="padding:28px 24px;font-size:16px;line-height:1.55">
${p(esc(saludo))}
${p(`Te escribe Eldin, de WorshipFlow. ${esc(que)}<b>${esc(iglesia)}</b> y el pago no pasó. ${causa}`)}
${p("Puedes revisar o cambiar tu forma de pago aquí:")}
<p style="margin:22px 0;text-align:center"><a href="${PORTAL_PAGOS}" style="display:inline-block;background:#E8821E;color:#FFFFFF;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:12px">Arreglar mi pago</a></p>
${p(`${como} ${salir}`)}
${p(estado)}
${p(`¿Necesitas ayuda? Responde este correo o escríbeme por <a href="${WHATSAPP_SOPORTE}" style="color:#2F5FA8">WhatsApp al +502 3981 6407</a>.`)}
<p style="margin:0">Bendiciones,<br>Eldin, WorshipFlow</p>
</td></tr></table></td></tr></table></body></html>`;
  const texto = [saludo, "", `Te escribe Eldin, de WorshipFlow. ${que}${iglesia} y el pago no pasó. ${causa}`, "",
    `Puedes revisar o cambiar tu forma de pago aquí: ${PORTAL_PAGOS}`, "", `${como} ${salir}`, "", estado, "",
    "¿Necesitas ayuda? Responde este correo o escríbeme por WhatsApp al +502 3981 6407.", "", "Bendiciones,", "Eldin, WorshipFlow"].join("\n");
  return { asunto, html, texto };
}
