// @vitest-environment jsdom
// "Un clic más y queda completa" en la consola, y la ventana del proyector que ella abre (Eldin, 2026-12-26: "que salga
// automáticamente, sin darle clic a la segunda pantalla").
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";

vi.mock("../lib/supabaseClient.js", () => ({
  supabase: { channel: () => ({ on() { return this; }, subscribe() { return this; }, send: async () => {} }), removeChannel: () => {}, rpc: async () => ({ data: null, error: null }) },
  callUsersFunction: vi.fn(),
}));
vi.mock("../lib/usarSesionPublica.js", () => ({
  useSesionPublica: () => ({ vencido: false, iglesiaId: "ig-1", fila: { evento_id: "e1", slide_actual: { type: "slide", title: "¡Bienvenidos!" }, estilo_en_vivo: {}, en_negro: false } }),
}));
window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };

const { default: FaltaUnClic } = await import("../components/FaltaUnClic.jsx");
const { default: PublicScreen } = await import("../PublicScreen.jsx");
const { entraSola, recordarEntraSola } = await import("../lib/delegarPantallaCompleta.js");
const { _reiniciarAtras } = await import("../lib/atras.js");
const { ponerAspectoNuevo } = await import("../lib/aspecto.js");

beforeEach(() => { vi.useFakeTimers(); _reiniciarAtras(); });
afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });
const pasar = (ms) => act(() => { vi.advanceTimersByTime(ms); });
const tarjeta = () => screen.queryByText("Un clic más y queda completa");
const tapa = () => document.querySelector("[data-falta-un-clic]");

describe("la tarjeta de la consola", () => {
  it("tapa la consola desde el primer instante, pero se ve hasta que pasa la espera", () => {
    render(<FaltaUnClic demora={450} onSeguirAsi={() => {}} />);
    expect(tapa()).toBeTruthy();
    expect(tarjeta()).toBeNull();
    pasar(500);
    expect(tarjeta()).toBeTruthy();
    expect(screen.getByText(/No tienes que tocar el proyector/)).toBeTruthy();
  });

  it("el truco del doble clic nombra el botón como se llama en cada aspecto", () => {
    ponerAspectoNuevo(true);
    render(<FaltaUnClic demora={0} onSeguirAsi={() => {}} />);
    pasar(10);
    expect(screen.getByText(/«Proyectar este culto»/)).toBeTruthy();
    cleanup();
    ponerAspectoNuevo(false);
    render(<FaltaUnClic demora={0} onSeguirAsi={() => {}} />);
    pasar(10);
    expect(screen.getByText(/«Iniciar evento»/)).toBeTruthy();
  });

  it("con doble clic no parpadea: espera a que entre, y solo si no entró se ve", () => {
    render(<FaltaUnClic demora={450} onSeguirAsi={() => {}} />);
    pasar(300);
    fireEvent.pointerDown(tapa());
    pasar(800);
    expect(tarjeta()).toBeNull();
    pasar(200);
    expect(tarjeta()).toBeTruthy();
  });

  it("la tecla que pone la pantalla completa no pasa además la diapositiva; Esc la cierra", () => {
    const consola = vi.fn();
    window.addEventListener("keydown", consola);
    const seguir = vi.fn();
    render(<FaltaUnClic demora={0} onSeguirAsi={seguir} />);
    pasar(10);
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    expect(seguir).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(seguir).toHaveBeenCalledTimes(1);
    expect(consola).not.toHaveBeenCalled();
    window.removeEventListener("keydown", consola);
  });

  it("«Seguir sin pantalla completa» no se puede tocar sin querer con un doble clic lento", () => {
    const seguir = vi.fn();
    render(<FaltaUnClic demora={450} onSeguirAsi={seguir} />);
    pasar(460);
    const boton = screen.getByRole("button", { name: "Seguir sin pantalla completa" });
    fireEvent.click(boton);
    expect(seguir).not.toHaveBeenCalled();
    expect(boton.hasAttribute("data-seguir-asi")).toBe(false); // ese clic todavía cuenta para la pantalla completa
    pasar(800);
    expect(boton.hasAttribute("data-seguir-asi")).toBe(true);
    fireEvent.click(boton);
    expect(seguir).toHaveBeenCalledTimes(1);
  });

  it("si después de dos clics no entró, dice qué hacer", () => {
    render(<FaltaUnClic demora={0} intentos={2} onSeguirAsi={() => {}} />);
    pasar(10);
    expect(screen.getByText(/haz un clic sobre la ventana que está en el proyector/)).toBeTruthy();
  });

  it("recuerda si en esta computadora entra sola", () => {
    expect(entraSola()).toBe(false);
    recordarEntraSola(true);
    expect(entraSola()).toBe(true);
    recordarEntraSola(false);
    expect(entraSola()).toBe(false);
  });
});

describe("la ventana del proyector", () => {
  const LETRERO = "Toca la pantalla para ponerla completa";
  let consola;
  const conConsola = (si) => {
    consola = si ? Object.assign(new EventTarget(), { closed: false }) : null;
    Object.defineProperty(window, "opener", { value: consola, configurable: true });
  };
  const completa = (si) => {
    Object.defineProperty(document, "fullscreenElement", { value: si ? document.documentElement : null, configurable: true });
    act(() => { document.dispatchEvent(new Event("fullscreenchange")); });
  };
  beforeEach(() => {
    window.history.replaceState(null, "", "/?screen=publico&igl=prueba&iid=ig-1");
    Object.defineProperty(document, "fullscreenEnabled", { value: true, configurable: true });
    HTMLElement.prototype.requestFullscreen = vi.fn(() => Promise.reject(new TypeError("Permissions check failed")));
  });
  afterEach(() => { conConsola(false); Object.defineProperty(document, "fullscreenElement", { value: null, configurable: true }); });

  it("abierta por la consola no le enseña ningún letrero a la iglesia", () => {
    conConsola(true);
    render(<PublicScreen />);
    pasar(3900);
    expect(screen.queryByText(LETRERO)).toBeNull();
    expect(screen.queryByText("Pantalla completa")).toBeNull();
    pasar(15000);
    expect(screen.queryByText(LETRERO)).toBeNull();
  });

  it("en un televisor o abierta a mano sigue igual: pide tocar la pantalla", () => {
    conConsola(false);
    render(<PublicScreen />);
    pasar(600);
    expect(screen.getByText(LETRERO)).toBeTruthy();
    completa(true);
    expect(screen.queryByText(LETRERO)).toBeNull();
  });

  it("las flechas y el control de presentación pasan las diapositivas aunque el teclado haya quedado en el proyector", () => {
    conConsola(true);
    const teclas = [];
    consola.addEventListener("keydown", (e) => teclas.push(e.key));
    render(<PublicScreen />);
    fireEvent.keyDown(window, { key: "ArrowRight" }); // todavía sin pantalla completa: esa tecla es para ponerla
    expect(teclas).toEqual([]);
    completa(true);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "PageUp" });
    fireEvent.keyDown(window, { key: "x" });
    expect(teclas).toEqual(["ArrowRight", "PageUp"]);
  });
});
