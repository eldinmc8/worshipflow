import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";
import { MENSAJE_FS, MENSAJE_LISTA } from "../delegarPantallaCompleta.js";

// El guion de index.html que pone la proyección en pantalla completa antes de que cargue la app (2026-12-26).
const GUION = readFileSync("index.html", "utf8").match(/<script>(?:(?!<\/script>)[\s\S])*wf-proyeccion-lista[\s\S]*?<\/script>/)[0].replace(/<\/?script>/g, "");
const ORIGEN = "https://app.ejemplo.com";

function abrir({ ruta = "/?screen=publico&igl=prueba", consola = true, deja = () => false, modoCompleto = false } = {}) {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: ORIGEN + ruta, runScripts: "outside-only" });
  const doc = window.document;
  const pedir = vi.fn(() => {
    if (!deja()) return Promise.reject(new TypeError("Permissions check failed"));
    doc.dispatchEvent(new window.Event("fullscreenchange"));
    return Promise.resolve();
  });
  doc.documentElement.requestFullscreen = pedir;
  window.matchMedia = () => ({ matches: modoCompleto });
  const opener = consola ? { postMessage: vi.fn() } : null;
  Object.defineProperty(window, "opener", { value: opener });
  window.eval(GUION);
  return {
    pedir, opener,
    mensaje: (origin = ORIGEN, wf = MENSAJE_FS) => window.dispatchEvent(Object.assign(new window.Event("message"), { origin, data: { wf } })),
    clic: () => window.dispatchEvent(new window.Event("pointerdown")),
    tecla: (key, mas = {}) => window.dispatchEvent(new window.KeyboardEvent("keydown", { key, ...mas })),
  };
}

describe("la ventana de proyección pide la pantalla completa apenas puede", () => {
  it("avisa a la consola que está lista y la pide de una vez (sirve si la computadora la da sola)", () => {
    const v = abrir();
    expect(v.opener.postMessage).toHaveBeenCalledWith({ wf: MENSAJE_LISTA }, ORIGEN);
    expect(v.pedir).toHaveBeenCalledTimes(1);
  });
  it("la vuelve a pedir con el clic que le pasa la consola, y no con mensajes de otros sitios", () => {
    const v = abrir();
    v.mensaje("https://otro.sitio");
    v.mensaje(ORIGEN, "otra-cosa");
    expect(v.pedir).toHaveBeenCalledTimes(1);
    v.mensaje();
    expect(v.pedir).toHaveBeenCalledTimes(2);
  });
  it("mientras no ha entrado, sirve un clic o una tecla en esa ventana; Esc, F11 y los atajos no", () => {
    const v = abrir();
    v.clic(); v.tecla("ArrowRight");
    expect(v.pedir).toHaveBeenCalledTimes(3);
    v.tecla("Escape"); v.tecla("F11"); v.tecla("Control"); v.tecla("w", { ctrlKey: true });
    expect(v.pedir).toHaveBeenCalledTimes(3);
  });
  it("después de haber entrado ya no la pide sola (el 2026-10-04 tapaba el «elegir archivo» de la consola)", () => {
    const v = abrir({ deja: () => true });
    v.clic(); v.tecla("ArrowRight");
    expect(v.pedir).toHaveBeenCalledTimes(1);
    v.mensaje(); // "Proyección" en la consola sí
    expect(v.pedir).toHaveBeenCalledTimes(2);
  });
  it("con la ventana entera en pantalla completa (extensión, F11) un clic no pide nada", () => {
    const v = abrir({ modoCompleto: true });
    v.clic();
    expect(v.pedir).toHaveBeenCalledTimes(1);
  });
  it("en un televisor, un enlace abierto a mano o la app normal no hace nada", () => {
    expect(abrir({ consola: false }).pedir).not.toHaveBeenCalled();
    const app = abrir({ ruta: "/" });
    app.clic();
    expect(app.pedir).not.toHaveBeenCalled();
    expect(app.opener.postMessage).not.toHaveBeenCalled();
  });
});

describe("la consola", () => {
  it("nunca le pide pantalla completa a la ventana recién abierta: es una página vacía y Chrome se cae", () => {
    expect(readFileSync("src/PrototipoWorshipFlow.jsx", "utf8")).not.toMatch(/requestFullscreen/);
  });
});
