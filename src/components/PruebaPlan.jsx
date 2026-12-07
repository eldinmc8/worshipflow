// Prueba de 14 días del plan Iglesia sin tarjeta (Eldin, 2026-12-07). Las iglesias nuevas la reciben al crearse
// (crear-iglesia) y al terminar pasan solas a Gratis (plan_vence). Aquí: el aviso de "te quedan X días" en Inicio
// para los administradores, el aviso de que terminó (se cierra con la X), y la tarjeta "Prueba la proyección ahora"
// (solo computadora) que abre una transmisión libre con una canción de ejemplo.
import { useState } from "react";
import { Crown, MonitorPlay, X } from "lucide-react";
import { usePlan, diasRestantes, abrirPlanes } from "../lib/planes.js";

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
  if (plan.en_prueba) {
    const dias = diasRestantes(plan.vence);
    return (
      <div role="status" style={{ display: "flex", alignItems: "center", gap: 12, background: "linear-gradient(135deg, #16324F, #2F5FA8)", color: "#fff", borderRadius: 16, padding: "12px 14px", marginBottom: 16 }}>
        <Crown size={20} color="#F0B86E" style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.4 }}>
          <b>Estás probando el plan Iglesia completo: {textoDiasPrueba(dias)}.</b>{" "}
          <span style={{ opacity: 0.85 }}>Al terminar pasas solo al plan Gratis, sin perder nada.</span>
        </span>
        <button onClick={abrirPlanes} style={{ flexShrink: 0, border: "none", borderRadius: 12, padding: "8px 12px", background: "#E8821E", color: "#fff", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>Ver planes</button>
      </div>
    );
  }
  if (plan.prueba_terminada && !cerrado && claveFin) {
    return (
      <div role="status" style={{ display: "flex", alignItems: "center", gap: 12, background: "var(--wf-card)", boxShadow: "0 1px 3px rgba(22,50,79,0.08)", borderRadius: 16, padding: "12px 14px", marginBottom: 16 }}>
        <Crown size={20} color="var(--wf-brand-accent)" style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: 1.4, color: "var(--wf-text)" }}>
          <b>Terminó tu prueba del plan Iglesia.</b> Ahora estás en el plan Gratis y todo lo que hiciste sigue guardado.
        </span>
        <button onClick={abrirPlanes} style={{ flexShrink: 0, border: "none", borderRadius: 12, padding: "8px 12px", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", fontWeight: 700, fontSize: 13, cursor: "pointer" }}>Ver planes</button>
        <button onClick={() => { guardar(claveFin); setCerrado(true); }} aria-label="Cerrar aviso" style={{ flexShrink: 0, border: "none", background: "transparent", color: "var(--wf-muted)", cursor: "pointer", padding: 4, display: "flex" }}><X size={18} /></button>
      </div>
    );
  }
  return null;
}

const CLAVE_PROBAR = "wf-probar-proyeccion-oculto";

export function ProbarProyeccion({ onProbar }) {
  const [oculto, setOculto] = useState(() => !!leer(CLAVE_PROBAR));
  if (!onProbar || oculto) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, background: "var(--wf-card)", boxShadow: "0 1px 3px rgba(22,50,79,0.08)", borderRadius: 18, padding: "14px 16px", marginBottom: 16 }}>
      <span style={{ width: 44, height: 44, borderRadius: 14, background: "#16324F", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <MonitorPlay size={22} color="#F0B86E" />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: "var(--wf-text)" }}>¿Cómo se ve en la pantalla de tu iglesia?</span>
        <span style={{ display: "block", fontSize: 13, color: "var(--wf-muted)", marginTop: 2 }}>Abre la proyección con una canción de ejemplo y pásala con las flechas. Toma un minuto.</span>
      </span>
      <button onClick={() => { guardar(CLAVE_PROBAR); setOculto(true); onProbar(); }} style={{ flexShrink: 0, border: "none", borderRadius: 12, padding: "10px 14px", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>
        Prueba la proyección ahora
      </button>
      <button onClick={() => { guardar(CLAVE_PROBAR); setOculto(true); }} aria-label="Ocultar" style={{ flexShrink: 0, border: "none", background: "transparent", color: "var(--wf-muted)", cursor: "pointer", padding: 4, display: "flex" }}><X size={18} /></button>
    </div>
  );
}
