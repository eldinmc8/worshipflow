import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal } from "lucide-react";
import { useCerrarConAtras } from "../lib/atras.js";
import { escalaPagina } from "../lib/preferencias.js";
import { useSalidaSuave } from "../lib/movimiento.js";

// Botón "⋯" con lo que se usa de vez en cuando (aspecto nuevo, 2026-12-22): la pantalla queda con lo principal a la vista
// y nada se pierde. La lista sale del mismo botón; se cierra tocando afuera, con "atrás" o con Escape.
// opciones: [{ texto, Icon, accion, peligro }] (los `false` se saltan).
const SE_VA = { cuadros: [{ opacity: 1 }, { opacity: 0, transform: "scale(.94)" }], duracion: 130 };

function Lista({ opciones, lugar, onCerrar }) {
  const ref = useRef(null);
  useCerrarConAtras(true, onCerrar);
  useSalidaSuave(ref, SE_VA);
  useEffect(() => {
    const tecla = (e) => { if (e.key === "Escape") { e.stopPropagation(); onCerrar(); } };
    window.addEventListener("keydown", tecla, true);
    ref.current?.querySelector("button")?.focus({ preventScroll: true });
    return () => window.removeEventListener("keydown", tecla, true);
  }, [onCerrar]);
  return createPortal(
    <>
      <div onPointerDown={(e) => { e.preventDefault(); onCerrar(); }} style={{ position: "fixed", inset: 0, zIndex: 3000 }} />
      <div ref={ref} role="menu" className="wf-menu" data-arriba={lugar.arriba ? "" : undefined}
        style={{ position: "fixed", zIndex: 3001, right: lugar.right, ...(lugar.arriba ? { bottom: lugar.bottom } : { top: lugar.top }) }}>
        {opciones.map((o) => (
          <button key={o.texto} type="button" role="menuitem" data-peligro={o.peligro ? "" : undefined} onClick={() => { onCerrar(); o.accion(); }}>
            <o.Icon size={19} aria-hidden="true" /> {o.texto}
          </button>
        ))}
      </div>
    </>,
    document.body,
  );
}

// blanco: botón blanco con sombra, para fondos claros (sobre la luz es de vidrio).
export default function MenuPuntos({ opciones, etiqueta = "Más opciones", dataTour, style, tamano = 20, blanco = false }) {
  const boton = useRef(null);
  const [lugar, setLugar] = useState(null);
  const lista = opciones.filter(Boolean);
  if (!lista.length) return null;
  const abrir = () => {
    // Con la letra "Grande" la página va con aumento: se pasa a píxeles de la página (ver escalaPagina).
    const f = escalaPagina();
    const r = boton.current.getBoundingClientRect();
    const alto = window.innerHeight / f, ocupa = lista.length * 50 + 24;
    const arriba = r.bottom / f + ocupa > alto - 16 && r.top / f > ocupa;
    setLugar({ right: Math.max(10, (document.documentElement.clientWidth - r.right) / f), arriba, top: r.bottom / f + 8, bottom: alto - r.top / f + 8 });
  };
  return (
    <>
      <button ref={boton} type="button" className="wf-redondo" data-blanco={blanco ? "" : undefined} data-tour={dataTour} onClick={abrir} aria-label={etiqueta} aria-haspopup="menu" aria-expanded={!!lugar} title={etiqueta} style={style}><MoreHorizontal size={tamano} /></button>
      {lugar && <Lista opciones={lista} lugar={lugar} onCerrar={() => setLugar(null)} />}
    </>
  );
}
