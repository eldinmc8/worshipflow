// Elementos del editor de diapositivas (Eldin, 2026-12-23: "buscar elementos, como Canva"): trazos modernos de un solo color,
// siluetas y adornos. Se guardan como capa de imagen con `color` (se cambia en el editor; ver DiapositivaDisenada). Son archivos de la app (public/elementos, licencia en LICENCIA.txt): en la
// diapositiva solo se guarda su dirección corta, así no pesan en el culto ni en la proyección, y salen en cualquier plan.
// NO borrar ni renombrar un archivo de public/elementos: las diapositivas guardadas lo buscan por su nombre.
import { ELEMENTOS_POR_GRUPO } from "./elementosLista.js";

export const sinTildes = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const urlElemento = (clave) => `/elementos/${clave}.svg`;

export const ELEMENTOS = Object.entries(ELEMENTOS_POR_GRUPO).flatMap(([grupo, lista]) =>
  lista.map(([clave, nombre, palabras]) => ({ clave, nombre, grupo, url: urlElemento(clave), busca: sinTildes(`${nombre} ${palabras} ${grupo}`).split(/[\s,]+/) })));

// "de", "la"… no buscan nada, y el plural cuenta igual que el singular ("flores" = "flor", "panes" = "pan").
const VACIAS = new Set(["de", "del", "la", "el", "los", "las", "un", "una", "y", "con", "para"]);
const raiz = (p) => (p.length > 5 && /[^aeiou]es$/.test(p) ? p.slice(0, -2) : p.length > 4 && p.endsWith("s") ? p.slice(0, -1) : p);
const palabrasDe = (q) => sinTildes(q).split(/[\s,]+/).filter((p) => p && !VACIAS.has(p)).map(raiz);
export const coincide = (busca, q) => palabrasDe(q).every((p) => busca.some((b) => b.startsWith(p)));

export function buscarElementos(q) {
  if (!palabrasDe(q).length) return ELEMENTOS;
  const p = sinTildes(q).trim();
  // Primero los que se llaman así; después los que solo tienen la palabra entre las suyas.
  return ELEMENTOS.filter((e) => coincide(e.busca, q)).sort((a, b) => Number(sinTildes(b.nombre).startsWith(p)) - Number(sinTildes(a.nombre).startsWith(p)));
}
