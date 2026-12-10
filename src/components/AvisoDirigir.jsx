import { useEffect, useState } from "react";
import { Radio, Users, X, Pause } from "lucide-react";
import { usePlan, permite } from "../lib/planes.js";
import { liderFresco, liderAusente } from "../lib/liderMusicos.js";

// Aviso fijo abajo para los músicos (Eldin, 2026-12-10): "nos ha pasado que una persona no se une porque
// el botón se queda hasta arriba". Cuando alguien empieza a dirigir sale "Ana está dirigiendo · Unirme",
// también en la lista del culto o del repertorio; la X lo cierra mientras sea esa misma persona. Unido,
// queda una franja pequeña "Siguiendo a Ana · Ir a mi ritmo".
export default function AvisoDirigir({ estado, deviceId, unido, onUnirme, onMiRitmo, encima = 0 }) {
  const permitido = permite(usePlan(), "modo_musico");
  const [cerradoPara, setCerradoPara] = useState(null);
  // Revisar cada 2 s si quien dirige sigue ahí aunque no llegue nada nuevo.
  const [, revisar] = useState(0);
  const hayLider = !!estado?.liderId && estado.liderId !== deviceId;
  useEffect(() => {
    if (!hayLider) return undefined;
    const id = setInterval(() => revisar((t) => t + 1), 2000);
    return () => clearInterval(id);
  }, [hayLider]);
  if (!permitido || !hayLider) return null;
  const fresco = liderFresco(estado);
  const ausente = liderAusente(estado);
  const nombre = estado.liderNombre || "Alguien";
  const base = {
    position: "fixed", left: 12, right: 12, zIndex: 60, margin: "0 auto", maxWidth: 520,
    bottom: `calc(var(--bottom-nav-height, 78px) + ${10 + encima}px)`,
    display: "flex", alignItems: "center", gap: 10, boxSizing: "border-box", fontFamily: "inherit",
  };
  if (unido) {
    if (!fresco && !ausente) return null;
    return (
      <div role="status" style={{ ...base, background: "var(--wf-card)", border: "1px solid var(--wf-brand-accent)", borderRadius: 14, padding: "6px 6px 6px 12px", boxShadow: "0 4px 14px rgba(22,50,79,0.14)" }}>
        {fresco ? <Radio size={15} color="var(--wf-brand-accent)" /> : <Pause size={15} color="var(--wf-muted)" />}
        <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 700, color: fresco ? "var(--wf-text)" : "var(--wf-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {fresco ? `Siguiendo a ${nombre}` : `${nombre} salió un momento`}
        </span>
        <button onClick={onMiRitmo} className="hoverable" style={{ flexShrink: 0, background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 10, padding: "6px 10px", fontSize: 12, fontWeight: 700, color: "var(--wf-text)", cursor: "pointer", fontFamily: "inherit" }}>Ir a mi ritmo</button>
      </div>
    );
  }
  if (!fresco || cerradoPara === estado.liderId) return null;
  return (
    <div role="alert" style={{ ...base, background: "var(--wf-brand-primary)", color: "#fff", borderRadius: 18, padding: "10px 8px 10px 14px", boxShadow: "0 8px 24px rgba(22,50,79,0.3)" }}>
      <Radio size={20} color="var(--wf-brand-accent)" style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, lineHeight: 1.25 }}>{nombre} está dirigiendo</span>
      <button onClick={onUnirme} className="hoverable" style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 6, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent, #16324F)", border: "none", borderRadius: 12, padding: "10px 14px", fontSize: 14, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>
        <Users size={16} /> Unirme
      </button>
      <button onClick={() => setCerradoPara(estado.liderId)} aria-label="Ahora no" title="Ahora no" style={{ flexShrink: 0, background: "transparent", border: "none", color: "rgba(255,255,255,0.75)", padding: 6, cursor: "pointer", display: "flex" }}>
        <X size={18} />
      </button>
    </div>
  );
}
