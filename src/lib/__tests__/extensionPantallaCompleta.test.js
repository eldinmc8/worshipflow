import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { URL_APP_PROPIA } from "../portada.js";

// La extensión que pone la proyección en pantalla completa con un solo clic (extension-pantalla-completa/, 2026-12-26).
const leer = (archivo) => readFileSync(new URL(`../../../extension-pantalla-completa/${archivo}`, import.meta.url), "utf8");

const enPagina = ({ search, opener = {} }) => {
  const sendMessage = vi.fn();
  runInNewContext(leer("proyeccion.js"), { location: { search }, window: { opener }, chrome: { runtime: { sendMessage } } });
  return sendMessage;
};

const enFondo = async ({ ventana, mensaje = { wf: "pantalla-completa" }, frameId = 0 }) => {
  let alMensaje;
  const update = vi.fn();
  const windows = { get: () => (ventana ? Promise.resolve(ventana) : Promise.reject(new Error("No window"))), update };
  runInNewContext(leer("fondo.js"), { chrome: { runtime: { onMessage: { addListener: (f) => { alMensaje = f; } } }, windows } });
  alMensaje(mensaje, { frameId, tab: { windowId: 7 } });
  await new Promise((r) => setTimeout(r, 0));
  return update;
};

describe("extensión de pantalla completa", () => {
  it("solo corre en la app y no pide ningún permiso", () => {
    const m = JSON.parse(leer("manifest.json"));
    expect(m.content_scripts[0].matches).toEqual([`${URL_APP_PROPIA}*`]);
    expect(m.permissions).toBeUndefined();
    expect(m.host_permissions).toBeUndefined();
  });

  it("avisa solo desde la proyección que abrió la consola", () => {
    expect(enPagina({ search: "?screen=publico&igl=prueba" })).toHaveBeenCalledWith({ wf: "pantalla-completa" });
    expect(enPagina({ search: "?screen=publico&igl=prueba", opener: null })).not.toHaveBeenCalled(); // un televisor
    expect(enPagina({ search: "?repertorio=1" })).not.toHaveBeenCalled();
    expect(enPagina({ search: "" })).not.toHaveBeenCalled(); // la consola
  });

  it("pone completa la ventana de proyección y nada más", async () => {
    expect(await enFondo({ ventana: { id: 7, type: "popup", state: "normal" } })).toHaveBeenCalledWith(7, { state: "fullscreen" });
    expect(await enFondo({ ventana: { id: 7, type: "normal", state: "normal" } })).not.toHaveBeenCalled();
    expect(await enFondo({ ventana: { id: 7, type: "popup", state: "fullscreen" } })).not.toHaveBeenCalled();
    expect(await enFondo({ ventana: { id: 7, type: "popup", state: "normal" }, frameId: 3 })).not.toHaveBeenCalled();
    expect(await enFondo({ ventana: { id: 7, type: "popup", state: "normal" }, mensaje: { otra: 1 } })).not.toHaveBeenCalled();
    expect(await enFondo({ ventana: null })).not.toHaveBeenCalled(); // la cerraron: no truena
  });
});
