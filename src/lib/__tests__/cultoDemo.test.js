// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
vi.mock("../supabaseClient.js", () => ({ supabase: {} }));
import { filasCultoDemo, proximoDomingo, TITULO_CULTO_DEMO, SERMON_DEMO } from "../../../supabase/functions/_shared/cultoDemo.js";
const { eventoCompletoAFormatoEditor } = await import("../eventos.js");
const { bosquejoAItems } = await import("../bosquejos.js");

let n = 0;
const nuevoId = () => `id-${++n}`;

describe("culto de ejemplo para iglesias nuevas", () => {
  it("el próximo domingo es siempre después de hoy, en la zona de la iglesia", () => {
    expect(proximoDomingo("America/Guatemala", new Date("2026-12-09T20:00:00Z"))).toBe("2026-12-13"); // miércoles
    expect(proximoDomingo("America/Guatemala", new Date("2026-12-13T18:00:00Z"))).toBe("2026-12-20"); // domingo → el siguiente
    // Sábado 23:30 en Guatemala ya es domingo en UTC: cuenta la fecha de la iglesia.
    expect(proximoDomingo("America/Guatemala", new Date("2026-12-13T05:30:00Z"))).toBe("2026-12-13");
    expect(proximoDomingo("zona/rara", new Date("2026-12-09T20:00:00Z"))).toBe("2026-12-13");
  });

  it("arma bloques, las canciones en orden, la lectura y el sermón marcado como bosquejo", () => {
    const { evento, items, bosquejo, roles } = filasCultoDemo({ iglesiaId: "ig", fecha: "2026-12-13", cancionIds: ["c1", "c2", "c3", "c4", "c5"], nuevoId });
    expect(roles.map((r) => r.nombre)).toEqual(["Dirige la alabanza", "Voz", "Piano"]);
    expect(roles.every((r) => r.evento_id === evento.id && r.iglesia_id === "ig")).toBe(true);
    expect(evento).toMatchObject({ titulo: TITULO_CULTO_DEMO, fecha: "2026-12-13", hora: "10:00:00", es_plantilla: false, iglesia_id: "ig" });
    expect(items.map((f) => f.orden)).toEqual(items.map((_, i) => i));
    expect(items.every((f) => f.evento_id === evento.id && f.iglesia_id === "ig" && f.estructura != null)).toBe(true);
    expect(items.filter((f) => f.tipo === "bloque").map((f) => f.titulo)).toEqual(["Bienvenida", "Alabanza", "Lectura de la Palabra", "Predicación", "Ofrenda", "Despedida"]);
    expect(items.filter((f) => f.tipo === "cancion").map((f) => f.cancion_id)).toEqual(["c1", "c2", "c3", "c4", "c5"]);
    const pred = items.find((f) => f.titulo === "Predicación");
    expect(bosquejo.item_servicio_id).toBe(pred.id);
    const delSermon = items.filter((f) => f.estructura?.bosquejoDe === pred.id);
    expect(delSermon.map((f) => f.titulo || f.referencia)).toEqual([
      "La grandeza de Dios", "Grande en su creación", "Salmos 19:1", "Grande en su poder", "Jeremías 32:17", "Grande en su amor", "Juan 3:16", "Un Dios tan grande merece toda nuestra adoración",
    ]);
  });

  it("la app lee las filas como un setlist normal", () => {
    const { evento, items } = filasCultoDemo({ iglesiaId: "ig", fecha: "2026-12-13", cancionIds: ["c1"], nuevoId });
    const orden = eventoCompletoAFormatoEditor({ evento, items, encargados: [], roles: [], roleMembers: [] }).serviceOrder;
    expect(orden.map((it) => it.type)).toEqual(["seccion", "slide", "seccion", "cancion", "seccion", "biblia", "seccion", "slide", "slide", "biblia", "slide", "biblia", "slide", "biblia", "slide", "seccion", "seccion", "slide"]);
    const punto = orden.find((it) => it.title === "Grande en su poder");
    expect(punto).toMatchObject({ isSermonPoint: true, bosquejoPunto: 2 });
    // Las diapositivas del sermón son las mismas que daría "Enviar a Multimedia" con ese bosquejo.
    const pred = orden.find((it) => it.title === "Predicación");
    const quitarId = ({ id: _i, encargados: _e, ...r }) => r;
    const delSermon = orden.filter((it) => it.bosquejoDe === pred.id).map(quitarId);
    const esperado = bosquejoAItems(SERMON_DEMO, pred.id).map(quitarId);
    expect(delSermon.map((it) => [it.type, it.title || it.reference, it.text || "", it.bosquejoPunto || null, it.bosquejoConclusion || null]))
      .toEqual(esperado.map((it) => [it.type, it.title || it.reference, it.text || "", it.bosquejoPunto || null, it.bosquejoConclusion || null]));
    expect(orden.find((it) => it.reference === "Juan 3:16")).toMatchObject({ version: "RV1960", bookId: 43, chapter: 3, verseStart: 16 });
  });

  it("cada fila lleva las columnas obligatorias (al insertar varias juntas, la que falta llega vacía)", () => {
    const { items } = filasCultoDemo({ iglesiaId: "ig", fecha: "2026-12-13", cancionIds: ["c1"] });
    for (const f of items) {
      for (const col of ["id", "evento_id", "iglesia_id", "tipo", "orden", "es_punto_bosquejo", "estructura"]) {
        expect(f[col], `${f.tipo} ${f.titulo || ""} sin ${col}`).not.toBeUndefined();
        expect(f[col]).not.toBeNull();
      }
    }
  });

  it("sin canciones también se arma (iglesia que las borró)", () => {
    const { items } = filasCultoDemo({ iglesiaId: "ig", fecha: "2026-12-13", nuevoId });
    expect(items.some((f) => f.tipo === "cancion")).toBe(false);
    expect(items.some((f) => f.titulo === "Alabanza")).toBe(true);
  });
});

describe("guía del culto de ejemplo", async () => {
  const { esCultoDemo, pasosGuiaDemo, soloYoEnLaIglesia, marcarPasoGuia, leerGuia, ocultarGuia } = await import("../guiaCultoDemo.js");
  it("reconoce el culto de ejemplo (no plantillas ni otros cultos)", () => {
    expect(esCultoDemo({ title: "Culto de ejemplo" })).toBe(true);
    expect(esCultoDemo({ title: "Culto de ejemplo", esPlantilla: true })).toBe(false);
    expect(esCultoDemo({ title: "Culto dominical" })).toBe(false);
  });
  it("cinco pasos que se cumplen con lo que la persona hace", () => {
    expect(pasosGuiaDemo({}).map((p) => p.clave)).toEqual(["orden", "equipo", "cancion", "sermon", "transmitir"]);
    expect(pasosGuiaDemo({}).some((p) => p.hecho)).toBe(false);
    const p = pasosGuiaDemo({ hechos: ["orden", "cancion"], personasAsignadas: 1, enVivo: true });
    expect(p.filter((x) => x.hecho).map((x) => x.clave)).toEqual(["orden", "equipo", "cancion", "transmitir"]);
    expect(pasosGuiaDemo({ esCelular: true }).at(-1).detalle).toMatch(/computadora/);
  });
  it("recuerda lo hecho en el equipo y se puede ocultar", () => {
    localStorage.clear();
    marcarPasoGuia("ev1", "orden");
    marcarPasoGuia("ev1", "orden");
    expect(leerGuia("ev1")).toEqual({ hechos: ["orden"], oculta: false });
    expect(ocultarGuia("ev1").oculta).toBe(true);
    expect(leerGuia("ev2")).toEqual({ hechos: [], oculta: false });
  });
  it("sabe cuando la persona está sola en su iglesia", () => {
    expect(soloYoEnLaIglesia([{ id: "yo" }], "yo")).toBe(true);
    expect(soloYoEnLaIglesia([], "yo")).toBe(true);
    expect(soloYoEnLaIglesia([{ id: "yo" }, { id: "otra" }], "yo")).toBe(false);
  });
});
