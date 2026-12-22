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
// qué equipo transmite, tiene que ser este. Si no lo dice (sesiones viejas): la llevan las computadoras de esa
// persona, nunca un celular (isCompact). Un teléfono que lleva el culto siempre deja dicho que es él, también sin
// ninguna diapositiva al aire (ver equipoDeFila).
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

// ---- El teléfono también puede llevar el culto (Eldin, 2026-12-22) ----
// Con una diapositiva al aire, el equipo que transmite viaja en ella. Sin nada al aire no hay dónde ponerlo, así que
// viaja en el estilo (equipoSinDiapositiva), igual que el resumen del escenario: sin esto, un teléfono que empezaba
// una transmisión libre vacía perdía el mando en cuanto le regresaba el aviso de la base.
export const equipoDeFila = (fila) => fila?.slide_actual?.equipo || fila?.estilo_en_vivo?.equipoSinDiapositiva || null;

// El estilo tal como se guarda y se elige: sin lo que solo se le agrega para el viaje.
export function estiloSinViaje(estilo) {
  if (!estilo || typeof estilo !== "object" || !("escenarioSinDiapositiva" in estilo || "equipoSinDiapositiva" in estilo)) return estilo;
  const limpio = { ...estilo };
  delete limpio.escenarioSinDiapositiva; delete limpio.equipoSinDiapositiva;
  return limpio;
}

// ¿Este equipo es un teléfono? Se mira el lado CORTO de la pantalla, no el ancho de la ventana: al acostar un
// teléfono grande el ancho pasa de 768 y la app cree que es una computadora (a media canción se cerraría el control).
export function esTelefono(ventana = typeof window !== "undefined" ? window : null) {
  if (!ventana?.screen) return false;
  const corto = Math.min(ventana.screen.width || 0, ventana.screen.height || 0);
  if (!corto || corto >= 600) return false;
  try { return !!ventana.matchMedia?.("(pointer: coarse)")?.matches; } catch { return false; }
}
