// Aspecto nuevo de la app (Eldin, 2026-12-22): mismos colores y funciones, con más luz y movimiento suave.
// En los TELÉFONOS viene prendido para todos; computadoras y tabletas siguen como siempre (falta la consola) y solo lo
// tienen si se prende con ?nuevo o, el super administrador, en Ajustes → Apariencia. En un teléfono ese interruptor le
// sale a todos, para volver al aspecto anterior por un tiempo (?nuevo=no hace lo mismo).
// Vale para este equipo, igual que el modo oscuro. La proyección, el escenario y la salida de OBS nunca lo usan.
//
// En <html> queda data-aspecto="nuevo": los estilos viven en src/aspecto.css y los componentes que cambian de
// forma preguntan con useAspectoNuevo().
import { useSyncExternalStore } from "react";
import { esTelefono } from "./equipo.js";

const CLAVE = "worshipflow_aspecto";
const oyentes = new Set();

// Lo que se eligió en este equipo manda; si no se ha elegido, prendido solo en teléfonos (y no en la página web).
// index.html hace la misma cuenta antes de que cargue la app: si cambia aquí, cambia allá.
const leer = () => {
  let elegido = null;
  try { elegido = localStorage.getItem(CLAVE); } catch { /* sin almacenamiento */ }
  if (elegido === "nuevo") return true;
  if (elegido === "anterior") return false;
  return !window.wfEsWeb && esTelefono();
};
const pintar = (si) => {
  if (si) document.documentElement.setAttribute("data-aspecto", "nuevo");
  else document.documentElement.removeAttribute("data-aspecto");
};

export const aspectoNuevo = () => typeof document !== "undefined" && document.documentElement.getAttribute("data-aspecto") === "nuevo";

export function ponerAspectoNuevo(si) {
  try { localStorage.setItem(CLAVE, si ? "nuevo" : "anterior"); } catch { /* sin almacenamiento: vale para esta sesión */ }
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
