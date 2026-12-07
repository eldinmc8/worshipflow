// Recordatorio de que el beneficio de lanzamiento vence hoy (Eldin, 2026-12-06). Lo manda la función recordatorio-beneficio
// a las iglesias con grupo_beneficio sin activar cuyo plazo vence en las próximas 24 h.
export function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const OFERTA = {
  fase_1: "6 meses gratis y después $9.99 al mes para siempre con el plan Iglesia",
  fase_2: "3 meses gratis y después 6 meses a $9.99 al mes con el plan Iglesia",
  lista_espera: "1 mes gratis y después 3 meses a $9.99 al mes con el plan Iglesia",
};
export const ENLACE_ACTIVAR = "https://app.worshipflowapp.com/?suscribirse";

export function horasQueQuedan(plazo, ahora = Date.now()) {
  return Math.max(1, Math.floor((new Date(plazo).getTime() - ahora) / 3600000));
}

export function armarRecordatorioBeneficio({ nombre, iglesia, grupo, plazo }, ahora = Date.now()) {
  const h = horasQueQuedan(plazo, ahora);
  const quedan = h === 1 ? "menos de 2 horas" : `menos de ${h + 1} horas`;
  const oferta = OFERTA[grupo] || OFERTA.fase_1;
  const saludo = nombre ? `Hola ${nombre}:` : "Hola:";
  const asunto = `Tu beneficio de WorshipFlow vence en ${quedan}`;
  const html = `<!DOCTYPE html><html><body style="margin:0;background:#F4F6FA;font-family:Inter,Arial,sans-serif;color:#16324F">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F6FA"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:14px;border:1px solid #E7ECF3"><tr><td style="padding:28px 24px;font-size:16px;line-height:1.55">
<p style="margin:0 0 14px">${esc(saludo)}</p>
<p style="margin:0 0 14px"><b>${esc(iglesia)}</b> tiene reservado un beneficio de lanzamiento: <b>${esc(oferta)}</b>.</p>
<p style="margin:0 0 14px">Para usarlo solo tienes que activarlo antes de que se acabe el plazo: <b>te quedan ${esc(quedan)}</b>. Pedimos tu tarjeta, pero no se cobra nada durante los meses gratis y puedes cancelar cuando quieras desde la app.</p>
<p style="margin:22px 0;text-align:center"><a href="${ENLACE_ACTIVAR}" style="display:inline-block;background:#E8821E;color:#FFFFFF;text-decoration:none;font-weight:700;padding:14px 26px;border-radius:12px">Activar mi beneficio</a></p>
<p style="margin:0 0 14px">¿Dudas? Responde este correo.</p>
<p style="margin:0">Eldin, WorshipFlow</p>
</td></tr></table></td></tr></table></body></html>`;
  const texto = [saludo, "", `${iglesia} tiene reservado un beneficio de lanzamiento: ${oferta}.`, "",
    `Para usarlo solo tienes que activarlo antes de que se acabe el plazo: te quedan ${quedan}. Pedimos tu tarjeta, pero no se cobra nada durante los meses gratis y puedes cancelar cuando quieras desde la app.`, "",
    `Activar mi beneficio: ${ENLACE_ACTIVAR}`, "", "¿Dudas? Responde este correo.", "Eldin, WorshipFlow"].join("\n");
  return { asunto, html, texto };
}
