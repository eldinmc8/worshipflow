import { useEffect, useState } from "react";
import { NOMBRE_ETAPA } from "../lib/finanzas.js";
import { C } from "./FinanzasPiezas.jsx";

// Barra de etapas de una venta (Eldin, 2026-12-18): Planificar → Comprar → Vender → Cerrar → Entregar.
// Verde = hecha, naranja = la que toca. Se puede tocar cualquiera para verla o corregir algo.

// Etapa que se está viendo: empieza en la que toca y la sigue cuando avanza, salvo que la persona abra otra.
export function useVistaEtapa(actual) {
  const [vista, setVista] = useState(actual);
  const [anterior, setAnterior] = useState(actual);
  useEffect(() => { if (actual !== anterior) { setVista(actual); setAnterior(actual); } }, [actual, anterior]);
  return [vista === "terminada" ? "entregar" : vista, setVista];
}

export function BarraEtapas({ etapas, actual, vista, onVer }) {
  const iActual = actual === "terminada" ? etapas.length : etapas.indexOf(actual);
  return (
    <div style={{ margin: "12px 0 14px" }} role="tablist" aria-label="Etapas de la venta">
      <div style={{ display: "flex", gap: 4 }}>
        {etapas.map((e, i) => {
          const color = i < iActual ? C.verde : i === iActual ? "var(--wf-brand-accent)" : "var(--wf-hover)";
          return (
            <button key={e} role="tab" aria-selected={vista === e} onClick={() => onVer(e)} style={{ flex: 1, minWidth: 0, background: "none", border: "none", padding: "6px 0 0", cursor: "pointer", fontFamily: "inherit" }}>
              <span style={{ display: "block", height: 6, borderRadius: 3, background: color, outline: vista === e ? "2px solid color-mix(in srgb, var(--wf-brand-accent) 35%, transparent)" : "none", outlineOffset: 2 }} />
              <span style={{ display: "block", fontSize: 10.5, marginTop: 5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                fontWeight: vista === e ? 800 : 500, color: vista === e ? "var(--wf-brand-accent)" : i < iActual ? "var(--wf-text-2)" : "var(--wf-muted)" }}>
                {i < iActual ? "✓ " : ""}{NOMBRE_ETAPA[e]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Texto corto de lo que se hace en esta etapa.
export function GuiaEtapa({ children }) {
  return <div style={{ fontSize: 13, color: "var(--wf-text-2)", background: "var(--wf-hover)", borderRadius: 12, padding: "10px 12px", lineHeight: 1.5, marginBottom: 10 }}>{children}</div>;
}

// Debajo del botón principal: una pista o el regreso a la etapa que toca.
export function PistaEtapa({ texto, volverA, onVolver }) {
  return (<>
    {texto && <div style={{ fontSize: 12, color: "var(--wf-muted)", textAlign: "center", marginTop: 6, lineHeight: 1.4 }}>{texto}</div>}
    {volverA && <button onClick={onVolver} style={{ display: "block", width: "100%", background: "none", border: "none", color: "var(--wf-brand-accent)", fontWeight: 700, fontSize: 13, padding: "10px 0 2px", cursor: "pointer", fontFamily: "inherit" }}>{volverA === "terminada" ? "Volver al resumen" : `Ir a lo que toca ahora: ${NOMBRE_ETAPA[volverA] || volverA}`}</button>}
  </>);
}

export function VentaTerminada() {
  return <div style={{ textAlign: "center", padding: "14px 10px", borderRadius: 14, background: "#E3F3EE", color: C.verde, fontWeight: 800, fontSize: 15, marginBottom: 10 }}>✓ Venta terminada<div style={{ fontWeight: 500, fontSize: 12.5, marginTop: 3, color: "var(--wf-text-2)" }}>Ya se entregó todo. Aquí abajo queda el resumen.</div></div>;
}
