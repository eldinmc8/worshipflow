// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from "vitest";
import { pasosPrepararCulto, cancionesPropias, cultoAPreparar, leerPreparar, marcarPreparar } from "../prepararCulto.js";

const hoy = new Date(2026, 11, 20);
const fabrica = [{ id: "f1", title: "Ejemplo 1" }, { id: "f2", title: "Ejemplo 2" }];
const demo = { id: "demo", title: "Culto de ejemplo", date: "2026-12-27", serviceOrder: [{ id: "i1", type: "cancion", songId: "f1" }, { id: "i2", type: "cancion", songId: "f2" }] };

describe("Prepara tu próximo culto", () => {
  beforeEach(() => { try { localStorage.clear(); } catch { /* */ } });

  it("las canciones del Culto de ejemplo no cuentan como propias", () => {
    expect(cancionesPropias(fabrica, [demo])).toEqual([]);
    expect(cancionesPropias([...fabrica, { id: "p1" }], [demo]).map((s) => s.id)).toEqual(["p1"]);
  });

  it("iglesia recién creada: falta todo y se prepara el Culto de ejemplo", () => {
    const { pasos, evento } = pasosPrepararCulto({ library: fabrica, events: [demo], hoy });
    expect(pasos.map((p) => p.hecho)).toEqual([false, false, false, false]);
    expect(evento.id).toBe("demo");
    expect(pasos[1].detalle).toMatch(/Culto de ejemplo/);
  });

  it("con una canción propia en un culto próximo, ese culto queda listo", () => {
    const culto = { id: "c1", title: "Culto del domingo", date: "2026-12-27", serviceOrder: [{ id: "x", type: "cancion", songId: "p1" }] };
    const { pasos, evento } = pasosPrepararCulto({ library: [...fabrica, { id: "p1" }], events: [demo, culto], hoy, esComputadora: true });
    expect(pasos.map((p) => p.hecho)).toEqual([true, true, true, false]);
    expect(evento.id).toBe("c1");
  });

  it("un culto pasado no cuenta", () => {
    const viejo = { id: "v", title: "Viejo", date: "2026-12-01", serviceOrder: [{ id: "x", type: "cancion", songId: "p1" }] };
    expect(cultoAPreparar([viejo], [{ id: "p1" }], hoy)).toEqual({ evento: null, listo: false });
  });

  it("recuerda en el equipo lo que no se puede saber de los datos", () => {
    expect(leerPreparar("ig")).toEqual({ computadora: false, proyecto: false, oculta: false });
    marcarPreparar("ig", "computadora");
    expect(leerPreparar("ig").computadora).toBe(true);
    const { pasos } = pasosPrepararCulto({ library: fabrica, events: [demo], hoy, recordado: leerPreparar("ig"), enVivo: true });
    expect(pasos[2].hecho && pasos[3].hecho).toBe(true);
  });
});
