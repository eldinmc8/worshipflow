// "+ Canción" dentro de la canción que se está dirigiendo (Eldin, 2026-12-10): agregar una canción sin
// salir, después de la que suena o al final del setlist / repertorio. El último lugar elegido se recuerda
// en el equipo.
const CLAVE = "wf_agregar_donde";

export function dondeGuardado() {
  try { return localStorage.getItem(CLAVE) === "final" ? "final" : "despues"; } catch { return "despues"; }
}

export function guardarDonde(donde) {
  try { localStorage.setItem(CLAVE, donde === "final" ? "final" : "despues"); } catch { /* sin storage */ }
}

// Mete `nuevo` en la lista justo después del elemento con id `despuesDe` (o al final si no está / es null).
export function insertarDespues(lista, nuevo, despuesDe, idDe = (x) => x?.id) {
  const i = despuesDe == null ? -1 : lista.findIndex((x) => idDe(x) === despuesDe);
  return i === -1 ? [...lista, nuevo] : [...lista.slice(0, i + 1), nuevo, ...lista.slice(i + 1)];
}
