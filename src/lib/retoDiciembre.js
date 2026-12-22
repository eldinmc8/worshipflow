// Reto de diciembre (pedido de Eldin, 2026-12-16; migración 20261216000500_reto_diciembre.sql).
//
// Iglesias en plan Gratis que se quedaron atrás (sin beneficio, o de la lista de espera con el plazo vencido) ganan
// 3 meses del plan Iglesia a $9.99 (sin mes gratis) si con un culto de aquí al 31 de diciembre (el día que sea)
// cumplen los 5 pasos de abajo. La base decide todo con reto_diciembre() (y al cumplirlos les pone el beneficio
// 'reto_diciembre', que se activa como los de lanzamiento: barra naranja → /web/pagar). Aquí solo se arma lo que se ve.
// Mientras el reto está abierto, el Modo Músico se abre aunque estén en Gratis (planes.js, permite()).

import { supabase } from "./supabaseClient.js";

export const META_MUSICOS = 5;
export const META_CANTOS = 3;

// Lo que devuelve reto_diciembre() o null si falla (sin red, migración sin correr): sin reto, nada cambia.
export async function cargarReto() {
  try {
    const { data, error } = await supabase.rpc("reto_diciembre");
    return error ? null : data;
  } catch { return null; }
}

// ¿Se muestra el reto? Mientras esté abierto y no lo hayan activado todavía (ganado sin activar: también, para
// que vean que ya lo lograron).
export const retoVisible = (r) => !!r?.elegible && !r.activado && (r.abierto || r.ganado);

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Los 5 pasos, en orden, con lo que llevan.
export function pasosReto(r) {
  const p = r?.pasos || {};
  const musicos = Math.min(p.musicos ?? 0, META_MUSICOS);
  const cambios = p.vivo_cambios ?? 0;
  const minutos = p.vivo_minutos ?? 0;
  const metaCambios = p.meta_cambios ?? 25;
  const metaMinutos = p.meta_minutos ?? 30;
  return [
    { clave: "canciones", label: "Agrega tus propias canciones", hecho: (p.canciones ?? 0) > 0,
      detalle: (p.canciones ?? 0) > 0 ? plural(p.canciones, "canción propia", "canciones propias") : "Las que cantan en tu iglesia, con su letra." },
    { clave: "musicos", label: `${META_MUSICOS} personas usan el Modo Músico`, hecho: (p.musicos ?? 0) >= META_MUSICOS,
      detalle: `${musicos} de ${META_MUSICOS}. Invita a tu equipo y que cada uno abra una canción en su celular.`, avance: musicos / META_MUSICOS },
    { clave: "grupos", label: "Arma tus grupos", hecho: (p.grupos ?? 0) > 0,
      detalle: (p.grupos ?? 0) > 0 ? plural(p.grupos, "grupo", "grupos") : "Alabanza, Jóvenes, Multimedia…" },
    { clave: "culto", label: "Prepara un culto", hecho: !!p.culto,
      detalle: p.culto ? "Listo, con sus canciones en el setlist." : `Un evento de aquí al 31 de diciembre, el día que tengan culto, con todas las canciones que van a cantar (al menos ${META_CANTOS}). Llevas ${p.cantos_domingo ?? 0}.` },
    { clave: "vivo", label: "Úsalo en vivo en ese culto", hecho: !!p.vivo,
      detalle: p.vivo ? "¡Lo usaron en el culto!" : `El día del culto, transmítelo desde la computadora o desde tu teléfono y pasa las diapositivas durante el servicio: al menos ${metaMinutos} minutos y ${metaCambios} cambios. Llevas ${minutos} min y ${cambios} cambios.` },
  ];
}

export function avanceReto(r) {
  const pasos = pasosReto(r);
  const hechos = pasos.filter((x) => x.hecho).length;
  return { hechos, total: pasos.length, fraccion: hechos / pasos.length };
}

// Modo Músico: cada persona se anota una vez (la base ignora repetidos); en este equipo se recuerda para no llamar
// cada vez que se abre una canción.
export async function registrarModoMusico() {
  let usuarioId = null;
  try { usuarioId = (await supabase.auth.getSession()).data?.session?.user?.id || null; } catch { /* sin sesión */ }
  if (!usuarioId) return;
  const llave = `wf_modo_musico_${usuarioId}`;
  try { if (localStorage.getItem(llave)) return; } catch { /* sin storage */ }
  try {
    const { error } = await supabase.rpc("registrar_modo_musico");
    if (!error) { try { localStorage.setItem(llave, "1"); } catch { /* sin storage */ } }
  } catch { /* sin red: se intenta la próxima vez */ }
}

// Enlace de los correos: https://app.worshipflowapp.com/?reto abre el paso a paso. Se guarda 2 h en el equipo
// porque al iniciar sesión con Google se regresa sin el ?reto.
const LLAVE = "wf_ir_a_reto";
const VIGENCIA_MS = 2 * 60 * 60 * 1000;
export function leerRetoDeUrl(search = typeof window !== "undefined" ? window.location.search : "") {
  try { return new URLSearchParams(search).has("reto"); } catch { return false; }
}
export function guardarPedidoReto(ahora = Date.now()) {
  try { localStorage.setItem(LLAVE, String(ahora)); } catch { /* sin storage */ }
}
export function hayPedidoReto(ahora = Date.now()) {
  if (leerRetoDeUrl()) return true;
  try {
    const t = Number(localStorage.getItem(LLAVE));
    return !!t && ahora - t >= 0 && ahora - t < VIGENCIA_MS;
  } catch { return false; }
}
export function olvidarPedidoReto() {
  try { localStorage.removeItem(LLAVE); } catch { /* sin storage */ }
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("reto")) {
      url.searchParams.delete("reto");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
  } catch { /* sin window */ }
}
