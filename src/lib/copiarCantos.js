// "Copiar de otro culto" (pedido de Eldin, 2026-11-25): en "Agregar canciones" del setlist se elige un
// culto anterior, salen sus cantos ya marcados, se desmarcan los que no van y se copian con su tono y
// su "Orden para este culto" (y lo que la canción traiga solo para ese culto). Las plantillas siguen
// siendo para cultos fijos; esto es para "los cantos del domingo pasado".
import { parseIsoDateLocal, todayLocal, compareByDay } from "./dates.js";

// Cultos de donde se puede copiar: los que tienen al menos un canto, sin el culto abierto ni plantillas.
// Primero los que ya pasaron (el más reciente arriba), luego los próximos (el más cercano arriba).
export function cultosParaCopiar(eventos, eventoActualId, hoy = todayLocal()) {
  const conCantos = (eventos || []).filter((e) => e && e.id !== eventoActualId && !e.esPlantilla && cantosDeCulto(e).length > 0);
  const pasados = [], proximos = [];
  conCantos.forEach((e) => {
    const d = parseIsoDateLocal(e.date);
    if (d && d.getTime() <= hoy.getTime()) pasados.push(e); else proximos.push(e);
  });
  pasados.sort((a, b) => compareByDay(b, a));
  proximos.sort(compareByDay);
  return { pasados, proximos };
}

export function cantosDeCulto(evento) {
  return (evento?.serviceOrder || []).filter((it) => it?.type === "cancion" && it.songId != null);
}

// Lo que se pasa de cada canto al culto nuevo: todo lo que tenía en ese culto (tono, orden especial,
// letra animada del evento, cambios de tono…) menos su id y los encargados (es otra semana, otra gente).
// Las canciones que ya no están en la biblioteca se saltan.
export function cantosACopiar(cantos, library) {
  const existe = new Set((library || []).map((s) => s.id));
  return (cantos || [])
    .filter((it) => existe.has(it.songId))
    .map(({ id: _id, encargados: _enc, ...resto }) => JSON.parse(JSON.stringify(resto)));
}

// "Volver a usar un arreglo" (pedido de una iglesia, Eldin 2026-12-15): un orden especial que se armó
// para una canción en un culto (orden, tono) se quiere repetir en otro, sin copiar todo ese culto.
// Devuelve los arreglos de esa canción en otros cultos: primero los que ya pasaron (el más reciente
// arriba), luego los próximos. Si dos cultos usaron el mismo orden y tono, sale solo el más reciente.
export function arreglosAnteriores(eventos, songId, eventoActualId, hoy = todayLocal(), limite = 5) {
  if (songId == null) return [];
  const { pasados, proximos } = cultosParaCopiar(eventos, eventoActualId, hoy);
  const vistos = new Set();
  const out = [];
  for (const e of [...pasados, ...proximos]) {
    for (const it of cantosDeCulto(e)) {
      if (String(it.songId) !== String(songId)) continue;
      const orden = Array.isArray(it.ordenEvento) && it.ordenEvento.length ? it.ordenEvento : null;
      if (!orden) continue;
      const tono = it.keyOverride || null;
      const firma = JSON.stringify([orden, tono]);
      if (vistos.has(firma)) continue;
      vistos.add(firma);
      out.push({ eventoId: e.id, titulo: e.title || "", fecha: e.date || null, ordenEvento: [...orden], keyOverride: tono });
      if (out.length >= limite) return out;
    }
  }
  return out;
}

// Fecha corta para el botón: "8 dic." (y el año solo si no es el de hoy).
const MESES_CORTOS = ["ene.", "feb.", "mar.", "abr.", "may.", "jun.", "jul.", "ago.", "sept.", "oct.", "nov.", "dic."];
export function fechaCorta(iso, hoy = todayLocal()) {
  const d = parseIsoDateLocal(iso);
  if (!d) return "";
  return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]}${d.getFullYear() !== hoy.getFullYear() ? ` ${d.getFullYear()}` : ""}`;
}

// El arreglo más reciente de cada canción (Map idCanción → arreglo), en una sola pasada, para la lista
// de "Agregar canciones".
export function arreglosPorCancion(eventos, eventoActualId, hoy = todayLocal()) {
  const { pasados, proximos } = cultosParaCopiar(eventos, eventoActualId, hoy);
  const mapa = new Map();
  for (const e of [...pasados, ...proximos]) {
    for (const it of cantosDeCulto(e)) {
      const clave = String(it.songId);
      if (mapa.has(clave) || !Array.isArray(it.ordenEvento) || !it.ordenEvento.length) continue;
      mapa.set(clave, { eventoId: e.id, titulo: e.title || "", fecha: e.date || null, ordenEvento: [...it.ordenEvento], keyOverride: it.keyOverride || null });
    }
  }
  return mapa;
}
