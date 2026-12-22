// Guía del "Culto de ejemplo" (pedido de Eldin, 2026-12-09): una tarjeta "Tu primer culto en 5 pasos" arriba del
// setlist de ese culto, que lleva a la iglesia nueva de la mano hasta transmitir. Lo que ya hizo cada persona se
// recuerda en su equipo (localStorage), sin base de datos. El culto lo crea crear-iglesia
// (supabase/functions/_shared/cultoDemo.js).
import { TITULO_CULTO_DEMO } from "../../supabase/functions/_shared/cultoDemo.js";

export { TITULO_CULTO_DEMO };

export function esCultoDemo(event) {
  return !!event && !event.esPlantilla && (event.title || "").trim() === TITULO_CULTO_DEMO;
}

const clave = (eventoId) => `wf_guia_demo_${eventoId}`;

export function leerGuia(eventoId) {
  try {
    const d = JSON.parse(localStorage.getItem(clave(eventoId)) || "null");
    return { hechos: Array.isArray(d?.hechos) ? d.hechos : [], oculta: !!d?.oculta };
  } catch {
    return { hechos: [], oculta: false };
  }
}

function guardar(eventoId, guia) {
  try { localStorage.setItem(clave(eventoId), JSON.stringify(guia)); } catch { /* sin almacenamiento */ }
  return guia;
}

export function marcarPasoGuia(eventoId, paso) {
  const g = leerGuia(eventoId);
  return g.hechos.includes(paso) ? g : guardar(eventoId, { ...g, hechos: [...g.hechos, paso] });
}

export function ocultarGuia(eventoId) {
  return guardar(eventoId, { ...leerGuia(eventoId), oculta: true });
}

// Los 5 pasos, en orden. "equipo" se cumple con que haya alguien asignado (en la alabanza o en cualquier bloque);
// "transmitir" también con el culto al aire.
export function pasosGuiaDemo({ hechos = [], personasAsignadas = 0, enVivo = false, esCelular = false }) {
  const h = new Set(hechos);
  return [
    { clave: "orden", titulo: "Revisa el orden del culto", detalle: "Bienvenida, alabanza, lectura, sermón y despedida", hecho: h.has("orden") },
    { clave: "equipo", titulo: "Asigna quién dirige la alabanza", detalle: "Elige a la persona en el bloque de Alabanza", hecho: personasAsignadas > 0 },
    { clave: "cancion", titulo: "Abre una canción", detalle: "Mira la letra y los acordes como los ve el músico", hecho: h.has("cancion") },
    { clave: "sermon", titulo: "Mira el sermón", detalle: "El bosquejo y las notas que solo ve el predicador", hecho: h.has("sermon") },
    { clave: "transmitir", titulo: "Proyéctalo en la pantalla", detalle: esCelular ? "En una Smart TV o en la computadora de la iglesia" : "Ábrelo en la pantalla y pasa las diapositivas", hecho: enVivo || h.has("transmitir") },
  ];
}

// ¿La persona está sola en su iglesia? (para sugerir invitar al equipo en vez de mostrar una lista vacía)
export function soloYoEnLaIglesia(usuarios, userId) {
  return !(usuarios || []).some((u) => u && u.id !== userId);
}

export function enlaceParaComputadora(origen = typeof window !== "undefined" ? window.location.origin : "https://app.worshipflowapp.com") {
  return `${origen}/`;
}

export function mensajeParaComputadora(url) {
  return `Abre WorshipFlow en la computadora de la iglesia para proyectar el culto en la pantalla: ${url}`;
}
