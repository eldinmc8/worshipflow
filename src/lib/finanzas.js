import { supabase } from "./supabaseClient.js";
import { traerTodas } from "./traerTodas.js";
import { MONTH_NAMES_FULL } from "./dates.js";

// Finanzas de la iglesia (Eldin, 2026-12-16; migración 20261216000000_finanzas.sql, pantalla
// components/Finanzas.jsx). El dinero vive en cajas ("Caja general", "Ayuda a necesitados"; en la segunda
// entrega también cajas de grupos y metas). Solo lo ven el fundador y quienes él designe. Un movimiento no
// se edita ni se borra: se anula con motivo. El conteo de la ofrenda lo firman dos personas.

export const CATEGORIAS_INGRESO = ["Diezmo", "Ofrenda", "Donación", "Otro"];
export const CATEGORIAS_INGRESO_AYUDA = ["Ofrenda de amor", "Donación", "Otro"];
export const CATEGORIAS_GASTO = ["Agua", "Ayuda social", "Eventos", "Internet", "Luz", "Mantenimiento", "Materiales", "Renta", "Otro"];

// Moneda sugerida por la zona horaria de la iglesia (se puede cambiar en Finanzas).
const MONEDA_POR_ZONA = {
  "America/Guatemala": "Q", "America/Mexico_City": "$", "America/Monterrey": "$", "America/Cancun": "$", "America/Tijuana": "$",
  "America/El_Salvador": "$", "America/Tegucigalpa": "L", "America/Managua": "C$", "America/Costa_Rica": "₡",
  "America/Panama": "$", "America/Bogota": "$", "America/Lima": "S/", "America/Santiago": "$", "America/Argentina/Buenos_Aires": "$",
  "America/Caracas": "Bs", "America/Santo_Domingo": "RD$", "America/La_Paz": "Bs", "America/Asuncion": "₲", "America/Montevideo": "$",
  "America/Guayaquil": "$", "Europe/Madrid": "€", "America/New_York": "$", "America/Chicago": "$", "America/Los_Angeles": "$",
};
export const monedaSugerida = (zona) => MONEDA_POR_ZONA[zona] || "$";

// "Q 1,234.50"
export function formatoMonto(n, moneda = "Q") {
  const v = Number(n) || 0;
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${v < 0 ? "− " : ""}${moneda} ${s}`;
}

// Lee lo que la persona escribe ("1,200.50", "1200", "Q 35") → número con 2 decimales, o null.
export function leerMonto(texto) {
  if (typeof texto === "number") return texto > 0 ? Math.round(texto * 100) / 100 : null;
  const limpio = String(texto || "").replace(/[^\d.,]/g, "");
  if (!limpio) return null;
  // "1.200,50" (coma decimal) o "1,200.50" (punto decimal): el último separador es el decimal si tiene 1-2 cifras después.
  const ultimo = Math.max(limpio.lastIndexOf("."), limpio.lastIndexOf(","));
  let entero = limpio, dec = "";
  if (ultimo >= 0 && limpio.length - ultimo - 1 <= 2 && limpio.length - ultimo - 1 > 0) {
    entero = limpio.slice(0, ultimo); dec = limpio.slice(ultimo + 1);
  }
  const v = Number(`${entero.replace(/[.,]/g, "")}.${dec || "0"}`);
  return Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
}

const vivo = (m) => !m.anulado_en;
const firmado = (m) => (m.tipo === "ingreso" ? 1 : -1) * Number(m.monto || 0);
const redondear = (n) => Math.round(n * 100) / 100;

// El día (YYYY-MM-DD) de un momento guardado en la base, en la hora de este equipo. La base lo guarda en hora de Londres:
// un recibo del domingo a las 7 pm en Guatemala salía con la fecha del lunes.
export function diaDe(momento) {
  const d = momento ? new Date(momento) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const fechaCorta = (iso) => { const [, m, d] = (iso || "").split("-").map(Number); return m ? `${d} ${MESES_CORTOS[m - 1]}` : iso; };

// Primer y último día (YYYY-MM-DD) de un mes (mes 0-11).
export function rangoMes(anio, mes) {
  const pad = (n) => String(n).padStart(2, "0");
  const ultimo = new Date(anio, mes + 1, 0).getDate();
  return { desde: `${anio}-${pad(mes + 1)}-01`, hasta: `${anio}-${pad(mes + 1)}-${pad(ultimo)}` };
}
export const nombreMes = (anio, mes) => `${MONTH_NAMES_FULL[mes]} ${anio}`;

// Dinero que solo cambia de caja (el diezmo de una venta, un paso entre cajas, devolverle a la caja que prestó): sale de
// una y entra a otra. Viendo las dos juntas no es dinero nuevo ni gastado, así que no se suma en Entró ni en Salió
// (Eldin, 2026-12-23: antes el diezmo de las ventas se contaba dos veces). Viendo una sola caja, sí sale o sí entra.
export const CATEGORIAS_ENTRE_CAJAS = ["Diezmo de ventas", "Paso entre cajas", "Devolución de inversión"];

// Resumen de un período: lo que entró y salió, por categoría y por caja, con saldo anterior y final.
// cajaIds: limitar a esas cajas (null = todas). entreCajas = lo que solo cambió de caja (ya descontado).
export function resumenPeriodo(movimientos, { desde, hasta, cajaIds = null } = {}) {
  const enCaja = (m) => !cajaIds || cajaIds.includes(m.caja_id);
  const lista = (movimientos || []).filter((m) => vivo(m) && enCaja(m));
  const antes = lista.filter((m) => desde && m.fecha < desde);
  const dentro = lista.filter((m) => (!desde || m.fecha >= desde) && (!hasta || m.fecha <= hasta));
  const sumar = (arr) => redondear(arr.reduce((s, m) => s + firmado(m), 0));
  const totalDe = (tipo, categoria) => redondear(dentro.filter((m) => m.tipo === tipo && (!categoria || m.categoria === categoria)).reduce((s, m) => s + Number(m.monto), 0));
  const internos = Object.fromEntries(CATEGORIAS_ENTRE_CAJAS.map((c) => [c, Math.min(totalDe("ingreso", c), totalDe("gasto", c))]));
  const entreCajas = redondear(Object.values(internos).reduce((s, n) => s + n, 0));
  const porCategoria = (tipo) => {
    const r = {};
    dentro.filter((m) => m.tipo === tipo).forEach((m) => { const k = m.categoria || "Otro"; r[k] = redondear((r[k] || 0) + Number(m.monto)); });
    Object.entries(internos).forEach(([k, n]) => { if (n > 0) { r[k] = redondear(r[k] - n); if (!(r[k] > 0)) delete r[k]; } });
    return Object.entries(r).map(([categoria, total]) => ({ categoria, total })).sort((a, b) => b.total - a.total || a.categoria.localeCompare(b.categoria, "es"));
  };
  const porCaja = {};
  lista.filter((m) => !hasta || m.fecha <= hasta).forEach((m) => { porCaja[m.caja_id] = redondear((porCaja[m.caja_id] || 0) + firmado(m)); });
  const entro = redondear(totalDe("ingreso") - entreCajas);
  const salio = redondear(totalDe("gasto") - entreCajas);
  const saldoAnterior = sumar(antes);
  return {
    entro, salio, entreCajas, saldoAnterior, saldoFinal: redondear(saldoAnterior + entro - salio),
    ingresos: porCategoria("ingreso"), gastos: porCategoria("gasto"), porCaja,
    movimientos: dentro.slice().sort(ordenMovimientos),
  };
}

// Más recientes primero; el mismo día, el último anotado arriba.
export function ordenMovimientos(a, b) {
  if (a.fecha !== b.fecha) return a.fecha < b.fecha ? 1 : -1;
  return (b.numero || 0) - (a.numero || 0);
}

// Saldo actual de cada caja (todo lo vivo, sin importar la fecha).
export function saldosPorCaja(movimientos) {
  const r = {};
  (movimientos || []).filter(vivo).forEach((m) => { r[m.caja_id] = redondear((r[m.caja_id] || 0) + firmado(m)); });
  return r;
}

// Cajas en el orden en que se muestran: general, ayuda, luego las demás alfabéticas.
const ORDEN_TIPO = { general: 0, ayuda: 1, grupo: 2, otra: 3 };
export function ordenarCajas(cajas) {
  return (cajas || []).filter((c) => !c.archivada).slice().sort((a, b) => (ORDEN_TIPO[a.tipo] ?? 9) - (ORDEN_TIPO[b.tipo] ?? 9) || a.nombre.localeCompare(b.nombre, "es"));
}

export const categoriasPara = (tipo, caja) => (tipo === "gasto" ? CATEGORIAS_GASTO : caja?.tipo === "ayuda" ? CATEGORIAS_INGRESO_AYUDA : CATEGORIAS_INGRESO);

// Las categorías propias que ya se usaron, para ofrecerlas de un toque (sin repetir las de fábrica). Las que la app pone sola
// (el nombre de una venta, "Paso entre cajas"…) no se ofrecen: a mano solo saldría la mitad del movimiento.
const CATEGORIAS_SOLAS = [...CATEGORIAS_ENTRE_CAJAS, "Gastos de la venta", "Ingredientes", "Inversión", "Sobró de la inversión"];
export function categoriasUsadas(movimientos, tipo, ventas = []) {
  const base = new Set([...CATEGORIAS_INGRESO, ...CATEGORIAS_INGRESO_AYUDA, ...CATEGORIAS_GASTO, ...CATEGORIAS_SOLAS, ...ventas.map((v) => (v.nombre || "").slice(0, 60))]);
  const vistas = new Set();
  (movimientos || []).forEach((m) => { if (m.tipo === tipo && m.categoria && !base.has(m.categoria)) vistas.add(m.categoria); });
  return [...vistas].sort((a, b) => a.localeCompare(b, "es"));
}

// Conteo: líneas iniciales (diezmos y ofrendas a la caja general, ofrenda de amor a la de ayuda).
export function lineasIniciales(cajas) {
  const general = (cajas || []).find((c) => c.tipo === "general");
  const ayuda = (cajas || []).find((c) => c.tipo === "ayuda");
  return [
    general && { caja_id: general.id, categoria: "Diezmo", monto: "" },
    general && { caja_id: general.id, categoria: "Ofrenda", monto: "" },
    ayuda && { caja_id: ayuda.id, categoria: "Ofrenda de amor", monto: "" },
  ].filter(Boolean);
}
export const totalConteo = (lineas) => redondear((lineas || []).reduce((s, l) => s + (leerMonto(l.monto) || 0), 0));

// Qué falta para poder cerrar el conteo (null = listo).
export function faltaParaCerrar(c) {
  if (!(totalConteo(c?.lineas) > 0)) return "Escribe al menos un monto";
  if (!c.contador1?.trim() || !c.contador2?.trim()) return "Faltan los nombres de quienes contaron";
  if (c.contador1.trim().toLowerCase() === c.contador2.trim().toLowerCase()) return "Deben contar dos personas distintas";
  if (!c.firma1 || !c.firma2) return "Faltan las dos firmas";
  return null;
}

// ---------- Base de datos ----------
const err = (e) => { if (e) throw new Error(e.message || "No se pudo guardar"); };

export async function estadoFinanzas() {
  const { data, error } = await supabase.rpc("finanzas_estado");
  if (error) return { activo: false, veo: false };
  return Array.isArray(data) ? data[0] || { activo: false, veo: false } : data;
}

// Ajustes → Finanzas (solo administradores; Eldin, 2027-01-02): { plan_ok, encendida, puedo_encender, dueno } o null.
// Si la base todavía no tiene la función (antes de correr el SQL), null: la fila no se muestra.
export async function planFinanzas() {
  const { data, error } = await supabase.rpc("finanzas_plan_estado");
  return error ? null : data || null;
}
export async function activarFinanzas() {
  const { data, error } = await supabase.rpc("finanzas_activar");
  err(error);
  return data;
}

// completo = el fundador o alguien designado; si no (líder de grupo o encargado de una venta) no se prepara nada.
export async function cargarFinanzas({ completo = true } = {}) {
  if (completo) err((await supabase.rpc("finanzas_preparar")).error);
  const [cajas, movs, conteos, acceso] = await Promise.all([
    supabase.from("finanzas_cajas").select("*").order("creado_en"),
    traerTodas(() => supabase.from("finanzas_movimientos").select("*").order("fecha", { ascending: false }).order("id")),
    supabase.from("finanzas_conteos").select("*").order("fecha", { ascending: false }).limit(60),
    supabase.from("finanzas_acceso").select("usuario_id"),
  ]);
  [cajas, movs, conteos, acceso].forEach((r) => err(r.error));
  return { cajas: cajas.data || [], movimientos: movs.data || [], conteos: conteos.data || [], acceso: (acceso.data || []).map((a) => a.usuario_id) };
}

// cajaId: para el líder o tesorero de una caja (sube a la carpeta de SU caja). Quien ve todo sube a la de la iglesia.
export async function subirRecibo(iglesiaId, archivo, { cajaId = null } = {}) {
  return subirFoto(cajaId ? `${iglesiaId}/cajas/${cajaId}` : iglesiaId, archivo);
}
async function subirFoto(carpeta, archivo) {
  if (!archivo) return null;
  const ext = (archivo.name?.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
  const path = `${carpeta}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("finanzas-recibos").upload(path, archivo, { contentType: archivo.type || undefined });
  err(error);
  return path;
}
// Foto de la boleta de una entrega: en la carpeta de la venta o, si no viene de una venta, en la de la caja.
export const subirBoleta = (iglesiaId, { ventaId = null, cajaId = null }, archivo) =>
  subirFoto(ventaId ? `${iglesiaId}/ventas/${ventaId}` : `${iglesiaId}/cajas/${cajaId}`, archivo);

export async function urlRecibo(path) {
  const { data, error } = await supabase.storage.from("finanzas-recibos").createSignedUrl(path, 600);
  err(error);
  return data.signedUrl;
}

export async function guardarMovimiento(mov) {
  const { data, error } = await supabase.from("finanzas_movimientos").insert(mov).select().single();
  err(error);
  return data;
}

export async function anularMovimiento(id, motivo) {
  err((await supabase.rpc("finanzas_anular_movimiento", { p_id: id, p_motivo: motivo })).error);
}

export async function guardarConteo(conteo) {
  const fila = { ...conteo, lineas: (conteo.lineas || []).map((l) => ({ ...l, monto: leerMonto(l.monto) || 0 })) };
  const { id, ...resto } = fila;
  const q = id ? supabase.from("finanzas_conteos").update(resto).eq("id", id) : supabase.from("finanzas_conteos").insert(resto);
  const { data, error } = await q.select().single();
  err(error);
  return data;
}

export async function cerrarConteo(id) {
  const { data, error } = await supabase.rpc("finanzas_cerrar_conteo", { p_id: id });
  err(error);
  return data;
}

export async function borrarConteo(id) {
  err((await supabase.from("finanzas_conteos").delete().eq("id", id)).error);
}

// Caja nueva (p. ej. "Ministerio infantil"), unida a un grupo si se elige uno.
export async function crearCaja({ nombre, ministerioId = null }) {
  const { data, error } = await supabase.from("finanzas_cajas")
    .insert({ nombre: nombre.trim().slice(0, 60), tipo: ministerioId ? "grupo" : "otra", ministerio_id: ministerioId || null }).select().single();
  err(error);
  return data;
}

export async function darAcceso(usuarioId) {
  err((await supabase.from("finanzas_acceso").insert({ usuario_id: usuarioId })).error);
}
export async function quitarAcceso(usuarioId) {
  err((await supabase.from("finanzas_acceso").delete().eq("usuario_id", usuarioId)).error);
}
export async function cambiarMoneda(moneda) {
  err((await supabase.rpc("finanzas_cambiar_moneda", { p_moneda: moneda })).error);
}

// ---------- Ventas de grupos (segunda entrega, 2026-12-16) ----------
// Una venta (Tamales) es de la caja de un grupo; cada hermano lleva una cantidad. Cuando entrega el dinero firma
// en el teléfono del encargado (entra a la caja con recibo numerado); el encargado lo entrega al tesorero con firma.
const vivas = (entregas) => (entregas || []).filter((e) => !e.anulada_en);

export function ordenarHermanos(hermanos) {
  return [...(hermanos || [])].sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es", { sensitivity: "base" }));
}

export function resumenVenta(venta, hermanos, entregas, gastos = []) {
  const precio = Number(venta?.precio) || 0;
  const mias = vivas(entregas).filter((e) => e.venta_id === venta?.id);
  const deHermanos = mias.filter((e) => e.tipo === "hermano");
  const filas = ordenarHermanos((hermanos || []).filter((h) => h.venta_id === venta?.id)).map((h) => {
    const meta = precio ? Math.round(precio * (Number(h.cantidad) || 0) * 100) / 100 : 0;
    const entrego = Math.round(deHermanos.filter((e) => e.hermano_id === h.id).reduce((s, e) => s + Number(e.monto), 0) * 100) / 100;
    const falta = meta ? Math.max(0, Math.round((meta - entrego) * 100) / 100) : 0;
    return { ...h, meta, entrego, falta, completo: meta > 0 && entrego >= meta };
  });
  const juntado = Math.round(deHermanos.reduce((s, e) => s + Number(e.monto), 0) * 100) / 100;
  const alTesorero = Math.round(mias.filter((e) => e.tipo === "tesorero").reduce((s, e) => s + Number(e.monto), 0) * 100) / 100;
  const meta = Math.round(filas.reduce((s, f) => s + f.meta, 0) * 100) / 100;
  return { hermanos: filas, juntado, meta, alTesorero, enManos: porEntregarAlTesorero(venta, entregas, gastos), cantidad: filas.reduce((s, f) => s + (Number(f.cantidad) || 0), 0) };
}

// El dinero de la venta que hay en la mano (hermanos y mesa), sin descontar compras, salvo las que ya se sacaron de la mesa
// antes de contarla: lo más que se puede entregar. Un diezmo o una devolución "cuentas" no salió de su mano: ese dinero ya lo
// tenía el tesorero y solo cambió de caja. Igual que wf_venta_tope en la base.
const sumaMontos = (arr) => arr.reduce((s, x) => s + Number(x.monto || 0), 0);
export function topePorEntregar(venta, entregas) {
  const mias = vivas(entregas).filter((e) => e.venta_id === venta?.id);
  return Math.max(0, redondear(sumaMontos(mias.filter((e) => e.tipo === "hermano" || e.tipo === "mesa"))
    - sumaMontos(mias.filter((e) => e.tipo === "tesorero" || ((e.tipo === "reembolso" || e.tipo === "diezmo") && e.forma !== "cuentas"))) - sacadoAlCerrar(venta?.cierre)));
}
// Lo que falta entregar al tesorero: eso menos las compras que todavía salen de ahí (gastos de la venta, ingredientes de la
// mesa). Si se entregó de más ("de_mas"), esas compras se pagaron con otro dinero y ya no se descuentan. Igual que
// wf_venta_en_manos en la base.
export function porEntregarAlTesorero(venta, entregas, gastos) {
  const compras = sumaMontos((gastos || []).filter((g) => g.venta_id === venta?.id && !g.anulado_en && g.de_la_venta)) + (Number(venta?.cierre?.gasto) || 0);
  const deMas = vivas(entregas).filter((e) => e.venta_id === venta?.id && e.tipo === "tesorero").reduce((s, e) => s + Number(e.de_mas || 0), 0);
  return Math.max(0, redondear(topePorEntregar(venta, entregas) - Math.max(0, compras - sacadoAlCerrar(venta?.cierre) - deMas)));
}

export async function cargarVentas() {
  const [ventas, hermanos, entregas, pedidos, gastos] = await Promise.all([
    supabase.from("finanzas_ventas").select("*").order("creado_en", { ascending: false }),
    supabase.from("finanzas_venta_hermanos").select("*"),
    traerTodas(() => supabase.from("finanzas_entregas").select("*").order("numero")),
    traerTodas(() => supabase.from("finanzas_pedidos").select("*").order("creado_en").order("id")),
    traerTodas(() => supabase.from("finanzas_venta_gastos").select("*").order("creado_en").order("id")),
  ]);
  // Antes de correr el SQL de ventas las tablas no existen: Finanzas sigue funcionando sin ventas.
  if (ventas.error) return { ventas: [], hermanos: [], entregas: [], pedidos: [], gastos: [], sinVentas: true };
  [hermanos, entregas].forEach((r) => err(r.error));
  return { ventas: ventas.data || [], hermanos: hermanos.data || [], entregas: entregas.data || [], pedidos: pedidos.error ? [] : pedidos.data || [], gastos: gastos.error ? [] : gastos.data || [] };
}

export async function crearVenta({ cajaId, nombre, precio, encargadoId, hermanos = [], modo = "hermanos", productos = [] }) {
  const fila = { caja_id: cajaId, nombre: nombre.trim().slice(0, 80), precio: modo !== "hermanos" ? null : leerMonto(precio) || null, encargado_id: encargadoId || null };
  if (modo === "mesa" || modo === "pedidos") Object.assign(fila, { modo, productos: limpiarProductos(productos) });
  const { data, error } = await supabase.from("finanzas_ventas").insert(fila).select().single();
  err(error);
  const filas = hermanos.filter((h) => h.nombre?.trim()).map((h) => ({ venta_id: data.id, nombre: h.nombre.trim().slice(0, 80), usuario_id: h.usuarioId || null, cantidad: Number(h.cantidad) || 0 }));
  if (filas.length) err((await supabase.from("finanzas_venta_hermanos").insert(filas)).error);
  return data;
}

export async function agregarHermano(ventaId, { nombre, usuarioId = null, cantidad = 0 }) {
  const { data, error } = await supabase.from("finanzas_venta_hermanos")
    .insert({ venta_id: ventaId, nombre: nombre.trim().slice(0, 80), usuario_id: usuarioId, cantidad: Number(cantidad) || 0 }).select().single();
  err(error);
  return data;
}

export async function cambiarCantidad(hermanoId, cantidad) {
  err((await supabase.from("finanzas_venta_hermanos").update({ cantidad: Math.max(0, Number(cantidad) || 0) }).eq("id", hermanoId)).error);
}

// nueva: con el SQL del 2026-12-23 también la cierra la encargada (antes dependía del líder).
export async function cerrarVenta(ventaId, cerrada = true, { nueva = false } = {}) {
  if (nueva) { err((await supabase.rpc("finanzas_cerrar_venta", { p_venta: ventaId, p_cerrar: cerrada })).error); return; }
  err((await supabase.from("finanzas_ventas").update({ estado: cerrada ? "cerrada" : "abierta" }).eq("id", ventaId)).error);
}

// Cambiar quién cobra o recibe el dinero de una venta ya creada (el líder o quien la creó).
export async function cambiarEncargado(ventaId, usuarioId) {
  const { data, error } = await supabase.from("finanzas_ventas").update({ encargado_id: usuarioId || null }).eq("id", ventaId).select("id");
  err(error);
  if (!data?.length) throw new Error("Solo el líder o quien creó la venta cambia la encargada");
}

// Quién entregó y quién recibió en una entrega, con su firma. En 'hermano' la firma principal es del hermano
// (entrega); en 'tesorero' y 'mesa' es de quien recibe. firma2 es la otra (desde 2026-12-17; antes solo había una).
export function firmasDeEntrega(e) {
  if (!e) return null;
  const hermano = e.tipo !== "tesorero" && e.tipo !== "mesa"; // hermano e inversión: firma = quien entrega
  return {
    entrega: { nombre: e.de_nombre || "", firma: (hermano ? e.firma : e.firma2) || null },
    recibe: { nombre: e.para_nombre || "", firma: (hermano ? e.firma2 : e.firma) || null },
  };
}

const unaFila = (data) => (Array.isArray(data) ? data[0] : data);
// Los datos nuevos del 2026-12-23 solo se mandan si se usan: así la app sigue sirviendo antes de correr ese SQL.
const conExtras = (base, extras) => ({ ...base, ...Object.fromEntries(Object.entries(extras).filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== 0)) });

// forma "banco": el hermano depositó o transfirió (sin su firma, con la foto o el número de la boleta).
export async function recibirDeHermano({ ventaId, hermanoId, monto, firma, firma2, nota = "", forma = null, comprobante = null }) {
  const { data, error } = await supabase.rpc("finanzas_recibir_de_hermano", conExtras(
    { p_venta: ventaId, p_hermano: hermanoId, p_monto: leerMonto(monto), p_firma: firma, p_nota: nota, p_firma2: firma2 }, { p_forma: forma, p_comprobante: comprobante }));
  err(error);
  return unaFila(data);
}

// entrega: quién lo entrega (vacío = yo). diezmo: cuánto de monto es el diezmo de la venta. forma: "banco" = depósito o
// transferencia. paraUsuarioId: quién recibe si tiene la app (sin su firma le llega un aviso y confirma él).
export async function entregarTesorero({ cajaId = null, ventaId = null, monto, recibe, firma = null, firma2, nota = "", entrega = null, diezmo = 0, forma = null, comprobante = null, paraUsuarioId = null }) {
  const { data, error } = await supabase.rpc("finanzas_entregar_tesorero", conExtras(
    { p_caja: cajaId, p_venta: ventaId, p_monto: leerMonto(monto), p_recibe: recibe, p_firma: firma, p_nota: nota, p_firma2: firma2 },
    { p_entrega: entrega, p_diezmo: Number(diezmo) || 0, p_forma: forma, p_comprobante: comprobante, p_para_usuario: paraUsuarioId }));
  err(error);
  return unaFila(data);
}

// ---------- Entregar dinero sin huecos (Eldin, 2026-12-23) ----------
// Lo que me entregaron: lo que me toca confirmar (por_confirmar: alguien lo anotó y yo no estaba para firmar) y lo ya recibido.
export async function meEntregaron() {
  const { data, error } = await supabase.rpc("finanzas_me_entregaron");
  return error ? [] : data || [];
}
// Las entregas de un mes para la portada: el dinero que cambió de manos (al tesorero, a otra caja, a una persona, el diezmo).
// Lo de cada hermano y el cierre de la mesa se ven dentro de su venta.
const CAMBIAN_DE_MANOS = ["tesorero", "traspaso", "salida", "diezmo"];
export function entregasDelMes(entregas, { desde, hasta, cajaId = null }) {
  return (entregas || []).filter((e) => {
    const dia = CAMBIAN_DE_MANOS.includes(e.tipo) && diaDe(e.creado_en);
    return dia && dia >= desde && dia <= hasta && (!cajaId || e.caja_id === cajaId || e.origen_caja_id === cajaId);
  }).sort((a, b) => (b.numero || 0) - (a.numero || 0));
}
export async function confirmarEntrega(id, { recibido, firma = null, motivo = "" }) {
  const { data, error } = await supabase.rpc("finanzas_confirmar_entrega", { p_id: id, p_recibido: recibido, p_firma: firma, p_motivo: motivo });
  err(error);
  return unaFila(data);
}

// firma = quien entrega; firma2 = quien recibe.
export async function pasarEntreCajas({ deId, aId, monto, entrega, recibe, firma, firma2, nota = "" }) {
  const { data, error } = await supabase.rpc("finanzas_pasar_entre_cajas", { p_de: deId, p_a: aId, p_monto: leerMonto(monto), p_entrega: entrega, p_recibe: recibe, p_firma: firma, p_firma2: firma2, p_nota: nota });
  err(error);
  return unaFila(data);
}
export async function darDinero({ cajaId, monto, categoria, para, firma, firma2, nota = "", fecha, reciboPath = null }) {
  const { data, error } = await supabase.rpc("finanzas_dar_dinero", { p_caja: cajaId, p_monto: leerMonto(monto), p_categoria: categoria, p_para: para, p_firma: firma, p_firma2: firma2, p_nota: nota, p_fecha: fecha, p_recibo_path: reciboPath });
  err(error);
  return unaFila(data);
}
// Quién se lleva la ofrenda ya contada (una sola vez; queda con su firma en el PDF del conteo).
export async function entregarConteo(id, { recibe, firma }) {
  err((await supabase.rpc("finanzas_conteo_entregar", { p_id: id, p_recibe: recibe, p_firma: firma })).error);
}

export async function anularEntrega(id, motivo) {
  err((await supabase.rpc("finanzas_anular_entrega", { p_id: id, p_motivo: motivo })).error);
}

// ---------- Venta en mesa (Eldin, 2026-12-16): todo se vende en una mesa y cobra una sola hermana ----------
export function limpiarProductos(productos) {
  return (productos || []).filter((p) => p.nombre?.trim() && leerMonto(p.precio) > 0).slice(0, 40)
    .map((p) => ({ id: p.id || Math.random().toString(36).slice(2, 10), nombre: p.nombre.trim().slice(0, 40), precio: leerMonto(p.precio) }));
}

// Cambiar los productos (nombre y precio, agregar nuevos) de una venta abierta. Lo hace el líder o quien la creó.
export async function guardarProductos(ventaId, productos) {
  const limpios = limpiarProductos(productos);
  if (!limpios.length) throw new Error("Deja al menos un producto con su precio");
  const { data, error } = await supabase.from("finanzas_ventas").update({ productos: limpios }).eq("id", ventaId).select().single();
  err(error);
  // Los pedidos sin pagar se vuelven a guardar para que la base recalcule su total con el precio nuevo.
  if (data?.modo === "pedidos") {
    const { data: pend, error: e2 } = await supabase.from("finanzas_pedidos").select("id, lineas")
      .eq("venta_id", ventaId).is("pagado_en", null).is("anulado_en", null);
    err(e2);
    for (const x of pend || []) err((await supabase.from("finanzas_pedidos").update({ lineas: x.lineas }).eq("id", x.id)).error);
  }
  return data;
}

export function totalMesa(venta, vendido = venta?.vendido) {
  const lineas = (venta?.productos || []).map((p) => {
    const cantidad = Number(vendido?.[p.id]) || 0;
    return { ...p, cantidad, total: Math.round(cantidad * Number(p.precio) * 100) / 100 };
  });
  return { lineas, total: Math.round(lineas.reduce((s, l) => s + l.total, 0) * 100) / 100, piezas: lineas.reduce((s, l) => s + l.cantidad, 0) };
}

// Cuánto debe haber en la mesa al cerrarla (2026-12-23). Si las compras se pagaron con ese mismo dinero, ya no está ahí: se
// vendieron Q300, se sacaron Q100 para comprar, deben haber Q200. A la caja entra todo lo vendido (lo que hay + lo que se
// sacó), porque las compras ya van anotadas aparte. Antes se comparaba con Q300 y poner Q200 dejaba las cuentas Q100 abajo.
export function cuentaDeMesa({ total, compras = 0, extra = 0, conEsteDinero = true, hay = null }) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const pagado = r2(compras + extra);
  // Sin nada marcado en los botones (total 0) no se sabe cuánto debía haber: se le cree a lo que se contó.
  const sacado = conEsteDinero ? (total > 0 ? Math.min(pagado, total) : pagado) : 0;
  const debe = r2(Math.max(0, total - sacado));
  const contado = hay == null ? debe : r2(hay);
  return { pagado, sacado, debe, hay: contado, entro: r2(contado + sacado), diferencia: r2(contado - debe) };
}

// De una mesa ya cerrada: cuánto de lo vendido se había usado en compras (0 en las que se cerraron antes del 2026-12-23).
export const sacadoAlCerrar = (cierre) => (cierre?.hay == null ? 0 : Math.round((Number(cierre.contado) - Number(cierre.hay)) * 100) / 100);

// Los productos de la última mesa de esa caja, para no volver a escribirlos cada miércoles.
export function ultimaMesa(ventas, cajaId, modo = "mesa") {
  return (ventas || []).filter((v) => v.modo === modo && v.caja_id === cajaId && v.productos?.length)
    .sort((a, b) => (a.creado_en < b.creado_en ? 1 : -1))[0] || null;
}

export async function mesaSumar(ventaId, productoId, cuanto = 1) {
  const { data, error } = await supabase.rpc("finanzas_mesa_sumar", { p_venta: ventaId, p_producto: productoId, p_cuanto: cuanto });
  err(error);
  return data || {};
}

// contado = lo que entró de la venta; hay = lo que se contó de verdad (ver cuentaDeMesa).
export async function cerrarMesa({ ventaId, contado, recibe, firma, firma2, gasto = 0, nota = "", entrega = null, hay = null }) {
  const { data, error } = await supabase.rpc("finanzas_cerrar_mesa", { ...conExtras({ p_venta: ventaId, p_contado: leerMonto(contado), p_recibe: recibe, p_firma: firma, p_gasto: leerMonto(gasto) || 0, p_nota: nota, p_firma2: firma2 }, { p_entrega: entrega }),
    ...(hay == null ? {} : { p_hay: hay }) }); // hay puede ser 0: todo se usó en compras
  err(error);
  return unaFila(data);
}

// ---------- Venta por pedidos (Eldin, 2026-12-16): almuerzos/tamales por encargo ----------
// Cada pedido: cliente, qué pide ({id_producto: cantidad}), quién lo lleva, Entregado y Pagado (quién cobró).
// Quien cobró le entrega el dinero a la encargada (recibirDeHermano) y ahí entra a la caja.
export function resumenPedidos(venta, pedidos, hermanos, entregas) {
  const vivos = (pedidos || []).filter((p) => p.venta_id === venta?.id && !p.anulado_en);
  const cantidades = {};
  vivos.forEach((p) => Object.entries(p.lineas || {}).forEach(([k, n]) => { cantidades[k] = (cantidades[k] || 0) + (Number(n) || 0); }));
  const preparar = (venta?.productos || []).map((p) => ({ ...p, cantidad: cantidades[p.id] || 0 })).filter((p) => p.cantidad > 0);
  const r2 = (n) => Math.round(n * 100) / 100;
  const total = r2(vivos.reduce((s, p) => s + Number(p.total || 0), 0));
  const cobrado = r2(vivos.filter((p) => p.pagado_en).reduce((s, p) => s + Number(p.total || 0), 0));
  const entregadoPorHermano = {};
  vivas(entregas).filter((e) => e.venta_id === venta?.id && e.tipo === "hermano").forEach((e) => { entregadoPorHermano[e.hermano_id] = (entregadoPorHermano[e.hermano_id] || 0) + Number(e.monto); });
  const personas = ordenarHermanos((hermanos || []).filter((h) => h.venta_id === venta?.id)).map((h) => {
    const cobro = r2(vivos.filter((p) => p.pagado_en && p.cobro_id === h.id).reduce((s, p) => s + Number(p.total || 0), 0));
    const entrego = r2(entregadoPorHermano[h.id] || 0);
    return { ...h, cobro, entrego, tiene: Math.max(0, r2(cobro - entrego)), porLlevar: vivos.filter((p) => p.entrega_id === h.id && !p.entregado_en).length };
  });
  return {
    pedidos: vivos, preparar, total, cobrado, porCobrar: r2(total - cobrado),
    sinPagar: vivos.filter((p) => !p.pagado_en), sinEntregar: vivos.filter((p) => !p.entregado_en), personas,
  };
}

export function textoPedido(p, productos) {
  return (productos || []).filter((x) => Number(p.lineas?.[x.id]) > 0).map((x) => `${Number(p.lineas[x.id])} ${x.nombre}`).join(", ");
}

// Texto para pegar en el grupo de WhatsApp de la venta (sin la app).
export function textoWhatsAppPedidos(venta, r, moneda) {
  const fm = (v) => formatoMonto(v, moneda);
  const nombreDe = Object.fromEntries((r.personas || []).map((h) => [h.id, h.nombre]));
  const l = [`*${venta.nombre}*`, ""];
  if (r.preparar.length) { l.push("*Hay que preparar:*"); r.preparar.forEach((p) => l.push(`• ${p.cantidad} ${p.nombre}`)); l.push(""); }
  l.push(`*Pedidos (${r.pedidos.length}):*`);
  r.pedidos.forEach((p, i) => {
    const marcas = [p.entregado_en ? "entregado" : null, p.pagado_en ? "pagado" : "FALTA PAGAR"].filter(Boolean).join(", ");
    l.push(`${i + 1}. ${p.cliente}: ${textoPedido(p, venta.productos)} = ${fm(p.total)}${p.entrega_id && nombreDe[p.entrega_id] ? ` · lo lleva ${nombreDe[p.entrega_id]}` : ""} (${marcas})`);
  });
  l.push("", `Total: ${fm(r.total)} · Cobrado: ${fm(r.cobrado)} · Falta cobrar: ${fm(r.porCobrar)}`);
  return l.join("\n");
}

export async function guardarPedido({ id, ventaId, cliente, telefono = "", lineas, entregaId = null, nota = "" }) {
  const limpias = Object.fromEntries(Object.entries(lineas || {}).filter(([, n]) => Number(n) > 0).map(([k, n]) => [k, Math.min(9999, Math.round(Number(n)))]));
  const fila = { cliente: cliente.trim().slice(0, 80), telefono: (telefono || "").trim().slice(0, 30), lineas: limpias, entrega_id: entregaId || null, nota: (nota || "").slice(0, 200) };
  const q = id ? supabase.from("finanzas_pedidos").update(fila).eq("id", id) : supabase.from("finanzas_pedidos").insert({ ...fila, venta_id: ventaId });
  const { data, error } = await q.select().single();
  err(error);
  return data;
}

export async function marcarPedido(id, patch) {
  const { data, error } = await supabase.from("finanzas_pedidos").update(patch).eq("id", id).select().single();
  err(error);
  return data;
}

export async function ponerAyudantes(ventaId, ids) {
  err((await supabase.rpc("finanzas_venta_ayudantes", { p_venta: ventaId, p_ayudantes: ids })).error);
}

// Lista "Pueden crear ventas" de una caja (la pone quien ve todo o el líder del grupo).
export async function ponerVendedores(cajaId, ids) {
  err((await supabase.rpc("finanzas_caja_vendedores", { p_caja: cajaId, p_vendedores: ids })).error);
}

// Tesorero de la caja de un grupo (Eldin, 2026-12-18): lo elige el líder del grupo (o quien ve todo); null lo quita.
// El líder y el tesorero manejan la caja igual (wf_lidero_caja).
export async function ponerTesorero(cajaId, usuarioId) {
  err((await supabase.rpc("finanzas_caja_tesorero", { p_caja: cajaId, p_usuario: usuarioId || null })).error);
}

// ---------- Diezmo de las ventas (Eldin, 2026-12-18) ----------
// Cada iglesia dice una vez si da diezmo de sus ventas: de la ganancia (lo que entró menos lo gastado) o de lo
// vendido, y qué porcentaje. Pasarlo saca el dinero de la caja de la venta y lo mete a la Caja general.
export const MODOS_DIEZMO = [["no", "No damos diezmo de las ventas"], ["ganancia", "De la ganancia"], ["vendido", "De lo vendido"]];

export async function cargarDiezmo() {
  const { data, error } = await supabase.rpc("finanzas_diezmo");
  if (error) return { modo: "no", pct: 10 }; // antes de correr el SQL
  const f = unaFila(data);
  return { modo: f?.modo || "no", pct: Number(f?.pct) || 10 };
}

// anteriores = false: al activarlo, las ventas que ya terminaron no quedan debiendo diezmo (solo las que siguen).
export async function ponerDiezmo(modo, pct, { anteriores = true } = {}) {
  err((await supabase.rpc("finanzas_poner_diezmo", { p_modo: modo, p_pct: Number(pct), ...(anteriores ? {} : { p_anteriores: false }) })).error);
}

// "Esta venta no da diezmo" (la iglesia sí da, pero esta no). Lo decide quien maneja la caja de la venta.
export async function ventaSinDiezmo(ventaId, sin) {
  const { data, error } = await supabase.from("finanzas_ventas").update({ sin_diezmo: !!sin }).eq("id", ventaId).select("id");
  err(error);
  if (!data?.length) throw new Error("Solo quien maneja la caja decide si esta venta da diezmo");
}

// Al activar el diezmo: ventas que ya terminaron, con dinero, y que nunca dieron diezmo (para preguntar si también cuentan).
export function ventasTerminadasSinDiezmo(datos, cajas = []) {
  const general = new Set((cajas || []).filter((c) => c.tipo === "general").map((c) => c.id));
  return (datos?.ventas || []).filter((v) => v.estado === "cerrada" && !v.sin_diezmo && !general.has(v.caja_id)
    && vivas(datos.entregas).some((e) => e.venta_id === v.id && (e.tipo === "hermano" || e.tipo === "mesa"))
    && !vivas(datos.entregas).some((e) => e.venta_id === v.id && (e.tipo === "diezmo" || Number(e.diezmo) > 0)));
}

// Cuánto diezmo le toca a una venta y cuánto falta pasar. inv = resumenInversion(...) de esa venta.
export function diezmoDeVenta(venta, entregas, inv, config) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const modo = config?.modo || "no";
  const pct = Number(config?.pct) || 10;
  // Se pasa aparte (entrega "diezmo") o incluido en lo que se le entrega al tesorero (su columna diezmo).
  const pagos = vivas(entregas).filter((e) => e.venta_id === venta?.id && (e.tipo === "diezmo" || (e.tipo === "tesorero" && Number(e.diezmo) > 0)));
  const pagado = r2(pagos.reduce((s, e) => s + Number((e.tipo === "diezmo" ? e.monto : e.diezmo) || 0), 0));
  if (modo === "no" || venta?.sin_diezmo) return { aplica: pagado > 0, modo: "no", pct, base: 0, toca: 0, pagado, falta: 0, pagos };
  const base = r2(Math.max(0, modo === "vendido" ? inv.entro : inv.ganancia));
  const toca = r2(base * pct / 100);
  return { aplica: true, modo, pct, base, toca, pagado, falta: r2(Math.max(0, toca - pagado)), pagos };
}

export const textoModoDiezmo = (d) => `${d.pct} % ${d.modo === "vendido" ? "de lo vendido" : "de la ganancia"}`;

export async function pagarDiezmo({ ventaId, monto, recibe, firma, firma2, nota = "", entrega = null }) {
  const { data, error } = await supabase.rpc("finanzas_pagar_diezmo", conExtras({ p_venta: ventaId, p_monto: leerMonto(monto), p_recibe: recibe, p_firma: firma, p_firma2: firma2, p_nota: nota }, { p_entrega: entrega }));
  err(error);
  return unaFila(data);
}

// Quien cobra o lleva pedidos es una "persona" de la venta (finanzas_venta_hermanos); se crea con solo el nombre.
export async function personaDeVenta(ventaId, hermanos, nombre, usuarioId = null) {
  const ya = (hermanos || []).find((h) => h.venta_id === ventaId && (h.nombre || "").trim().toLowerCase() === nombre.trim().toLowerCase());
  if (ya) return ya;
  return agregarHermano(ventaId, { nombre, usuarioId, cantidad: 0 });
}

// ---------- Inversión de una venta (Eldin, 2026-12-18) ----------
// Pedir para invertir (sale de una caja o lo pone un hermano), gastos de la venta, devolver lo que sobró y
// devolverle al hermano lo que puso. Ver migración 20261218000000_finanzas_inversion_venta.sql.
const TIPOS_INVERSION = new Set(["inversion", "devolucion", "reembolso"]);
export const esDeInversion = (e) => TIPOS_INVERSION.has(e?.tipo);
const clavePersona = (n) => (n || "").trim().toLocaleLowerCase("es");

// cobrado: en ventas por pedidos, lo ya cobrado de los pedidos (aunque la encargada todavía no lo pase a la caja).
export function resumenInversion(venta, entregas, gastos, cobrado = 0) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const mias = vivas(entregas).filter((e) => e.venta_id === venta?.id);
  const susGastos = (gastos || []).filter((g) => g.venta_id === venta?.id && !g.anulado_en);
  const suma = (arr) => r2(arr.reduce((s, x) => s + Number(x.monto || 0), 0));
  const inv = mias.filter((e) => e.tipo === "inversion");
  const dev = mias.filter((e) => e.tipo === "devolucion");
  const reem = mias.filter((e) => e.tipo === "reembolso");
  const origenes = [];
  const origen = (cajaId, persona) => {
    const clave = cajaId ? `caja:${cajaId}` : `persona:${clavePersona(persona)}`;
    let o = origenes.find((x) => x.clave === clave);
    if (!o) { o = { clave, cajaId: cajaId || null, persona: cajaId ? null : (persona || "").trim(), puso: 0, devuelto: 0, reembolsado: 0 }; origenes.push(o); }
    return o;
  };
  inv.forEach((e) => { origen(e.origen_caja_id, e.de_nombre).puso += Number(e.monto); });
  dev.forEach((e) => { origen(e.origen_caja_id, e.para_nombre).devuelto += Number(e.monto); });
  reem.forEach((e) => { origen(e.origen_caja_id, e.para_nombre).reembolsado += Number(e.monto); });
  origenes.forEach((o) => {
    o.puso = r2(o.puso); o.devuelto = r2(o.devuelto); o.reembolsado = r2(o.reembolsado);
    o.puedeVolver = r2(o.puso - o.devuelto - o.reembolsado); // lo que todavía se le puede devolver
  });
  const invertido = suma(inv), gastado = suma(susGastos), devuelto = suma(dev);
  const gastadoDeInversion = suma(susGastos.filter((g) => !g.de_la_venta));
  const entro = Math.max(suma(mias.filter((e) => e.tipo === "hermano" || e.tipo === "mesa")), r2(Number(cobrado) || 0));
  const ingredientes = r2(Number(venta?.cierre?.gasto) || 0);
  return {
    invertido, gastado, devuelto, reembolsado: suma(reem), enManos: Math.max(0, r2(invertido - gastadoDeInversion - devuelto)),
    gastos: susGastos, movimientos: mias.filter(esDeInversion), origenes,
    entro, ganancia: r2(entro - gastado - ingredientes), ingredientes,
    seDebe: origenes.filter((o) => !o.cajaId && o.puedeVolver > 0),
    // Otra caja puso dinero para comprar y ya se gastó: se le puede devolver de lo que entró (si la iglesia quiere).
    pusieronCajas: origenes.filter((o) => o.cajaId && o.cajaId !== venta?.caja_id && o.puedeVolver > 0),
  };
}

export async function cajasNombres() {
  const { data, error } = await supabase.rpc("finanzas_cajas_nombres");
  err(error);
  return data || [];
}

export async function recibirInversion({ ventaId, monto, cajaId = null, de, firma, firma2, nota = "" }) {
  const { data, error } = await supabase.rpc("finanzas_inversion_recibir", { p_venta: ventaId, p_monto: leerMonto(monto), p_caja: cajaId, p_de: de, p_firma: firma, p_firma2: firma2, p_nota: nota });
  err(error);
  return unaFila(data);
}

export async function devolverInversion({ ventaId, monto, cajaId = null, para, firma, firma2, nota = "" }) {
  const { data, error } = await supabase.rpc("finanzas_inversion_devolver", { p_venta: ventaId, p_monto: leerMonto(monto), p_caja: cajaId, p_para: para, p_firma: firma, p_firma2: firma2, p_nota: nota });
  err(error);
  return unaFila(data);
}

export async function reembolsarInversion({ ventaId, monto, para, firma, firma2, nota = "", cajaId = null }) {
  const { data, error } = await supabase.rpc("finanzas_inversion_reembolsar", conExtras({ p_venta: ventaId, p_monto: leerMonto(monto), p_para: para, p_firma: firma, p_firma2: firma2, p_nota: nota }, { p_caja: cajaId }));
  err(error);
  return unaFila(data);
}

// Un gasto pagado parte con lo que sobra del dinero para invertir y parte con lo que entró de la venta
// (Eldin, 2026-12-18): primero se usa todo lo que sobra y el resto sale de la venta.
export function dividirGasto(monto, sobra) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const total = r2(Math.max(0, Number(monto) || 0));
  const deInversion = r2(Math.min(total, Math.max(0, Number(sobra) || 0)));
  return { deInversion, deVenta: r2(total - deInversion) };
}

async function rpcGastoVenta(ventaId, descripcion, monto, reciboPath, deLaVenta) {
  const { data, error } = await supabase.rpc("finanzas_anotar_gasto_venta", { p_venta: ventaId, p_descripcion: descripcion.trim().slice(0, 120), p_monto: monto, p_recibo_path: reciboPath, p_de_la_venta: deLaVenta });
  err(error);
  return unaFila(data);
}

// deLaVenta: se pagó con lo que entró de la venta (sale de la caja de la venta); si no, del dinero para invertir.
// sobraParaDividir (número): parte y parte; lo que sobra del dinero para invertir primero, el resto de la venta.
// Quedan dos gastos con la misma descripción y la misma foto.
export async function anotarGastoVenta({ iglesiaId, ventaId, descripcion, monto, archivo = null, deLaVenta = false, sobraParaDividir = null }) {
  const reciboPath = await subirBoleta(iglesiaId, { ventaId }, archivo);
  const total = leerMonto(monto);
  if (sobraParaDividir == null) return rpcGastoVenta(ventaId, descripcion, total, reciboPath, deLaVenta);
  const { deInversion, deVenta } = dividirGasto(total, sobraParaDividir);
  let primero = null;
  if (deInversion > 0) primero = await rpcGastoVenta(ventaId, descripcion, deInversion, reciboPath, false);
  const segundo = deVenta > 0 ? await rpcGastoVenta(ventaId, descripcion, deVenta, reciboPath, true) : null;
  return segundo || primero;
}

export async function anularGastoVenta(id, motivo) {
  const { error } = await supabase.rpc("finanzas_anular_gasto_venta", { p_id: id, p_motivo: motivo });
  err(error);
}

// ---------- Venta por etapas (Eldin, 2026-12-18) ----------
// Una venta no se hace de una vez: Planificar → Comprar → Vender → Cerrar → Entregar a tesorería.
// La etapa se calcula con lo que ya pasó (sin columna nueva). Solo dos toques que no dejan rastro en la base se
// recuerdan en el equipo (localStorage): "empezamos a vender sin comprar nada" y "ya terminamos de vender"
// (en pedidos, Cerrar pasa con la venta todavía abierta porque recibir el dinero de quien cobró lo pide).
export const NOMBRE_ETAPA = { planificar: "Planificar", comprar: "Comprar", vender: "Vender", cerrar: "Cerrar", entregar: "Entregar", terminada: "Terminada" };
export const ESTADO_ETAPA = { comprar: "Comprando", vender: "Vendiendo", cerrar: "Por cuadrar", entregar: "Falta entregar", terminada: "Terminada" };

// "Cada hermano vende" son solo Planificar, Vender y Entregar (sus compras, si hay, van en Planificar y sus cuentas en Entregar).
export const etapasDe = (modo) => (modo === "mesa" || modo === "pedidos")
  ? ["planificar", "comprar", "vender", "cerrar", "entregar"]
  : ["planificar", "vender", "entregar"];

const clavePaso = (id) => `wf_venta_paso_${id}`;
export function pasoGuardado(ventaId) { try { return localStorage.getItem(clavePaso(ventaId)) || null; } catch { return null; } }
export function guardarPaso(ventaId, paso) { try { if (paso) localStorage.setItem(clavePaso(ventaId), paso); else localStorage.removeItem(clavePaso(ventaId)); } catch { /* sin almacenamiento */ } }

// Todo lo que pide cada etapa, para la pantalla de la venta y para la lista.
// paso: lo guardado en el equipo ("vender" = empezamos a vender, "cerrar" = ya terminamos de vender).
export function estadoEtapas({ venta, datos, diezmo, caja, paso = null }) {
  const modo = venta?.modo === "mesa" || venta?.modo === "pedidos" ? venta.modo : "hermanos";
  const entregas = datos?.entregas || [], gastos = datos?.gastos || [];
  const rp = modo === "pedidos" ? resumenPedidos(venta, datos?.pedidos, datos?.hermanos, entregas) : null;
  const inv = resumenInversion(venta, entregas, gastos, rp?.cobrado || 0);
  const d = diezmo && caja?.tipo !== "general" ? diezmoDeVenta(venta, entregas, inv, diezmo) : null;
  const abierta = venta?.estado === "abierta";
  const alTesorero = modo === "mesa" && abierta ? 0 : porEntregarAlTesorero(venta, entregas, gastos);
  const porRecoger = rp ? rp.personas.filter((h) => h.tiene > 0) : [];
  const vendioAlgo = modo === "pedidos" ? rp.pedidos.length > 0
    : modo === "mesa" ? totalMesa(venta).total > 0
    : vivas(entregas).some((e) => e.venta_id === venta?.id && e.tipo === "hermano");
  const devolver = inv.enManos > 0 && inv.origenes.some((o) => o.puedeVolver > 0);
  const reembolsos = inv.enManos === 0 ? inv.seDebe : [];
  const pendientesCerrar = porRecoger.length + (devolver ? 1 : 0) + reembolsos.length;
  const diezmoFalta = d?.falta > 0 ? d.falta : 0;
  let actual;
  if (abierta) {
    if (modo === "hermanos") actual = "vender";
    else if (modo === "pedidos" && paso === "cerrar") actual = "cerrar";
    else actual = vendioAlgo || paso === "vender" || paso === "cerrar" ? "vender" : "comprar";
  } else if (modo !== "hermanos" && pendientesCerrar > 0) actual = "cerrar";
  else if (diezmoFalta > 0 || alTesorero > 0 || pendientesCerrar > 0) actual = "entregar";
  else actual = "terminada";
  return { modo, etapas: etapasDe(modo), actual, abierta, rp, inv, diezmo: d, diezmoFalta, alTesorero, porRecoger, devolver, reembolsos, pendientesCerrar, vendioAlgo };
}

// ---------- Dinero por entregar (Eldin, 2026-12-23) ----------
// Todo el dinero de ventas que todavía no llega a tesorería y quién lo tiene, para la portada y "Entregar dinero".
// Quién lo tiene: el último que lo recibió (de un hermano o al cerrar la mesa); si no se sabe, la encargada o el líder.
// entregado = ya se le dio al tesorero (falta solo el diezmo): entonces lo tiene él, no quien vendió.
export function quienTiene(venta, entregas, { entregado = false } = {}) {
  const mias = vivas(entregas).filter((e) => e.venta_id === venta?.id).sort((a, b) => (b.numero || 0) - (a.numero || 0));
  const ultima = (entregado && mias.find((e) => e.tipo === "tesorero" && (e.forma !== "banco" || e.para_usuario_id)))
    || mias.find((e) => e.tipo === "hermano" || e.tipo === "mesa");
  return ultima?.para_nombre || "";
}
export function dineroPendiente({ datos, cajas = [], diezmo = null, miembros = [], liderDe = () => null }) {
  const nombre = (id) => (miembros || []).find((m) => m.id === id)?.nombre || "";
  return (datos?.ventas || []).map((venta) => {
    const caja = cajas.find((c) => c.id === venta.caja_id);
    const est = estadoEtapas({ venta, datos, diezmo, caja });
    return {
      venta, caja, enManos: est.alTesorero, tope: topePorEntregar(venta, datos?.entregas), diezmoFalta: est.diezmoFalta, abierta: est.abierta,
      quien: quienTiene(venta, datos?.entregas, { entregado: !(est.alTesorero > 0) }) || nombre(venta.encargado_id) || nombre(liderDe(caja)) || "",
      sinRecoger: est.porRecoger.map((h) => ({ id: h.id, nombre: h.nombre, monto: h.tiene })), // cobraron y no lo han pasado
    };
  }).filter((x) => x.enManos > 0 || x.sinRecoger.length || (!x.abierta && x.diezmoFalta > 0))
    .sort((a, b) => Number(a.abierta) - Number(b.abierta) || (a.venta.nombre || "").localeCompare(b.venta.nombre || "", "es", { sensitivity: "base" }));
}

// A quién se le suele entregar el dinero de una caja: el tesorero de la caja, el de la iglesia y el líder del grupo.
export function quienesReciben({ caja = null, tesorero = null, liderId = null, miembros = [] }) {
  const nombre = (id) => (miembros || []).find((m) => m.id === id)?.nombre;
  const lista = [
    caja?.tesorero_id && nombre(caja.tesorero_id) && { id: caja.tesorero_id, nombre: nombre(caja.tesorero_id), papel: caja.tipo === "general" ? "tesorero de la iglesia" : "tesorero del grupo" },
    tesorero?.id && (nombre(tesorero.id) || tesorero.nombre) && { id: tesorero.id, nombre: nombre(tesorero.id) || tesorero.nombre, papel: "tesorero de la iglesia" },
    liderId && nombre(liderId) && { id: liderId, nombre: nombre(liderId), papel: "líder del grupo" },
  ].filter(Boolean);
  return lista.filter((p, i) => lista.findIndex((x) => x.id === p.id) === i);
}

// De un nombre escrito a la persona de la app (para avisarle), solo si no hay dos con el mismo nombre.
export function personaPorNombre(miembros, nombre) {
  const n = (nombre || "").trim().toLocaleLowerCase("es");
  const hay = n ? (miembros || []).filter((m) => (m.nombre || "").trim().toLocaleLowerCase("es") === n) : [];
  return hay.length === 1 ? hay[0] : null;
}

// La ofrenda contada hace poco de la que nadie dijo quién se la llevó. Solo los últimos 8 días: los conteos de antes
// de este cambio no lo preguntaban y no deben salir como pendientes.
export function conteosSinEntregar(conteos, hoy) {
  const limite = new Date(`${hoy}T12:00:00`); limite.setDate(limite.getDate() - 8);
  const desde = `${limite.getFullYear()}-${String(limite.getMonth() + 1).padStart(2, "0")}-${String(limite.getDate()).padStart(2, "0")}`;
  return (conteos || []).filter((c) => c.estado === "cerrado" && "lleva_en" in c && !c.lleva_en && c.fecha >= desde);
}

// Avisos de la campanita que se resuelven en la pestaña Finanzas (los escriben la base y notificar-asignacion).
const AVISOS_FINANZAS = ["Confirma el dinero que recibiste", "Entrega confirmada", "Dinero no recibido", "Eres tesorero de", "Te toca cobrar en", "Te agregaron a la venta", "Ya puedes crear ventas"];
export const esAvisoDeFinanzas = (titulo) => AVISOS_FINANZAS.some((t) => (titulo || "").startsWith(t));
