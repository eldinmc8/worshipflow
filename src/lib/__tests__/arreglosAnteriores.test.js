import { describe, it, expect } from "vitest";
import { arreglosAnteriores, fechaCorta } from "../copiarCantos.js";

const canto = (id, songId, extra = {}) => ({ id, type: "cancion", songId, ...extra });
const hoy = new Date(2026, 11, 15);

describe("arreglos anteriores de una canción", () => {
  const eventos = [
    { id: "a", title: "Domingo 13", date: "2026-12-13", serviceOrder: [canto("1", 7, { ordenEvento: ["C", "V1", "C"], keyOverride: "D" })] },
    { id: "b", title: "Domingo 6", date: "2026-12-06", serviceOrder: [canto("2", 7, { ordenEvento: ["C", "V1", "C"], keyOverride: "D" })] },
    { id: "c", title: "Domingo 29", date: "2026-11-29", serviceOrder: [canto("3", "7", { ordenEvento: ["V1", "otra~9~C"] }), canto("4", 8, { ordenEvento: ["C"] })] },
    { id: "d", title: "Sin orden", date: "2026-11-22", serviceOrder: [canto("5", 7)] },
    { id: "e", title: "Próximo", date: "2026-12-20", serviceOrder: [canto("6", 7, { ordenEvento: ["V1"] })] },
    { id: "p", title: "Plantilla", esPlantilla: true, serviceOrder: [canto("7", 7, { ordenEvento: ["X"] })] },
    { id: "actual", title: "Este", date: "2026-12-15", serviceOrder: [canto("8", 7, { ordenEvento: ["Y"] })] },
  ];

  it("trae solo los de esa canción con orden especial, sin repetir, pasados primero", () => {
    const r = arreglosAnteriores(eventos, 7, "actual", hoy);
    expect(r.map((x) => x.eventoId)).toEqual(["a", "c", "e"]);
    expect(r[0]).toMatchObject({ ordenEvento: ["C", "V1", "C"], keyOverride: "D", titulo: "Domingo 13" });
    expect(r[1].keyOverride).toBe(null);
  });

  it("respeta el límite y no falla sin canción", () => {
    expect(arreglosAnteriores(eventos, 7, "actual", hoy, 1)).toHaveLength(1);
    expect(arreglosAnteriores(eventos, null, "actual", hoy)).toEqual([]);
    expect(arreglosAnteriores(null, 7, "actual", hoy)).toEqual([]);
  });

  it("fecha corta", () => {
    expect(fechaCorta("2026-12-08", hoy)).toBe("8 dic.");
    expect(fechaCorta("2025-03-02", hoy)).toBe("2 mar. 2025");
    expect(fechaCorta(null, hoy)).toBe("");
  });
});

import { arreglosPorCancion } from "../copiarCantos.js";
describe("arreglo más reciente por canción", () => {
  it("toma el más reciente de cada canción", () => {
    const eventos = [
      { id: "a", date: "2026-12-06", serviceOrder: [{ id: "1", type: "cancion", songId: 7, ordenEvento: ["V1"] }] },
      { id: "b", date: "2026-12-13", serviceOrder: [{ id: "2", type: "cancion", songId: 7, ordenEvento: ["C"], keyOverride: "E" }, { id: "3", type: "cancion", songId: 8 }] },
    ];
    const m = arreglosPorCancion(eventos, "x", new Date(2026, 11, 15));
    expect(m.get("7")).toMatchObject({ eventoId: "b", ordenEvento: ["C"], keyOverride: "E" });
    expect(m.has("8")).toBe(false);
  });
});
