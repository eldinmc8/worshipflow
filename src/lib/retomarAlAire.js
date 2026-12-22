// Volver a lo que estaba al aire después de recargar, sin que la pantalla de la iglesia se mueva (2026-11-09 para la
// computadora; 2026-12-22 también para el teléfono que lleva el culto, que cierra y vuelve a abrir la app a cada rato).
//
// Antes, si al recargar había al aire algo suelto (un versículo buscado al momento, una canción improvisada), la app
// no lo encontraba en el orden y saltaba a la PRIMERA diapositiva del culto; y una transmisión sin evento perdía su
// orden y dejaba la pantalla vacía. Ahora: si está en el orden, sigue ahí; si es algo suelto que este equipo recuerda,
// vuelve completo (con sus demás diapositivas); si no, se deja esa diapositiva tal cual está.

const huella = (s) => JSON.stringify([s?.type || "", s?.reference || "", s?.lines || s?.text || s?.title || "", s?.videoUrl || ""]);

// Un versículo largo sale en partes ("Juan 3:16 (1/2)") y al aire solo está una. Se vuelve a armar completo para que
// Siguiente recorra lo que falta y después pase al versículo de al lado.
function versiculoEntero(d) {
  if (d?.type !== "biblia" || !d.baseSlideId || !d.baseText) return null;
  const entero = { ...d, slideId: d.baseSlideId, reference: d.baseReference, text: d.baseText };
  if (d.baseText2) entero.text2 = d.baseText2;
  ["baseSlideId", "baseReference", "baseText", "baseText2", "parte", "partes"].forEach((k) => delete entero[k]);
  return entero;
}

// Algo que está al aire y no está en el orden del culto → { suelto: { label, slides }, indice }.
// armar(slides) lo parte igual que la consola (versículos largos, formato de la letra).
export function sueltoDesde(diapositiva, etiqueta = null, armar = (s) => s) {
  const label = etiqueta || "Al aire ahora";
  const entero = versiculoEntero(diapositiva);
  if (entero) {
    const indice = armar([entero]).findIndex((s) => s.slideId === diapositiva.slideId && huella(s) === huella(diapositiva));
    if (indice !== -1) return { suelto: { label, slides: [entero] }, indice };
  }
  return { suelto: { label, slides: [diapositiva] }, indice: 0 };
}

// r: { id, diapositiva, etiqueta } — lo que decía la sesión en vivo al abrir la app.
// guardado: { label, slides } | null — lo último suelto que este equipo puso al aire.
// Devuelve { tipo: "orden", indice } o { tipo: "suelto", suelto, indice }.
export function dondeSeguir({ id, diapositiva, etiqueta = null }, { slides = [], guardado = null, armar = (s) => s } = {}) {
  const indice = slides.findIndex((s) => s.slideId === id);
  if (indice !== -1) return { tipo: "orden", indice };
  if (guardado?.slides?.length) {
    const k = armar(guardado.slides).findIndex((s) => s.slideId === id && huella(s) === huella(diapositiva));
    if (k !== -1) return { tipo: "suelto", suelto: guardado, indice: k };
  }
  return { tipo: "suelto", ...sueltoDesde(diapositiva, etiqueta, armar) };
}
