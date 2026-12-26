// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { reenviarTecla } from "../teclasProyeccion.js";

const consolaFalsa = () => {
  const consola = new EventTarget();
  const teclas = [];
  consola.addEventListener("keydown", (e) => teclas.push(e.key));
  return { consola, teclas };
};

describe("las teclas que caen en la ventana de proyección llegan a la consola", () => {
  it("flechas, espacio, control de presentación, negro y fijar", () => {
    const { consola, teclas } = consolaFalsa();
    for (const key of ["ArrowRight", "ArrowLeft", "PageDown", "PageUp", " ", "b", "F"]) {
      expect(reenviarTecla(new KeyboardEvent("keydown", { key }), consola)).toBe(true);
    }
    expect(teclas).toEqual(["ArrowRight", "ArrowLeft", "PageDown", "PageUp", " ", "b", "F"]);
  });
  it("lo demás no: otras letras, Esc y los atajos del navegador (Ctrl+F, Alt+flecha)", () => {
    const { consola, teclas } = consolaFalsa();
    expect(reenviarTecla(new KeyboardEvent("keydown", { key: "a" }), consola)).toBe(false);
    expect(reenviarTecla(new KeyboardEvent("keydown", { key: "Escape" }), consola)).toBe(false);
    expect(reenviarTecla(new KeyboardEvent("keydown", { key: "f", ctrlKey: true }), consola)).toBe(false);
    expect(reenviarTecla(new KeyboardEvent("keydown", { key: "ArrowLeft", altKey: true }), consola)).toBe(false);
    expect(teclas).toEqual([]);
  });
  it("si la consola ya no está, no falla", () => {
    const e = new KeyboardEvent("keydown", { key: "ArrowRight" });
    expect(reenviarTecla(e, null)).toBe(false);
    expect(reenviarTecla(e, { closed: true, dispatchEvent: vi.fn() })).toBe(false);
    expect(reenviarTecla(e, { closed: false, dispatchEvent: () => { throw new Error("otro sitio"); } })).toBe(false);
  });
});
