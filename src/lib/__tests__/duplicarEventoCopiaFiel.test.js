import { describe, it, expect } from "vitest";
import { mapaIdsCopia, reapuntarBosquejosCopia, bosquejosDeCopia } from "../duplicarEvento.js";

// Duplicar un evento (2026-12-05): los bloques de la copia tienen ids nuevos, así que las diapositivas
// del bosquejo y los bosquejos mismos deben apuntar al bloque nuevo, no al original.
describe("duplicar evento: copia fiel de bosquejos", () => {
  const original = [
    { id: "b1", type: "seccion", title: "Alabanza" },
    { id: "b2", type: "seccion", title: "Predicación" },
    { id: "s1", type: "slide", title: "Punto 1", bosquejoDe: "b2" },
    { id: "s2", type: "slide", title: "Ofrenda" },
  ];
  const copia = original.map((it, i) => ({ ...it, id: `n${i + 1}` }));

  it("mapea cada id original a su id nuevo por posición", () => {
    expect(mapaIdsCopia(original, copia)).toEqual({ b1: "n1", b2: "n2", s1: "n3", s2: "n4" });
  });

  it("las diapositivas del bosquejo apuntan al bloque nuevo, las demás no cambian", () => {
    const mapa = mapaIdsCopia(original, copia);
    const nueva = reapuntarBosquejosCopia(copia, mapa);
    expect(nueva[2].bosquejoDe).toBe("n2");
    expect(nueva[3].bosquejoDe).toBeUndefined();
    // no toca el arreglo original
    expect(copia[2].bosquejoDe).toBe("b2");
  });

  it("el bosquejo se mueve a la clave del bloque nuevo", () => {
    const mapa = mapaIdsCopia(original, copia);
    const bosquejo = { titulo: "Fe", puntos: [] };
    expect(bosquejosDeCopia({ b2: bosquejo }, mapa)).toEqual({ n2: bosquejo });
  });

  it("sin bosquejos o sin mapa no rompe", () => {
    expect(bosquejosDeCopia(undefined, {})).toEqual({});
    expect(reapuntarBosquejosCopia(undefined, {})).toEqual([]);
  });
});
