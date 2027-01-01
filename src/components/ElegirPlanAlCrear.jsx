// Plan que se paga al crear la iglesia (Eldin, 2027-01-01; ver lib/pagoTrasCrear.js). Va dentro de Crear mi iglesia y
// del formulario corto (SinIglesia). Precios nuevos (versión 3), los mismos de la página web.
import { PLANES } from "../lib/planesDatos.js";

const dinero = (n) => `$${Number(n).toFixed(2).replace(/\.00$/, "")}`;
// Lo primero que distingue a cada plan (se salta "Todo lo del plan ...").
const resumenCorto = (p) => p.incluye.find((t) => !/^Todo lo del plan/.test(t)) || p.resumen;

export default function ElegirPlanAlCrear({ plan, periodo, onCambiar, estiloLabel }) {
  const anual = periodo === "anual";
  const pestana = (activo) => ({ flex: 1, border: "none", borderRadius: 8, padding: "7px 8px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", background: activo ? "var(--wf-card)" : "transparent", color: activo ? "var(--wf-text)" : "var(--wf-muted)", boxShadow: activo ? "0 1px 3px rgba(22,50,79,0.12)" : "none" });
  return (
    <div>
      <span style={estiloLabel}>Tu plan</span>
      <div style={{ display: "flex", gap: 4, background: "var(--wf-hover)", borderRadius: 10, padding: 3, marginBottom: 8 }}>
        <button type="button" onClick={() => onCambiar({ plan, periodo: "mensual" })} style={pestana(!anual)} aria-pressed={!anual}>Mensual</button>
        <button type="button" onClick={() => onCambiar({ plan, periodo: "anual" })} style={pestana(anual)} aria-pressed={anual}>Anual · 2 meses gratis</button>
      </div>
      <div role="radiogroup" aria-label="Tu plan" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {PLANES.map((p) => {
          const sel = p.id === plan;
          return (
            <button key={p.id} type="button" role="radio" aria-checked={sel} onClick={() => onCambiar({ plan: p.id, periodo })}
              style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", background: "var(--wf-card)", border: sel ? `2px solid ${p.color}` : "1px solid var(--wf-border)", borderRadius: 10, padding: sel ? "9px 11px" : "10px 12px", cursor: "pointer", fontFamily: "inherit", color: "var(--wf-text)" }}>
              <span aria-hidden style={{ width: 16, height: 16, borderRadius: "50%", flexShrink: 0, boxSizing: "border-box", border: sel ? `5px solid ${p.color}` : "2px solid var(--wf-border)" }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: 14, fontWeight: 700 }}>{p.nombre}</span>
                {p.destacado && <span style={{ marginLeft: 6, fontSize: 10.5, fontWeight: 800, color: p.color, textTransform: "uppercase", letterSpacing: "0.03em" }}>{p.destacado}</span>}
                <span style={{ display: "block", fontSize: 11.5, color: "var(--wf-muted)", lineHeight: 1.35 }}>{resumenCorto(p)}</span>
              </span>
              <span style={{ fontSize: 13.5, fontWeight: 800, whiteSpace: "nowrap" }}>{anual ? `${dinero(p.precioAnual)}/año` : `${dinero(p.precio)}/mes`}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
