// Barra "¿Qué hago por ti?" arriba en Inicio (y en Eventos solo en computadora): abre el asistente (components/Ayudante.jsx). Si se cerró la
// ventana con algo a medias, lo dice para poder seguir.
import { ChevronRight, Sparkles } from "lucide-react";
import { useAspectoNuevo } from "../lib/aspecto.js";

export default function BarraAyudante({ onAbrir, pendiente = "" }) {
  const nuevo = useAspectoNuevo();
  return (
    <button type="button" onClick={onAbrir} className="hoverable" aria-haspopup="dialog"
      style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 56, boxSizing: "border-box", padding: "8px 14px 8px 9px", marginBottom: 14, border: "none", borderRadius: nuevo ? 20 : 16, background: "var(--wf-card)", boxShadow: "var(--wf-sombra, 0 1px 3px rgba(22,50,79,0.08))", color: "var(--wf-text)", fontFamily: "inherit", textAlign: "left", cursor: "pointer" }}>
      <span aria-hidden="true" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, borderRadius: 14, background: "color-mix(in srgb, var(--wf-brand-accent) 14%, transparent)", flexShrink: 0 }}>
        <Sparkles size={20} color="var(--wf-brand-accent)" />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 16, fontWeight: 700, letterSpacing: "-.012em", lineHeight: 1.25 }}>¿Qué hago por ti?</span>
        <span style={{ display: "block", marginTop: 1, fontSize: 13.5, lineHeight: 1.35, color: pendiente ? "var(--wf-active-text)" : "var(--wf-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pendiente ? `Sin terminar: ${pendiente}` : "Pon a alguien, crea un culto…"}</span>
      </span>
      <ChevronRight size={19} color="var(--wf-faint)" aria-hidden="true" />
    </button>
  );
}
