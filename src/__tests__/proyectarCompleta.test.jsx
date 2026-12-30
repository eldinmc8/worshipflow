// @vitest-environment jsdom
// "Proyectar este culto" en la computadora, con la app completa y un proyector de mentira que sigue las reglas de Chrome:
// el primer clic abre la ventana y el siguiente, en la consola, la pone completa (2026-12-26).
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, act, waitFor } from "@testing-library/react";
import { crearSupabaseFalso } from "./apoyo/supabasePantallas.js";

const IG = "ig-1", U = "u-admin", EV = "ev-1";
// El culto empieza dentro de 2 horas, a la hora que se corra la prueba: Inicio solo enseña cultos que no han empezado,
// y con una hora fija (10:00 de hoy) la prueba fallaba después de las 10 de la mañana (2026-12-30).
const inicio = new Date(Date.now() + 2 * 60 * 60 * 1000);
const dos = (n) => String(n).padStart(2, "0");
const fecha = `${inicio.getFullYear()}-${dos(inicio.getMonth() + 1)}-${dos(inicio.getDate())}`;
const hora = `${dos(inicio.getHours())}:${dos(inicio.getMinutes())}:00`;
const datos = {
  iglesias: [{ id: IG, nombre: "Iglesia de Prueba", slug: "prueba", activa: true }],
  usuarios: [{ id: U, nombre: "Ana Admin", rol: "admin", rol_id: null, iglesia_id: IG, email: "ana@ejemplo.org" }],
  eventos: [{ id: EV, titulo: "Culto dominical", fecha, hora, fecha_label: "", ubicacion: "Templo", es_plantilla: false, iglesia_id: IG }],
  items_servicio: [
    { id: "i1", evento_id: EV, orden: 0, tipo: "slide", titulo: "¡Bienvenidos!", subtitulo: "Iglesia de Prueba", fondo_tipo: "color", estructura: [] },
    { id: "i2", evento_id: EV, orden: 1, tipo: "slide", titulo: "Anuncios", subtitulo: "", fondo_tipo: "color", estructura: [] },
  ],
};
const bd = { actual: crearSupabaseFalso(datos) }; // una limpia por prueba: si no, el culto sigue "en vivo" en la siguiente
vi.mock("../lib/supabaseClient.js", () => ({ supabase: new Proxy({}, { get: (_t, k) => bd.actual[k] }), callUsersFunction: () => Promise.resolve({}) }));

window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
window.scrollTo = () => {};
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || function () {};
Element.prototype.scrollTo = Element.prototype.scrollTo || function () {};
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };
globalThis.IntersectionObserver ||= class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
HTMLCanvasElement.prototype.getContext = () => null;
HTMLMediaElement.prototype.play = () => Promise.resolve();
HTMLMediaElement.prototype.pause = () => {};

const laptop = { left: 0, top: 0, width: 1920, height: 1080, availLeft: 0, availTop: 0, availWidth: 1920, availHeight: 1040, isPrimary: true };
const proyector = { left: 1920, top: 0, width: 1280, height: 720, availLeft: 1920, availTop: 0, availWidth: 1280, availHeight: 720, isPrimary: false };
let permiso = false; // el que da cada clic; abrir la ventana o pasarlo lo gasta
let proyeccion;
const ventanaNueva = (url) => ({
  closed: false, location: { href: url }, screenX: 1920, screenY: 0,
  document: { readyState: "loading", fullscreenElement: null, documentElement: { requestFullscreen: vi.fn(() => Promise.reject(new Error("no"))) } },
  navigator: { userActivation: { hasBeenActive: false } },
  moveTo: vi.fn(), resizeTo: vi.fn(),
  focus: vi.fn(function () { this.document.fullscreenElement = null; }), // Chrome la saca de pantalla completa
  close() { this.closed = true; },
  postMessage: vi.fn(function (_m, o) {
    if (o?.delegate !== "fullscreen" || !permiso) throw new Error("sin permiso");
    permiso = false;
    setTimeout(() => { this.document.fullscreenElement = {}; }, 20);
  }),
});

beforeEach(() => {
  bd.actual = crearSupabaseFalso(datos);
  permiso = false;
  window.getScreenDetails = async () => ({ screens: [laptop, proyector], currentScreen: laptop });
  window.open = vi.fn((url) => { permiso = false; proyeccion = ventanaNueva(url); return proyeccion; });
  window.addEventListener("pointerdown", darPermiso, true);
});
const darPermiso = () => { permiso = true; };
afterEach(() => {
  window.removeEventListener("pointerdown", darPermiso, true);
  cleanup();
  localStorage.clear(); sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

const { default: App } = await import("../PrototipoWorshipFlow.jsx");
const { default: ConfirmDialogHost } = await import("../ConfirmDialogHost.jsx");
const { CLAVES_TUTORIAL } = await import("../lib/tutoriales.js");
const { ponerAspectoNuevo } = await import("../lib/aspecto.js");
const perfil = { id: U, nombre: "Ana Admin", rol: "admin", iglesia_id: IG, email: "ana@ejemplo.org", tutoriales_vistos: Object.values(CLAVES_TUTORIAL), iglesias: datos.iglesias[0] };
const myIglesia = { slug: "prueba", nombre: "Iglesia de Prueba", logoUrl: null, colorPrimario: null, colorAcento: null, categoriasCanciones: null, formatoLetra: "dos_lineas", dividirVersiculos: false };
const clic = (el) => { fireEvent.pointerDown(el); fireEvent.click(el); };
const esperar = (ms) => act(() => new Promise((r) => setTimeout(r, ms)));
const avisaLista = () => act(() => {
  proyeccion.document.readyState = "complete";
  window.dispatchEvent(Object.assign(new Event("message"), { source: proyeccion, origin: window.location.origin, data: { wf: "wf-proyeccion-lista" } }));
});
const TARJETA = "Un clic más y queda completa";
async function proyectar() {
  ponerAspectoNuevo(true);
  render(<><App userId={U} perfil={perfil} myIglesia={myIglesia} onIglesiaActualizada={() => {}} onGoToUsuarios={() => {}} onGoToRoles={() => {}} onGoToPlataforma={null} /><ConfirmDialogHost /></>);
  const boton = await screen.findByRole("button", { name: /Proyectar este culto/ }, { timeout: 6000 });
  clic(boton);
  await waitFor(() => expect(window.open).toHaveBeenCalledTimes(1));
}

describe("Proyectar este culto", () => {
  it("un clic abre la proyección en el proyector y el siguiente, en la consola, la pone completa", async () => {
    await proyectar();
    expect(window.open.mock.calls[0][0]).toMatch(/\?screen=publico/);
    expect(window.open.mock.calls[0][2]).toMatch(/left=1920,top=0,width=1280,height=720/);
    avisaLista();
    expect(await screen.findByText(TARJETA)).toBeTruthy();
    expect(proyeccion.document.documentElement.requestFullscreen).not.toHaveBeenCalled(); // con el permiso automático Chrome se caía
    fireEvent.pointerDown(document.querySelector("[data-falta-un-clic]"));
    await waitFor(() => expect(screen.queryByText(TARJETA)).toBeNull());
    expect(proyeccion.document.fullscreenElement).toBeTruthy();

    // "Proyección" estando ya completa: la trae al frente sin moverla y vuelve a quedar completa.
    proyeccion.moveTo.mockClear();
    clic((await screen.findAllByRole("button", { name: /^Proyección/ }))[0]);
    await esperar(250);
    expect(window.open).toHaveBeenCalledTimes(1);
    expect(proyeccion.focus).toHaveBeenCalled();
    expect(proyeccion.moveTo).not.toHaveBeenCalled();
    expect(proyeccion.document.fullscreenElement).toBeTruthy();
    expect(document.querySelector("[data-falta-un-clic]")).toBeNull();
  });

  it("con doble clic entra de una vez, sin enseñar la tarjeta", async () => {
    await proyectar();
    fireEvent.pointerDown(document.querySelector("[data-falta-un-clic]"));
    avisaLista();
    await waitFor(() => expect(document.querySelector("[data-falta-un-clic]")).toBeNull());
    expect(proyeccion.document.fullscreenElement).toBeTruthy();
    expect(screen.queryByText(TARJETA)).toBeNull();
  });

  it("al finalizar con la tarjeta puesta, se cierran las dos", async () => {
    await proyectar();
    avisaLista();
    await screen.findByText(TARJETA);
    clic((await screen.findAllByRole("button", { name: /Finalizar evento/ }))[0]);
    clic(await screen.findByRole("button", { name: "Sí, finalizar" }));
    await waitFor(() => expect(proyeccion.closed).toBe(true));
    expect(document.querySelector("[data-falta-un-clic]")).toBeNull();
  });
});
