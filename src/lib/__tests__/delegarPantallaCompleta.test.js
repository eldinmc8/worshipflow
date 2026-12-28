import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acompanarPantallaCompleta, delegarPantallaCompleta, MENSAJE_LISTA, MENSAJE_FS } from "../delegarPantallaCompleta.js";

const ORIGEN = "https://worshipflow.app";

// Una consola y una proyección que siguen las reglas de Chrome (medidas el 2026-12-26 con dos monitores): cada clic da UN
// permiso, abrir la ventana lo gasta, y pasarlo (delegate) también. Sin permiso, postMessage lanza un error.
function escenario() {
  const consola = new EventTarget();
  let permiso = false;
  const ventana = {
    closed: false,
    document: { fullscreenElement: null },
    navigator: { userActivation: { hasBeenActive: false } },
    postMessage: vi.fn((_m, opciones) => {
      if (opciones?.delegate !== "fullscreen" || !permiso) throw new Error("Delegation is not allowed without transient user activation.");
      permiso = false;
      ventana.document.fullscreenElement = {};
    }),
  };
  return {
    consola,
    ventana,
    gastar: () => { permiso = false; },
    clic: (target = null, tipo = "pointerdown") => {
      permiso = true;
      const e = new Event(tipo);
      if (target) Object.defineProperty(e, "target", { value: target });
      consola.dispatchEvent(e);
    },
    lista: (source = ventana, origin = ORIGEN) => consola.dispatchEvent(Object.assign(new Event("message"), { source, origin, data: { wf: MENSAJE_LISTA } })),
  };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("pasarle a la proyección el permiso de un clic", () => {
  it("usa la delegación de Chrome", () => {
    const ventana = { closed: false, postMessage: vi.fn() };
    expect(delegarPantallaCompleta(ventana, ORIGEN)).toBe(true);
    expect(ventana.postMessage).toHaveBeenCalledWith({ wf: MENSAJE_FS }, { targetOrigin: ORIGEN, delegate: "fullscreen" });
  });
  it("si el navegador no deja (sin clic reciente) o la ventana está cerrada, devuelve false", () => {
    expect(delegarPantallaCompleta({ closed: false, postMessage: () => { throw new Error("no"); } }, ORIGEN)).toBe(false);
    expect(delegarPantallaCompleta({ closed: true, postMessage: vi.fn() }, ORIGEN)).toBe(false);
    expect(delegarPantallaCompleta(null, ORIGEN)).toBe(false);
  });
});

describe("la proyección entra completa sin tocar el proyector", () => {
  it("el clic de «Proyectar» se gastó al abrir la ventana: entra con el SIGUIENTE clic en la consola, caiga donde caiga", () => {
    const e = escenario();
    const alTerminar = vi.fn();
    acompanarPantallaCompleta(e.ventana, { origen: ORIGEN, consola: e.consola, alTerminar });
    e.gastar(); // window.open
    e.lista();
    vi.advanceTimersByTime(3000);
    expect(alTerminar).not.toHaveBeenCalled();
    e.clic();
    vi.advanceTimersByTime(200);
    expect(alTerminar).toHaveBeenCalledWith({ como: "completa", sola: false });
  });

  it("doble clic: el segundo llega antes de que la ventana esté lista y se le pasa apenas avisa", () => {
    const e = escenario();
    const alTerminar = vi.fn();
    const alIntentar = vi.fn();
    acompanarPantallaCompleta(e.ventana, { origen: ORIGEN, consola: e.consola, alTerminar, alIntentar });
    e.gastar();
    e.clic();
    expect(e.ventana.postMessage).not.toHaveBeenCalled(); // todavía no puede recibirlo
    e.lista();
    vi.advanceTimersByTime(200);
    expect(alIntentar).toHaveBeenCalledWith(1);
    expect(alTerminar).toHaveBeenCalledWith({ como: "completa", sola: false });
  });

  it("una tecla también sirve", () => {
    const e = escenario();
    acompanarPantallaCompleta(e.ventana, { origen: ORIGEN, consola: e.consola });
    e.lista();
    e.clic(null, "keydown");
    expect(e.ventana.document.fullscreenElement).toBeTruthy();
  });

  it("con la extensión o el permiso de la computadora entra sola: lo dice y no gasta ningún clic", () => {
    const e = escenario();
    const alTerminar = vi.fn();
    acompanarPantallaCompleta(e.ventana, { origen: ORIGEN, consola: e.consola, alTerminar });
    e.lista();
    e.ventana.document = { defaultView: { matchMedia: () => ({ matches: true }) } }; // la extensión: sin fullscreenElement
    vi.advanceTimersByTime(200);
    expect(alTerminar).toHaveBeenCalledWith({ como: "completa", sola: true });
  });

  it("si la tocaron en el proyector no cuenta como «entra sola»", () => {
    const e = escenario();
    const alTerminar = vi.fn();
    acompanarPantallaCompleta(e.ventana, { origen: ORIGEN, consola: e.consola, alTerminar });
    e.ventana.navigator.userActivation.hasBeenActive = true;
    e.ventana.document.fullscreenElement = {};
    vi.advanceTimersByTime(200);
    expect(alTerminar).toHaveBeenCalledWith({ como: "completa", sola: false });
  });

  it("«Seguir sin pantalla completa» no la pone completa", () => {
    const e = escenario();
    acompanarPantallaCompleta(e.ventana, { origen: ORIGEN, consola: e.consola });
    e.lista();
    e.clic({ closest: (s) => (s === "[data-seguir-asi]" ? {} : null) });
    expect(e.ventana.document.fullscreenElement).toBeNull();
  });

  it("ignora los avisos de otras ventanas y de otros sitios", () => {
    const e = escenario();
    acompanarPantallaCompleta(e.ventana, { origen: ORIGEN, consola: e.consola });
    e.lista({});
    e.lista(e.ventana, "https://otro.sitio");
    e.clic();
    expect(e.ventana.postMessage).not.toHaveBeenCalled();
  });

  it("«Proyección» con la ventana ya abierta: le pasa ESE clic aunque se vea completa (traerla al frente la saca)", () => {
    const e = escenario();
    e.ventana.document.fullscreenElement = {};
    e.clic();
    acompanarPantallaCompleta(e.ventana, { origen: ORIGEN, consola: e.consola, yaLista: true });
    expect(e.ventana.postMessage).toHaveBeenCalledTimes(1);
  });

  it("si cierran la ventana, avisa; y al terminar o soltarla deja de escuchar", () => {
    const e = escenario();
    const alTerminar = vi.fn();
    acompanarPantallaCompleta(e.ventana, { origen: ORIGEN, consola: e.consola, alTerminar });
    e.lista();
    e.ventana.closed = true;
    vi.advanceTimersByTime(200);
    expect(alTerminar).toHaveBeenCalledWith({ como: "cerrada", sola: false });
    e.ventana.closed = false;
    e.clic();
    expect(e.ventana.postMessage).toHaveBeenCalledTimes(1); // solo el intento al avisar que estaba lista

    const f = escenario();
    const otro = vi.fn();
    acompanarPantallaCompleta(f.ventana, { origen: ORIGEN, consola: f.consola, alTerminar: otro }).soltar();
    f.lista();
    f.clic();
    f.ventana.closed = true;
    vi.advanceTimersByTime(1000);
    expect(f.ventana.postMessage).not.toHaveBeenCalled();
    expect(otro).not.toHaveBeenCalled();
  });
});
