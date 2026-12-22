// Identificación de ESTE equipo (navegador): una por computadora o celular, guardada en el dispositivo.
// Sirve para saber qué equipo lleva la transmisión en vivo (pedido de Eldin, 2026-11-13): antes se sabía
// solo por la PERSONA (liderado_por), así que el celular del mismo administrador que transmitía desde la
// computadora creía que también la llevaba — no le salía el control remoto y podía mandar su propia
// diapositiva a la proyección. Ahora el equipo que transmite viaja en sesiones_en_vivo.slide_actual.equipo.
const CLAVE = "worshipflow_equipo";
let enMemoria = null;

export function idEquipo() {
  if (enMemoria) return enMemoria;
  try {
    enMemoria = localStorage.getItem(CLAVE);
    if (!enMemoria) {
      enMemoria = (crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);
      localStorage.setItem(CLAVE, enMemoria);
    }
  } catch {
    enMemoria = enMemoria || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
  return enMemoria;
}

// ¿Este equipo lleva la transmisión? La persona tiene que ser quien la inició y, si la sesión ya dice
// qué equipo transmite, tiene que ser este. Sesiones de antes de este cambio (sin equipo): la llevan las
// computadoras de esa persona, nunca un celular (desde un celular no se puede iniciar el en vivo).
export function esteEquipoLleva({ userId, liveOwnerId, equipoEnVivo, isCompact, miEquipo = idEquipo() }) {
  if (!userId || userId !== liveOwnerId) return false;
  return equipoEnVivo ? equipoEnVivo === miEquipo : !isCompact;
}

// ---- Otro equipo transmite (2026-12-22) ----
// ¿Esta consola solo mira? Hay un culto al aire y lo lleva otro equipo (otra computadora, u otro navegador de la
// misma). En práctica no: ahí la consola es de mentira a propósito.
export function soloMiraLaConsola({ practica, hayEnVivo, esteEquipo }) {
  return !practica && !!hayEnVivo && !esteEquipo;
}

// Lo que está al aire según la sesión en vivo, ubicado en el orden de esta consola: { diapositiva, indice }.
// indice -1 = no está en el orden (versículo suelto, transmisión libre). La diapositiva va sin lo que se le agrega
// solo para el viaje (equipo que transmite, resumen del escenario y control del video).
export function ubicarAlAire(slides, slideActual) {
  if (!slideActual?.slideId) return { diapositiva: null, indice: -1 };
  const diapositiva = { ...slideActual };
  delete diapositiva.equipo; delete diapositiva.escenario; delete diapositiva.video;
  return { diapositiva, indice: (slides || []).findIndex((s) => s.slideId === slideActual.slideId) };
}
