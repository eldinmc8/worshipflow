// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
vi.mock("../supabaseClient.js", () => ({ supabase: {} }));
import { armarOpinion, estaAplazada, aplazar, DIAS_APLAZAR, mesDe } from "../opiniones.js";

describe("opiniones", () => {
  beforeEach(() => localStorage.clear());

  it("4-5 estrellas con permiso se pueden publicar con nombre e iglesia", () => {
    const o = armarOpinion({ estrellas: 5, texto: "  Muy buena  ", publicar: true, nombre: "Ana", iglesia: "Betel" });
    expect(o).toEqual({ estrellas: 5, texto: "Muy buena", permite_publicar: true, nombre_publico: "Ana", iglesia_publica: "Betel" });
  });

  it("1-3 estrellas nunca se publican aunque marquen el permiso", () => {
    const o = armarOpinion({ estrellas: 3, texto: "Falta algo", publicar: true, nombre: "Ana", iglesia: "Betel" });
    expect(o.permite_publicar).toBe(false);
    expect(o.nombre_publico).toBeNull();
    expect(o.iglesia_publica).toBeNull();
  });

  it("rechaza estrellas fuera de 1 a 5", () => {
    expect(() => armarOpinion({ estrellas: 0 })).toThrow();
    expect(() => armarOpinion({ estrellas: 6 })).toThrow();
  });

  it("'Ahora no' la esconde por 30 días en este equipo", () => {
    const ahora = Date.now();
    expect(estaAplazada(ahora)).toBe(false);
    aplazar(ahora);
    expect(estaAplazada(ahora + (DIAS_APLAZAR - 1) * 86400000)).toBe(true);
    expect(estaAplazada(ahora + (DIAS_APLAZAR + 1) * 86400000)).toBe(false);
  });

  it("fecha para la web", () => {
    expect(mesDe("2026-12-10T12:00:00Z")).toBe("diciembre de 2026");
  });
});
