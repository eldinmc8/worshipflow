import { useState } from "react";
import { CheckCircle2, ChevronRight, ClipboardPaste, FileUp, Globe, ListMusic, MessageCircle, Music, Play, UserPlus, X } from "lucide-react";
import MiniPantalla from "./MiniPantalla.jsx";
import HojaInferior from "./HojaInferior.jsx";
import { esCultoDemo } from "../lib/guiaCultoDemo.js";
import { enlaceListaDeCanciones } from "./PrepararCulto.jsx";

const cuadro = (color) => ({ width: 42, height: 42, borderRadius: 13, background: `${color}1c`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 });
const fila = { display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 64, textAlign: "left", border: "none", background: "transparent", padding: "9px 14px", cursor: "pointer", fontFamily: "inherit", color: "var(--wf-text)", textDecoration: "none", boxSizing: "border-box" };

function Fila({ Icono, color, titulo, detalle, hecho = false, linea = false, href = null, onClick }) {
  const contenido = (
    <>
      <span style={cuadro(hecho ? "#1F8A73" : color)}>{hecho ? <CheckCircle2 size={21} color="#1F8A73" /> : <Icono size={21} color={color} />}</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 16, fontWeight: 700, lineHeight: 1.25, color: hecho ? "var(--wf-muted)" : "var(--wf-text)" }}>{titulo}</span>
        <span style={{ display: "block", fontSize: 14, color: "var(--wf-muted)", marginTop: 2, lineHeight: 1.35 }}>{detalle}</span>
      </span>
      <ChevronRight size={18} color="var(--wf-faint)" style={{ flexShrink: 0 }} />
    </>
  );
  const estilo = { ...fila, borderTop: linea ? "1px solid var(--wf-divider)" : "none" };
  return href
    ? <a className="wf-toque" href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} style={estilo}>{contenido}</a>
    : <button type="button" className="wf-toque" onClick={onClick} style={estilo}>{contenido}</button>;
}

// Lo primero que ve en el teléfono quien acaba de crear su iglesia (Eldin, 2026-12-22): su culto en la pantalla, ya
// andando, y un botón para proyectarlo. Antes veía una lista de tareas que terminaba en "se hace desde la computadora".
// Usa los mismos pasos de "Prepara tu próximo culto" (lib/prepararCulto.js), sin el de la computadora.
// - slides: las diapositivas de ese culto. onProyectar(id) abre "¿Dónde lo quieres ver?".
export default function PrimerCulto({
  evento, slides = [], liveStyle = null, pasos = [], yaProyecto = false, equipoInvitado = false, quieta = false, iglesiaNombre = "",
  onProyectar, onAbrirEvento, onIrAEventos, onBuscarInternet, onImportar, onNuevaCancion, onInvitar, onOcultar,
}) {
  const [comoCanciones, setComoCanciones] = useState(false);
  const canciones = pasos.find((p) => p.clave === "canciones");
  const culto = pasos.find((p) => p.clave === "culto");
  const deEjemplo = esCultoDemo(evento);
  const titulo = yaProyecto ? "Ya lo viste en la pantalla" : deEjemplo ? "Así se ve tu culto en la pantalla" : `Así se ve “${evento.title}”`;
  const detalle = yaProyecto ? (canciones?.hecho && culto?.hecho ? "Proyéctalo cuando quieras." : "Ahora hazlo tuyo: pon tus canciones y arma tu próximo culto.")
    : deEjemplo ? "Te dejamos uno de ejemplo listo. Pruébalo ahora en tu iglesia o en la tele de tu casa."
    : "Míralo ahora en la pantalla de tu iglesia o en la tele de tu casa.";
  const elegir = (hacer) => () => { setComoCanciones(false); hacer?.(); };

  return (
    <>
      <div style={{ background: "var(--wf-card)", borderRadius: 24, boxShadow: "0 1px 3px rgba(22,50,79,0.08), 0 12px 32px rgba(22,50,79,0.09)", padding: 12, marginBottom: 20 }}>
        <MiniPantalla slides={slides} liveStyle={liveStyle} quieta={quieta || comoCanciones} />
        <div style={{ padding: "11px 6px 5px" }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
            <div style={{ flex: 1, minWidth: 0, fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em", color: "var(--wf-heading)", lineHeight: 1.2, overflowWrap: "anywhere" }}>{titulo}</div>
            <button type="button" onClick={onOcultar} aria-label="Ocultar esta tarjeta" title="Ocultar" style={{ width: 44, height: 44, margin: "-9px -8px -9px 0", border: "none", background: "transparent", color: "var(--wf-faint)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}><X size={18} /></button>
          </div>
          <div style={{ fontSize: 15, color: "var(--wf-muted)", marginTop: 6, lineHeight: 1.45 }}>{detalle}</div>
          {onProyectar && (
            <button type="button" className="wf-toque" onClick={() => onProyectar(evento.id)}
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 9, width: "100%", minHeight: yaProyecto ? 50 : 56, marginTop: 15, borderRadius: 17, fontSize: yaProyecto ? 16 : 17.5, fontWeight: 800, fontFamily: "inherit", cursor: "pointer", ...(yaProyecto ? { border: "1.5px solid var(--wf-border)", background: "var(--wf-card)", color: "var(--wf-heading)" } : { border: "none", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", boxShadow: "0 8px 20px color-mix(in srgb, var(--wf-brand-accent) 32%, transparent)" }) }}>
              <Play size={19} fill="currentColor" /> {yaProyecto ? "Proyectarlo otra vez" : "Proyectarlo ahora"}
            </button>
          )}
        </div>
      </div>

      <div style={{ fontSize: 17, fontWeight: 800, color: "var(--wf-heading)", margin: "0 4px 9px", letterSpacing: "-0.01em" }}>Hazlo tuyo</div>
      <div style={{ background: "var(--wf-card)", borderRadius: 20, boxShadow: "var(--wf-sombra)", padding: "4px 0", marginBottom: 20 }}>
        <Fila Icono={Music} color="#B15EA0" titulo="Pon tus canciones" detalle={canciones?.hecho ? canciones.detalle : "Búscalas, pégalas o mándanos tu lista"} hecho={canciones?.hecho} onClick={() => setComoCanciones(true)} />
        <Fila Icono={ListMusic} color="#5661B3" titulo="Arma tu próximo culto" detalle={culto?.hecho ? culto.detalle : deEjemplo ? "Cambia las canciones de ejemplo por las tuyas" : "Ponle tus canciones"} hecho={culto?.hecho} linea onClick={() => (evento ? onAbrirEvento(evento.id) : onIrAEventos?.())} />
        <Fila Icono={UserPlus} color="#1F8A73" titulo="Invita a tu equipo" detalle={equipoInvitado ? "Ya no estás solo en tu iglesia" : "Músicos, predicador y multimedia"} hecho={equipoInvitado} linea onClick={onInvitar} />
      </div>

      {comoCanciones && (
        <HojaInferior titulo="Pon tus canciones" onCerrar={() => setComoCanciones(false)}>
          <Fila Icono={Globe} color="#2F5FA8" titulo="Buscar en internet" detalle="Trae la letra y los acordes" onClick={elegir(onBuscarInternet)} />
          <Fila Icono={ClipboardPaste} color="#B15EA0" titulo="Escribir o pegar una canción" detalle="La letra que ya tienes" linea onClick={elegir(onNuevaCancion)} />
          <Fila Icono={FileUp} color="#5661B3" titulo="Importar archivos" detalle="De Holyrics, ProPresenter, PDF o Word" linea onClick={elegir(onImportar)} />
          <Fila Icono={MessageCircle} color="#1F8A73" titulo="Mándanos tu lista por WhatsApp" detalle="Te ayudamos a cargarlas" linea href={enlaceListaDeCanciones(iglesiaNombre)} onClick={() => setComoCanciones(false)} />
        </HojaInferior>
      )}
    </>
  );
}
