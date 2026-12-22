import { useRef } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, X } from "lucide-react";
import { useCerrarConAtras } from "../lib/atras.js";

// Hoja que sube desde abajo (2026-12-22): para elegir algo en el teléfono con el pulgar. Se cierra con la X, tocando
// afuera, bajándola con el dedo o con "atrás".
export default function HojaInferior({ titulo, onCerrar, onVolver = null, children }) {
  useCerrarConAtras(true, onCerrar);
  const hoja = useRef(null);
  const toque = useRef(null);
  const poner = (y, suave) => {
    if (!hoja.current) return;
    hoja.current.style.transition = suave ? "transform .22s cubic-bezier(.22,.8,.3,1)" : "none";
    hoja.current.style.transform = y ? `translateY(${y}px)` : "none";
  };
  const arrastre = {
    onTouchStart: (e) => { toque.current = { y: e.touches[0].clientY, dy: 0 }; },
    onTouchMove: (e) => { if (!toque.current) return; toque.current.dy = Math.max(0, e.touches[0].clientY - toque.current.y); poner(toque.current.dy, false); },
    onTouchEnd: () => { const dy = toque.current?.dy || 0; toque.current = null; if (dy > 90) onCerrar(); else poner(0, true); },
  };
  const redondo = { width: 44, height: 44, borderRadius: 22, border: "none", background: "var(--wf-hover)", color: "var(--wf-text)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 };
  return createPortal(
    <div className="wf-fondo-hoja" onClick={onCerrar} style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(10,20,32,.5)", display: "flex", alignItems: "flex-end", justifyContent: "center", paddingTop: "calc(24px + env(safe-area-inset-top))", boxSizing: "border-box" }}>
      <div ref={hoja} className="wf-hoja" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 560, maxHeight: "100%", display: "flex", flexDirection: "column", background: "var(--wf-card)", color: "var(--wf-text)", borderRadius: "26px 26px 0 0", boxShadow: "0 -10px 40px rgba(10,20,32,.25)", boxSizing: "border-box" }}>
        <div {...arrastre} style={{ flexShrink: 0, touchAction: "none", padding: "10px 16px 8px 20px" }}>
          <div aria-hidden style={{ width: 40, height: 5, borderRadius: 3, background: "var(--wf-border)", margin: "0 auto 12px" }} />
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {onVolver && <button type="button" className="wf-toque" onClick={onVolver} aria-label="Volver" style={{ ...redondo, marginLeft: -6 }}><ArrowLeft size={20} /></button>}
            <span style={{ flex: 1, minWidth: 0, fontSize: 21, fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.2, color: "var(--wf-heading)" }}>{titulo}</span>
            <button type="button" className="wf-toque" onClick={onCerrar} aria-label="Cerrar" style={{ ...redondo, color: "var(--wf-muted)" }}><X size={20} /></button>
          </div>
        </div>
        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", padding: "4px 12px calc(18px + env(safe-area-inset-bottom))" }}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
