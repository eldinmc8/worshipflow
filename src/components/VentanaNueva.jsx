import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useBajarParaCerrar } from "../lib/bajarParaCerrar.js";
import { useConsulta } from "../lib/pantallaTelefono.js";
import { HOJA_SE_VA, VENTANA_SE_VA, useSalidaSuave } from "../lib/movimiento.js";

// La ventana de toda la app en el aspecto nuevo (Eldin, 2026-12-22). La abre ModalShell (compartido.jsx), que sigue
// mandando en lo demás (atrás la cierra). En el teléfono es una hoja que sube desde abajo, con el título grande y todo al
// alcance del pulgar; se puede bajar con el dedo. En la computadora se abre en el centro.
// - alto: usa casi toda la pantalla y deja que una lista de adentro (flex: 1) llene el espacio.
// - ancho: ventana horizontal de computadora (dos columnas).
// Los altos y anchos van en % del fondo (que siempre mide la pantalla real), nunca en vh/vw: ver ModalShell.

// Con el teclado del teléfono abierto, la hoja sube: --wf-teclado es lo que el teclado tapa.
function useTeclado(ref) {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const medir = () => {
      const tapa = Math.round(window.innerHeight - vv.height - vv.offsetTop);
      ref.current?.style.setProperty("--wf-teclado", `${tapa > 80 ? tapa : 0}px`);
    };
    medir();
    vv.addEventListener("resize", medir); vv.addEventListener("scroll", medir);
    return () => { vv.removeEventListener("resize", medir); vv.removeEventListener("scroll", medir); };
  }, [ref]);
}

export default function VentanaNueva({ title, icon: Icon, color, onClose, children, alto = false, ancho = false }) {
  const telefono = useConsulta("(max-width: 767px)");
  const velo = useRef(null);
  const hoja = useRef(null);
  const arrastre = useBajarParaCerrar(hoja, onClose);
  useSalidaSuave(velo, telefono ? HOJA_SE_VA : VENTANA_SE_VA);
  useTeclado(velo);

  const cuerpo = alto
    ? { flex: 1, minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" }
    : { flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain" };
  return createPortal(
    <div ref={velo} className="wf-velo" style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(10,20,32,.5)", display: "flex", justifyContent: "center", alignItems: telefono ? "flex-end" : "center", boxSizing: "border-box",
      paddingTop: telefono ? "calc(14px + env(safe-area-inset-top))" : 16, paddingBottom: telefono ? "calc(var(--wf-teclado, 0px) / var(--wf-vh-div, 1))" : 16 }}>
      <div ref={hoja} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} className={telefono ? "wf-hoja-nueva" : "wf-ventana"}
        style={{ display: "flex", flexDirection: "column", boxSizing: "border-box", background: "var(--wf-card)", color: "var(--wf-text)",
          ...(telefono
            ? { width: "100%", maxWidth: 600, maxHeight: "100%", height: alto ? "100%" : undefined, borderRadius: "28px 28px 0 0", boxShadow: "0 -14px 44px rgba(10,20,32,.28)" }
            : { width: ancho ? "min(1040px, calc(100% - 32px))" : alto ? "min(480px, calc(100% - 20px))" : "min(420px, calc(100% - 20px))", maxHeight: ancho ? "92%" : alto ? undefined : "86%", height: alto ? "calc(100% - 24px)" : undefined, borderRadius: 24, boxShadow: "0 30px 70px -20px rgba(10,20,32,.5)" }) }}>
        <div {...(telefono ? arrastre : null)} style={{ flexShrink: 0, touchAction: telefono ? "none" : undefined, padding: telefono ? "10px 14px 10px 20px" : "18px 16px 12px 24px" }}>
          {telefono && <div aria-hidden="true" style={{ width: 40, height: 5, borderRadius: 3, background: "var(--wf-border)", margin: "0 auto 12px" }} />}
          <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
            {Icon && (
              <span aria-hidden="true" style={{ width: 38, height: 38, borderRadius: 13, background: `color-mix(in srgb, ${color || "var(--wf-brand-accent)"} 14%, transparent)`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Icon size={19} color={color} />
              </span>
            )}
            <span style={{ flex: 1, minWidth: 0, fontSize: telefono ? 20 : 19, fontWeight: 800, letterSpacing: "-0.022em", lineHeight: 1.2, color: "var(--wf-heading)" }}>{title}</span>
            <button type="button" onClick={onClose} aria-label="Cerrar" style={{ width: 42, height: 42, borderRadius: 21, border: "none", background: "var(--wf-hover)", color: "var(--wf-muted)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0, padding: 0 }}><X size={20} /></button>
          </div>
        </div>
        <div data-cuerpo style={{ ...cuerpo, padding: telefono ? "6px 20px calc(22px + env(safe-area-inset-bottom))" : "6px 24px 24px" }}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
