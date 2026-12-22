import { useState } from "react";
import { Check, ChevronRight, Loader2, Monitor, QrCode, ScreenShare, Smartphone, Tv } from "lucide-react";
import HojaInferior from "./HojaInferior.jsx";
import { vincularTv, direccionTv } from "../lib/conectarTv.js";
import { esApple } from "../lib/pantallaTelefono.js";

const boton = { display: "flex", alignItems: "center", justifyContent: "center", gap: 9, width: "100%", minHeight: 54, border: "none", borderRadius: 17, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", fontSize: 17, fontWeight: 800, fontFamily: "inherit", cursor: "pointer", padding: "8px 14px" };
const numero = { width: 28, height: 28, borderRadius: 14, background: "color-mix(in srgb, var(--wf-brand-accent) 18%, transparent)", color: "var(--wf-heading)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 15, fontWeight: 800 };

function Opcion({ Icono, color, titulo, detalle, onClick, linea, disabled }) {
  return (
    <button type="button" className="wf-toque" onClick={onClick} disabled={disabled} style={{ display: "flex", alignItems: "center", gap: 13, width: "100%", minHeight: 68, textAlign: "left", border: "none", borderTop: linea ? "1px solid var(--wf-divider)" : "none", background: "transparent", padding: "10px 8px", cursor: "pointer", fontFamily: "inherit", color: "var(--wf-text)" }}>
      <span style={{ width: 44, height: 44, borderRadius: 14, background: `${color}1c`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icono size={22} color={color} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 16, fontWeight: 700, lineHeight: 1.25 }}>{titulo}</span>
        <span style={{ display: "block", fontSize: 14, color: "var(--wf-muted)", marginTop: 2, lineHeight: 1.35 }}>{detalle}</span>
      </span>
      <ChevronRight size={18} color="var(--wf-faint)" style={{ flexShrink: 0 }} />
    </button>
  );
}
const Paso = ({ n, children }) => <div style={{ display: "flex", gap: 12, marginBottom: 14, fontSize: 16, lineHeight: 1.45 }}><span style={numero}>{n}</span><span style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>{children}</span></div>;

// "¿Dónde lo quieres ver?" (Eldin, 2026-12-22): lo que sale en el teléfono al iniciar un culto. Antes ahí se terminaba el
// camino ("se hace desde la computadora"). Nada se pone al aire hasta que la persona elige, así un toque sin querer no
// empieza nada.
// - onEmpezar({ enGrande }) inicia de verdad; devuelve false si la persona se arrepintió (ya había otro culto en vivo).
// - enVivo: el culto ya empezó desde este teléfono y solo falta conectar una pantalla (botón de la tele en el control).
export default function DondeVerlo({ hayPantalla = null, enVivo = false, onEmpezar, onEnGrande = null, onMasPantallas = null, onPracticar = null, onComputadora = null, onCerrar }) {
  const [paso, setPaso] = useState("donde"); // donde | tv | duplicar | lista
  const [num, setNum] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(null);
  const apple = esApple();

  const hacer = async (que) => {
    if (ocupado) return;
    setOcupado(true); setError(null);
    try { await que(); } catch (e) { setError(e?.message || "No se pudo conectar. Revisa tu internet y vuelve a intentar."); }
    setOcupado(false);
  };
  const empezar = (opciones = {}) => hacer(async () => { if ((await onEmpezar(opciones)) !== false) onCerrar(); });
  const conectarTv = () => hacer(async () => {
    await vincularTv(num, "proyeccion");
    if (enVivo) { setPaso("lista"); return; }
    if ((await onEmpezar({})) !== false) onCerrar();
  });
  const verEnGrande = () => { if (enVivo) { onCerrar(); onEnGrande?.(); } else empezar({ enGrande: true }); };
  const volver = () => { setPaso("donde"); setError(null); };
  const espera = <Loader2 size={20} style={{ animation: "spin 1s linear infinite" }} />;
  const alerta = error && <div role="alert" style={{ fontSize: 15, fontWeight: 600, color: "#C23B32", lineHeight: 1.4, margin: "0 0 12px" }}>{error}</div>;

  if (paso === "lista") {
    return (
      <HojaInferior titulo="Tele conectada" onCerrar={onCerrar}>
        <div style={{ padding: "8px 8px 0", textAlign: "center" }}>
          <span style={{ width: 64, height: 64, borderRadius: 32, background: "color-mix(in srgb, #1F8A73 16%, transparent)", color: "#1F8A73", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Check size={34} /></span>
          <div style={{ fontSize: 16, lineHeight: 1.45, margin: "14px 0 18px" }}>En unos segundos la tele muestra lo que está al aire. Desde este teléfono la controlas.</div>
          <button type="button" className="wf-toque" onClick={onCerrar} style={boton}>Listo</button>
        </div>
      </HojaInferior>
    );
  }
  if (paso === "tv") {
    return (
      <HojaInferior titulo="Conecta tu Smart TV" onCerrar={onCerrar} onVolver={volver}>
        <div style={{ padding: "6px 8px 0" }}>
          <Paso n={1}>En la tele, abre el navegador de internet y entra a<br /><b style={{ fontSize: 19, color: "var(--wf-heading)", wordBreak: "break-word" }}>{direccionTv().replace(/^https?:\/\//, "")}</b></Paso>
          <Paso n={2}>Escribe aquí el número que sale en la tele</Paso>
          <input value={num} onChange={(e) => { setNum(e.target.value.replace(/\D/g, "").slice(0, 6)); setError(null); }} onKeyDown={(e) => { if (e.key === "Enter" && num.length === 6) conectarTv(); }}
            inputMode="numeric" autoComplete="one-time-code" aria-label="Número que sale en la tele" placeholder="000000"
            style={{ width: "100%", boxSizing: "border-box", height: 68, borderRadius: 18, border: "2px solid var(--wf-border)", background: "var(--wf-bg)", textAlign: "center", fontSize: 34, fontWeight: 800, letterSpacing: "0.2em", paddingLeft: "0.2em", color: "var(--wf-heading)", fontFamily: "inherit", outline: "none", margin: "0 0 14px" }} />
          {alerta}
          <button type="button" className="wf-toque" onClick={conectarTv} disabled={num.length !== 6 || ocupado} style={{ ...boton, opacity: num.length === 6 ? 1 : 0.5 }}>{ocupado ? <>{espera} Conectando…</> : enVivo ? "Conectar" : "Conectar y proyectar"}</button>
        </div>
      </HojaInferior>
    );
  }
  if (paso === "duplicar") {
    return (
      <HojaInferior titulo="Duplica tu teléfono en la tele" onCerrar={onCerrar} onVolver={volver}>
        <div style={{ padding: "6px 8px 0" }}>
          <Paso n={1}>Conecta el teléfono y la tele al <b>mismo Wi-Fi</b>.</Paso>
          {apple
            ? <Paso n={2}>Abre el <b>Centro de control</b> (baja el dedo desde la esquina de arriba, a la derecha), toca <b>Duplicar pantalla</b> y elige tu tele.</Paso>
            : <Paso n={2}>Baja el dedo desde arriba para ver los accesos rápidos, toca <b>Smart View</b>, <b>Transmitir</b> o <b>Enviar pantalla</b> (cambia según la marca) y elige tu tele.</Paso>}
          <Paso n={3}>Regresa aquí y toca el botón. Acuesta el teléfono: la letra llena la tele y la pasas tocando.</Paso>
          {alerta}
          <button type="button" className="wf-toque" onClick={verEnGrande} disabled={ocupado} style={{ ...boton, marginTop: 4 }}>{ocupado ? espera : enVivo ? "Ver en grande" : "Empezar en grande"}</button>
          <div style={{ fontSize: 14, color: "var(--wf-muted)", lineHeight: 1.45, marginTop: 12 }}>
            {apple ? "La tele necesita AirPlay o un Apple TV. Muchas Samsung, LG y Sony lo traen desde 2018 o 2019." : "Funciona con las teles que permiten recibir la pantalla del teléfono."} Antes de duplicar, silencia tus notificaciones: también se verían en la tele.
          </div>
        </div>
      </HojaInferior>
    );
  }
  return (
    <HojaInferior titulo={enVivo ? "Conecta una pantalla" : "¿Dónde lo quieres ver?"} onCerrar={onCerrar}>
      {alerta}
      {hayPantalla === true && (enVivo ? (
        <div role="status" style={{ display: "flex", alignItems: "center", gap: 10, background: "color-mix(in srgb, #1F8A73 12%, var(--wf-card))", borderRadius: 14, padding: "12px 14px", margin: "4px 4px 8px", fontSize: 15, fontWeight: 600 }}><Check size={20} color="#1F8A73" style={{ flexShrink: 0 }} /> Ya hay una pantalla conectada. Puedes sumar otra.</div>
      ) : (
        <div style={{ padding: "4px 4px 12px" }}>
          <button type="button" className="wf-toque" onClick={() => empezar()} disabled={ocupado} style={boton}>{ocupado ? espera : <Check size={20} />} Empezar en la pantalla conectada</button>
        </div>
      ))}
      <Opcion Icono={Tv} color="#E8821E" titulo="En una Smart TV" detalle="Solo con este teléfono, sin computadora" onClick={() => { setError(null); setPaso("tv"); }} disabled={ocupado} />
      <Opcion Icono={ScreenShare} color="#5661B3" titulo="Duplicar mi teléfono en la tele" detalle={apple ? "Con AirPlay, sin escribir nada en la tele" : "Con Smart View o Transmitir, sin escribir nada en la tele"} onClick={() => { setError(null); setPaso("duplicar"); }} linea disabled={ocupado} />
      {enVivo && onMasPantallas && <Opcion Icono={QrCode} color="#2F5FA8" titulo="En otra computadora, tablet o celular" detalle="Con un código QR o un enlace" onClick={() => { onCerrar(); onMasPantallas(); }} linea disabled={ocupado} />}
      {!enVivo && onComputadora && <Opcion Icono={Monitor} color="#2F5FA8" titulo="En la computadora de la iglesia" detalle="La que está conectada al proyector" onClick={() => { onCerrar(); onComputadora(); }} linea disabled={ocupado} />}
      {!enVivo && onPracticar && <Opcion Icono={Smartphone} color="#1F8A73" titulo="Solo en mi teléfono, para practicar" detalle="No sale en ninguna pantalla" onClick={() => { onCerrar(); onPracticar(); }} linea disabled={ocupado} />}
      {!enVivo && hayPantalla !== true && (
        <button type="button" onClick={() => empezar()} disabled={ocupado} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", minHeight: 48, marginTop: 6, background: "none", border: "none", color: "#2F5FA8", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>{ocupado ? espera : "Empezar ya y conectar la pantalla después"}</button>
      )}
    </HojaInferior>
  );
}
