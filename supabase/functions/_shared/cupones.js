// Cupones de descuento de Paddle desde la consola del super admin (Eldin, 2026-12-28: "cupones de descuentos", para
// una iglesia en particular o para las promos de la pauta). Lógica pura, sin Deno ni Supabase: la usan la Edge Function
// paddle-cupones (que es la única que habla con Paddle, con la llave del servidor) y la consola (src/lib/cupones.js).
//
// Un cupón es un descuento de Paddle CON código. Los descuentos de lanzamiento (fundadoras, lista de espera) no tienen
// código y se ponen solos con discountId: la consola no los muestra y la función se niega a tocarlos.

export const PLANES_CUPON = ["ministerio", "crecimiento", "iglesia"];
export const NOMBRE_PLAN = { ministerio: "Ministerio", crecimiento: "Crecimiento", iglesia: "Iglesia" };
// Igual que leerPedidoPago en src/lib/paddle.js: un código que no cumple esto no entra por el enlace ?codigo=.
export const CODIGO_CUPON = /^[A-Z0-9]{3,32}$/;
export const MAX_MONTO = 1000; // dólares
export const MAX_PAGOS = 36;

// "promo 25" → "PROMO25". Solo letras sin tilde y números, en mayúscula.
export const limpiarCodigo = (texto) => String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 32);

const entero = (n) => Number.isInteger(n);
const conDosDecimales = (n) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6;
const fechaValida = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(`${s}T12:00:00Z`).getTime()) && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s;
// Hoy en Guatemala (UTC-6, sin horario de verano), como "AAAA-MM-DD".
export const hoyGuatemala = (ahora = Date.now()) => new Date(ahora - 6 * 3600000).toISOString().slice(0, 10);
// El cupón vale todo el último día, hasta las 11:59 p. m. de Guatemala.
export const finDelDia = (fecha) => new Date(`${fecha}T23:59:59-06:00`).toISOString();

// c = { codigo, tipo: "porcentaje" | "monto", valor (número: 25 = 25 % o $25), planes: [...], pagos: n | null (null =
// en todos los pagos), usos: n | null (null = sin límite), vence: "AAAA-MM-DD" | null, nota }. null si todo está bien.
export function errorDelCupon(c, ahora = Date.now()) {
  if (!CODIGO_CUPON.test(c?.codigo || "")) return "El código lleva de 3 a 32 letras o números, sin espacios.";
  const v = Number(c.valor);
  if (c.tipo === "porcentaje") {
    if (!(v > 0 && v <= 100) || !conDosDecimales(v)) return "El porcentaje va de 1 a 100.";
  } else if (c.tipo === "monto") {
    if (!(v > 0 && v <= MAX_MONTO) || !conDosDecimales(v)) return `El monto va de $0.01 a $${MAX_MONTO}.`;
  } else return "Elige si es un porcentaje o un monto.";
  if (!Array.isArray(c.planes) || !c.planes.length || c.planes.some((p) => !PLANES_CUPON.includes(p))) return "Elige al menos un plan.";
  if (c.pagos != null && !(entero(c.pagos) && c.pagos >= 1 && c.pagos <= MAX_PAGOS)) return `Los pagos van de 1 a ${MAX_PAGOS}.`;
  if (c.usos != null && !(entero(c.usos) && c.usos >= 1 && c.usos <= 100000)) return "Las veces que se puede usar van de 1 en adelante.";
  if (c.vence != null) {
    if (!fechaValida(c.vence)) return "La fecha de vencimiento no es válida.";
    if (c.vence < hoyGuatemala(ahora)) return "La fecha de vencimiento ya pasó.";
  }
  if (String(c.nota || "").length > 300) return "La nota es muy larga.";
  return null;
}

const dolares = (n) => `$${Number(n).toFixed(2).replace(/\.00$/, "")}`;
export const descuentoCorto = (c) => (c.tipo === "porcentaje" ? `${Number(c.valor)} %` : dolares(c.valor));
export const textoPagos = (pagos) => (pagos === 1 ? "solo en el primer pago" : pagos == null ? "en todos los pagos" : `en los primeros ${pagos} pagos`);
export const textoPlanes = (planes) => {
  if (!planes?.length) return "Todos los planes";
  const n = [...new Set(planes.map((p) => (typeof p === "string" ? p : p.plan)))].filter((p) => NOMBRE_PLAN[p]).sort((a, b) => PLANES_CUPON.indexOf(a) - PLANES_CUPON.indexOf(b)).map((p) => NOMBRE_PLAN[p]);
  // "y" pasa a "e" antes de "Iglesia": "Ministerio e Iglesia".
  return n.length === 3 ? "Todos los planes" : n.length === 1 ? `Plan ${n[0]}` : `${n.slice(0, -1).join(", ")} ${/^i/i.test(n.at(-1)) ? "e" : "y"} ${n.at(-1)}`;
};
// "25 % de descuento en los primeros 3 pagos"
export const resumenCupon = (c) => `${descuentoCorto(c)} de descuento ${textoPagos(c.pagos)}`;

// El cuerpo para POST /discounts de Paddle. `productos` = { ministerio: "pro_…", … }: el cupón vale para todos los
// precios de esos productos (mensual, anual y los que se agreguen después).
export function cuerpoPaddle(c, productos) {
  const restrict = c.planes.map((p) => productos[p]).filter(Boolean);
  if (restrict.length !== c.planes.length) throw new Error("No encontré en Paddle el producto de uno de los planes.");
  const base = `Cupón ${c.codigo}: ${resumenCupon(c)}, ${textoPlanes(c.planes).toLowerCase()}`;
  return {
    description: (c.nota?.trim() ? `${base}. ${c.nota.trim()}` : base).slice(0, 500),
    enabled_for_checkout: true,
    code: c.codigo,
    type: c.tipo === "porcentaje" ? "percentage" : "flat",
    amount: c.tipo === "porcentaje" ? String(Number(c.valor)) : String(Math.round(Number(c.valor) * 100)),
    ...(c.tipo === "monto" ? { currency_code: "USD" } : {}),
    recur: c.pagos !== 1,
    maximum_recurring_intervals: c.pagos != null && c.pagos > 1 ? c.pagos : null,
    usage_limit: c.usos ?? null,
    restrict_to: restrict,
    expires_at: c.vence ? finDelDia(c.vence) : null,
  };
}

// Un descuento de Paddle como lo ve la consola. `productos` = { "pro_…": "iglesia" } y `precios` = { "pri_…": { plan,
// periodo } }. `planes` = [{ plan, periodo }] (periodo null = mensual y anual); vacío = todos los planes.
export function desdePaddle(d, { productos = {}, precios = {} } = {}) {
  const planes = (d.restrict_to || []).map((id) => (productos[id] ? { plan: productos[id], periodo: null } : precios[id] ? { plan: precios[id].plan, periodo: precios[id].periodo ?? null } : null)).filter(Boolean);
  return {
    id: d.id,
    codigo: d.code,
    estado: d.status, // active | archived | expired | used
    tipo: d.type === "percentage" ? "porcentaje" : "monto",
    valor: d.type === "percentage" ? Number(d.amount) : Number(d.amount) / 100,
    moneda: d.currency_code || null,
    pagos: d.recur ? d.maximum_recurring_intervals ?? null : 1,
    usos: d.usage_limit ?? null,
    usados: d.times_used ?? 0,
    vence: d.expires_at || null,
    nota: d.description || "",
    planes,
    // Restringido a algo que no es de WorshipFlow (o que no se reconoce): la consola lo dice en vez de "todos".
    otros: (d.restrict_to || []).length > planes.length,
    creado: d.created_at || null,
  };
}

// ¿Este cupón sirve para pagar ese plan y periodo?
export function sirvePara(cupon, plan, periodo) {
  if (cupon.estado !== "active") return false;
  if (cupon.usos != null && cupon.usados >= cupon.usos) return false;
  if (cupon.vence && new Date(cupon.vence).getTime() < Date.now()) return false;
  if (!cupon.planes.length) return !cupon.otros;
  return cupon.planes.some((p) => p.plan === plan && (p.periodo == null || p.periodo === periodo));
}

// Cómo va: "Usado 3 de 50 veces", "Sin usar".
export const textoUsos = (c) => (c.usos != null ? `Usado ${c.usados} de ${c.usos} ${c.usos === 1 ? "vez" : "veces"}` : c.usados ? `Usado ${c.usados} ${c.usados === 1 ? "vez" : "veces"}` : "Sin usar");
export const ESTADO_CUPON = { active: "Activo", archived: "Desactivado", expired: "Vencido", used: "Agotado" };
