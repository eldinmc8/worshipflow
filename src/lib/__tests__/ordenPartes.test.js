import { beforeEach, describe, expect, it, vi } from "vitest";
import { NUEVA, SIN_SENAL, base, con, consulta, copia, vaciar } from "./apoyo/baseCanciones.js";

vi.mock("../supabaseClient.js", () => ({ supabase: { from: (t) => consulta(t) } }));

describe("partes de la canción en el orden en que se canta", () => {
  it("ordena las partes según la Estructura, sin repetir, y las no usadas al final", async () => {
    const { cancionCompletaAFormatoEditor } = await import("../canciones.js");
    const r = cancionCompletaAFormatoEditor({
      cancion: { id: 1, titulo: "x" },
      secciones: [{ clave: "out", etiqueta: "Outro", contenido: "a" }, { clave: "c", etiqueta: "Coro", contenido: "b" }, { clave: "v1", etiqueta: "Estrofa 1", contenido: "c" }, { clave: "x", etiqueta: "Sin usar", contenido: "d" }],
      estructura: [{ seccion_clave: "v1", multiplicador: 1 }, { seccion_clave: "c", multiplicador: 2 }, { seccion_clave: "v1" }, { seccion_clave: "out" }],
      diapositivas: [{ seccion_clave: "out", texto: "a" }, { seccion_clave: "v1", texto: "c" }],
    });
    expect(Object.keys(r.blocks)).toEqual(["v1", "c", "out", "x"]);
    expect(Object.keys(r.letra)).toEqual(["v1", "c", "out", "x"]);
    expect(r.defaultStructure).toEqual(["v1", "c", "c", "v1", "out"]);
  });

  it("el orden elegido a mano en Contenido manda sobre la Estructura", async () => {
    const { cancionCompletaAFormatoEditor } = await import("../canciones.js");
    const r = cancionCompletaAFormatoEditor({
      cancion: { id: 1, titulo: "x" },
      secciones: [{ clave: "v1", etiqueta: "Estrofa", contenido: "a", orden: 1 }, { clave: "intro", etiqueta: "Intro", contenido: "b", orden: 0 }, { clave: "c", etiqueta: "Coro", contenido: "c", orden: 2 }],
      estructura: [{ seccion_clave: "v1" }, { seccion_clave: "c" }, { seccion_clave: "intro" }],
      diapositivas: [],
    });
    expect(Object.keys(r.blocks)).toEqual(["intro", "v1", "c"]);
  });

  describe("al guardar", () => {
    let api, abierta;
    const enBase = async () => (await api.listCancionesCompletas())[0];
    beforeEach(async () => {
      vi.useFakeTimers();
      vaciar();
      api = await import("../canciones.js");
      await api.guardarCancion(copia(NUEVA), { esNueva: true });
      abierta = { ...(await enBase()), desde: Date.now() };
      base.pasos.length = 0;
      return () => vi.advanceTimersByTimeAsync(7000);
    });

    it("guarda el orden de las partes", () => {
      expect(base.db.secciones_cancion.map((f) => [f.clave, f.orden])).toEqual([["v1", 0], ["c", 1], ["v2", 2]]);
    });

    it("si el guardado falla no se borra nada; si sale bien, solo se borran las partes que ya no están, y al final", async () => {
      const sinCoro = con(abierta, (c) => { delete c.blocks.c; delete c.letra.c; c.defaultStructure = ["v1", "v2"]; c.blocks.v1.lines[0] = "[D]Hay una [G]tierra"; });
      base.alHacer = (tabla, op) => (op === "update" ? SIN_SENAL : null);
      const intento = api.guardarCancion(sinCoro, { alAbrir: abierta }).then(() => null, (e) => e);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await intento).toBeTruthy();
      expect(base.db.secciones_cancion.map((f) => f.clave)).toEqual(["v1", "c", "v2"]);
      base.alHacer = null;
      base.pasos.length = 0;
      await api.guardarCancion(sinCoro, { alAbrir: abierta });
      expect(base.db.secciones_cancion.map((f) => f.clave)).toEqual(["v1", "v2"]);
      const pasos = base.pasos.filter((p) => p.endsWith("secciones_cancion"));
      expect(pasos.indexOf("delete secciones_cancion")).toBe(pasos.length - 1);
    });

    it("una parte que no se tocó conserva los acordes que otra persona puso mientras tanto", async () => {
      base.db.secciones_cancion.find((f) => f.clave === "v2").contenido = "[G]Donde el sol\nno se apaga";
      await api.guardarCancion(con(abierta, (c) => { c.blocks.c.lines = ["[D]Aleluya"]; }), { alAbrir: abierta });
      expect((await enBase()).blocks.v2.lines[0]).toBe("[G]Donde el sol");
      expect((await enBase()).blocks.c.lines).toEqual(["[D]Aleluya"]);
    });
  });
});
