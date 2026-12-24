// Asistente "¿Qué hago por ti?": encuentra a la persona, la canción y el tono aunque se digan a medias o mal escritos.
import { buscarCanciones, normalizar, palabrasDe, puntuar, sonido } from "./busqueda.js";
import { NOTES, normalizeRoot } from "./musicTheory.js";
import { relativa } from "./cambioTono.js";
import { esBloquePredicacion } from "./predicacion.js";
import { clavePuesto } from "./ayudantePuestos.js";

const TRATOS = /^(el|la|al|hermano|hermana|hermanito|hermanita|hno|hna|pastor|pastora|don|dona|sr|sra|diacono|diaconisa|joven) /;
const sinTratos = (dicho) => { let t = normalizar(dicho); while (TRATOS.test(`${t} `) && t.includes(" ")) t = t.replace(TRATOS, ""); return t; };
const SOY_YO = new Set(["yo", "mi", "me", "a mi", "yo mismo", "yo misma"]);
export const hablaDeSi = (dicho) => SOY_YO.has(normalizar(dicho));

const primeros = (lista, texto, dicho, n) => lista
  .map((x, i) => ({ x, i, p: puntuar(dicho, texto(x)) }))
  .filter((r) => r.p !== null).sort((a, b) => b.p - a.p || a.i - b.i).slice(0, n).map((r) => r.x);

// { seguras: [...] } = se llaman así (una: es esa; varias: hay que preguntar). { parecidas: [...] } = "¿Te refieres a…?".
export function personasQueCalzan(dicho, personas) {
  const t = sinTratos(dicho), q = palabrasDe(t);
  if (!q.length) return { seguras: [], parecidas: [] };
  const exactas = personas.filter((p) => sinTratos(p.nombre) === t);
  if (exactas.length) return { seguras: exactas, parecidas: [] };
  const conTodas = (palabras) => personas.filter((p) => { const w = palabrasDe(p.nombre).map(palabras); return q.every((x) => w.includes(palabras(x))); });
  const seguras = conTodas((x) => x);
  if (seguras.length) return { seguras, parecidas: [] };
  const suenan = conTodas(sonido); // "Gonzales" y "González"
  if (suenan.length) return { seguras: suenan, parecidas: [] };
  // "Luisito" → Luis, "Martita" → Marta.
  const raiz = q[0].replace(/(ec)?it[oa]s?$/, "");
  const carino = raiz !== q[0] && raiz.length >= 3 ? personas.filter((p) => palabrasDe(p.nombre).some((w) => w.startsWith(raiz))) : [];
  return { seguras: [], parecidas: [...new Set([...carino, ...primeros(personas, (p) => p.nombre, t, 4)])].slice(0, 4) };
}

// Los puestos de un culto: el equipo de alabanza (roles) y los momentos (bloques). El Bloque de Alabanza no tiene gente
// propia: la suya es el equipo.
export function puestosDe(ev, ctx) {
  return [
    ...(ev.worshipRoles || []).map((r) => ({ tipo: "rol", id: r.id, nombre: r.name || "Equipo", gente: r.members || [] })),
    ...(ev.serviceOrder || []).filter((i) => i.type === "seccion" && !ctx.esAlabanza(i))
      .map((i) => ({ tipo: "bloque", id: i.id, nombre: (i.title || "Bloque").trim(), gente: i.encargados || [], predica: esBloquePredicacion(i) })),
  ];
}
export const esSuya = (m, persona) => !!persona && (m.usuarioId ? m.usuarioId === persona.id : normalizar(m.n) === normalizar(persona.nombre));
export const cargosDe = (ev, persona, ctx) => puestosDe(ev, ctx).filter((p) => p.gente.some((m) => esSuya(m, persona)));

// En qué sirve cada quien normalmente, contando los cultos que la app tiene: Map persona → [{ clave, nombre, veces }].
export function costumbres(ctx) {
  if (ctx.cacheCostumbres) return ctx.cacheCostumbres;
  const mapa = new Map();
  ctx.eventos.forEach((ev) => puestosDe(ev, ctx).forEach((p) => {
    const clave = clavePuesto(p.nombre);
    p.gente.forEach((m) => {
      if (!m.usuarioId || m.status === "rechazado") return;
      if (!mapa.has(m.usuarioId)) mapa.set(m.usuarioId, new Map());
      const suyo = mapa.get(m.usuarioId);
      if (!suyo.has(clave)) suyo.set(clave, { clave, nombre: p.nombre, veces: 0 });
      suyo.get(clave).veces++;
    });
  }));
  ctx.cacheCostumbres = new Map([...mapa].map(([id, m]) => [id, [...m.values()].sort((a, b) => b.veces - a.veces)]));
  return ctx.cacheCostumbres;
}
export const puestosDeSiempre = (id, ctx) => costumbres(ctx).get(id) || [];
export const quienesSuelen = (clave, ctx, n = 4) => ctx.personas
  .map((p) => ({ p, v: puestosDeSiempre(p.id, ctx).find((x) => x.clave === clave)?.veces || 0 }))
  .filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, n).map((x) => x.p);

// ---------------- Canciones ----------------
export function cancionesQueCalzan(dicho, canciones) {
  const t = normalizar(dicho);
  if (!t) return { seguras: [], parecidas: [] };
  const exactas = canciones.filter((s) => normalizar(s.title) === t);
  if (exactas.length) return { seguras: exactas, parecidas: [] };
  const porTitulo = primeros(canciones, (s) => `${s.title || ""} ${s.artist || ""}`, dicho, 6);
  if (porTitulo.length) return { seguras: porTitulo, parecidas: [] };
  return { seguras: [], parecidas: buscarCanciones(canciones, dicho).slice(0, 5) }; // por un pedazo de la letra
}

// ---------------- Tono ----------------
const SOLFEO = { do: "C", re: "D", mi: "E", fa: "F", sol: "G", la: "A", si: "B" };
// "Sol", "La menor", "Si bemol", "F#m", "Bb" → { raiz: "A#", menor: true | false | null (no lo dijo) }. null si no es un tono.
export function leerTono(dicho) {
  const t = String(dicho || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/♯/g, "#").replace(/♭/g, "b").trim();
  const m = /^(do|re|mi|fa|sol|la|si|[a-g])\s*(#|sostenid[oa]|b(?:emol)?)?\s*(m|men|menor|min|mayor|may|maj)?$/.exec(t);
  if (!m) return null;
  const base = SOLFEO[m[1]] || m[1].toUpperCase();
  const i = NOTES.indexOf(base) + (!m[2] ? 0 : m[2].startsWith("b") ? 11 : 1);
  return { raiz: normalizeRoot(NOTES[i % 12]), menor: !m[3] ? null : /^m(en|enor|in)?$/.test(m[3]) };
}
// El tono con la misma forma que usa la canción: a una que está en Am, "en Re" es Dm; y si está en C y piden "La menor", es C.
export function tonoPara(song, leido) {
  const menor = /m$/.test(song?.key || "");
  if (leido.menor === null || leido.menor === menor) return `${leido.raiz}${menor ? "m" : ""}`;
  return relativa(`${leido.raiz}${leido.menor ? "m" : ""}`);
}
