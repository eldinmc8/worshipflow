// Orden del culto plegable en la consola (pedido de Eldin, 2027-01-01): en una laptop la columna del
// orden del culto le quitaba espacio a los versículos de la Biblia. Plegada queda como una franja
// delgada; al tocarla se abre encima como menú lateral y se vuelve a esconder al tocar algo adentro.
// Cada computadora recuerda, por pestaña, si la quiere plegada o fija. En la pestaña Biblia nace
// plegada (ahí es donde falta espacio); en las demás, fija como siempre.
const CLAVE = "wf_orden_plegado";
export const ORDEN_PLEGADO_INICIAL = { biblia: true, otras: false };

export function pestanaDelOrden(mmPanel) {
  return mmPanel === "biblia" ? "biblia" : "otras";
}

export function leerOrdenPlegado(almacen = globalThis.localStorage) {
  try {
    const guardado = JSON.parse(almacen?.getItem(CLAVE) || "null");
    if (!guardado || typeof guardado !== "object") return { ...ORDEN_PLEGADO_INICIAL };
    return {
      biblia: typeof guardado.biblia === "boolean" ? guardado.biblia : ORDEN_PLEGADO_INICIAL.biblia,
      otras: typeof guardado.otras === "boolean" ? guardado.otras : ORDEN_PLEGADO_INICIAL.otras,
    };
  } catch {
    return { ...ORDEN_PLEGADO_INICIAL };
  }
}

export function guardarOrdenPlegado(estado, almacen = globalThis.localStorage) {
  try { almacen?.setItem(CLAVE, JSON.stringify(estado)); } catch { /* sin espacio o modo privado: solo dura esta vez */ }
}
