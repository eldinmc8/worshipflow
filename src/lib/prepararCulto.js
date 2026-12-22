// "Prepara tu próximo culto" (Eldin, 2026-12-20): una sola lista en Inicio para el administrador de una iglesia nueva,
// con los pasos que de verdad llevan al primer culto proyectado. De 240 iglesias registradas solo 18 proyectaron un
// culto real: la mayoría se quedaba sin canciones propias, sin armar su culto o sin abrir la app en la computadora de
// la iglesia (3 de cada 4 empiezan en el celular). Los pasos se calculan con los datos; lo que no se puede saber desde
// aquí (si ya lo mandó a la computadora, si ya proyectó) se recuerda en este equipo (localStorage), sin base de datos.
import { esCultoDemo } from "./guiaCultoDemo.js";
import { parseIsoDateLocal, todayLocal } from "./dates.js";

const clave = (iglesiaId) => `wf_preparar_culto_${iglesiaId || "x"}`;

export function leerPreparar(iglesiaId) {
  try {
    const d = JSON.parse(localStorage.getItem(clave(iglesiaId)) || "null");
    return { computadora: !!d?.computadora, proyecto: !!d?.proyecto, oculta: !!d?.oculta };
  } catch {
    return { computadora: false, proyecto: false, oculta: false };
  }
}

export function marcarPreparar(iglesiaId, que) {
  const actual = { ...leerPreparar(iglesiaId), [que]: true };
  try { localStorage.setItem(clave(iglesiaId), JSON.stringify(actual)); } catch { /* sin almacenamiento */ }
  return actual;
}

// Las canciones de ejemplo (de fábrica) son las del "Culto de ejemplo": las demás son de la iglesia.
export function cancionesPropias(library = [], events = []) {
  const demo = new Set(events.filter(esCultoDemo).flatMap((e) => (e.serviceOrder || []).filter((i) => i.type === "cancion").map((i) => i.songId)));
  return library.filter((s) => s && !demo.has(s.id));
}

const esProximo = (ev, hoy) => {
  const d = parseIsoDateLocal(ev?.date);
  return !!d && d >= hoy && !ev.esPlantilla;
};

// El culto que se está preparando: el próximo que ya tiene una canción propia; si no, el Culto de ejemplo (para
// cambiarle las canciones); si no, el próximo evento.
export function cultoAPreparar(events = [], propias = [], hoy = todayLocal()) {
  const ids = new Set(propias.map((s) => s.id));
  const proximos = events.filter((e) => esProximo(e, hoy)).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const conPropias = proximos.find((e) => (e.serviceOrder || []).some((i) => i.type === "cancion" && ids.has(i.songId)));
  return { evento: conPropias || proximos.find(esCultoDemo) || proximos[0] || null, listo: !!conPropias };
}

// Los 4 pasos, en orden. esComputadora: este equipo es la computadora (ahí el paso 3 ya está hecho).
// telefonoProyecta (2026-12-22): el teléfono también puede llevar el culto, así que abrirlo en la computadora deja de
// ser un paso obligado.
export function pasosPrepararCulto({ library = [], events = [], esComputadora = false, telefonoProyecta = false, recordado = {}, enVivo = false, hoy = todayLocal() }) {
  const propias = cancionesPropias(library, events);
  const { evento, listo } = cultoAPreparar(events, propias, hoy);
  const n = propias.length;
  return {
    evento,
    pasos: [
      { clave: "canciones", titulo: "Carga tus canciones", hecho: n > 0,
        detalle: n > 0 ? `Ya tienes ${n} ${n === 1 ? "canción" : "canciones"} de tu iglesia` : "Búscalas en internet, impórtalas o mándanos tu lista" },
      { clave: "culto", titulo: "Arma tu culto", hecho: listo,
        detalle: listo ? `${evento.title}` : evento && esCultoDemo(evento) ? "Cambia las canciones del Culto de ejemplo por las tuyas" : "Crea el culto en Eventos y ponle tus canciones" },
      { clave: "computadora", titulo: "Ábrelo en la computadora de la iglesia", hecho: !!(esComputadora || recordado.computadora),
        detalle: esComputadora ? "Ya estás en una computadora" : "La que está conectada al proyector o al televisor" },
      { clave: "proyectar", titulo: "Proyéctalo en la pantalla", hecho: !!(enVivo || recordado.proyecto),
        detalle: telefonoProyecta ? "En una Smart TV o en la computadora de la iglesia" : "Inicia el culto y pasa las diapositivas, también desde el celular" },
    ].filter((p) => !(telefonoProyecta && p.clave === "computadora")),
  };
}
