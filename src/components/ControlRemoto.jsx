import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, ChevronDown, ChevronLeft, ChevronRight, CornerUpLeft, MonitorOff, Monitor, Smartphone, Loader2, BookOpen, ArrowLeft, Maximize2, Music, Search, Tv, WifiOff } from "lucide-react";
import { mandarComando, itemDeDiapositiva, partesAlAire } from "../lib/controlRemoto.js";
import { resumenDiapositiva } from "../lib/escenario.js";
import { buscarCanciones } from "../lib/busqueda.js";
import { serviceItemLabel, BorrarBusqueda } from "../pantallas/compartido.jsx";
import { ProjectionPanel } from "../pantallas/proyeccion.jsx";
import { BibleBrowserBody } from "../pantallas/biblia.jsx";
import ProyeccionEnGrande from "./ProyeccionEnGrande.jsx";
import { confirmDialog } from "../lib/confirm.js";
import { useBloquearAtras, useCerrarConAtras } from "../lib/atras.js";
import { gestoDeLado, useConsulta, useSinInternet, TELEFONO_ACOSTADO } from "../lib/pantallaTelefono.js";

// Si a los ESPERA_MS de una orden no cambió nada al aire, se avisa (la orden sí salió del celular).
export const ESPERA_MS = 4000;
const ESTILO_BASE = { theme: "stage", font: "elegante", fontScale: 1 };
const TOPE_CANCIONES = 80;
const SIN_ORDEN = [];

const ROJO = "#C23B32";
const VERDE = "#1F8A73";
const redondo = { width: 44, height: 44, borderRadius: 22, border: "none", background: "var(--wf-hover)", color: "var(--wf-text)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0, padding: 0, fontFamily: "inherit" };
const tarjeta = { background: "var(--wf-card)", borderRadius: 18, boxShadow: "var(--wf-sombra)" };
const botonAncho = { ...tarjeta, flex: 1, minWidth: 0, minHeight: 50, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, border: "none", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", padding: "10px 12px" };
const cinta = { fontSize: 14, lineHeight: 1.4, borderRadius: 14, padding: "10px 12px" };
const botonCinta = { flexShrink: 0, minHeight: 40, border: "none", borderRadius: 13, padding: "0 14px", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", fontSize: 14, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" };
const cortado = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const cinturon = "color-mix(in srgb, var(--wf-brand-accent) 14%, var(--wf-card))";

const vibrar = () => { try { navigator.vibrate?.(15); } catch { /* no vibra */ } };
const nombreDe = (r) => (r ? [r.titulo, r.etiqueta && r.etiqueta !== r.titulo ? r.etiqueta : ""].filter(Boolean).join(" · ") : "");
const enUnRenglon = (r) => (r?.lineas || []).slice(0, 2).join(" / ") || nombreDe(r);

// El control del culto en el teléfono. Tres formas de usarlo, con la misma pantalla:
//  * "remoto" (Eldin, 2026-11-13): otro equipo lleva la pantalla; cada toque manda una orden y ese equipo la hace.
//    Desde aquí nunca se termina el culto.
//  * "llevo" (Eldin, 2026-12-22): ESTE teléfono lleva el culto, sin computadora: hace las cosas aquí mismo (onOrden),
//    puede terminarlo y avisa si todavía no hay ninguna pantalla conectada.
//  * "practica": igual que "llevo", pero nada sale en ninguna pantalla.
// Arriba se ve la diapositiva de verdad (oscura, estilo escenario: es lo que se proyecta).
export default function ControlRemoto({
  modo = "remoto", evento, slideAlAire, slideEnGrande = null, marcaPractica = false, onEstadoVideo = null, negro = false, siguiente = null, hayMas = true, hayAntes = true,
  slides = SIN_ORDEN, library = SIN_ORDEN, liveStyle = null, hayPantalla = null, suelto = null, video = null, sonido = null, aviso = null, enGrande: enGrandeFuera = null, onEnGrande = null,
  onCerrar, onOrden = null, onTerminar = null, onPantallas = null, onTomarControl = null, onProyectarDeVerdad = null, onVolverAlOrden = null, onCancion = null,
}) {
  const llevo = modo === "llevo"; const practica = modo === "practica"; const remoto = !llevo && !practica;
  const [enviando, setEnviando] = useState(null); // acción que se está mandando
  const [error, setError] = useState(null);
  const [nota, setNota] = useState(null); // avisos cortos dentro del control (un toast taparía los botones de abajo)
  const [panel, setPanel] = useState(null); // null | "biblia" | "canciones"
  const [enGrandeAqui, setEnGrandeAqui] = useState(false);
  const enGrande = enGrandeFuera ?? enGrandeAqui; // lo puede llevar quien abre el control (así "Duplicar mi teléfono" empieza en grande)
  const setEnGrande = onEnGrande || setEnGrandeAqui;
  const [usoGrande, setUsoGrande] = useState(false); // quizá está duplicando el teléfono en la tele: no se insiste con conectar
  useEffect(() => { if (enGrande) setUsoGrande(true); }, [enGrande]);
  const [avisoPantallaOculto, setAvisoPantallaOculto] = useState(false);
  const acostado = useConsulta(TELEFONO_ACOSTADO);
  const sinInternet = useSinInternet();
  // "En grande" se abre un paso después del control, aunque se empiece ahí: así "atrás" cierra primero lo de encima.
  const [listo, setListo] = useState(false);
  useEffect(() => { setListo(true); }, []);

  // Atrás del teléfono: en el remoto y en la práctica cierra; llevando el culto NO se sale por accidente.
  useCerrarConAtras(!llevo, onCerrar);
  useBloquearAtras(llevo, () => setNota("Estás llevando el culto. Para salir de aquí sin terminarlo, toca la flecha de arriba."));
  useCerrarConAtras(!!panel, () => setPanel(null));
  useEffect(() => { if (!nota) return undefined; const t = setTimeout(() => setNota(null), 5000); return () => clearTimeout(t); }, [nota]);

  const orden = evento?.serviceOrder || SIN_ORDEN;
  const hayOrden = orden.some((it) => it.type !== "seccion");
  const alAire = resumenDiapositiva(slideAlAire);
  const luego = resumenDiapositiva(siguiente);
  const itemAlAire = itemDeDiapositiva(orden, slideAlAire);
  const partes = useMemo(() => partesAlAire(orden, slides, slideAlAire), [orden, slides, slideAlAire]);
  const estilo = liveStyle || ESTILO_BASE;

  // ¿El otro equipo obedeció? Se nota porque cambia lo que está al aire. Si pasa un rato sin ningún
  // cambio, se dice qué revisar — antes el celular no decía nada y parecía que el botón no servía.
  const [sinRespuesta, setSinRespuesta] = useState(false);
  const firma = `${slideAlAire?.slideId || ""}|${slideAlAire?.reference || ""}|${(slideAlAire?.text || "").length}|${slideAlAire?.paso || 0}|${negro ? 1 : 0}`;
  const esperaRef = useRef(null);
  useEffect(() => { clearTimeout(esperaRef.current); setSinRespuesta(false); }, [firma, modo]);
  useEffect(() => () => clearTimeout(esperaRef.current), []);

  const mandar = async (accion, { itemId = null, datos = null } = {}) => {
    setError(null); setNota(null);
    if (onOrden) { // este teléfono lleva el culto (o practica): lo hace aquí mismo
      vibrar();
      const hecha = onOrden({ accion, item_id: itemId, bloque_id: null, datos });
      if (hecha === false) setError(accion === "ir_item" ? "Esa parte todavía no tiene nada para mostrar en la pantalla." : "Eso no se pudo hacer ahora.");
      return hecha !== false;
    }
    setEnviando(itemId ? `ir:${itemId}` : accion);
    let ok = true;
    try {
      await mandarComando({ accion, itemId, datos });
      vibrar();
      clearTimeout(esperaRef.current);
      esperaRef.current = setTimeout(() => setSinRespuesta(true), ESPERA_MS);
    } catch (e) {
      ok = false;
      setError(e.message);
    }
    setEnviando(null);
    return ok;
  };
  const pasar = (dir) => {
    if (enviando) return;
    if (!remoto && !(dir > 0 ? hayMas : hayAntes)) { vibrar(); setNota(dir > 0 ? "Ya es lo último." : "Ya es lo primero."); return; }
    mandar(dir > 0 ? "siguiente" : "anterior");
  };
  // Un control de presentaciones por Bluetooth (o un teclado) también pasa las diapositivas del teléfono que las lleva.
  const pasarRef = useRef(pasar);
  pasarRef.current = pasar;
  useEffect(() => {
    if (remoto || panel) return undefined;
    const tecla = (e) => {
      if (e.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "")) return;
      const dir = ["ArrowRight", "ArrowDown", "PageDown"].includes(e.key) ? 1 : ["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key) ? -1 : 0;
      if (dir) { e.preventDefault(); pasarRef.current(dir); }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [remoto, panel]);

  const proyectarVersiculo = async (v) => {
    const ok = await mandar("biblia", { datos: { ref: v.ref, version: v.version, text: v.text, bookId: v.bookId, bookName: v.bookName, chapter: v.chapter, verseStart: v.verseStart, verseEnd: v.verseEnd } });
    if (ok) setPanel(null);
  };
  const terminar = async () => {
    if (await confirmDialog("La pantalla de proyección se va a apagar y el culto deja de estar en vivo.", { titulo: "¿Finalizar el culto en vivo?", danger: true, textoConfirmar: "Sí, finalizar" })) onTerminar?.();
  };

  // ---- Encabezado ----
  const estado = !llevo ? null
    : aviso ? { texto: aviso, color: "#2F5FA8" }
    : sinInternet ? { texto: "Sin internet", color: ROJO }
    : hayPantalla === true ? { texto: "Se ve en la pantalla", color: VERDE }
    : hayPantalla === false && !usoGrande ? { texto: "Sin pantalla", color: "#B4620F" }
    : { texto: "En vivo desde aquí", color: ROJO };
  const lados = "max(16px, env(safe-area-inset-right)) %s max(16px, env(safe-area-inset-left))";
  const encabezado = (
    <div className="wf-control-franja" style={{ flexShrink: 0, padding: `calc(${acostado ? 6 : 10}px + env(safe-area-inset-top)) ${lados.replace("%s", acostado ? "6px" : "10px")}`, borderBottom: "1px solid var(--wf-divider)", background: "var(--wf-card)" }}>
    <div className="wf-control-cabeza" style={{ display: "flex", alignItems: "center", gap: 10 }}>
      {llevo
        ? <button type="button" className="wf-toque" onClick={onCerrar} aria-label="Ocultar el control (el culto sigue al aire)" title="Ocultar (el culto sigue al aire)" style={redondo}><ChevronDown size={24} /></button>
        : <Smartphone size={20} color="var(--wf-brand-accent)" style={{ flexShrink: 0 }} />}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="wf-control-titulo" style={{ ...cortado, letterSpacing: "-0.02em", fontSize: 17, fontWeight: 700, lineHeight: 1.25, color: "var(--wf-heading)" }}>{llevo ? evento?.title || "En vivo" : practica ? "Práctica" : "Control remoto"}</div>
        {estado
          ? <div role="status" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: estado.color, marginTop: 1 }}><span className="live-dot" style={{ width: 8, height: 8, borderRadius: 4, background: estado.color, flexShrink: 0 }} /><span style={cortado}>{estado.texto}</span></div>
          : <div style={{ ...cortado, fontSize: 13, color: "var(--wf-muted)", marginTop: 1 }}>{evento?.title || "En vivo"}</div>}
      </div>
      {llevo && onPantallas && <button type="button" className="wf-toque" onClick={onPantallas} aria-label="Pantallas y TV" title="Pantallas y TV" style={redondo}><Tv size={20} /></button>}
      {llevo && onTerminar && <button type="button" className="wf-toque wf-control-terminar" onClick={terminar} style={{ ...redondo, width: "auto", padding: "0 16px", background: `color-mix(in srgb, ${ROJO} 12%, var(--wf-card))`, color: ROJO, fontSize: 14.5, fontWeight: 800 }}>Terminar</button>}
      {!llevo && <button type="button" className="wf-toque" onClick={onCerrar} aria-label={practica ? "Salir de la práctica" : "Cerrar control remoto"} style={redondo}><X size={20} /></button>}
    </div>
    </div>
  );

  // ---- Avisos ----
  const alerta = error && <div role="alert" style={{ ...cinta, color: ROJO, background: `${ROJO}14`, fontWeight: 600 }}>{error}</div>;
  const avisos = (
    <>
      {practica && (
        <div style={{ ...cinta, display: "flex", alignItems: "center", gap: 10, background: "color-mix(in srgb, #1F8A73 12%, var(--wf-card))" }}>
          <span style={{ flex: 1, minWidth: 0 }}>Practica con confianza: nada de esto sale en ninguna pantalla.</span>
          {onProyectarDeVerdad && <button type="button" className="wf-toque" onClick={onProyectarDeVerdad} style={botonCinta}>Proyectar</button>}
        </div>
      )}
      {sinInternet && !practica && (
        <div role="status" style={{ ...cinta, display: "flex", gap: 10, background: cinturon }}>
          <WifiOff size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{llevo ? "Te quedaste sin internet. La pantalla sigue con lo último que recibió y se pone al día sola cuando vuelva la señal." : "Te quedaste sin internet. Desde aquí no se puede mover la pantalla hasta que vuelva la señal."}</span>
        </div>
      )}
      {llevo && hayPantalla === false && !sinInternet && !avisoPantallaOculto && !usoGrande && (
        <div role="status" style={{ ...cinta, display: "flex", alignItems: "center", gap: 10, background: cinturon }}>
          <b style={{ flex: 1, minWidth: 0 }}>Todavía no se ve en ninguna pantalla.</b>
          {onPantallas && <button type="button" className="wf-toque" onClick={onPantallas} style={botonCinta}>Conectar</button>}
          <button type="button" onClick={() => setAvisoPantallaOculto(true)} aria-label="Ocultar este aviso" style={{ ...redondo, width: 36, height: 40, background: "transparent", color: "var(--wf-muted)", marginRight: -6 }}><X size={18} /></button>
        </div>
      )}
      {alerta}
      {sinRespuesta && !error && remoto && (
        <div role="status" style={{ ...cinta, background: cinturon }}>
          No se vio ningún cambio en la pantalla. Si ya estabas en la primera o la última diapositiva, es normal. Si no, revisa que el equipo que lleva la pantalla tenga internet y WorshipFlow abierto en el culto.
          {onTomarControl && <button type="button" className="wf-toque" onClick={onTomarControl} style={{ ...botonCinta, display: "block", marginTop: 8 }}>Llevar la pantalla desde este teléfono</button>}
        </div>
      )}
      {nota && <div role="status" style={{ ...cinta, background: "var(--wf-hover)", fontWeight: 600 }}>{nota}</div>}
    </>
  );

  // ---- Lo que está al aire ----
  const marco = useRef(null);
  const toque = useRef(null);
  const mover = (x, suave) => {
    if (!marco.current) return;
    marco.current.style.transition = suave ? "transform .24s cubic-bezier(.22,.8,.3,1)" : "none";
    marco.current.style.transform = x ? `translateX(${x}px)` : "none";
  };
  const gesto = {
    onTouchStart: (e) => { toque.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; },
    onTouchMove: (e) => { const t = toque.current; if (!t) return; const dx = e.touches[0].clientX - t.x; if (Math.abs(dx) > Math.abs(e.touches[0].clientY - t.y)) mover(dx * 0.35, false); },
    onTouchEnd: (e) => { const t = toque.current; toque.current = null; mover(0, true); if (!t) return; const f = e.changedTouches[0]; const lado = gestoDeLado(f.clientX - t.x, f.clientY - t.y); if (lado) pasar(lado); },
    onTouchCancel: () => { toque.current = null; mover(0, true); },
  };
  const vista = (
    <div {...gesto} style={{ touchAction: "pan-y", flexShrink: 0 }}>
      <div ref={marco} role="group" aria-label="Lo que está al aire" style={{ position: "relative", width: "100%", aspectRatio: "16/9", borderRadius: 18, overflow: "hidden", background: "#0E141C", color: "#fff", display: "flex" }}>
        {slideAlAire ? (
          <div style={{ position: "absolute", inset: 0, zIndex: 0, display: "flex", opacity: negro ? 0.28 : 1, transition: "opacity .25s", pointerEvents: "none" }}>
            <ProjectionPanel slide={slideAlAire} blanked={false} split={false} liveStyle={estilo} thumbnail limpia transicion />
          </div>
        ) : <div style={{ margin: "auto", padding: 20, textAlign: "center", fontSize: 15, lineHeight: 1.45, opacity: 0.75 }}>{remoto ? "Nada al aire todavía" : "Nada en la pantalla todavía. Elige abajo qué mostrar."}</div>}
        {negro && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: 15, fontWeight: 800 }}><MonitorOff size={18} /> Pantalla en negro</div>}
        {slideAlAire && <button type="button" className="wf-toque" onClick={() => setEnGrande(true)} aria-label="Ver en grande" title="Ver en grande" style={{ position: "absolute", zIndex: 1, right: 8, bottom: 8, width: 44, height: 44, borderRadius: 22, border: "none", background: "rgba(10,16,24,.5)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0 }}><Maximize2 size={18} /></button>}
      </div>
    </div>
  );
  // La parte que va siempre queda a la vista en su fila, sin mover el resto de la pantalla.
  const filaPartes = useRef(null);
  const parteActiva = partes.findIndex((p) => p.activa);
  useEffect(() => {
    const fila = filaPartes.current; const boton = fila?.children?.[parteActiva];
    if (boton && fila.scrollWidth > fila.clientWidth) fila.scrollTo?.({ left: boton.offsetLeft - (fila.clientWidth - boton.offsetWidth) / 2, behavior: "smooth" });
  }, [parteActiva, partes.length]);
  const nombreAlAire = nombreDe(alAire) || suelto;
  const detalleAlAire = (
    <>
      {nombreAlAire && (
        <div style={{ flexShrink: 0, display: "flex", alignItems: "baseline", gap: 8, minWidth: 0, padding: "0 2px" }}>
          <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: 0.5, color: practica ? VERDE : ROJO, flexShrink: 0 }}>{practica ? "PRÁCTICA" : "AL AIRE"}</span>
          <span style={{ ...cortado, fontSize: 15, fontWeight: 700, color: "var(--wf-heading)" }}>{nombreAlAire}</span>
        </div>
      )}
      {partes.length > 1 && (
        <div ref={filaPartes} role="group" aria-label="Partes de la canción" style={{ position: "relative", flexShrink: 0, display: "flex", gap: 8, overflowX: "auto", scrollbarWidth: "none", padding: "2px 16px", margin: acostado ? "0 -4px" : "0 -16px" }}>
          {partes.map((p) => (
            <button key={p.destino} type="button" className="wf-toque" onClick={() => mandar("ir_item", { itemId: p.destino })} disabled={!!enviando} aria-label={`Ir a ${p.nombre || p.corto}`} aria-pressed={p.activa}
              style={{ flexShrink: 0, minWidth: 52, height: 44, borderRadius: 14, border: "none", padding: "0 14px", fontSize: 15, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", background: p.activa ? "var(--wf-brand-accent)" : "var(--wf-card)", color: p.activa ? "var(--wf-on-brand-accent)" : "var(--wf-text)", boxShadow: p.activa ? "none" : "var(--wf-sombra)" }}>{p.corto}</button>
          ))}
        </div>
      )}
      {(luego || (!remoto && slideAlAire && !hayMas)) && (
        <div style={{ flexShrink: 0, display: "flex", alignItems: "baseline", gap: 8, minWidth: 0, fontSize: 14, color: "var(--wf-muted)", padding: "0 2px" }}>
          <b style={{ flexShrink: 0 }}>Sigue</b>
          <span style={cortado}>{luego ? enUnRenglon(luego) : "nada más, esto es lo último"}</span>
        </div>
      )}
    </>
  );

  // ---- Qué más se puede poner ----
  const acciones = (
    <>
      {suelto && !itemAlAire && onVolverAlOrden && hayOrden && (
        <button type="button" className="wf-toque" onClick={() => { vibrar(); onVolverAlOrden(); }} style={{ ...botonAncho, flex: "none", color: "var(--wf-text)" }}><CornerUpLeft size={18} /> Volver al orden del culto</button>
      )}
      {video}
      {sonido}
      <div style={{ flexShrink: 0, display: "flex", gap: 10 }}>
        <button type="button" className="wf-toque" onClick={() => { setError(null); setPanel("biblia"); }} disabled={!!enviando} style={{ ...botonAncho, color: "#2F5FA8" }}><BookOpen size={18} /> {onCancion ? "Versículo" : "Versículo de la Biblia"}</button>
        {onCancion && <button type="button" className="wf-toque" onClick={() => { setError(null); setPanel("canciones"); }} style={{ ...botonAncho, color: VERDE }}><Music size={18} /> Canción</button>}
      </div>
      {hayOrden && (
        <div>
          <div style={{ fontSize: 15, fontWeight: 800, color: "var(--wf-heading)", margin: "4px 2px 8px" }}>Ir a</div>
          <div style={{ ...tarjeta, overflow: "hidden" }}>
            {orden.map((it, i) => {
              if (it.type === "seccion") return <div key={it.id} style={{ ...cortado, fontSize: 12.5, fontWeight: 700, color: "var(--wf-muted)", padding: "12px 16px 4px", borderTop: i ? "1px solid var(--wf-divider)" : "none" }}>{serviceItemLabel(it, library)}</div>;
              const activo = itemAlAire?.id === it.id;
              const trasTitulo = !i || orden[i - 1].type === "seccion";
              return (
                <button key={it.id} type="button" onClick={() => mandar("ir_item", { itemId: it.id })} disabled={!!enviando}
                  style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 48, textAlign: "left", border: "none", borderTop: trasTitulo ? "none" : "1px solid var(--wf-divider)", background: activo ? "color-mix(in srgb, var(--wf-brand-accent) 12%, transparent)" : "transparent", padding: "10px 16px", cursor: "pointer", color: "var(--wf-text)", fontFamily: "inherit", fontSize: 15, fontWeight: activo ? 700 : 500, touchAction: "manipulation" }}>
                  <span style={{ flex: 1, minWidth: 0, ...cortado }}>{serviceItemLabel(it, library)}</span>
                  {activo && <span style={{ fontSize: 11, fontWeight: 800, color: practica ? VERDE : ROJO, flexShrink: 0 }}>{practica ? "AQUÍ VAS" : "AL AIRE"}</span>}
                  {enviando === `ir:${it.id}` && <Loader2 size={15} style={{ animation: "spin 1s linear infinite", flexShrink: 0 }} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div style={{ fontSize: 13, color: "var(--wf-muted)", textAlign: "center", lineHeight: 1.45, padding: "2px 8px" }}>
        {llevo ? "La pantalla la lleva este teléfono: tenlo con batería y con internet hasta el final."
          : practica ? "Cuando termines, cierra con la X de arriba."
          : "Otro equipo lleva la pantalla y hace cada cambio. Desde aquí no se termina el culto."}
        {remoto && onTomarControl && !sinRespuesta && <button type="button" onClick={onTomarControl} style={{ display: "block", margin: "2px auto 0", minHeight: 40, background: "none", border: "none", color: "#2F5FA8", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Llevar la pantalla desde este teléfono</button>}
      </div>
    </>
  );

  // Mando fijo abajo, al alcance del pulgar (rediseño de la consola, 2026-11-14): Negro, Anterior y Siguiente no se
  // van con el scroll de la lista "Ir a".
  const grande = { height: acostado ? 52 : 68, display: "flex", alignItems: "center", justifyContent: "center", gap: 4, border: "none", borderRadius: 20, padding: "0 8px", fontSize: 17, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", minWidth: 0 };
  const cargando = <Loader2 size={20} style={{ animation: "spin 1s linear infinite" }} />;
  const mando = (
    <div className="wf-control-franja" style={{ flexShrink: 0, padding: `${acostado ? 8 : 12}px ${lados.replace("%s", `calc(${acostado ? 8 : 14}px + env(safe-area-inset-bottom))`)}`, background: "var(--wf-card)", borderRadius: "22px 22px 0 0", boxShadow: "0 -2px 14px rgba(22,50,79,0.10)" }}>
    <div className="wf-control-mando" style={{ display: "flex", gap: 10 }}>
      <button type="button" className="wf-toque" onClick={() => mandar("negro")} disabled={!!enviando} aria-pressed={negro} aria-label={negro ? "Volver a mostrar" : "Pantalla en negro"}
        style={{ ...grande, width: 78, flexShrink: 0, flexDirection: "column", gap: 3, fontSize: 12.5, fontWeight: 700, background: negro ? ROJO : "var(--wf-hover)", color: negro ? "#fff" : "var(--wf-text)" }}>
        {enviando === "negro" ? cargando : negro ? <Monitor size={20} /> : <MonitorOff size={20} />}{negro ? "Mostrar" : "Negro"}
      </button>
      <button type="button" className="wf-toque" onClick={() => pasar(-1)} disabled={!!enviando} aria-label="Diapositiva anterior" style={{ ...grande, flex: 1, background: "var(--wf-hover)", color: "var(--wf-text)", opacity: hayAntes ? 1 : 0.5 }}>
        {enviando === "anterior" ? cargando : <ChevronLeft size={22} style={{ flexShrink: 0 }} />} <span className="wf-control-anterior">Anterior</span>
      </button>
      <button type="button" className="wf-toque" onClick={() => pasar(1)} disabled={!!enviando} aria-label="Diapositiva siguiente" style={{ ...grande, flex: 1.45, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", opacity: hayMas ? 1 : 0.5 }}>
        Siguiente {enviando === "siguiente" ? cargando : <ChevronRight size={22} style={{ flexShrink: 0 }} />}
      </button>
    </div>
    </div>
  );

  const columna = { display: "flex", flexDirection: "column", gap: 12, minWidth: 0 };
  return createPortal(
    <div className="wf-control wf-entera" role="dialog" aria-label={llevo ? "Control del culto" : practica ? "Práctica del culto" : "Control remoto de las diapositivas"} style={{ position: "fixed", inset: 0, zIndex: 70, background: "var(--wf-bg)", color: "var(--wf-text)", display: "flex", flexDirection: "column" }}>
      {encabezado}
      {panel && (
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", padding: "8px 16px 0" }}>
          <button type="button" onClick={() => setPanel(null)} style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 8, minHeight: 44, background: "none", border: "none", color: "var(--wf-text)", fontFamily: "inherit", fontSize: 15, fontWeight: 700, cursor: "pointer", padding: 0 }}><ArrowLeft size={20} /> Volver al control</button>
          {panel === "biblia" && (
            <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "6px 0 calc(16px + env(safe-area-inset-bottom))" }}>
              {alerta && <div style={{ marginBottom: 10 }}>{alerta}</div>}
              <BibleBrowserBody onAdd={proyectarVersiculo} submitLabel={enviando ? "Enviando…" : practica ? "Mostrar" : "Proyectar"} amplio />
            </div>
          )}
          {panel === "canciones" && <ElegirCancion library={library} orden={orden} boton={practica ? "Mostrar" : "Proyectar"} onElegir={(c) => { if (onCancion(c) !== false) { vibrar(); setPanel(null); } }} />}
        </div>
      )}
      {!panel && (acostado ? (
        <div style={{ flex: 1, minHeight: 0, display: "flex", gap: 16, padding: `10px ${lados.replace("%s", "0")}` }}>
          <div style={{ flex: "0 0 46%", overflowY: "auto", ...columna, gap: 8, paddingBottom: 10 }}>{vista}{detalleAlAire}</div>
          <div style={{ flex: 1, overflowY: "auto", ...columna, paddingBottom: 14 }}>{avisos}{acciones}</div>
        </div>
      ) : (
        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden", padding: "14px 16px 20px", ...columna }}>{avisos}{vista}{detalleAlAire}{acciones}</div>
      ))}
      {!panel && mando}
      {listo && enGrande && slideAlAire && (
        <ProyeccionEnGrande slide={slideEnGrande || slideAlAire} negro={negro} liveStyle={estilo} marcaPractica={marcaPractica} onAvanzar={pasar} onEstadoVideo={onEstadoVideo} onCerrar={() => setEnGrande(false)} />
      )}
    </div>,
    document.body
  );
}

// Una canción del cancionero, ya: buscarla y tocarla. En orden alfabético.
function ElegirCancion({ library, orden, boton, onElegir }) {
  const [busqueda, setBusqueda] = useState("");
  const enElCulto = useMemo(() => new Set((orden || []).filter((it) => it.type === "cancion").map((it) => it.songId)), [orden]);
  const ordenadas = useMemo(() => library.slice().sort((a, b) => (a.title || "").localeCompare(b.title || "", "es", { sensitivity: "base" })), [library]);
  const lista = useMemo(() => buscarCanciones(ordenadas, busqueda), [ordenadas, busqueda]);
  return (
    <>
      <div style={{ position: "relative", flexShrink: 0, margin: "4px 0 10px" }}>
        <Search size={18} color="var(--wf-muted)" style={{ position: "absolute", left: 14, top: 15, pointerEvents: "none" }} />
        <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar canción" aria-label="Buscar canción" autoComplete="off"
          style={{ width: "100%", boxSizing: "border-box", height: 48, borderRadius: 16, border: "1px solid var(--wf-border)", background: "var(--wf-card)", color: "var(--wf-text)", fontSize: 16, fontFamily: "inherit", padding: "0 44px 0 42px", outline: "none" }} />
        <BorrarBusqueda valor={busqueda} onBorrar={() => setBusqueda("")} />
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", paddingBottom: "calc(16px + env(safe-area-inset-bottom))" }}>
        {!lista.length && <div style={{ fontSize: 15, color: "var(--wf-muted)", textAlign: "center", padding: "28px 12px", lineHeight: 1.45 }}>{library.length ? "No encontramos esa canción. Prueba con otra palabra." : "Tu cancionero todavía está vacío."}</div>}
        {lista.length > 0 && (
          <div style={{ ...tarjeta, overflow: "hidden" }}>
            {lista.slice(0, TOPE_CANCIONES).map((c, i) => (
              <button key={c.id} type="button" onClick={() => onElegir(c)} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 58, textAlign: "left", border: "none", borderTop: i ? "1px solid var(--wf-divider)" : "none", background: "transparent", padding: "8px 14px", cursor: "pointer", color: "var(--wf-text)", fontFamily: "inherit", touchAction: "manipulation" }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", ...cortado, fontSize: 15.5, fontWeight: 700 }}>{c.title}</span>
                  {(c.artist || enElCulto.has(c.id)) && <span style={{ display: "block", ...cortado, fontSize: 13, color: "var(--wf-muted)" }}>{[c.artist, enElCulto.has(c.id) ? "en este culto" : ""].filter(Boolean).join(" · ")}</span>}
                </span>
                <span aria-hidden style={{ flexShrink: 0, fontSize: 13.5, fontWeight: 800, color: "var(--wf-on-brand-accent)", background: "var(--wf-brand-accent)", borderRadius: 12, padding: "8px 12px" }}>{boton}</span>
              </button>
            ))}
          </div>
        )}
        {lista.length > TOPE_CANCIONES && <div style={{ fontSize: 14, color: "var(--wf-muted)", textAlign: "center", padding: "14px 0" }}>Escribe el nombre para ver las demás.</div>}
      </div>
    </>
  );
}
