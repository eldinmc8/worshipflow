// "Duplicar evento" (Eldin, 2026-12-03): el título de la copia es el mismo con " (1)" al final;
// si ya existe, " (2)", y así. Duplicar una copia ("Culto (1)") da "Culto (2)", no "Culto (1) (1)".
export function tituloDuplicado(titulo, titulosExistentes = []) {
  const base = String(titulo || "").replace(/\s*\(\d+\)\s*$/, "").trim() || "Evento";
  const usados = new Set(titulosExistentes.map((t) => String(t || "").trim()));
  let n = 1;
  while (usados.has(`${base} (${n})`)) n++;
  return `${base} (${n})`;
}
