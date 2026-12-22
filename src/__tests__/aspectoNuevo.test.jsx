// @vitest-environment jsdom
// Aspecto nuevo (2026-12-22): mientras Eldin lo prueba está escondido; solo lo ve el equipo que lo prende.
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, cleanup, act } from "@testing-library/react";
import { aspectoNuevo, iniciarAspecto, nombreBotonIniciar, ponerAspectoNuevo, useAspectoNuevo } from "../lib/aspecto.js";
import { salirSuave } from "../lib/movimiento.js";
import { aperturaMontada, bienvenida, recordarApertura, useDetieneApertura } from "../lib/apertura.js";

const abrirEn = (ruta) => window.history.replaceState({ capa: 7 }, "", ruta);
beforeEach(() => { localStorage.clear(); document.documentElement.removeAttribute("data-aspecto"); document.body.innerHTML = ""; abrirEn("/"); });
afterEach(() => { cleanup(); vi.useRealTimers(); delete window.wfApertura; });

describe("interruptor del aspecto nuevo", () => {
  it("sin prenderlo, la app se queda como siempre", () => {
    iniciarAspecto();
    expect(aspectoNuevo()).toBe(false);
    expect(document.documentElement.hasAttribute("data-aspecto")).toBe(false);
    expect(nombreBotonIniciar()).toBe("Iniciar evento");
  });
  it("?nuevo lo prende en este equipo, se recuerda y deja la dirección limpia", () => {
    abrirEn("/?nuevo&evento=9#x");
    iniciarAspecto();
    expect(aspectoNuevo()).toBe(true);
    expect(window.location.pathname + window.location.search + window.location.hash).toBe("/?evento=9#x");
    expect(window.history.state).toEqual({ capa: 7 });
    document.documentElement.removeAttribute("data-aspecto");
    iniciarAspecto(); // la próxima vez, ya sin el enlace
    expect(aspectoNuevo()).toBe(true);
    expect(nombreBotonIniciar()).toBe("Proyectar este culto");
  });
  it("en un teléfono viene prendido, se puede apagar y se recuerda; en la página web no", () => {
    const pantalla = vi.spyOn(window, "screen", "get").mockReturnValue({ width: 390, height: 844 });
    window.matchMedia = () => ({ matches: true });
    try {
      iniciarAspecto();
      expect(aspectoNuevo()).toBe(true);
      ponerAspectoNuevo(false);
      iniciarAspecto();
      expect(aspectoNuevo()).toBe(false);
      localStorage.clear();
      window.wfEsWeb = true;
      iniciarAspecto();
      expect(aspectoNuevo()).toBe(false);
    } finally { pantalla.mockRestore(); delete window.matchMedia; delete window.wfEsWeb; }
  });
  it("?nuevo=no lo quita", () => {
    ponerAspectoNuevo(true);
    abrirEn("/?nuevo=no");
    iniciarAspecto();
    expect(aspectoNuevo()).toBe(false);
    expect(localStorage.getItem("worshipflow_aspecto")).toBe("anterior");
  });
  it("lo que ya está en pantalla cambia al momento", () => {
    function Letrero() { return <p>{useAspectoNuevo() ? "nuevo" : "de siempre"}</p>; }
    const { container } = render(<Letrero />);
    expect(container.textContent).toBe("de siempre");
    act(() => ponerAspectoNuevo(true));
    expect(container.textContent).toBe("nuevo");
  });
});

describe("salida suave de las ventanas", () => {
  const ventana = () => {
    const d = document.createElement("div");
    d.innerHTML = '<input name="t"><textarea></textarea><select><option value="">Sin asignar</option><option value="e">Elena</option></select><input type="checkbox"><input type="radio" name="r" id="a"><input type="radio" name="r" id="b">';
    document.body.appendChild(d);
    const [texto, casilla, , b] = d.querySelectorAll("input");
    texto.value = "Jóvenes"; casilla.checked = true; b.checked = true;
    d.querySelector("textarea").value = "nota"; d.querySelector("select").value = "e";
    return d;
  };
  it("la copia conserva lo escrito y lo elegido, y no cambia la ventana de verdad", () => {
    ponerAspectoNuevo(true);
    const d = ventana();
    window.HTMLElement.prototype.animate = vi.fn(() => ({ finished: new Promise(() => {}) }));
    salirSuave(d, { cuadros: [{ opacity: 1 }, { opacity: 0 }] });
    const copia = document.querySelector("[data-saliendo]");
    expect(copia).toBeTruthy();
    expect(copia.querySelector("select").value).toBe("e");
    expect(copia.querySelector("textarea").value).toBe("nota");
    expect([...copia.querySelectorAll("input")].map((i) => (i.type === "text" ? i.value : i.checked))).toEqual(["Jóvenes", true, false, true]);
    expect([...d.querySelectorAll('input[type="radio"]')].map((i) => i.checked)).toEqual([false, true]);
    delete window.HTMLElement.prototype.animate;
  });
  it("sin el aspecto nuevo no hace copias", () => {
    window.HTMLElement.prototype.animate = vi.fn();
    salirSuave(ventana(), { cuadros: [] });
    expect(document.querySelector("[data-saliendo]")).toBe(null);
    delete window.HTMLElement.prototype.animate;
  });
});

describe("entrada de la app", () => {
  const ponerTelon = () => { const t = document.createElement("div"); t.id = "wf-apertura"; t.innerHTML = "<div></div>"; document.body.appendChild(t); return t; };
  it("el telón espera mientras algo carga y se va cuando ya está listo", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "Date"] });
    ponerAspectoNuevo(true);
    ponerTelon();
    function Carga({ si }) { useDetieneApertura(si); return null; }
    const { rerender } = render(<Carga si />);
    aperturaMontada();
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(document.getElementById("wf-apertura")).toBeTruthy();
    rerender(<Carga si={false} />);
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(document.getElementById("wf-apertura")).toBe(null);
  });
  it("la primera vez, el nombre de la iglesia sale en cuanto se sabe y se queda lo justo para leerlo", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "Date"] });
    ponerAspectoNuevo(true);
    const t = ponerTelon();
    t.innerHTML = '<div><div class="wfa-nombre">WorshipFlow</div></div>';
    aperturaMontada();
    recordarApertura({ nombre: "Camino de Luz" });
    expect(t.querySelector(".wfa-nombre").textContent).toBe("Camino de Luz");
    await act(() => vi.advanceTimersByTimeAsync(700));
    expect(document.getElementById("wf-apertura")).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(document.getElementById("wf-apertura")).toBe(null);
  });
  it("al crear la iglesia da la bienvenida con su nombre; con el aspecto de siempre no hace nada", () => {
    window.wfApertura = vi.fn();
    bienvenida("Nueva Esperanza");
    expect(window.wfApertura).not.toHaveBeenCalled();
    ponerAspectoNuevo(true);
    bienvenida("Nueva Esperanza");
    expect(window.wfApertura).toHaveBeenCalledWith(expect.objectContaining({ nombre: "Nueva Esperanza", saludo: "Bienvenidos" }));
  });
  it("recuerda el nombre de la iglesia y lo olvida al salir", () => {
    recordarApertura({ nombre: "Camino de Luz", primario: "#16324F" });
    expect(JSON.parse(localStorage.getItem("worshipflow_apertura")).nombre).toBe("Camino de Luz");
    recordarApertura(null);
    expect(localStorage.getItem("worshipflow_apertura")).toBe(null);
  });
});
