// "Duplicar evento" (Eldin, 2026-12-03): el título de la copia es el mismo con " (1)" al final;
// si ya existe, " (2)", y así. Duplicar una copia ("Culto (1)") da "Culto (2)", no "Culto (1) (1)".
export function tituloDuplicado(titulo, titulosExistentes = []) {
  const base = String(titulo || "").replace(/\s*\(\d+\)\s*$/, "").trim() || "Evento";
  const usados = new Set(titulosExistentes.map((t) => String(t || "").trim()));
  let n = 1;
  while (usados.has(`${base} (${n})`)) n++;
  return `${base} (${n})`;
}

// Al duplicar, cada ítem del culto recibe un id nuevo (ver cloneServiceOrder). Esto dice a qué id nuevo
// corresponde cada id original, usando que la copia conserva el mismo orden: { [idOriginal]: idNuevo }.
export function mapaIdsCopia(ordenOriginal = [], ordenCopia = []) {
  const mapa = {};
  ordenOriginal.forEach((it, i) => { if (ordenCopia[i]) mapa[it.id] = ordenCopia[i].id; });
  return mapa;
}

// Las diapositivas de un bosquejo llevan la marca del bloque de Predicación de donde salen (bosquejoDe).
// En la copia deben apuntar al bloque NUEVO; si no, el predicador ya no podría editarlas.
export function reapuntarBosquejosCopia(orden = [], mapa = {}) {
  return orden.map((it) => (it.bosquejoDe && mapa[it.bosquejoDe] ? { ...it, bosquejoDe: mapa[it.bosquejoDe] } : it));
}

// Los bosquejos del evento original, con la misma clave pero con el id del bloque nuevo: { [bloqueNuevo]: bosquejo }.
export function bosquejosDeCopia(bosquejos = {}, mapa = {}) {
  const out = {};
  Object.entries(bosquejos || {}).forEach(([id, b]) => { if (mapa[id]) out[mapa[id]] = b; });
  return out;
}
