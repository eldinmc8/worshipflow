// Pestañas de versiones de la Biblia en la consola (pedido de una iglesia que venía de Holyrics,
// 2026-12-03). Funcionan como las del navegador: al elegir una versión en el menú se abre su pestaña
// y las que ya estaban se quedan; cada una se cierra con su X. Cada computadora recuerda las suyas
// (localStorage), sin base de datos. "Dos versiones a la vez" proyecta una segunda versión debajo.
const CLAVE_PESTANAS = "wf_biblia_pestanas";
const CLAVE_SEGUNDA = "wf_biblia_segunda";
export const MAX_PESTANAS = 8;

const leer = (clave) => { try { return localStorage.getItem(clave); } catch { return null; } };
const guardar = (clave, valor) => {
  try { if (valor == null) localStorage.removeItem(clave); else localStorage.setItem(clave, valor); } catch { /* modo privado: solo esta vez */ }
};

// Las pestañas guardadas (solo versiones que existen), con la versión actual siempre incluida.
export function leerPestanas(actual, existe = () => true) {
  let lista = [];
  try { lista = JSON.parse(leer(CLAVE_PESTANAS) || "[]"); } catch { lista = []; }
  if (!Array.isArray(lista)) lista = [];
  lista = lista.filter((c, i) => typeof c === "string" && existe(c) && lista.indexOf(c) === i);
  return abrirPestana(lista, actual);
}
export const guardarPestanas = (lista) => guardar(CLAVE_PESTANAS, JSON.stringify(lista));

// Abre (o deja) la pestaña de esa versión. Si ya hay muchas, se cierra la más vieja.
export function abrirPestana(lista, code) {
  if (!code) return lista;
  if (lista.includes(code)) return lista;
  const nueva = [...lista, code];
  return nueva.length > MAX_PESTANAS ? nueva.slice(nueva.length - MAX_PESTANAS) : nueva;
}

// Cierra una pestaña. Siempre queda al menos una. Si se cierra la que se está viendo, pasa a la de al
// lado (la de la derecha, o la de la izquierda si era la última).
export function cerrarPestana(lista, code, activa) {
  if (lista.length <= 1 || !lista.includes(code)) return { lista, activa };
  const i = lista.indexOf(code);
  const nueva = lista.filter((c) => c !== code);
  return { lista: nueva, activa: code === activa ? nueva[Math.min(i, nueva.length - 1)] : activa };
}

export function leerSegunda(existe = () => true) {
  const v = leer(CLAVE_SEGUNDA);
  return v && existe(v) ? v : null;
}
export const guardarSegunda = (code) => guardar(CLAVE_SEGUNDA, code || null);

// La segunda versión que se propone al encender "Dos versiones a la vez": otra pestaña abierta, si hay.
export const segundaSugerida = (lista, activa) => lista.find((c) => c !== activa) || null;

// Texto de uno o varios versículos seguidos de un capítulo ya cargado ([{verse, text}]).
export function textoDeVersiculos(verses, desde, hasta = desde, limpiar = (t) => t) {
  const fin = hasta ?? desde;
  const partes = (verses || []).filter((v) => v.verse >= desde && v.verse <= fin).map((v) => limpiar(v.text || "").trim()).filter(Boolean);
  return partes.length ? partes.join(" ") : null;
}

// ¿Lo que está al aire es otra versión (o combinación) distinta de la que se ve en la consola?
export function alAireEnOtraVersion(liveVerse, version, segunda) {
  if (!liveVerse || !liveVerse.bookId || !liveVerse.chapter) return false;
  return liveVerse.version !== version || (liveVerse.version2 || null) !== (segunda && segunda !== version ? segunda : null);
}
