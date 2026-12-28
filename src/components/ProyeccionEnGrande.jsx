import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RotateCw, X } from "lucide-react";
import { ProjectionPanel } from "../pantallas/proyeccion.jsx";
import { useCerrarConAtras } from "../lib/atras.js";
import { gestoDeLado, useConsulta } from "../lib/pantallaTelefono.js";
import MarcaPractica from "./MarcaPractica.jsx";

const AVISO_MS = 4500;
const ZONA_SALIR = 64; // tocar aquí arriba vuelve a mostrar la X, no pasa la diapositiva

// "Ver en grande" (2026-12-22): el teléfono muestra lo mismo que la pantalla de la iglesia, a pantalla completa. Sirve
// para dos cosas: practicar, y proyectar duplicando el teléfono en la tele (AirPlay en iPhone, Smart View o Transmitir
// en Android), sin número ni instalar nada en la tele. Tocar pasa a la siguiente (a la izquierda, la anterior). Los
// botones se quitan solos: si se está duplicando, la congregación no debe verlos.
export default function ProyeccionEnGrande({ slide, negro = false, liveStyle, marcaPractica = false, onAvanzar, onEstadoVideo = null, onCerrar }) {
  useCerrarConAtras(true, onCerrar);
  const dePie = useConsulta("(orientation: portrait)");
  const [conBotones, setConBotones] = useState(true);
  const reloj = useRef(null);
  const mostrarBotones = () => {
    setConBotones(true);
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => setConBotones(false), AVISO_MS);
  };
  useEffect(() => { mostrarBotones(); return () => clearTimeout(reloj.current); }, [dePie]);

  // Android: pantalla completa de verdad y acostada. En iPhone el navegador no lo permite: ahí se acuesta el teléfono.
  const cerrarRef = useRef(onCerrar);
  cerrarRef.current = onCerrar;
  useEffect(() => {
    const raiz = document.documentElement;
    let completa = false; let vivo = true;
    if (raiz.requestFullscreen && !document.fullscreenElement) {
      Promise.resolve(raiz.requestFullscreen({ navigationUI: "hide" }))
        .then(() => { completa = true; if (!vivo) { document.exitFullscreen?.()?.catch?.(() => {}); return; } window.screen?.orientation?.lock?.("landscape")?.catch?.(() => {}); })
        .catch(() => {});
    }
    // Si la persona sale de la pantalla completa con "atrás", también sale de aquí.
    const alCambiar = () => { if (completa && !document.fullscreenElement && vivo) cerrarRef.current?.(); };
    document.addEventListener("fullscreenchange", alCambiar);
    return () => {
      vivo = false;
      document.removeEventListener("fullscreenchange", alCambiar);
      try { window.screen?.orientation?.unlock?.(); } catch { /* no lo tiene */ }
      if (completa && document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {});
    };
  }, []);

  const toque = useRef(null);
  const alSoltar = (x, y) => {
    const t = toque.current;
    toque.current = null;
    if (!t) return;
    const lado = gestoDeLado(x - t.x, y - t.y);
    if (lado) { onAvanzar?.(lado); return; }
    if (Math.abs(x - t.x) > 14 || Math.abs(y - t.y) > 14) return; // se movió sin decidirse
    if (y < ZONA_SALIR) { mostrarBotones(); return; }
    onAvanzar?.(x < window.innerWidth * 0.3 ? -1 : 1);
  };

  return createPortal(
    <div role="dialog" aria-label="La pantalla en grande" style={{ position: "fixed", inset: 0, zIndex: 75, background: "#000", display: "flex", alignItems: "center", justifyContent: "center", touchAction: "none", userSelect: "none", WebkitUserSelect: "none" }}
      onPointerDown={(e) => { toque.current = { x: e.clientX, y: e.clientY }; }} onPointerUp={(e) => alSoltar(e.clientX, e.clientY)} onPointerCancel={() => { toque.current = null; }}>
      <div style={{ position: "relative", display: "flex", ...(dePie ? { width: "100%", aspectRatio: "16/9" } : { width: "100%", height: "100%" }) }}>
        <ProjectionPanel slide={slide} blanked={negro} split={false} liveStyle={liveStyle} onEstadoVideo={onEstadoVideo} />
        {marcaPractica && <MarcaPractica fija={false} />}
      </div>
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: conBotones ? 1 : 0, transition: "opacity .5s" }}>
        <button type="button" onClick={onCerrar} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} aria-label="Salir de la pantalla en grande"
          style={{ position: "absolute", top: "calc(12px + env(safe-area-inset-top))", right: "calc(14px + env(safe-area-inset-right))", width: 48, height: 48, borderRadius: 24, border: "none", background: "rgba(255,255,255,.16)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", pointerEvents: conBotones ? "auto" : "none" }}><X size={22} /></button>
        <div role="status" style={{ position: "absolute", left: 16, right: 16, bottom: "calc(22px + env(safe-area-inset-bottom))", display: "flex", justifyContent: "center" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "rgba(20,28,38,.82)", color: "#fff", fontSize: 14.5, fontWeight: 600, borderRadius: 16, padding: "10px 16px", lineHeight: 1.4, textAlign: "left" }}>
            {dePie ? <><RotateCw size={18} style={{ flexShrink: 0 }} /> Acuesta el teléfono para que llene la pantalla. Si no gira, quítale el bloqueo de giro.</> : "Toca para pasar. Para salir, toca aquí arriba."}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
