// Al abrirse la proyección, el teclado queda en ESA ventana y la consola no puede recuperarlo sola: las flechas y el
// control de presentación no hacían nada hasta darle clic a la consola (2026-12-26). La ventana de proyección le reenvía
// a la consola las mismas teclas que ella atiende (ver onKeyDown en pantallas/envivo.jsx).
const TECLAS = new Set(["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "PageDown", "PageUp", " ", "b", "B", "n", "N", "f", "F"]);

// true si la tecla era de la consola y se le pasó.
export function reenviarTecla(e, consola) {
  if (e.ctrlKey || e.metaKey || e.altKey || !TECLAS.has(e.key)) return false;
  try {
    if (!consola || consola.closed) return false;
    consola.dispatchEvent(new KeyboardEvent("keydown", { key: e.key, code: e.code, repeat: e.repeat, cancelable: true }));
    return true;
  } catch {
    return false; // esa pestaña ya está en otro sitio
  }
}
