import { useRef } from "react";

// Gesto de las hojas del teléfono: se jala la parte de arriba hacia abajo y la hoja se cierra. Si se suelta antes, regresa a
// su lugar. Devuelve los manejadores para ponerlos en la franja de arriba de la hoja (touch-action: none).
export function useBajarParaCerrar(hoja, onCerrar, { cuanto = 90 } = {}) {
  const toque = useRef(null);
  const poner = (y, suave) => {
    if (!hoja.current) return;
    hoja.current.style.transition = suave ? "transform .26s cubic-bezier(.32,.72,0,1)" : "none";
    hoja.current.style.transform = y ? `translateY(${y}px)` : "none";
  };
  return {
    onTouchStart: (e) => { toque.current = { y: e.touches[0].clientY, dy: 0, t: Date.now() }; },
    onTouchMove: (e) => { if (!toque.current) return; toque.current.dy = Math.max(0, e.touches[0].clientY - toque.current.y); poner(toque.current.dy, false); },
    onTouchEnd: () => {
      const { dy = 0, t = 0 } = toque.current || {};
      toque.current = null;
      const rapido = dy > 36 && dy / Math.max(1, Date.now() - t) > 0.6; // un tirón corto y rápido también cierra
      if (dy > cuanto || rapido) onCerrar(); else if (dy) poner(0, true);
    },
    onTouchCancel: () => { toque.current = null; poner(0, true); },
  };
}
