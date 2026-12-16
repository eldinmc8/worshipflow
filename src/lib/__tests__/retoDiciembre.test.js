import { describe, expect, it, vi } from "vitest";
vi.mock("../supabaseClient.js", () => ({ supabase: {} }));
import { pasosReto, avanceReto, retoVisible } from "../retoDiciembre.js";
import { permite } from "../planes.js";

const r = (pasos, extra = {}) => ({ elegible: true, abierto: true, ganado: false, activado: false, modo_musico: true, pasos, ...extra });

describe("reto de diciembre en la app", () => {
  it("cuenta los pasos hechos para la barra", () => {
    const x = r({ canciones: 4, musicos: 2, grupos: 1, cantos_domingo: 1, culto: false, vivo: false, vivo_cambios: 0, vivo_minutos: 0 });
    expect(avanceReto(x)).toMatchObject({ hechos: 2, total: 5 });
    const musicos = pasosReto(x).find((p) => p.clave === "musicos");
    expect(musicos).toMatchObject({ hecho: false, avance: 0.4 });
    expect(musicos.detalle).toContain("2 de 5");
  });
  it("se ve mientras está abierto o ganado sin activar", () => {
    expect(retoVisible(r({}))).toBe(true);
    expect(retoVisible(r({}, { abierto: false }))).toBe(false);
    expect(retoVisible(r({}, { abierto: false, ganado: true }))).toBe(true);
    expect(retoVisible(r({}, { ganado: true, activado: true }))).toBe(false);
    expect(retoVisible({ elegible: false })).toBe(false);
  });
  it("abre el Modo Músico en Gratis mientras dura el reto", () => {
    const gratis = { plan: "gratis", limites: { modo_musico: false } };
    expect(permite(gratis, "modo_musico")).toBe(false);
    expect(permite({ ...gratis, reto: { modo_musico: true } }, "modo_musico")).toBe(true);
  });
});
