// La entrada de la app en el aspecto nuevo (Eldin, 2026-12-22: "en el primer instante quiero que la gente sienta algo
// diferente"). El ícono se dibuja, se enciende la luz con los colores de la iglesia y su nombre; cuando la app ya está
// lista, esa misma pantalla sube como un telón y se queda siendo el encabezado.
//
// La dibuja index.html (window.wfApertura) antes de que cargue la app, para que nunca se vea una pantalla en blanco. Aquí
// está lo demás: esperar mientras algo carga (useDetieneApertura) y subir el telón. Sin el aspecto nuevo no existe.
import { useLayoutEffect } from "react";
import { aspectoNuevo } from "./aspecto.js";
import { CURVA, quiereQuietud } from "./movimiento.js";

const CLAVE = "worshipflow_apertura"; // nombre y colores de la iglesia, para la próxima vez que se abra en este equipo
let detienen = 0, reloj = 0, montada = false;
const telon = () => document.getElementById("wf-apertura");

export function recordarApertura(datos) {
  try { if (datos?.nombre) localStorage.setItem(CLAVE, JSON.stringify(datos)); else localStorage.removeItem(CLAVE); } catch { /* sin almacenamiento: abre con "WorshipFlow" */ }
  if (datos?.nombre) nombrarTelon(datos.nombre);
}

// La primera vez en un equipo (o al iniciar sesión) el telón sale antes de saber de qué iglesia es: dice "WorshipFlow" y,
// en cuanto llega el nombre, lo cambia ahí mismo y espera lo justo para que se lea.
const PARA_LEERLO = 800;
function nombrarTelon(nombre) {
  const el = telon(), letrero = el?.querySelector(".wfa-nombre");
  if (!letrero || el.wfSubiendo || letrero.textContent === nombre) return;
  letrero.textContent = nombre;
  el.wfHasta = Math.max(el.wfHasta || 0, Date.now() + PARA_LEERLO);
  if (!quiereQuietud()) letrero.animate?.([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: CURVA });
  revisar();
}

function revisar() {
  const el = telon();
  if (!montada || !el || el.wfSubiendo) return;
  clearTimeout(reloj);
  const falta = Math.max(0, (el.wfHasta || 0) - Date.now());
  // Dos cuadros más: entre una carga y la siguiente hay un instante en que nadie detiene.
  reloj = setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => { if (detienen === 0) subir(); })), falta + 40);
}

function subir() {
  const el = telon();
  if (!el || el.wfSubiendo) return;
  el.wfSubiendo = true;
  const html = document.documentElement;
  const quitar = () => { el.remove(); html.removeAttribute("data-apertura"); };
  el.style.pointerEvents = "none";
  if (typeof el.animate !== "function" || document.visibilityState !== "visible") { quitar(); return; }
  if (quiereQuietud()) { el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" }).finished.then(quitar, quitar); html.removeAttribute("data-apertura"); return; }
  // Hasta dónde sube: el título grande de la pantalla que quedó debajo. Si no tiene, sale por arriba.
  const total = el.getBoundingClientRect().height || 1;
  const hasta = document.querySelector(".wf-hero, .wf-puerta-luz")?.getBoundingClientRect().bottom || 0;
  const pasa = Math.max(0, Math.min(100, (1 - hasta / total) * 100));
  const dura = 620;
  el.firstElementChild?.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-26px) scale(.96)" }], { duration: 210, easing: "ease-in", fill: "forwards" });
  el.animate([{ transform: "none", borderRadius: "0" }, { transform: `translateY(-${pasa}%)`, borderRadius: "0 0 28px 28px" }], { duration: dura, delay: 90, easing: CURVA, fill: "forwards" });
  el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, delay: dura - 130, easing: "ease-out", fill: "forwards" }).finished.then(quitar, quitar);
  // Lo de abajo empieza a llegar cuando el telón empieza a subir.
  setTimeout(() => html.removeAttribute("data-apertura"), 110);
  setTimeout(quitar, dura + 700); // por si el navegador pausa la animación
}

// La pantalla de "Cargando" detiene el telón mientras está puesta. En una recarga o al iniciar sesión no hay telón
// todavía: se pone uno quieto y corto, para no pasar por una pantalla en blanco.
export function useDetieneApertura(si = true, { poner = false } = {}) {
  useLayoutEffect(() => {
    if (!si) return undefined;
    if (poner && aspectoNuevo() && !telon()) abrirTelon({ quieto: true, minimo: 380 });
    detienen += 1;
    return () => { detienen -= 1; revisar(); };
  }, [si, poner]);
}

function abrirTelon(opciones) {
  try { window.wfApertura?.(opciones); } catch { /* sin telón se ve la app como siempre */ }
}

// Al crear la iglesia: "Bienvenidos" con su nombre, y sube a su Inicio.
export function bienvenida(nombre) {
  if (!aspectoNuevo()) return;
  telon()?.remove();
  abrirTelon({ nombre, saludo: "Bienvenidos", minimo: 1700 });
  revisar();
}

// main.jsx avisa cuando React ya puso algo.
export function aperturaMontada() { montada = true; revisar(); }
