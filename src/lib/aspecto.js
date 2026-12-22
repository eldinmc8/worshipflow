// Aspecto nuevo de la app (Eldin, 2026-12-22): mismos colores y funciones, con más luz y movimiento suave.
// Mientras Eldin lo prueba está ESCONDIDO: solo lo ve el equipo donde se prende, con el enlace ?nuevo o con el
// interruptor de Ajustes → Apariencia (que solo le sale al super administrador). Nadie más nota un cambio.
// Vale para este equipo, igual que el modo oscuro. La proyección, el escenario y la salida de OBS nunca lo usan.
//
// En <html> queda data-aspecto="nuevo": los estilos viven en src/aspecto.css y los componentes que cambian de
// forma preguntan con useAspectoNuevo().
import { useSyncExternalStore } from "react";

const CLAVE = "worshipflow_aspecto";
const oyentes = new Set();

const leer = () => { try { return localStorage.getItem(CLAVE) === "nuevo"; } catch { return false; } };
const pintar = (si) => {
  if (si) document.documentElement.setAttribute("data-aspecto", "nuevo");
  else document.documentElement.removeAttribute("data-aspecto");
};

export const aspectoNuevo = () => typeof document !== "undefined" && document.documentElement.getAttribute("data-aspecto") === "nuevo";

export function ponerAspectoNuevo(si) {
  try { if (si) localStorage.setItem(CLAVE, "nuevo"); else localStorage.removeItem(CLAVE); } catch { /* sin almacenamiento: vale para esta sesión */ }
  pintar(si);
  oyentes.forEach((fn) => fn());
}

// El botón que empieza un culto se llama distinto en cada aspecto; los textos que lo nombran lo piden de aquí.
export const nombreBotonIniciar = () => (aspectoNuevo() ? "Proyectar este culto" : "Iniciar evento");

const suscribir = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
export const useAspectoNuevo = () => useSyncExternalStore(suscribir, aspectoNuevo, () => false);

// Al arrancar, antes de que React monte nada. El enlace ?nuevo lo prende y ?nuevo=no lo quita; el resto de la dirección
// queda igual.
export function iniciarAspecto() {
  const url = new URL(window.location.href);
  const pedido = url.searchParams.get("nuevo");
  if (pedido === null) { pintar(leer()); return; }
  ponerAspectoNuevo(pedido !== "no");
  url.searchParams.delete("nuevo");
  window.history.replaceState(window.history.state, "", url.pathname + (url.search || "") + url.hash);
}
