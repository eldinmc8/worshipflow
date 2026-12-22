import { useDetieneApertura } from "../lib/apertura.js";

// "Cargando…" de toda la app. En el aspecto nuevo no se ve: mientras está puesta, la entrada (lib/apertura.js) espera.
export default function Cargando({ className, style }) {
  useDetieneApertura(true, { poner: true });
  return <div className={className} style={style}>Cargando…</div>;
}
