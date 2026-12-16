// Ventana de bienvenida del beneficio de lanzamiento (pedido de Eldin, 2026-11-29): explica el beneficio, cuántos días
// quedan para activarlo y qué pasa si no lo toman. "Activar beneficio" lleva al registro de tarjeta en Paddle (el mismo
// camino que ?suscribirse) y "Ahora no" la cierra por hoy. Quien decide si se muestra es puedeActivarBeneficio().
import { Gift } from "lucide-react";
import { ModalShell, primaryBtn, addBtnStyle } from "../pantallas/compartido.jsx";
import { beneficioPorGrupo, lineasBeneficio, diasParaPlazo, fechaBeneficio } from "../lib/beneficios.js";

export default function VentanaBeneficio({ beneficio, onActivar, onAhoraNo, ahora = Date.now() }) {
  const info = beneficioPorGrupo(beneficio?.grupo);
  if (!info) return null;
  const dias = diasParaPlazo(beneficio.plazo_hasta, ahora);
  const fecha = fechaBeneficio(beneficio.plazo_hasta);
  return (
    <ModalShell title={`Tu beneficio: ${info.nombre}`} icon={Gift} color="var(--wf-brand-accent)" onClose={onAhoraNo}>
      <p style={{ fontSize: 13.5, lineHeight: 1.55, color: "var(--wf-text-2)", margin: "0 0 12px" }}>
        {info.mesesGratis > 0
          ? <>Gracias por ser de las primeras iglesias en usar WorshipFlow. Esto es lo que tenemos para tu iglesia (grupo: {info.nombre}):</>
          : <>¡Felicidades! Tu iglesia completó el {info.nombre}. Esto es lo que ganaron:</>}
      </p>
      <div style={{ background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "10px 12px", marginBottom: 12 }}>
        {lineasBeneficio(beneficio.grupo).map((t, i) => (
          <div key={i} style={{ fontSize: 13, lineHeight: 1.5, color: "var(--wf-text)", marginTop: i ? 6 : 0 }}>✅ {i === 0 ? <b>{t}</b> : t}</div>
        ))}
      </div>
      {fecha && (
        <div style={{ fontSize: 13, fontWeight: 700, color: "#E8821E", marginBottom: 8 }}>
          {dias === null ? `Actívalo antes del ${fecha}` : `Te ${dias === 1 ? "queda 1 día" : `quedan ${dias} días`} para activarlo (hasta el ${fecha})`}
        </div>
      )}
      <div style={{ fontSize: 12.5, lineHeight: 1.5, color: "var(--wf-text-2)", marginBottom: 14 }}>
        {info.mesesGratis > 0 ? <>Registra tu tarjeta en 2 minutos: <b>hoy no se cobra nada</b>.</> : <>Se activa en 2 minutos con tu tarjeta: <b>el primer cobro es de $9.99</b>.</>} Si no lo activas a tiempo, tu iglesia pasa al plan Gratis y <b>no se borra ningún dato</b>. Puedes cancelar cuando quieras y tienes 14 días de reembolso en cualquier pago.
      </div>
      <button onClick={onActivar} style={{ ...primaryBtn, width: "100%" }}>Activar beneficio</button>
      <button onClick={onAhoraNo} style={{ ...addBtnStyle, width: "100%", justifyContent: "center", marginTop: 8, marginBottom: 0 }}>Ahora no</button>
    </ModalShell>
  );
}
