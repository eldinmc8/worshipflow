// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { leerPestanas, guardarPestanas, abrirPestana, cerrarPestana, MAX_PESTANAS, textoDeVersiculos, alAireEnOtraVersion, segundaSugerida } from "../lib/pestanasBiblia.js";
import { partesDeVersiculoDoble, expandirVersiculosLargos } from "../lib/dividirTexto.js";

beforeEach(() => localStorage.clear());

describe("pestañas de versiones de la Biblia", () => {
  it("se abren al elegir una versión y no se repiten", () => {
    expect(abrirPestana(["RV1960"], "NTV")).toEqual(["RV1960", "NTV"]);
    expect(abrirPestana(["RV1960", "NTV"], "RV1960")).toEqual(["RV1960", "NTV"]);
  });
  it("con demasiadas se cierra la más vieja", () => {
    let l = [];
    for (let i = 0; i < MAX_PESTANAS + 2; i++) l = abrirPestana(l, `V${i}`);
    expect(l).toHaveLength(MAX_PESTANAS);
    expect(l[0]).toBe("V2");
  });
  it("cerrar la que se ve pasa a la de al lado; siempre queda una", () => {
    expect(cerrarPestana(["A", "B", "C"], "B", "B")).toEqual({ lista: ["A", "C"], activa: "C" });
    expect(cerrarPestana(["A", "B", "C"], "C", "C")).toEqual({ lista: ["A", "B"], activa: "B" });
    expect(cerrarPestana(["A", "B"], "B", "A")).toEqual({ lista: ["A"], activa: "A" });
    expect(cerrarPestana(["A"], "A", "A")).toEqual({ lista: ["A"], activa: "A" });
  });
  it("cada computadora recuerda las suyas, sin versiones que ya no existen", () => {
    guardarPestanas(["RV1960", "VIEJA", "NTV"]);
    expect(leerPestanas("LBLA", (c) => c !== "VIEJA")).toEqual(["RV1960", "NTV", "LBLA"]);
    localStorage.setItem("wf_biblia_pestanas", "no es json");
    expect(leerPestanas("RV1960")).toEqual(["RV1960"]);
  });
  it("propone como segunda versión otra pestaña abierta", () => {
    expect(segundaSugerida(["RV1960", "NTV"], "RV1960")).toBe("NTV");
    expect(segundaSugerida(["RV1960"], "RV1960")).toBe(null);
  });
  it("une los versículos de un rango", () => {
    const cap = [{ verse: 1, text: "a" }, { verse: 2, text: " b " }, { verse: 3, text: "c" }];
    expect(textoDeVersiculos(cap, 2)).toBe("b");
    expect(textoDeVersiculos(cap, 1, 3)).toBe("a b c");
    expect(textoDeVersiculos(cap, 9)).toBe(null);
  });
  it("avisa cuando lo que está al aire es otra versión", () => {
    const vivo = { bookId: 43, chapter: 3, verseStart: 16, version: "RV1960", version2: null };
    expect(alAireEnOtraVersion(vivo, "RV1960", null)).toBe(false);
    expect(alAireEnOtraVersion(vivo, "NTV", null)).toBe(true);
    expect(alAireEnOtraVersion(vivo, "RV1960", "NTV")).toBe(true);
    expect(alAireEnOtraVersion({ ...vivo, version2: "NTV" }, "RV1960", "NTV")).toBe(false);
    expect(alAireEnOtraVersion(null, "NTV", null)).toBe(false);
  });
});

describe("dos versiones a la vez", () => {
  const largo = (n, p) => Array.from({ length: n }, (_, i) => `${p}${i}`).join(" ");
  it("las dos se parten en el mismo número de partes, cada una con la mitad de palabras", () => {
    const { partes, partes2 } = partesDeVersiculoDoble(largo(30, "a"), largo(30, "b"), 40);
    expect(partes).toHaveLength(2);
    expect(partes2).toHaveLength(2);
    expect(partesDeVersiculoDoble(largo(30, "a"), "", 40).partes).toHaveLength(1);
  });
  it("cada parte en pantalla lleva su pedazo de la segunda versión", () => {
    const slides = expandirVersiculosLargos([{ slideId: "x", type: "biblia", reference: "Jn 1:1", text: largo(30, "a"), text2: largo(30, "b"), version: "RV1960", version2: "NTV" }], 40);
    expect(slides).toHaveLength(2);
    expect(slides[0].text2.startsWith("b0")).toBe(true);
    expect(slides[1].text2.endsWith("b29")).toBe(true);
    expect(slides[1].baseText2).toBe(largo(30, "b"));
  });
  it("un versículo corto queda en una sola diapositiva con sus dos versiones", () => {
    const s = { slideId: "x", type: "biblia", reference: "Jn 3:16", text: "corto", text2: "short", version: "RV1960", version2: "KJV" };
    expect(expandirVersiculosLargos([s], 40)).toEqual([s]);
  });
});
