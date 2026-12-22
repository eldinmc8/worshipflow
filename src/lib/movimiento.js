// Movimiento de la app en el aspecto nuevo (Eldin, 2026-12-22: "transiciones suaves y bonitas… que la gente se enamore de
// la app al momento de tocarla"). Todo pasa por aquí, para que la app entera se mueva igual:
//  - conMovimiento(cambio, …): cambiar de pantalla. La de antes se funde con la nueva y, si se tocó una tarjeta, esa
//    tarjeta crece hasta volverse la pantalla (y al volver, regresa a su lugar).
//  - salirSuave(nodo): una ventana que se cierra se despide en vez de desaparecer de golpe.
// Reglas: solo se mueven posición, tamaño y opacidad (lo que un teléfono barato mueve sin trabarse), nada pasa de medio
// segundo, nada espera a que termine para poder tocar, y con "Reducir movimiento" en el teléfono no se mueve nada.
// Sin el aspecto nuevo, o en un navegador que no puede, el cambio se hace como siempre.
import { useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { aspectoNuevo } from "./aspecto.js";

export const CURVA = "cubic-bezier(.32,.72,0,1)";

export const quiereQuietud = () => typeof window === "undefined" || !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
const puedeFundir = () => aspectoNuevo() && typeof document.startViewTransition === "function" && document.visibilityState === "visible" && !quiereQuietud();

let enCurso = null;
let quitarEntrada = 0;

// El elemento que hace de "pieza": el que tiene data-pieza="<clave>" y se ve en la pantalla. La misma clave en la lista
// y en la pantalla que se abre los une.
function buscarPieza(clave) {
  if (!clave) return null;
  const alto = window.innerHeight, ancho = window.innerWidth;
  for (const el of document.querySelectorAll(`[data-pieza="${String(clave).replace(/["\\]/g, "\\$&")}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < alto && r.right > 0 && r.left < ancho) return el;
  }
  return null;
}
const nombrar = (el, nombre) => { if (el) el.style.viewTransitionName = nombre; };

// cambio(): lo que cambia la pantalla (los setState). Opciones:
//  - entrada: "der" | "izq" (pestaña de al lado) · "sube" (abrir algo) · "no" (volver).
//  - pieza: clave de data-pieza que une la tarjeta con la pantalla.
//  - despues(): algo que necesita la pantalla nueva ya puesta (ej. regresar la lista a donde iba).
export function conMovimiento(cambio, { entrada = "sube", pieza = null, despues = null } = {}) {
  const html = document.documentElement;
  // De dónde entra la pantalla (lo leen los estilos). Se quita al terminar: lo que se abra después sin pasar por aquí entra
  // como siempre.
  const poner = () => {
    if (!aspectoNuevo()) return;
    html.setAttribute("data-entrada", entrada);
    clearTimeout(quitarEntrada);
    quitarEntrada = setTimeout(() => html.removeAttribute("data-entrada"), 900);
  };
  if (!puedeFundir()) { poner(); cambio(); if (despues) requestAnimationFrame(() => requestAnimationFrame(despues)); return null; }
  const vieja = buscarPieza(pieza);
  nombrar(vieja, "wf-pieza");
  html.setAttribute("data-mov", entrada === "no" ? "salir" : entrada === "sube" ? "entrar" : "lado");
  let nueva = null;
  let t;
  try {
    t = document.startViewTransition(() => {
      poner();
      flushSync(cambio);
      nombrar(vieja, "");
      despues?.();
      nueva = vieja ? buscarPieza(pieza) : null; // sin tarjeta de origen, la pantalla nueva entra sola
      nombrar(nueva, "wf-pieza");
    });
  } catch {
    nombrar(vieja, ""); html.removeAttribute("data-mov"); poner(); cambio(); despues?.();
    return null;
  }
  enCurso = t;
  const limpiar = () => { nombrar(nueva, ""); if (enCurso === t) { enCurso = null; html.removeAttribute("data-mov"); } };
  t.finished.then(limpiar, limpiar);
  t.ready.catch(() => {}); // el navegador puede saltarse el movimiento (otra pantalla encima, pestaña oculta): no es una falla
  t.updateCallbackDone?.catch?.(() => {});
  return t;
}

// Una ventana que se cierra: React la quita de una vez, así que se despide una copia. La copia no se puede tocar ni la
// lee un lector de pantalla, y se borra sola.
//  - cuadros: el movimiento de la ventana entera. hijo + cuadrosHijo: el de una parte de adentro (la hoja, sobre su fondo).
//  - suelta: la ventana no ocupa toda la pantalla (un aviso): la copia se queda justo donde estaba.
const TOPE_COPIA = 1200; // elementos: una lista enorme no se copia, se cierra de una vez
export function salirSuave(nodo, { cuadros, hijo = null, cuadrosHijo = null, duracion = 200, suelta = false }) {
  if (!nodo?.isConnected || !aspectoNuevo() || quiereQuietud() || typeof nodo.animate !== "function") return;
  if (nodo.getElementsByTagName("*").length > TOPE_COPIA) return;
  const copia = nodo.cloneNode(true);
  copia.setAttribute("aria-hidden", "true"); copia.setAttribute("inert", ""); copia.setAttribute("data-saliendo", "");
  copia.style.pointerEvents = "none"; copia.style.animation = "none";
  copia.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  // Una copia no trae lo elegido ni lo escrito: sin esto, una lista volvía a su primera opción mientras la ventana se iba.
  const campos = "input, select, textarea";
  const deAntes = nodo.querySelectorAll(campos);
  copia.querySelectorAll(campos).forEach((el, i) => {
    const de = deAntes[i];
    if (!de || el.type === "file") return;
    el.removeAttribute("name"); // dos grupos de opciones con el mismo nombre se quitarían la marca entre sí
    if (de.type === "checkbox" || de.type === "radio") el.checked = de.checked; else el.value = de.value;
  });
  copia.querySelectorAll("video, audio, iframe").forEach((el) => el.remove());
  if (suelta) {
    const r = nodo.getBoundingClientRect();
    const zoom = nodo.offsetWidth ? r.width / nodo.offsetWidth : 1; // con la letra "Grande" la app lleva aumento
    Object.assign(copia.style, { position: "fixed", left: `${r.left / zoom}px`, top: `${r.top / zoom}px`, width: `${r.width / zoom}px`, margin: "0", zIndex: "10000" });
  }
  const dentroNuevo = hijo ? copia.querySelector(hijo) : null;
  const dentroViejo = hijo ? nodo.querySelector(hijo) : null;
  if (dentroNuevo) dentroNuevo.style.animation = "none";
  document.body.appendChild(copia);
  // Lo que estaba bajado, sigue bajado en la copia.
  const conScroll = dentroViejo?.querySelector("[data-cuerpo]"), copiaScroll = dentroNuevo?.querySelector("[data-cuerpo]");
  if (conScroll && copiaScroll) copiaScroll.scrollTop = conScroll.scrollTop;
  const quitar = () => copia.remove();
  const opciones = { duration: duracion, easing: "cubic-bezier(.4,0,.8,.4)", fill: "forwards" };
  if (dentroNuevo && cuadrosHijo) dentroNuevo.animate(cuadrosHijo, opciones);
  copia.animate(cuadros, opciones).finished.then(quitar, quitar);
  setTimeout(quitar, duracion + 400); // por si el navegador pausa la animación
  // Si al final no se quitó (React solo la volvió a montar), la copia sobra.
  queueMicrotask(() => { if (nodo.isConnected) quitar(); });
}

export const HOJA_SE_VA = { cuadros: [{ opacity: 1 }, { opacity: 0 }], hijo: ".wf-hoja, .wf-hoja-nueva", cuadrosHijo: [{}, { transform: "translateY(100%)" }], duracion: 230 };
export const VENTANA_SE_VA = { cuadros: [{ opacity: 1 }, { opacity: 0 }], hijo: ".wf-ventana", cuadrosHijo: [{}, { transform: "translateY(8px) scale(.97)" }], duracion: 170 };
export const AVISO_SE_VA = { cuadros: [{ opacity: 1 }, { opacity: 0, transform: "translateY(10px) scale(.97)" }], duracion: 200, suelta: true };

// Hook: cuando esta ventana se cierra, se despide con ese movimiento. `como` se lee al cerrar.
export function useSalidaSuave(ref, como) {
  const comoRef = useRef(como);
  comoRef.current = como;
  useLayoutEffect(() => {
    const nodo = ref.current;
    return () => { if (nodo) salirSuave(nodo, comoRef.current); };
  }, [ref]);
}
