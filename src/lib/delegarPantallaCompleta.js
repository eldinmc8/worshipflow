import { ventanaCompleta } from "./pantallaCompleta.js";

// Proyección en pantalla completa SIN tocar la segunda pantalla (2026-11-08, reporte de EL AMATE: "no podíamos darle
// clic a la segunda pantalla"; rehecho el 2026-12-26, Eldin: "que salga automáticamente, sin darle clic a la segunda").
//
// Por qué no entraba sola: Chrome da la pantalla completa a cambio de un clic o una tecla de una persona, y cada clic
// paga UNA sola cosa. El de "Proyectar este culto" se gasta en abrir la ventana (window.open), así que cuando esta
// avisaba que ya estaba lista no quedaba nada que pasarle. El arreglo del 2026-11-08 solo servía con la ventana abierta
// de antes (tocando "Proyección" otra vez). Medido en Chrome con dos monitores y clics de verdad.
//
// Cómo queda:
//  1. El SIGUIENTE clic o tecla en la consola, caiga donde caiga, se le pasa a la proyección (postMessage con
//     { delegate: "fullscreen" }) y entra completa. La consola lo pide en grande (components/FaltaUnClic.jsx). Con doble
//     clic en "Proyectar este culto" ni se nota: el segundo clic es ese.
//  2. En una computadora con la extensión de WorshipFlow (extension-pantalla-completa/) o con el permiso de Chrome para
//     empresas (AutomaticFullscreenAllowedForUrls), la ventana entra sola con el primer clic y la consola no pide nada.
//
// OJO: la consola nunca debe pedirle pantalla completa a la ventana recién abierta (popup.document…requestFullscreen):
// en ese momento es una página vacía. Sin permiso no servía de nada, y con el permiso del punto 2 Chrome se caía, con la
// consola y la proyección ("¡Oh, no!", 2026-12-26).
//
// Otra regla de Chrome: si la consola trae al frente la proyección (focus()) o abre un "elegir archivo", la SACA de
// pantalla completa. Por eso "Proyección" siempre le pasa su clic, aunque ya se vea completa. A la extensión no le pasa.

export const MENSAJE_LISTA = "wf-proyeccion-lista"; // proyección → consola: "ya puedo recibirlo" (guion de index.html)
export const MENSAJE_FS = "wf-pantalla-completa"; // consola → proyección: "entra en pantalla completa"

// Le pasa a la ventana de proyección el permiso de pantalla completa del clic actual. false si el
// navegador no dejó (sin clic reciente, ventana cerrada, etc.).
export function delegarPantallaCompleta(ventana, origen) {
  if (!ventana || ventana.closed) return false;
  try {
    ventana.postMessage({ wf: MENSAJE_FS }, { targetOrigin: origen, delegate: "fullscreen" });
    return true;
  } catch {
    return false;
  }
}

const estaCompleta = (ventana) => { try { return ventanaCompleta(ventana.document); } catch { return false; } };
const laTocaron = (ventana) => { try { return !!ventana.navigator.userActivation?.hasBeenActive; } catch { return false; } };

// Acompaña a la proyección recién abierta hasta que queda completa: le pasa cada clic o tecla de la consola (también uno
// que ya se dio mientras la ventana cargaba: vale unos 5 segundos) y avisa cómo terminó. Un clic en algo con
// data-seguir-asi no cuenta: es "déjala así".
//  - yaLista: la ventana ya estaba abierta y cargada: se le pasa de una vez el clic actual, aunque se vea completa (el
//    focus() que sigue la va a sacar).
//  - alIntentar(n): se le pasó el clic por n-ésima vez.
//  - alTerminar({ como: "completa" | "cerrada", sola }): sola = entró sin que nadie diera otro clic.
// Devuelve { soltar }: deja de acompañarla sin avisar.
export function acompanarPantallaCompleta(ventana, { origen, consola = window, yaLista = false, alIntentar, alTerminar, cadaMs = 150 } = {}) {
  let lista = yaLista;
  let intentos = 0;
  let vivo = true;
  const pasar = () => {
    if (!delegarPantallaCompleta(ventana, origen)) return;
    intentos++;
    alIntentar?.(intentos);
  };
  const pasarClic = () => { if (vivo && lista && !estaCompleta(ventana)) pasar(); };
  const alMensaje = (e) => {
    if (e.source !== ventana || e.origin !== origen || e.data?.wf !== MENSAJE_LISTA) return;
    lista = true;
    pasarClic();
  };
  const alTocar = (e) => { if (!e.target?.closest?.("[data-seguir-asi]")) pasarClic(); };
  // "click" además de "pointerdown": con el dedo el permiso llega al levantarlo, no al tocar.
  const TOQUES = ["pointerdown", "click", "keydown"];
  const soltar = () => {
    vivo = false;
    consola.removeEventListener("message", alMensaje);
    TOQUES.forEach((t) => consola.removeEventListener(t, alTocar, true));
    clearInterval(reloj);
  };
  const terminar = (como) => {
    soltar();
    alTerminar?.({ como, sola: como === "completa" && intentos === 0 && !laTocaron(ventana) });
  };
  consola.addEventListener("message", alMensaje);
  TOQUES.forEach((t) => consola.addEventListener(t, alTocar, true));
  const reloj = setInterval(() => {
    if (ventana.closed) terminar("cerrada");
    else if (estaCompleta(ventana)) terminar("completa");
  }, cadaMs);
  if (yaLista) pasar();
  return { soltar };
}

// ¿En esta computadora la proyección entra completa sin más clics (extensión o permiso)? Se aprende de la última vez,
// para no enseñar un segundo "falta un clic" donde no falta.
const CLAVE_SOLA = "wf_proyeccion_entra_sola";
export function entraSola() {
  try { return localStorage.getItem(CLAVE_SOLA) === "1"; } catch { return false; }
}
export function recordarEntraSola(si) {
  try { if (si) localStorage.setItem(CLAVE_SOLA, "1"); else localStorage.removeItem(CLAVE_SOLA); } catch { /* sin almacenamiento */ }
}
