import { useRef } from "react";
import { Check } from "lucide-react";
import { fechaConDia, horaDeEvento, parseIsoDateLocal, MONTH_NAMES_FULL } from "../lib/dates.js";
import { VENTANA_SE_VA, useSalidaSuave } from "../lib/movimiento.js";

// "Tienes cargos sin confirmar" en el aspecto nuevo (Eldin, 2026-12-22). Igual que siempre: a propósito no tiene X, se va
// cuando la persona confirma cada uno.
export default function CargosSinConfirmar({ pendientes, onConfirmar }) {
  const velo = useRef(null);
  useSalidaSuave(velo, VENTANA_SE_VA);
  const n = pendientes.length;
  return (
    <div ref={velo} className="wf-velo" style={{ position: "absolute", inset: 0, background: "rgba(10,20,32,.62)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 80, padding: 20 }}>
      <div role="dialog" aria-modal="true" aria-label="Cargos sin confirmar" className="wf-ventana" style={{ background: "var(--wf-card)", color: "var(--wf-text)", borderRadius: 28, padding: "24px 18px 14px", width: 420, maxWidth: "100%", maxHeight: "85%", overflowY: "auto", boxSizing: "border-box", boxShadow: "0 30px 70px -20px rgba(10,20,32,.6)" }}>
        <div style={{ fontSize: 23, fontWeight: 800, letterSpacing: "-0.028em", lineHeight: 1.18, color: "var(--wf-heading)", padding: "0 6px" }}>Te toca servir</div>
        <div style={{ fontSize: 15.5, color: "var(--wf-muted)", lineHeight: 1.45, margin: "4px 0 16px", padding: "0 6px" }}>Tienes {n === 1 ? "un cargo" : `${n} cargos`} sin confirmar. Toca {n === 1 ? "el botón" : "cada uno"} para avisar que ya lo viste.</div>
        {pendientes.map(({ event: ev, cargos }) => {
          const d = parseIsoDateLocal(ev.date);
          return (
            <button key={ev.id} type="button" className="wf-fila wf-evento" onClick={() => onConfirmar(ev.id)} style={{ background: "var(--wf-hover)", boxShadow: "none" }}>
              <span className="wf-dia" aria-hidden="true" style={{ width: 52, height: 56, borderRadius: 17 }}><b style={{ fontSize: 21 }}>{d ? d.getDate() : "–"}</b><small>{d ? MONTH_NAMES_FULL[d.getMonth()].slice(0, 3) : ""}</small></span>
              <span className="wf-fila-textos">
                <span className="wf-fila-titulo">{ev.title}</span>
                <span className="wf-fila-sub">{[d && fechaConDia(ev.date).split(" ")[0], horaDeEvento(ev)].filter(Boolean).join(" · ") || ev.dateLabel}</span>
                <span className="wf-fila-sub" style={{ color: "var(--wf-active-text)", fontWeight: 700, whiteSpace: "normal" }}>{cargos.join(", ")}</span>
              </span>
              <span className="wf-redondo" style={{ background: "#1F8A73", color: "#fff" }}><Check size={21} aria-label="Ya lo vi" /></span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
