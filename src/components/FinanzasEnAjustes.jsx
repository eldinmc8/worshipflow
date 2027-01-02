// Ajustes → Finanzas (Eldin, 2027-01-02: Finanzas para las iglesias en Crecimiento e Iglesia, con un botón para que el
// administrador la encienda). Solo para administradores. La enciende el dueño de Finanzas (el administrador activo más
// antiguo si nunca se encendió); la base revisa el plan y quién es (finanzas_activar).
import { useState } from "react";
import { Wallet, Crown, FileText, Loader2, Lock } from "lucide-react";
import { activarFinanzas } from "../lib/finanzas.js";
import { exportarFinanzas } from "../lib/exportarFinanzas.js";
import { abrirPlanes } from "../lib/planes.js";
import { primaryBtn } from "../pantallas/compartido.jsx";

export default function FinanzasEnAjustes({ estado, iglesia, logoUrl, puedoVer = false, onCambio, onAbrir, tarjeta = {}, letra = 14 }) {
  const [trabajando, setTrabajando] = useState(null);
  const [error, setError] = useState(null);
  if (!estado) return null;
  const encender = async () => {
    setTrabajando("encender"); setError(null);
    try { onCambio?.(await activarFinanzas()); } catch (e) { setError(e.message || "No se pudo encender Finanzas"); }
    setTrabajando(null);
  };
  const descargar = async () => {
    setTrabajando("pdf"); setError(null);
    try { await exportarFinanzas({ iglesia, logoUrl }); } catch (e) { setError(e.message || "No se pudo hacer el PDF"); }
    setTrabajando(null);
  };
  const texto = { fontSize: letra, color: "var(--wf-text-2)", lineHeight: 1.5, margin: "0 0 10px" };
  const boton = { ...primaryBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: 11 };
  const secundario = { ...boton, background: "var(--wf-hover)", color: "var(--wf-text)" };
  return (
    <div style={tarjeta}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: letra + 1, color: "var(--wf-heading)", marginBottom: 8 }}>
        <Wallet size={18} color="#1F8A73" /> Finanzas de la iglesia
      </div>
      <p style={texto}>Ofrendas, diezmos, gastos y recibos en cajas separadas, con el conteo de la ofrenda firmado por dos personas y reportes en PDF.</p>
      {!estado.plan_ok ? (<>
        <p style={texto}>Finanzas viene con los planes <b>Crecimiento</b> e <b>Iglesia</b>.</p>
        <button type="button" onClick={abrirPlanes} style={boton}><Crown size={15} /> Ver planes</button>
      </>) : !estado.encendida ? (
        estado.puedo_encender ? (<>
          <p style={texto}>Al encenderla, solo tú la ves. Después decides quién más la ve y anota, desde el engrane de Finanzas. Los demás administradores no ven los números.</p>
          <button type="button" onClick={encender} disabled={!!trabajando} style={{ ...boton, opacity: trabajando ? 0.6 : 1 }}>
            {trabajando === "encender" ? <Loader2 size={15} className="animate-spin" /> : <Wallet size={15} />} Encender Finanzas
          </button>
        </>) : (
          <p style={{ ...texto, display: "flex", gap: 6 }}><Lock size={15} style={{ flexShrink: 0, marginTop: 3 }} /><span>La enciende {estado.dueno || "el administrador principal"}, el administrador principal de la iglesia. Así los números los ve solo quien lleva las finanzas.</span></p>
        )
      ) : (<>
        <p style={texto}>Está encendida. La lleva {estado.dueno || "el administrador principal"}, y los números solo los ven las personas que elija.</p>
        {puedoVer && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <button type="button" onClick={onAbrir} style={boton}><Wallet size={15} /> Abrir Finanzas</button>
            <button type="button" onClick={descargar} disabled={!!trabajando} style={{ ...secundario, opacity: trabajando ? 0.6 : 1 }}>
              {trabajando === "pdf" ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />} Descargar todo en PDF
            </button>
          </div>
        )}
      </>)}
      {error && <div role="alert" style={{ color: "#C23B32", fontSize: 13, marginTop: 8 }}>{error}</div>}
    </div>
  );
}
