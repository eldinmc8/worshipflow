import { describe, it, expect } from "vitest";
import { letraCancionAuto, cambiarLetraCancion, getEscalaLetraCancion, LETRA_CANCION_MAX, LETRA_CANCION_MIN } from "../lib/preferencias.js";

describe("tamaño de la letra del músico", () => {
  it("en tablet es más grande que en el celular", () => {
    expect(letraCancionAuto(390)).toBe(1);
    expect(letraCancionAuto(800)).toBeGreaterThan(1.3);
  });
  it("A+ y A− cambian y no se pasan de los límites", () => {
    const antes = getEscalaLetraCancion(800);
    expect(cambiarLetraCancion(1, 800)).toBeGreaterThan(antes);
    for (let i = 0; i < 30; i++) cambiarLetraCancion(1, 800);
    expect(getEscalaLetraCancion(800)).toBe(LETRA_CANCION_MAX);
    for (let i = 0; i < 40; i++) cambiarLetraCancion(-1, 800);
    expect(getEscalaLetraCancion(800)).toBe(LETRA_CANCION_MIN);
  });
});
