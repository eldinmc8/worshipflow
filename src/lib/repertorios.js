import { supabase } from "./supabaseClient.js";

// Repertorios (2026-11-26, migración 20261128000000_repertorios.sql): listas fijas de canciones con
// nombre propio ("Lista 1 Alabanza"…), sin evento ni fecha. Los músicos los abren para ensayar cuando
// quieran y, al armar un culto, "Agregar repertorio" mete todas sus canciones de un solo.
// Fila: { id, nombre, descripcion, canciones: [idCanción, …] } (el orden del arreglo es el del repertorio).
// Tono propio (2026-11-27): una canción con tono para ESTE repertorio va como { id, tono } en vez del id
// solo (sin cambio de base: la columna ya es un arreglo JSON). La canción de la biblioteca no cambia.
// Orden propio (2026-12-06): igual que "Orden para este culto" de un evento (lib/ordenEvento.js), una
// canción puede llevar { id, orden: [...] } con sus partes acomodadas (repetir, quitar, solo el coro,
// partes de otra canción "otra~<id>~<parte>", "Sube de tono" "tono~n"). Tampoco cambia la base.

const comparar = (a, b) => (a || "").localeCompare(b || "", "es", { sensitivity: "base", numeric: true });

// En orden alfabético ("Lista 2" antes que "Lista 10").
export function ordenarRepertorios(lista) {
  return (lista || []).slice().sort((a, b) => comparar(a.nombre, b.nombre));
}

const idDeEntrada = (x) => (typeof x === "string" ? x : x && typeof x === "object" && typeof x.id === "string" ? x.id : "");

const ordenValido = (o) => (Array.isArray(o) ? o.filter((k) => typeof k === "string" && k).slice(0, 200) : []);

// Deja solo entradas válidas: "id" o { id, tono?, orden? } (sin extras queda el id solo).
export function entradasDe(rep) {
  const lista = Array.isArray(rep?.canciones) ? rep.canciones : Array.isArray(rep) ? rep : [];
  return lista.filter((x) => idDeEntrada(x)).map((x) => {
    if (typeof x === "string") return x;
    const e = { id: x.id };
    if (x.tono) e.tono = String(x.tono);
    const orden = ordenValido(x.orden);
    if (orden.length) e.orden = orden;
    return e.tono || e.orden ? e : x.id;
  });
}

export function idsDe(rep) {
  return entradasDe(rep).map(idDeEntrada);
}

// { idCanción: { tono?, orden? } } con lo propio de cada canción en el repertorio.
export function extrasDe(rep) {
  const res = {};
  entradasDe(rep).forEach((x) => { if (typeof x === "object") { const { id, ...resto } = x; res[id] = resto; } });
  return res;
}

// { idCanción: tono } con los tonos propios del repertorio.
export function tonosDe(rep) {
  const res = {};
  entradasDe(rep).forEach((x) => { if (typeof x === "object" && x.tono) res[x.id] = x.tono; });
  return res;
}

export function tonoEnRepertorio(rep, songId) {
  return tonosDe(rep)[songId] || null;
}

// El orden propio de una canción en el repertorio, o null si se canta como en el cancionero.
export function ordenEnRepertorio(rep, songId) {
  return extrasDe(rep)[songId]?.orden || null;
}

// Lo que la canción lleva en el repertorio con la forma de un ítem del setlist ({ keyOverride, ordenEvento }):
// así la vista del músico, "Orden para…" y "Agregar repertorio" al culto usan lo mismo que un evento.
export function itemDeRepertorio(rep, songId) {
  const e = extrasDe(rep)[songId] || {};
  const item = {};
  if (e.tono) item.keyOverride = e.tono;
  if (e.orden) item.ordenEvento = e.orden;
  return item;
}

// Arma el arreglo que se guarda: los ids en su orden, con lo propio donde lo tengan. `extras` puede ser
// { id: { tono, orden } } o, como antes, { id: "tono" }.
export function armarCanciones(ids, extras = {}) {
  return (ids || []).map((id) => {
    const x = typeof extras[id] === "string" ? { tono: extras[id] } : extras[id] || {};
    const e = { id };
    if (x.tono) e.tono = x.tono;
    const orden = ordenValido(x.orden);
    if (orden.length) e.orden = orden;
    return e.tono || e.orden ? e : id;
  });
}

// Pone (o quita, si es el tono de la canción o vacío) el tono propio de una canción del repertorio.
export function ponerTono(rep, songId, tono, tonoOriginal) {
  const extras = extrasDe(rep);
  const e = { ...(extras[songId] || {}) };
  if (!tono || tono === tonoOriginal) delete e.tono;
  else e.tono = tono;
  extras[songId] = e;
  return armarCanciones(idsDe(rep), extras);
}

// Pone (o quita, con null) el orden propio de una canción del repertorio.
export function ponerOrden(rep, songId, orden) {
  const extras = extrasDe(rep);
  const e = { ...(extras[songId] || {}) };
  if (ordenValido(orden).length) e.orden = ordenValido(orden);
  else delete e.orden;
  extras[songId] = e;
  return armarCanciones(idsDe(rep), extras);
}

// Las canciones del repertorio que siguen en la biblioteca, en su orden.
export function cancionesDeRepertorio(rep, library) {
  const porId = new Map((library || []).map((s) => [s.id, s]));
  return idsDe(rep).map((id) => porId.get(id)).filter(Boolean);
}

// Agrega al final las que no estaban (sin repetir).
export function agregarCanciones(ids, nuevas) {
  const ya = new Set(ids);
  const res = ids.slice();
  (nuevas || []).forEach((id) => { if (id && !ya.has(id)) { ya.add(id); res.push(id); } });
  return res;
}

export function quitarCancion(ids, id) {
  return ids.filter((x) => x !== id);
}

// Sube (-1) o baja (+1) una canción un lugar.
export function moverCancion(ids, id, dir) {
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const res = ids.slice();
  [res[i], res[j]] = [res[j], res[i]];
  return res;
}

export function limpiarNombre(nombre) {
  return (nombre || "").replace(/\s+/g, " ").trim().slice(0, 80);
}

// Enlace para compartir (solo lo abre quien ya es de la iglesia: la base no deja verlo a nadie más).
export function enlaceRepertorio(id, origen = (typeof window !== "undefined" ? window.location.origin : "https://app.worshipflowapp.com")) {
  return `${origen}/?repertorio=${encodeURIComponent(id)}`;
}

export function textoWhatsApp(rep, enlace) {
  return `Repertorio "${rep.nombre}" para ensayar en WorshipFlow: ${enlace}`;
}

// Lee ?repertorio=<id> de la dirección (o null).
export function repertorioDeLaUrl(search = (typeof window !== "undefined" ? window.location.search : "")) {
  try {
    const id = new URLSearchParams(search).get("repertorio");
    return id && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
  } catch {
    return null;
  }
}

// ---- Base de datos ----

// Si la tabla todavía no existe o falla, devuelve [] (nunca tumba la carga de Canciones).
export async function listarRepertorios() {
  try {
    const { data, error } = await supabase.from("repertorios").select("id, nombre, descripcion, canciones, updated_at");
    if (error) return [];
    return ordenarRepertorios((data || []).map((r) => ({ ...r, canciones: entradasDe(r) })));
  } catch {
    return [];
  }
}

export async function crearRepertorio({ nombre, descripcion = "", canciones = [] }) {
  const limpio = limpiarNombre(nombre);
  if (!limpio) throw new Error("Escribe un nombre para el repertorio.");
  const { data, error } = await supabase.from("repertorios")
    .insert({ nombre: limpio, descripcion: (descripcion || "").trim().slice(0, 300), canciones })
    .select("id, nombre, descripcion, canciones, updated_at").single();
  if (error) throw error;
  return { ...data, canciones: entradasDe(data) };
}

export async function guardarRepertorio(id, cambios) {
  const fila = { updated_at: new Date().toISOString() };
  if (cambios.nombre != null) {
    fila.nombre = limpiarNombre(cambios.nombre);
    if (!fila.nombre) throw new Error("Escribe un nombre para el repertorio.");
  }
  if (cambios.descripcion != null) fila.descripcion = cambios.descripcion.trim().slice(0, 300);
  if (cambios.canciones != null) fila.canciones = entradasDe(cambios.canciones);
  const { data, error } = await supabase.from("repertorios").update(fila).eq("id", id)
    .select("id, nombre, descripcion, canciones, updated_at").single();
  if (error) throw error;
  return { ...data, canciones: entradasDe(data) };
}

export async function borrarRepertorio(id) {
  const { error } = await supabase.from("repertorios").delete().eq("id", id);
  if (error) throw error;
}

// Pone en la lista lo que acaba de guardarse (nuevo, cambiado o { id, borrado: true }), sin recargar.
export function aplicarCambio(lista, r) {
  if (!r?.id) return lista;
  const sin = (lista || []).filter((x) => x.id !== r.id);
  return r.borrado ? sin : ordenarRepertorios([...sin, r]);
}
