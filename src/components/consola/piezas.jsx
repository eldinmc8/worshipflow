// Piezas chicas que se repiten en toda la consola de iglesias.
import { memo, useEffect, useRef, useState } from "react";
import VentanaNueva from "../VentanaNueva.jsx";
import { useCerrarConAtras } from "../../lib/atras.js";
import { quiereQuietud } from "../../lib/movimiento.js";
import { estadoSalud } from "../../lib/saludIglesia.js";
import { ESTADOS, detalleEstado, estadoSuscripcion, uso } from "../../lib/consolaIglesias.js";
import { useMarco } from "./contexto.js";

export function Ventana({ children, ...props }) {
  useCerrarConAtras(true, props.onClose); // atrás del teléfono la cierra (lib/atras.js)
  const marco = useMarco();
  return <VentanaNueva {...props}><div className="co-ventana" {...marco}>{children}</div></VentanaNueva>;
}

/* ---------------- Quién es ---------------- */
const COLORES = ["#16324F", "#1F8A73", "#2F5FA8", "#5661B3", "#B15EA0", "#A8590F"];
const colorDe = (texto) => COLORES[[...String(texto || "")].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 997, 7) % COLORES.length];
// "Iglesia de Dios Betel" y "Iglesia Betania" empezarían todas con I: se toma lo propio de cada nombre.
const inicial = (nombre) => (String(nombre || "").trim().replace(/^(Iglesia|Templo|Centro|Comunidad|Ministerio|Ministerios|Casa) (de |del |la |el |las |los )?/i, "").match(/[\p{L}\p{N}]/u)?.[0] || "?").toUpperCase();
const PUNTO = { activa: "#23A287", nueva: "#4C86DD", bajando: "#E8821E", dormida: "#D2483E", pausada: "#8996A6" };

// Logo de la iglesia (o su inicial) con un punto que dice si la están usando.
export function Escudo({ r, tam = 48, punto = true }) {
  const [roto, setRoto] = useState(false);
  const logo = !!r.logo_url && !roto;
  return (
    <span className="co-escudo" data-logo={logo ? "" : undefined} style={{ "--t": `${tam}px`, background: logo ? "#fff" : colorDe(r.nombre) }} aria-hidden="true">
      {logo ? <img src={r.logo_url} alt="" loading="lazy" decoding="async" onError={() => setRoto(true)} /> : inicial(r.nombre)}
      {punto && <i style={{ background: PUNTO[estadoSalud(r)] }} />}
    </span>
  );
}
export const Cara = ({ nombre, tam = 40 }) => (
  <span className="co-cara" style={{ "--t": `${tam}px`, "--c": colorDe(nombre) }} aria-hidden="true">
    {String(nombre || "?").trim().split(/\s+/).slice(0, 2).map((p) => [...p][0]).join("").toUpperCase()}
  </span>
);

/* ---------------- Cómo va ---------------- */
export const Estado = ({ r }) => <span className="co-estado" style={{ "--c": ESTADOS[estadoSuscripcion(r)].color }}>{detalleEstado(r)}</span>;

// Una iglesia de la lista. Con memo: son cientos y escribir en el buscador no debe volver a pintarlas todas.
export const Fila = memo(function Fila({ r, elegida, onAbrir }) {
  return (
    <button type="button" className="co-fila" data-pieza={`ig-${r.id}`} data-elegida={elegida ? "" : undefined} onClick={() => onAbrir(r.id)}>
      <Escudo r={r} />
      <span className="co-fila-textos">
        <b>{r.nombre}</b>
        <Estado r={r} />
        <small>{r.en_vivo && <i className="co-vivo" />}{uso(r)}</small>
      </span>
    </button>
  );
});

export const Nada = ({ icono: Icono, titulo, texto, children }) => (
  <div className="wf-tarjeta co-nada">
    {Icono && <span className="wf-icono" style={{ "--c": "#1F8A73" }}><Icono size={22} /></span>}
    <b>{titulo}</b><p>{texto}</p>{children}
  </div>
);

// El número cambia contando, no de golpe.
export function Cuenta({ valor, formato = Math.round }) {
  const [v, setV] = useState(valor);
  const antes = useRef(valor);
  useEffect(() => {
    const de = antes.current;
    antes.current = valor;
    if (de === valor || quiereQuietud()) { setV(valor); return undefined; }
    const inicio = performance.now();
    let id = 0;
    const paso = (t) => {
      const k = Math.min(1, Math.max(0, (t - inicio) / 420));
      setV(de + (valor - de) * (1 - (1 - k) ** 3));
      if (k < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => { cancelAnimationFrame(id); setV(valor); };
  }, [valor]);
  return formato(v);
}
