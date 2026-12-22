// @vitest-environment jsdom
// El primer día en el teléfono (Eldin, 2026-12-22): el control que lleva el culto, "¿Dónde lo quieres ver?", la tarjeta
// del primer culto en Inicio, la prueba en el encabezado y el Modo Predicar en el mismo teléfono que transmite.
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, act, within } from "@testing-library/react";

const insertados = [];
vi.mock("../lib/supabaseClient.js", () => ({
  supabase: { from: () => ({ insert: async (fila) => { insertados.push(fila); return { error: null }; } }), rpc: async () => ({ data: null, error: null }) },
  callUsersFunction: vi.fn(),
}));
const tele = { vincular: vi.fn(async () => true) };
vi.mock("../lib/conectarTv.js", () => ({ vincularTv: (...a) => tele.vincular(...a), direccionTv: () => "https://app.ejemplo.com/tv" }));
const plan = { actual: null };
vi.mock("../lib/planes.js", async (original) => ({ ...(await original()), usePlan: () => plan.actual }));

window.scrollTo = () => {};
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };
beforeEach(() => { insertados.length = 0; tele.vincular.mockReset(); tele.vincular.mockResolvedValue(true); plan.actual = null; });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const { default: ControlRemoto } = await import("../components/ControlRemoto.jsx");
const { default: DondeVerlo } = await import("../components/DondeVerlo.jsx");
const { default: PrimerCulto } = await import("../components/PrimerCulto.jsx");
const { default: ModoPredicar } = await import("../components/ModoPredicar.jsx");
const { PastillaPrueba } = await import("../components/PruebaPlan.jsx");
const esperar = (ms = 10) => act(() => new Promise((r) => setTimeout(r, ms)));
const boton = (name) => screen.getByRole("button", { name });

const evento = {
  id: "e1", title: "Culto dominical",
  serviceOrder: [
    { id: "A", type: "seccion", title: "Alabanza" }, { id: "c1", type: "cancion", songId: "s1" },
    { id: "P", type: "seccion", title: "Predicación" }, { id: "t1", type: "slide", title: "La gracia", bosquejoDe: "P", bosquejoPunto: 1 },
  ],
};
const library = [{ id: "s2", title: "Castillo fuerte", artist: "Unknown" }, { id: "s1", title: "Amanece tu bondad" }];
const cancion = (n, label) => ({ slideId: `c1-${n}-0`, type: "cancion", sectionLabel: label, lines: [`Renglón ${n}`] });
const slides = [cancion(0, "Estrofa 1"), cancion(1, "Coro"), { slideId: "t1", type: "slide", title: "La gracia" }];

describe("el teléfono lleva el culto", () => {
  const abrir = (mas = {}) => {
    const p = { onOrden: vi.fn(() => true), onCancion: vi.fn(() => true), onTerminar: vi.fn(), onPantallas: vi.fn(), onCerrar: vi.fn(), ...mas };
    render(<ControlRemoto modo="llevo" evento={evento} slides={slides} slideAlAire={slides[0]} siguiente={slides[1]} library={library} {...p} />);
    return p;
  };
  it("mueve la pantalla aquí mismo, sin mandar órdenes a otro equipo", async () => {
    const p = abrir();
    fireEvent.click(boton("Diapositiva siguiente")); fireEvent.click(boton("Pantalla en negro")); fireEvent.click(boton("Ir a Coro"));
    await esperar();
    expect(p.onOrden.mock.calls.map(([o]) => [o.accion, o.item_id])).toEqual([["siguiente", null], ["negro", null], ["ir_item", "c1-1"]]);
    expect(insertados).toEqual([]);
  });
  it("al final no manda nada: dice que ya es lo último", () => {
    const p = abrir({ hayMas: false });
    fireEvent.click(boton("Diapositiva siguiente"));
    expect(p.onOrden).not.toHaveBeenCalled();
    expect(screen.getByText("Ya es lo último.")).toBeTruthy();
  });
  it("dice si se ve en una pantalla, y si no, ofrece conectar", () => {
    const p = abrir({ hayPantalla: false });
    fireEvent.click(boton("Conectar"));
    expect(p.onPantallas).toHaveBeenCalled(); cleanup();
    abrir({ hayPantalla: true });
    expect(screen.getByText("Se ve en la pantalla")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Conectar" })).toBeNull();
  });
  it("esconder el control no termina el culto", () => {
    const p = abrir();
    fireEvent.click(boton("Ocultar el control (el culto sigue al aire)"));
    expect(p.onCerrar).toHaveBeenCalled(); expect(p.onTerminar).not.toHaveBeenCalled();
  });
  it("las canciones salen en orden alfabético y con un toque van a la pantalla", async () => {
    const p = abrir();
    fireEvent.click(boton("Canción"));
    const nombres = [...document.querySelectorAll(".wf-control button")].map((b) => b.textContent).filter((t) => t.endsWith("Proyectar"));
    expect(nombres[0]).toMatch(/^Amanece tu bondad.*en este culto/); expect(nombres[1]).toMatch(/^Castillo fuerte/);
    fireEvent.click(screen.getByText("Castillo fuerte")); await esperar();
    expect(p.onCancion).toHaveBeenCalledWith(expect.objectContaining({ id: "s2" }));
  });
  it("un control de presentaciones por Bluetooth también pasa las diapositivas", () => {
    const p = abrir();
    fireEvent.keyDown(window, { key: "PageDown" }); fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(p.onOrden.mock.calls.map(([o]) => o.accion)).toEqual(["siguiente", "anterior"]);
  });
  it("practicando no se puede terminar nada y se puede pasar a proyectar de verdad", () => {
    const deVerdad = vi.fn();
    render(<ControlRemoto modo="practica" evento={evento} slides={slides} slideAlAire={slides[0]} library={library} onOrden={() => true} onProyectarDeVerdad={deVerdad} onCerrar={() => {}} />);
    expect(screen.queryByRole("button", { name: "Terminar" })).toBeNull();
    expect(screen.getByText(/nada de esto sale en ninguna pantalla/)).toBeTruthy();
    fireEvent.click(boton("Proyectar")); expect(deVerdad).toHaveBeenCalled();
  });
});

describe("¿Dónde lo quieres ver?", () => {
  const abrir = (mas = {}) => { const p = { onEmpezar: vi.fn(async () => true), onPracticar: vi.fn(), onComputadora: vi.fn(), onCerrar: vi.fn(), ...mas }; render(<DondeVerlo {...p} />); return p; };
  it("nada se pone al aire hasta elegir", () => {
    const p = abrir();
    expect(screen.getByRole("dialog", { name: "¿Dónde lo quieres ver?" })).toBeTruthy();
    fireEvent.click(boton(/En una Smart TV/));
    expect(p.onEmpezar).not.toHaveBeenCalled();
  });
  it("Smart TV: conecta el número y después empieza el culto", async () => {
    const orden = []; tele.vincular.mockImplementation(async (n, tipo) => { orden.push(["tele", n, tipo]); });
    const p = abrir({ onEmpezar: vi.fn(async () => { orden.push(["empieza"]); return true; }) });
    fireEvent.click(boton(/En una Smart TV/));
    expect(screen.getByText("app.ejemplo.com/tv")).toBeTruthy();
    const conectar = boton("Conectar y proyectar"); expect(conectar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Número que sale en la tele"), { target: { value: "12 34-56 99" } });
    expect(screen.getByLabelText("Número que sale en la tele").value).toBe("123456");
    fireEvent.click(conectar); await esperar();
    expect(orden).toEqual([["tele", "123456", "proyeccion"], ["empieza"]]);
    expect(p.onCerrar).toHaveBeenCalled();
  });
  it("con un número equivocado lo dice y no empieza nada", async () => {
    tele.vincular.mockRejectedValue(new Error("Ese número no existe o ya venció."));
    const p = abrir(); fireEvent.click(boton(/En una Smart TV/));
    fireEvent.change(screen.getByLabelText("Número que sale en la tele"), { target: { value: "000000" } });
    fireEvent.click(boton("Conectar y proyectar")); await esperar();
    expect(screen.getByRole("alert").textContent).toContain("ya venció");
    expect(p.onEmpezar).not.toHaveBeenCalled(); expect(p.onCerrar).not.toHaveBeenCalled();
  });
  it("si ya había otro culto en vivo y la persona se arrepiente, la ventana sigue ahí", async () => {
    const p = abrir({ onEmpezar: vi.fn(async () => false) });
    fireEvent.click(boton("Empezar ya y conectar la pantalla después")); await esperar();
    expect(p.onEmpezar).toHaveBeenCalled(); expect(p.onCerrar).not.toHaveBeenCalled();
  });
  it("duplicar el teléfono empieza ya en grande; practicar no empieza nada", async () => {
    const p = abrir(); fireEvent.click(boton(/Duplicar mi teléfono en la tele/));
    fireEvent.click(boton("Empezar en grande")); await esperar();
    expect(p.onEmpezar).toHaveBeenCalledWith({ enGrande: true }); cleanup();
    const q = abrir(); fireEvent.click(boton(/Solo en mi teléfono, para practicar/));
    expect(q.onPracticar).toHaveBeenCalled(); expect(q.onEmpezar).not.toHaveBeenCalled();
  });
  it("con el culto ya en vivo solo conecta otra pantalla", async () => {
    const p = abrir({ enVivo: true, onMasPantallas: vi.fn(), onEnGrande: vi.fn() });
    expect(screen.getByRole("dialog", { name: "Conecta una pantalla" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /practicar|Empezar ya/ })).toBeNull();
    fireEvent.click(boton(/En una Smart TV/));
    fireEvent.change(screen.getByLabelText("Número que sale en la tele"), { target: { value: "654321" } });
    fireEvent.click(boton("Conectar")); await esperar();
    expect(screen.getByRole("dialog", { name: "Tele conectada" })).toBeTruthy();
    expect(p.onEmpezar).not.toHaveBeenCalled();
  });
});

describe("la tarjeta del primer culto en Inicio", () => {
  const demo = { ...evento, title: "Culto de ejemplo" };
  const pasos = [{ clave: "canciones", hecho: false, detalle: "" }, { clave: "culto", hecho: false, detalle: "" }, { clave: "proyectar", hecho: false, detalle: "" }];
  const abrir = (mas = {}) => {
    const p = { onProyectar: vi.fn(), onAbrirEvento: vi.fn(), onIrAEventos: vi.fn(), onBuscarInternet: vi.fn(), onImportar: vi.fn(), onNuevaCancion: vi.fn(), onInvitar: vi.fn(), onOcultar: vi.fn(), ...mas };
    render(<PrimerCulto evento={demo} slides={slides} pasos={pasos} {...p} />); return p;
  };
  it("muestra su culto y lo proyecta con un toque", () => {
    const p = abrir();
    expect(screen.getByText("Así se ve tu culto en la pantalla")).toBeTruthy();
    fireEvent.click(boton("Proyectarlo ahora")); expect(p.onProyectar).toHaveBeenCalledWith("e1");
  });
  it("la muestra pasa sola y deja de hacerlo cuando la persona la toca", () => {
    vi.useFakeTimers(); abrir();
    const vista = () => screen.getByRole("button", { name: /^Diapositiva \d de/ }).getAttribute("aria-label");
    expect(vista()).toContain("Diapositiva 1 de 3");
    act(() => { vi.advanceTimersByTime(3900); }); expect(vista()).toContain("Diapositiva 2 de 3");
    fireEvent.click(screen.getByRole("button", { name: /^Diapositiva 2/ })); expect(vista()).toContain("Diapositiva 3 de 3");
    act(() => { vi.advanceTimersByTime(20000); }); expect(vista()).toContain("Diapositiva 3 de 3");
  });
  it("«Pon tus canciones» ofrece los cuatro caminos", () => {
    const p = abrir(); fireEvent.click(boton(/Pon tus canciones/));
    const hoja = screen.getByRole("dialog", { name: "Pon tus canciones" });
    expect(within(hoja).getByRole("link", { name: /WhatsApp/ }).getAttribute("href")).toContain("wa.me/50239816407");
    fireEvent.click(within(hoja).getByRole("button", { name: /Buscar en internet/ }));
    expect(p.onBuscarInternet).toHaveBeenCalled(); expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("después de proyectar invita a hacerlo suyo; quien no puede transmitir no ve el botón", () => {
    abrir({ yaProyecto: true }); expect(screen.getByText("Ya lo viste en la pantalla")).toBeTruthy(); expect(boton("Proyectarlo otra vez")).toBeTruthy(); cleanup();
    abrir({ onProyectar: null }); expect(screen.queryByRole("button", { name: /Proyectarlo/ })).toBeNull();
  });
});

describe("la prueba gratis en el encabezado del teléfono", () => {
  const en = (dias) => new Date(Date.now() + dias * 86400000 - 3600000).toISOString();
  it("solo la ve un administrador en prueba", () => {
    plan.actual = { soy_admin: true, en_prueba: true, vence: en(9) }; render(<PastillaPrueba />);
    expect(screen.getByRole("button").textContent).toBe("Prueba · 9 días"); cleanup();
    plan.actual = { soy_admin: false, en_prueba: true, vence: en(9) }; render(<PastillaPrueba />); expect(screen.queryByRole("button")).toBeNull(); cleanup();
    plan.actual = { soy_admin: true, en_prueba: false, vence: en(9) }; render(<PastillaPrueba />); expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("Modo Predicar en el mismo teléfono que lleva el culto", () => {
  const bosquejo = { titulo: "La gracia que transforma", puntos: [{ id: "p1", titulo: "La gracia", versiculos: [] }] };
  it("pasa las diapositivas ahí mismo, sin mandar órdenes", async () => {
    const ejecutar = vi.fn(() => true);
    render(<ModoPredicar bosquejo={bosquejo} serviceOrder={evento.serviceOrder} bloqueId="P" enVivo slideAlAire={{ slideId: "t1" }} control={{ bloqueId: null, ejecutar }} onClose={() => {}} />);
    fireEvent.click(boton("Diapositiva siguiente en la pantalla")); await esperar();
    expect(ejecutar).toHaveBeenCalledWith({ accion: "siguiente", item_id: null, bloque_id: null, datos: null });
    expect(insertados).toEqual([]);
  });
});
