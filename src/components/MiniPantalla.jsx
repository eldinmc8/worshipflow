import { useEffect, useRef, useState } from "react";
import { ProjectionPanel } from "../pantallas/proyeccion.jsx";
import { gestoDeLado, useConsulta } from "../lib/pantallaTelefono.js";

const TOPE_DIAPOSITIVAS = 6;
const SOLA_MS = 3800; // cada cuánto pasa sola la muestra, hasta que la persona la toca

// El culto en chiquito, tal como sale en la pantalla de la iglesia: pasa solo hasta que la persona lo toca (tocar o deslizar
// cambia de diapositiva). Lo usan "Así se ve tu culto en la pantalla" (PrimerCulto.jsx) y la tarjeta del próximo culto en
// Inicio (CultoInicio.jsx). quieta: no pasa sola (hay una ventana encima, ya se está eligiendo dónde proyectar…).
export default function MiniPantalla({ slides = [], liveStyle = null, quieta = false, radio = 16, pista = "Toca la pantalla para pasar" }) {
  const [i, setI] = useState(0);
  const [tocada, setTocada] = useState(false);
  const sinMovimiento = useConsulta("(prefers-reduced-motion: reduce)");
  const n = Math.min(slides.length, TOPE_DIAPOSITIVAS);
  const actual = Math.min(i, Math.max(0, n - 1));
  const mover = (dir) => setI((x) => (x + dir + n) % n);

  useEffect(() => {
    if (tocada || quieta || sinMovimiento || n < 2) return undefined;
    const t = setInterval(() => { if (document.visibilityState !== "hidden") setI((x) => (x + 1) % n); }, SOLA_MS);
    return () => clearInterval(t);
  }, [tocada, quieta, sinMovimiento, n]);

  const dedo = useRef(null);
  const deslizo = useRef(false);
  const gestos = {
    onTouchStart: (e) => { dedo.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; deslizo.current = false; },
    onTouchEnd: (e) => {
      const t = dedo.current; dedo.current = null;
      const lado = t ? gestoDeLado(e.changedTouches[0].clientX - t.x, e.changedTouches[0].clientY - t.y) : 0;
      if (lado) { deslizo.current = true; setTocada(true); mover(lado); }
    },
    onClick: () => { if (deslizo.current) { deslizo.current = false; return; } setTocada(true); mover(1); },
  };

  return (
    <>
      <button type="button" {...gestos} data-sin-deslizar-pestana aria-label={`Diapositiva ${actual + 1} de ${n}. Pasar a la siguiente`}
        style={{ display: "block", width: "100%", border: "none", padding: 0, borderRadius: radio, overflow: "hidden", cursor: "pointer", background: "#0E141C", aspectRatio: "16/9", position: "relative", touchAction: "pan-y", WebkitTapHighlightColor: "transparent" }}>
        <span style={{ position: "absolute", inset: 0, display: "flex" }}>
          <ProjectionPanel slide={slides[actual]} blanked={false} split={false} liveStyle={{ theme: "stage", font: "elegante", fontScale: 1, transicion: "fundido", ...(liveStyle || {}) }} thumbnail limpia transicion />
        </span>
      </button>
      <div aria-hidden style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "11px 0 1px" }}>
        {Array.from({ length: n }, (_, k) => <span key={k} style={{ width: k === actual ? 18 : 6, height: 6, borderRadius: 3, background: k === actual ? "var(--wf-brand-accent)" : "var(--wf-border)", transition: "width .3s, background .3s" }} />)}
        {pista && <span style={{ fontSize: 13.5, color: "var(--wf-muted)", marginLeft: 6 }}>{pista}</span>}
      </div>
    </>
  );
}
