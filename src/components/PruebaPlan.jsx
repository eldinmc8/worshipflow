// Prueba de 14 días del plan Iglesia sin tarjeta (Eldin, 2026-12-07). Las iglesias nuevas la reciben al crearse
// (crear-iglesia) y al terminar pasan solas a Gratis (plan_vence). Aquí: la barra de arriba con los días que quedan
// (BarraPrueba) para los administradores, el aviso de que terminó (se cierra con la X), y la tarjeta "Prueba la proyección ahora"
// (solo computadora) que abre una transmisión libre con una canción de ejemplo.
import { useState } from "react";
import { Crown, MonitorPlay, X } from "lucide-react";
import { usePlan, diasRestantes, abrirPlanes } from "../lib/planes.js";
import { CAPA_BARRAS } from "../pantallas/compartido.jsx";

const leer = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k) => { try { localStorage.setItem(k, "1"); } catch { /* sin almacenamiento */ } };

export function textoDiasPrueba(dias) {
  if (dias == null) return "";
  if (dias <= 0) return "hoy es el último día";
  return dias === 1 ? "te queda 1 día" : `te quedan ${dias} días`;
}

export function AvisoPrueba() {
  const plan = usePlan();
  const claveFin = plan?.iglesia_id ? `wf-prueba-terminada-${plan.iglesia_id}` : null;
  const [cerrado, setCerrado] = useState(() => (claveFin ? !!leer(claveFin) : false));
  if (!plan?.soy_admin) return null;
  // Los días que quedan de la prueba ya no van aquí: van en la barra de arriba (BarraPrueba), en toda la app.
  if (plan.prueba_terminada && !cerrado && claveFin) {
    return (
      <div role="status" style={{ display: "flex", alignItems: "center", gap: 12, background: "var(--wf-card)", boxShadow: "var(--wf-sombra)", borderRadius: 16, padding: "12px 14px", marginBottom: 16 }}>
        <Crown size={20} color="var(--wf-brand-accent)" style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.4, color: "var(--wf-text)" }}>
          <b>Terminó tu prueba del plan Iglesia.</b> Todo lo que hiciste sigue guardado; elige un plan para seguir transmitiendo tus cultos.
        </span>
        <button onClick={abrirPlanes} style={{ flexShrink: 0, border: "none", borderRadius: 12, padding: "8px 12px", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>Ver planes</button>
        <button onClick={() => { guardar(claveFin); setCerrado(true); }} aria-label="Cerrar aviso" style={{ flexShrink: 0, border: "none", background: "transparent", color: "var(--wf-muted)", cursor: "pointer", padding: 4, display: "flex" }}><X size={18} /></button>
      </div>
    );
  }
  return null;
}

// Barra fija arriba con los días que quedan de la prueba gratis (Eldin, 2026-12-15): solo para los administradores
// de una iglesia en prueba, en todas las pestañas (menos la consola en vivo, la proyección y una canción abierta).
export function textoBarraPrueba(dias) {
  if (dias == null) return "";
  if (dias <= 0) return "Tu prueba gratis vence hoy";
  return dias === 1 ? "Te queda 1 día de prueba gratis" : `Te quedan ${dias} días de prueba gratis`;
}

export function BarraPrueba() {
  const plan = usePlan();
  if (!plan?.soy_admin || !plan.en_prueba) return null;
  const dias = diasRestantes(plan.vence);
  if (dias == null) return null;
  return (
    <div role="status" style={{ position: "sticky", top: 0, zIndex: CAPA_BARRAS, background: "#16324F", color: "#fff", padding: "calc(7px + env(safe-area-inset-top)) 10px 7px 14px", flexShrink: 0, display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 700 }}>
      <Crown size={16} color="#F0B86E" style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>{textoBarraPrueba(dias)}</span>
      <button onClick={abrirPlanes} style={{ background: "#E8821E", color: "#fff", border: "none", borderRadius: 12, padding: "6px 12px", fontSize: 12.5, fontWeight: 800, cursor: "pointer", flexShrink: 0, fontFamily: "inherit" }}>Ver planes</button>
    </div>
  );
}

// En el teléfono, los días de la prueba van en el encabezado (2026-12-22): la barra ocupaba un renglón en cada pantalla.
export function PastillaPrueba() {
  const plan = usePlan();
  const dias = plan?.soy_admin && plan.en_prueba ? diasRestantes(plan.vence) : null;
  if (dias == null) return null;
  return (
    <button type="button" className="wf-toque" onClick={abrirPlanes} title={textoBarraPrueba(dias)} aria-label={`${textoBarraPrueba(dias)}. Ver planes`}
      style={{ height: 40, display: "flex", alignItems: "center", gap: 6, border: "1px solid rgba(240,184,110,.55)", background: "rgba(232,130,30,.18)", color: "#FFD9A8", borderRadius: 20, padding: "0 13px", fontSize: 13, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap" }}>
      Prueba · {dias <= 0 ? "último día" : dias === 1 ? "1 día" : `${dias} días`}
    </button>
  );
}

// Iglesia sin plan (Eldin, 2027-01-01): nada avisaba al entrar que todavía no tiene plan; se descubría al iniciar un
// culto. Barra arriba en la computadora y pastilla en el encabezado del teléfono, solo administradores. Se quita al pagar.
export function textoSinPlan(plan) {
  const antes = plan?.plan_contratado && plan.plan_contratado !== "gratis"; // tuvo un plan y se le venció
  return `Tu iglesia ${antes ? "ya" : "aún"} no tiene plan. Elige uno para transmitir tu culto`;
}

export function BarraSinPlan() {
  const plan = usePlan();
  if (!plan?.soy_admin || !plan.sin_plan) return null;
  return (
    <div role="status" style={{ position: "sticky", top: 0, zIndex: CAPA_BARRAS, background: "#16324F", color: "#fff", padding: "calc(7px + env(safe-area-inset-top)) 10px 7px 14px", flexShrink: 0, display: "flex", alignItems: "center", gap: 10, fontSize: 13, fontWeight: 700 }}>
      <Crown size={16} color="#F0B86E" style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0, lineHeight: 1.35 }}>{textoSinPlan(plan)}</span>
      <button onClick={abrirPlanes} style={{ background: "#E8821E", color: "#fff", border: "none", borderRadius: 12, padding: "6px 12px", fontSize: 12.5, fontWeight: 800, cursor: "pointer", flexShrink: 0, fontFamily: "inherit" }}>Ver planes</button>
    </div>
  );
}

export function PastillaSinPlan() {
  const plan = usePlan();
  if (!plan?.soy_admin || !plan.sin_plan) return null;
  return (
    <button type="button" className="wf-toque" onClick={abrirPlanes} title={textoSinPlan(plan)} aria-label={`${textoSinPlan(plan)}. Ver planes`}
      style={{ height: 40, display: "flex", alignItems: "center", border: "1px solid rgba(240,184,110,.55)", background: "rgba(232,130,30,.18)", color: "#FFD9A8", borderRadius: 20, padding: "0 13px", fontSize: 13, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap" }}>
      Sin plan
    </button>
  );
}

const CLAVE_PROBAR = "wf-probar-proyeccion-oculto";

export function ProbarProyeccion({ onProbar }) {
  const [oculto, setOculto] = useState(() => !!leer(CLAVE_PROBAR));
  if (!onProbar || oculto) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14, background: "var(--wf-card)", boxShadow: "var(--wf-sombra)", borderRadius: 18, padding: "14px 16px", marginBottom: 16 }}>
      <span style={{ width: 44, height: 44, borderRadius: 14, background: "#16324F", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <MonitorPlay size={22} color="#F0B86E" />
      </span>
      <span style={{ flex: "1 1 200px", minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: "var(--wf-text)" }}>¿Cómo se ve en la pantalla de tu iglesia?</span>
        <span style={{ display: "block", fontSize: 13, color: "var(--wf-muted)", marginTop: 2 }}>Abre la proyección con una canción de ejemplo y pásala con las flechas. Toma un minuto.</span>
      </span>
      <span style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <button onClick={() => { guardar(CLAVE_PROBAR); setOculto(true); onProbar(); }} style={{ flexShrink: 0, border: "none", borderRadius: 12, padding: "10px 14px", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
        Prueba la proyección ahora
      </button>
      <button onClick={() => { guardar(CLAVE_PROBAR); setOculto(true); }} aria-label="Ocultar" style={{ flexShrink: 0, border: "none", background: "transparent", color: "var(--wf-muted)", cursor: "pointer", padding: 4, display: "flex" }}><X size={18} /></button>
      </span>
    </div>
  );
}
