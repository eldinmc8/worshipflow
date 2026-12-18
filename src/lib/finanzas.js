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

// Primer y último día (YYYY-MM-DD) de un mes (mes 0-11).
export function rangoMes(anio, mes) {
  const pad = (n) => String(n).padStart(2, "0");
  const ultimo = new Date(anio, mes + 1, 0).getDate();
  return { desde: `${anio}-${pad(mes + 1)}-01`, hasta: `${anio}-${pad(mes + 1)}-${pad(ultimo)}` };
}
export const nombreMes = (anio, mes) => `${MONTH_NAMES_FULL[mes]} ${anio}`;

// Resumen de un período: lo que entró y salió, por categoría y por caja, con saldo anterior y final.
// cajaIds: limitar a esas cajas (null = todas).
export function resumenPeriodo(movimientos, { desde, hasta, cajaIds = null } = {}) {
  const enCaja = (m) => !cajaIds || cajaIds.includes(m.caja_id);
  const lista = (movimientos || []).filter((m) => vivo(m) && enCaja(m));
  const antes = lista.filter((m) => desde && m.fecha < desde);
  const dentro = lista.filter((m) => (!desde || m.fecha >= desde) && (!hasta || m.fecha <= hasta));
  const sumar = (arr) => redondear(arr.reduce((s, m) => s + firmado(m), 0));
  const porCategoria = (tipo) => {
    const r = {};
    dentro.filter((m) => m.tipo === tipo).forEach((m) => { const k = m.categoria || "Otro"; r[k] = redondear((r[k] || 0) + Number(m.monto)); });
    return Object.entries(r).map(([categoria, total]) => ({ categoria, total })).sort((a, b) => b.total - a.total || a.categoria.localeCompare(b.categoria, "es"));
  };
  const porCaja = {};
  lista.filter((m) => !hasta || m.fecha <= hasta).forEach((m) => { porCaja[m.caja_id] = redondear((porCaja[m.caja_id] || 0) + firmado(m)); });
  const entro = redondear(dentro.filter((m) => m.tipo === "ingreso").reduce((s, m) => s + Number(m.monto), 0));
  const salio = redondear(dentro.filter((m) => m.tipo === "gasto").reduce((s, m) => s + Number(m.monto), 0));
  const saldoAnterior = sumar(antes);
  return {
    entro, salio, saldoAnterior, saldoFinal: redondear(saldoAnterior + entro - salio),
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

// Las categorías propias que ya se usaron, para ofrecerlas de un toque (sin repetir las de fábrica).
export function categoriasUsadas(movimientos, tipo) {
  const base = new Set([...CATEGORIAS_INGRESO, ...CATEGORIAS_INGRESO_AYUDA, ...CATEGORIAS_GASTO]);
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

export async function subirRecibo(iglesiaId, archivo) {
  const ext = (archivo.name?.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
  const path = `${iglesiaId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("finanzas-recibos").upload(path, archivo, { contentType: archivo.type || undefined });
  err(error);
  return path;
}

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

export function resumenVenta(venta, hermanos, entregas) {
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
  const diezmo = mias.filter((e) => e.tipo === "diezmo").reduce((s, e) => s + Number(e.monto), 0); // ya pasado a la Caja general
  return { hermanos: filas, juntado, meta, alTesorero, enManos: Math.max(0, Math.round((juntado - alTesorero - diezmo) * 100) / 100), cantidad: filas.reduce((s, f) => s + (Number(f.cantidad) || 0), 0) };
}

// Lo que la encargada todavía tiene en la mano para entregar al tesorero: lo que entró de la venta
// (hermanos y cierre de la mesa) menos lo ya entregado y lo que se pagó con ese dinero (gastos de la
// venta, ingredientes de la mesa, devolverle al hermano lo que puso).
export function porEntregarAlTesorero(venta, entregas, gastos) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const mias = vivas(entregas).filter((e) => e.venta_id === venta?.id);
  const suma = (arr) => arr.reduce((s, x) => s + Number(x.monto || 0), 0);
  const entro = suma(mias.filter((e) => e.tipo === "hermano" || e.tipo === "mesa"));
  const pagado = suma((gastos || []).filter((g) => g.venta_id === venta?.id && !g.anulado_en && g.de_la_venta))
    + suma(mias.filter((e) => e.tipo === "reembolso" || e.tipo === "diezmo")) + (Number(venta?.cierre?.gasto) || 0);
  return Math.max(0, r2(entro - pagado - suma(mias.filter((e) => e.tipo === "tesorero"))));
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

export async function cerrarVenta(ventaId, cerrada = true) {
  err((await supabase.from("finanzas_ventas").update({ estado: cerrada ? "cerrada" : "abierta" }).eq("id", ventaId)).error);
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

export async function recibirDeHermano({ ventaId, hermanoId, monto, firma, firma2, nota = "" }) {
  const { data, error } = await supabase.rpc("finanzas_recibir_de_hermano", { p_venta: ventaId, p_hermano: hermanoId, p_monto: leerMonto(monto), p_firma: firma, p_nota: nota, p_firma2: firma2 });
  err(error);
  return unaFila(data);
}

export async function entregarTesorero({ cajaId = null, ventaId = null, monto, recibe, firma, firma2, nota = "" }) {
  const { data, error } = await supabase.rpc("finanzas_entregar_tesorero", { p_caja: cajaId, p_venta: ventaId, p_monto: leerMonto(monto), p_recibe: recibe, p_firma: firma, p_nota: nota, p_firma2: firma2 });
  err(error);
  return unaFila(data);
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

export async function cerrarMesa({ ventaId, contado, recibe, firma, firma2, gasto = 0, nota = "" }) {
  const { data, error } = await supabase.rpc("finanzas_cerrar_mesa", { p_venta: ventaId, p_contado: leerMonto(contado), p_recibe: recibe, p_firma: firma, p_gasto: leerMonto(gasto) || 0, p_nota: nota, p_firma2: firma2 });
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

export async function ponerDiezmo(modo, pct) {
  err((await supabase.rpc("finanzas_poner_diezmo", { p_modo: modo, p_pct: Number(pct) })).error);
}

// Cuánto diezmo le toca a una venta y cuánto falta pasar. inv = resumenInversion(...) de esa venta.
export function diezmoDeVenta(venta, entregas, inv, config) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const modo = config?.modo || "no";
  const pct = Number(config?.pct) || 10;
  const pagos = vivas(entregas).filter((e) => e.venta_id === venta?.id && e.tipo === "diezmo");
  const pagado = r2(pagos.reduce((s, e) => s + Number(e.monto || 0), 0));
  if (modo === "no") return { aplica: pagado > 0, modo, pct, base: 0, toca: 0, pagado, falta: 0, pagos };
  const base = r2(Math.max(0, modo === "vendido" ? inv.entro : inv.ganancia));
  const toca = r2(base * pct / 100);
  return { aplica: true, modo, pct, base, toca, pagado, falta: r2(Math.max(0, toca - pagado)), pagos };
}

export async function pagarDiezmo({ ventaId, monto, recibe, firma, firma2, nota = "" }) {
  const { data, error } = await supabase.rpc("finanzas_pagar_diezmo", { p_venta: ventaId, p_monto: leerMonto(monto), p_recibe: recibe, p_firma: firma, p_firma2: firma2, p_nota: nota });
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
  reem.forEach((e) => { origen(null, e.para_nombre).reembolsado += Number(e.monto); });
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

export async function reembolsarInversion({ ventaId, monto, para, firma, firma2, nota = "" }) {
  const { data, error } = await supabase.rpc("finanzas_inversion_reembolsar", { p_venta: ventaId, p_monto: leerMonto(monto), p_para: para, p_firma: firma, p_firma2: firma2, p_nota: nota });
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

async function subirFacturaVenta(iglesiaId, ventaId, archivo) {
  if (!archivo) return null;
  const ext = (archivo.name?.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
  const path = `${iglesiaId}/ventas/${ventaId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("finanzas-recibos").upload(path, archivo, { contentType: archivo.type || undefined });
  err(error);
  return path;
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
  const reciboPath = await subirFacturaVenta(iglesiaId, ventaId, archivo);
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

// "Cada hermano vende" no compra nada antes ni tiene cuentas que cuadrar: solo Planificar, Vender y Entregar.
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
  const alTesorero = modo === "hermanos" ? resumenVenta(venta, datos?.hermanos, entregas).enManos
    : modo === "mesa" && abierta ? 0 : porEntregarAlTesorero(venta, entregas, gastos);
  const porRecoger = rp ? rp.personas.filter((h) => h.tiene > 0) : [];
  const vendioAlgo = modo === "pedidos" ? rp.pedidos.length > 0
    : modo === "mesa" ? totalMesa(venta).total > 0
    : vivas(entregas).some((e) => e.venta_id === venta?.id && e.tipo === "hermano");
  const devolver = inv.enManos > 0 && inv.origenes.some((o) => (o.cajaId ? o.puso - o.devuelto : o.puedeVolver) > 0);
  const reembolsos = inv.enManos === 0 ? inv.seDebe : [];
  const pendientesCerrar = porRecoger.length + (devolver ? 1 : 0) + reembolsos.length;
  const diezmoFalta = d?.falta > 0 ? d.falta : 0;
  let actual;
  if (abierta) {
    if (modo === "hermanos") actual = "vender";
    else if (modo === "pedidos" && paso === "cerrar") actual = "cerrar";
    else actual = vendioAlgo || paso === "vender" || paso === "cerrar" ? "vender" : "comprar";
  } else if (modo !== "hermanos" && pendientesCerrar > 0) actual = "cerrar";
  else if (diezmoFalta > 0 || alTesorero > 0) actual = "entregar";
  else actual = "terminada";
  return { modo, etapas: etapasDe(modo), actual, abierta, rp, inv, diezmo: d, diezmoFalta, alTesorero, porRecoger, devolver, reembolsos, pendientesCerrar, vendioAlgo };
}
