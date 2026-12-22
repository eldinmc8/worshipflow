import { useEffect, useState } from "react";
import { CheckCircle2, Circle, ChevronRight, Globe, FileUp, ClipboardPaste, MessageCircle, Monitor, Play, X } from "lucide-react";
import { leerPreparar, marcarPreparar } from "../lib/prepararCulto.js";
import { WHATSAPP_SOPORTE } from "../lib/soporte.js";
import AbrirEnComputadora from "./AbrirEnComputadora.jsx";

// Tarjeta "Prepara tu próximo culto" en Inicio (Eldin, 2026-12-20). Ver lib/prepararCulto.js.
// Se ve abierto solo el primer paso que falta, con sus botones; los demás quedan en una línea.
const botonAccion = { display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left", border: "1px solid var(--wf-border)", background: "var(--wf-card)", borderRadius: 12, padding: "10px 12px", fontSize: 14, fontWeight: 700, color: "var(--wf-text)", cursor: "pointer", fontFamily: "inherit", textDecoration: "none", boxSizing: "border-box" };

export function enlaceListaDeCanciones(iglesiaNombre) {
  const texto = `Hola, soy de ${iglesiaNombre || "mi iglesia"} y quiero ayuda para cargar nuestras canciones en WorshipFlow. Esta es nuestra lista:\n`;
  return `https://wa.me/${WHATSAPP_SOPORTE}?text=${encodeURIComponent(texto)}`;
}

// Lo que este equipo recuerda (ya lo mandó a la computadora, ya proyectó, la ocultó). Lo usa Inicio para saber si la
// tarjeta se ve y, mientras se ve, esconder los avisos que estorban al empezar.
export function useRecordadoPreparar(iglesiaId, enVivo) {
  const [recordado, setRecordado] = useState(() => leerPreparar(iglesiaId));
  useEffect(() => { setRecordado(leerPreparar(iglesiaId)); }, [iglesiaId]);
  // Un culto al aire (en cualquier equipo de la iglesia) cuenta como "ya proyectó".
  useEffect(() => { if (iglesiaId && enVivo && !recordado.proyecto) setRecordado(marcarPreparar(iglesiaId, "proyecto")); }, [enVivo, recordado.proyecto, iglesiaId]);
  return [recordado, (que) => setRecordado(marcarPreparar(iglesiaId, que))];
}

export default function PrepararCulto({ pasos, evento, onMarcar, iglesiaNombre, miCorreo = "", esComputadora, onBuscarInternet, onImportar, onNuevaCancion, onAbrirEvento, onIrAEventos, onProbarProyeccion, onProyectar = null }) {
  const [abrirEnPc, setAbrirEnPc] = useState(false);
  const hechos = pasos.filter((p) => p.hecho).length;
  const actual = pasos.find((p) => !p.hecho);

  const acciones = {
    canciones: (
      <>
        <button onClick={onBuscarInternet} style={botonAccion}><Globe size={17} color="#2F5FA8" /> Buscar en internet (letra y acordes)</button>
        <button onClick={onImportar} style={botonAccion}><FileUp size={17} color="#5661B3" /> Importar archivos (Holyrics, ProPresenter, PDF…)</button>
        <button onClick={onNuevaCancion} style={botonAccion}><ClipboardPaste size={17} color="#B15EA0" /> Escribir o pegar una canción</button>
        <a href={enlaceListaDeCanciones(iglesiaNombre)} target="_blank" rel="noopener noreferrer" style={{ ...botonAccion, color: "#1F8A73", borderColor: "rgba(31,138,115,0.35)" }}>
          <MessageCircle size={17} color="#1F8A73" /> Mándanos tu lista por WhatsApp y te ayudamos
        </a>
      </>
    ),
    culto: (
      <>
        {evento && <button onClick={() => onAbrirEvento(evento.id)} style={botonAccion}><ChevronRight size={17} color="var(--wf-brand-accent)" /> Abrir “{evento.title}”</button>}
        <button onClick={onIrAEventos} style={botonAccion}><ChevronRight size={17} color="var(--wf-brand-accent)" /> Crear mi culto en Eventos</button>
      </>
    ),
    computadora: (
      <button onClick={() => setAbrirEnPc(true)} style={botonAccion}><Monitor size={17} color="var(--wf-brand-accent)" /> Mandar el enlace a la computadora</button>
    ),
    proyectar: (
      <>
        {evento && <button onClick={() => onAbrirEvento(evento.id)} style={botonAccion}><Play size={17} color="var(--wf-brand-accent)" /> Abrir mi culto e iniciarlo</button>}
        {esComputadora && onProbarProyeccion && <button onClick={onProbarProyeccion} style={botonAccion}><Monitor size={17} color="#5661B3" /> Probar cómo se ve en la pantalla</button>}
        {!esComputadora && evento && onProyectar && <button onClick={() => onProyectar(evento.id)} style={botonAccion}><Monitor size={17} color="#5661B3" /> Elegir dónde verlo: la tele, la computadora…</button>}
      </>
    ),
  };

  return (
    <div style={{ background: "var(--wf-card)", borderRadius: 20, boxShadow: "0 1px 3px rgba(22,50,79,0.08)", padding: 16, marginBottom: 16, border: "1.5px solid color-mix(in srgb, var(--wf-brand-accent) 35%, transparent)" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 800, color: "var(--wf-text)", letterSpacing: "-0.01em" }}>Prepara tu próximo culto</div>
          <div style={{ fontSize: 13, color: "var(--wf-muted)", marginTop: 2 }}>{hechos} de {pasos.length} listos · así llegas al domingo con todo en la pantalla</div>
        </div>
        <button onClick={() => onMarcar("oculta")} aria-label="Ocultar Prepara tu próximo culto" title="Ocultar"
          style={{ background: "transparent", border: "none", cursor: "pointer", color: "var(--wf-faint)", padding: 4, display: "flex" }}><X size={16} /></button>
      </div>
      <div style={{ height: 6, borderRadius: 3, background: "var(--wf-hover)", margin: "12px 0 6px", overflow: "hidden" }}>
        <div style={{ width: `${(hechos / pasos.length) * 100}%`, height: "100%", background: "var(--wf-brand-accent)", transition: "width .3s" }} />
      </div>
      {pasos.map((p, i) => {
        const abierto = p === actual;
        return (
          <div key={p.clave} style={{ borderTop: i ? "1px solid var(--wf-divider)" : "none", padding: "10px 0" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {p.hecho ? <CheckCircle2 size={20} color="#1F8A73" style={{ flexShrink: 0 }} /> : <Circle size={20} color={abierto ? "var(--wf-brand-accent)" : "var(--wf-faint)"} style={{ flexShrink: 0 }} />}
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 15, fontWeight: abierto ? 800 : 600, color: p.hecho ? "var(--wf-muted)" : "var(--wf-text)" }}>{i + 1}. {p.titulo}</span>
                <span style={{ display: "block", fontSize: 12.5, color: "var(--wf-muted)", marginTop: 1 }}>{p.detalle}</span>
              </span>
            </div>
            {abierto && <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10, paddingLeft: 30 }}>{acciones[p.clave]}</div>}
          </div>
        );
      })}
      {abrirEnPc && (
        <AbrirEnComputadora correo={miCorreo} queAbrir={evento ? `“${evento.title}” en Eventos` : ""}
          onClose={() => { setAbrirEnPc(false); onMarcar("computadora"); }} />
      )}
    </div>
  );
}
