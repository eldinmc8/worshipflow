// Antes de transmitir en el plan Gratis (planes nuevos, 2026-12-28): ¿culto (gasta un día en vivo) o ensayo (modo
// práctica, con marca de agua, sin límite)? Sin días libres solo queda la práctica o mejorar el plan.
import { Radio } from "lucide-react";
import { ModalShell, primaryBtn, addBtnStyle } from "../pantallas/compartido.jsx";
import { textoQuedan, cuandoVuelven } from "../lib/diasEnVivo.js";

export default function VentanaDiasEnVivo({ dias, onElegir }) {
  const sinDias = (dias?.quedan ?? 0) <= 0;
  const secundario = { ...addBtnStyle, width: "100%", justifyContent: "center", marginTop: 8, marginBottom: 0 };
  return (
    <ModalShell title={sinDias ? "Ya usaste tus días en vivo de este mes" : "¿Es un culto o un ensayo?"} icon={Radio} color="var(--wf-brand-accent)" onClose={() => onElegir(null)}>
      <p style={{ fontSize: 13.5, lineHeight: 1.55, color: "var(--wf-text-2)", margin: "0 0 10px" }}>
        {sinDias
          ? `Tu plan Gratis trae ${dias?.limite ?? 2} días en vivo al mes y ya los usaste. Puedes ensayar en modo práctica, o pasar a un plan de pago para transmitir sin límite. Tus días vuelven ${cuandoVuelven()}.`
          : `${textoQuedan(dias)} Un día cuenta cuando transmites 15 minutos o más, y varios cultos el mismo día cuentan como uno.`}
      </p>
      <p style={{ fontSize: 12.5, lineHeight: 1.5, color: "var(--wf-muted)", margin: "0 0 16px" }}>
        El modo práctica no tiene límite: la pantalla sale con la marca "Modo práctica", ideal para ensayar.
      </p>
      {!sinDias && <button onClick={() => onElegir("culto")} style={{ ...primaryBtn, width: "100%" }}>Transmitir el culto</button>}
      <button onClick={() => onElegir("practica")} style={sinDias ? { ...primaryBtn, width: "100%" } : secundario}>Ensayar en modo práctica</button>
      <button onClick={() => onElegir("planes")} style={secundario}>Ver planes</button>
    </ModalShell>
  );
}
