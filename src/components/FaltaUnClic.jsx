import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Maximize, MousePointerClick } from "lucide-react";
import { useCerrarConAtras } from "../lib/atras.js";
import { nombreBotonIniciar } from "../lib/aspecto.js";

const RECIEN_MS = 700; // el segundo clic de un doble clic (lento) no puede ser un "Seguir sin pantalla completa"
const TRAS_UN_CLIC_MS = 900; // si ya dio el clic antes de verla, se espera a que entre: la tarjeta no parpadea

// "Un clic más y queda completa" (Eldin, 2026-12-26: "que salga automáticamente, sin darle clic a la segunda pantalla").
// Sale en la CONSOLA mientras la proyección recién abierta no está en pantalla completa. Tapa la consola a propósito: el
// clic (o la tecla) vale donde caiga, y el segundo clic de un doble clic no le pega a ningún botón de abajo. No hace nada
// con ese clic: lo recoge y se lo pasa a la proyección acompanarPantallaCompleta (lib/delegarPantallaCompleta.js).
//  - demora: cuánto espera antes de verse. Mientras tanto ya tapa, pero transparente.
//  - intentos: cuántos clics se le han pasado sin que entre.
export default function FaltaUnClic({ demora = 0, intentos = 0, onSeguirAsi }) {
  const [visible, setVisible] = useState(false);
  const seguirRef = useRef(onSeguirAsi);
  seguirRef.current = onSeguirAsi;
  useCerrarConAtras(true, onSeguirAsi); // atrás la cierra (ver lib/atras.js)
  useEffect(() => {
    if (visible) return undefined;
    let t = setTimeout(() => setVisible(true), demora);
    const yaDioClic = () => { clearTimeout(t); t = setTimeout(() => setVisible(true), TRAS_UN_CLIC_MS); };
    window.addEventListener("pointerdown", yaDioClic, true);
    window.addEventListener("keydown", yaDioClic, true);
    return () => { clearTimeout(t); window.removeEventListener("pointerdown", yaDioClic, true); window.removeEventListener("keydown", yaDioClic, true); };
  }, [visible, demora]);
  // La tecla que pone la pantalla completa no debe además pasar la diapositiva.
  useEffect(() => {
    const tecla = (e) => {
      e.stopPropagation();
      if (e.key === "Escape") seguirRef.current?.();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, []);
  const [recien, setRecien] = useState(true);
  useEffect(() => {
    if (!visible) return undefined;
    const t = setTimeout(() => setRecien(false), RECIEN_MS);
    return () => clearTimeout(t);
  }, [visible]);

  if (!visible) return createPortal(<div data-falta-un-clic="espera" style={{ position: "fixed", inset: 0, zIndex: 9400 }} />, document.body);
  return createPortal(
    <div data-falta-un-clic="visible" className="wf-velo" style={{ position: "fixed", inset: 0, zIndex: 9400, background: "rgba(10,20,32,.62)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, cursor: "pointer" }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="falta-un-clic-titulo" className="wf-ventana"
        style={{ width: 440, maxWidth: "100%", boxSizing: "border-box", background: "var(--wf-card)", borderRadius: 28, boxShadow: "0 30px 70px -20px rgba(10,20,32,.55)", padding: "26px 26px 16px", fontFamily: "var(--wf-font-ui)", textAlign: "center", color: "var(--wf-text)" }}>
        <MousePointerClick size={40} color="var(--wf-brand-accent)" aria-hidden style={{ display: "block", margin: "0 auto" }} />
        <div id="falta-un-clic-titulo" style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.022em", lineHeight: 1.2, color: "var(--wf-heading)", margin: "10px 0 8px" }}>Un clic más y queda completa</div>
        <div style={{ fontSize: 16, lineHeight: 1.45, marginBottom: 18 }}>Haz clic aquí, en cualquier parte de <b>tu</b> pantalla. No tienes que tocar el proyector.</div>
        <button type="button" autoFocus
          style={{ width: "100%", minHeight: 54, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, border: "none", borderRadius: 18, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", fontSize: 17, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
          <Maximize size={20} aria-hidden /> Poner pantalla completa
        </button>
        <div style={{ fontSize: 14, lineHeight: 1.45, color: "var(--wf-muted)", margin: "14px 0 4px" }}>
          {intentos >= 2
            ? <>¿No entró? Entonces sí haz un clic sobre la ventana que está en el proyector.</>
            : <>La próxima vez dale <b>doble clic</b> a «{nombreBotonIniciar()}» y entra de una vez.</>}
        </div>
        <button type="button" {...(recien ? {} : { "data-seguir-asi": "" })} onClick={() => { if (!recien) onSeguirAsi?.(); }}
          style={{ minHeight: 40, padding: "6px 14px", border: "none", background: "transparent", color: "var(--wf-muted)", fontSize: 14, fontWeight: 600, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }}>
          Seguir sin pantalla completa
        </button>
      </div>
    </div>,
    document.body,
  );
}
