// De qué dirección vino el pedido (app.worshipflowapp.com, o una vista previa de Vercel). La dirección del conector
// tiene que coincidir EXACTO con la que la persona pegó en Claude, por eso sale del pedido y no de una constante.
export function baseDe(cabeceras = {}) {
  const host = String(cabeceras["x-forwarded-host"] || cabeceras.host || "app.worshipflowapp.com").split(",")[0].trim().toLowerCase();
  const valido = /^[a-z0-9.-]+(:\d+)?$/.test(host) ? host : "app.worshipflowapp.com";
  const proto = valido.startsWith("localhost") || valido.startsWith("127.0.0.1") ? "http" : "https";
  return `${proto}://${valido}`;
}
