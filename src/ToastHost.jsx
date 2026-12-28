import { useEffect, useRef, useState } from "react";
import { AlertTriangle, WifiOff, Info, X } from "lucide-react";
import { subscribeToast } from "./lib/toast.js";
import { useAspectoNuevo } from "./lib/aspecto.js";
import { AVISO_SE_VA, useSalidaSuave } from "./lib/movimiento.js";

// Se monta UNA sola vez en main.jsx (fuera de AuthGate) para que funcione sin importar en qué
// pantalla esté la persona — Login, Usuarios, la app real, etc. — sin tener que pasar props por
// todos lados. Reemplaza los window.alert() nativos por una tarjeta con la misma identidad visual
// del resto de la app (sombra suave, esquinas redondeadas), en vez de un aviso del sistema que se ve
// como si algo estuviera roto.
const ESTILOS = {
  error: { accent: "#C23B32", Icon: AlertTriangle },
  offline: { accent: "var(--wf-brand-accent)", Icon: WifiOff },
  info: { accent: "#2F5FA8", Icon: Info },
};

export default function ToastHost() {
  const [toasts, setToasts] = useState([]);
  const nuevo = useAspectoNuevo();

  useEffect(() => subscribeToast((toast) => {
    setToasts((ts) => [...ts.filter((t) => !toast.clave || t.clave !== toast.clave), toast]);
    const duracion = toast.accion ? 7000 : toast.type === "offline" ? 7000 : 5000;
    setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== toast.id)), duracion);
  }), []);

  if (!toasts.length) return null;

  return (
    <div
      style={{
        position: "fixed", left: 0, right: 0, bottom: "calc(env(safe-area-inset-bottom, 0px) + 90px)",
        display: "flex", flexDirection: "column", alignItems: "center", gap: 8, zIndex: 10000,
        padding: "0 16px", pointerEvents: "none",
      }}
    >
      {toasts.map((toast) => {
        const { accent, Icon } = ESTILOS[toast.type] || ESTILOS.error;
        if (nuevo) return <AvisoNuevo key={toast.id} toast={toast} accent={accent} Icon={Icon} onCerrar={() => setToasts((ts) => ts.filter((t) => t.id !== toast.id))} />;
        return (
          <div
            key={toast.id}
            className="screen-enter"
            style={{
              pointerEvents: "auto", display: "flex", alignItems: "center", gap: 10,
              maxWidth: 420, width: "100%", background: "var(--wf-card)", borderLeft: `4px solid ${accent}`,
              borderRadius: 16, boxShadow: "0 8px 28px rgba(22,50,79,0.22)", padding: "12px 14px",
              fontFamily: "var(--wf-font-ui)",
            }}
          >
            <Icon size={18} color={accent} style={{ flexShrink: 0 }} />
            <span style={{ fontSize: 13, color: "var(--wf-text)", flex: 1, lineHeight: 1.4 }}>{toast.message}</span>
            {toast.accion && (
              <button
                onClick={() => { toast.accion.onClick(); setToasts((ts) => ts.filter((t) => t.id !== toast.id)); }}
                style={{ background: "none", border: "none", cursor: "pointer", padding: "4px 8px", flexShrink: 0, fontSize: 13, fontWeight: 800, color: "#2F5FA8", fontFamily: "inherit" }}
              >
                {toast.accion.label}
              </button>
            )}
            <button
              onClick={() => setToasts((ts) => ts.filter((t) => t.id !== toast.id))}
              style={{ background: "none", border: "none", cursor: "pointer", padding: 2, flexShrink: 0 }}
            >
              <X size={14} color="#8996A6" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

// El aviso en el aspecto nuevo: sube, y al terminar se despide.
function AvisoNuevo({ toast, accent, Icon, onCerrar }) {
  const ref = useRef(null);
  useSalidaSuave(ref, AVISO_SE_VA);
  return (
    <div ref={ref} role="status" className="wf-aviso">
      <span className="wf-icono" style={{ "--c": accent }}><Icon size={20} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>{toast.message}</span>
      {toast.accion && <button type="button" className="wf-pastilla wf-pastilla-chica" style={{ background: "var(--wf-hover)", boxShadow: "none" }} onClick={() => { toast.accion.onClick(); onCerrar(); }}>{toast.accion.label}</button>}
      <button type="button" aria-label="Cerrar" onClick={onCerrar} style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 36, height: 40, border: "none", background: "none", color: "var(--wf-faint)", cursor: "pointer", flexShrink: 0, padding: 0 }}><X size={18} /></button>
    </div>
  );
}
