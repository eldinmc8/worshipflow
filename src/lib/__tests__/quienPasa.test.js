// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";

// ¿Quién pasa las diapositivas del sermón? (pedido de Eldin, 2026-12-25). Al enviar el bosquejo, quien predica elige
// si las pasa él desde su celular o Multimedia. La elección viaja en cada diapositiva del bosquejo
// (items_servicio.estructura.pasa), sin cambio de base, y la computadora que transmite la respeta.
const upserts = [];
vi.mock("../supabaseClient.js", () => {
  const consulta = () => {
    const q = {
      upsert: async (filas) => { upserts.push(filas); return { error: null }; },
      select: () => q, eq: () => q, in: () => q, not: () => q, delete: () => q, order: () => q, limit: () => q, gte: () => q,
      then: (res) => res({ data: [], error: null }),
    };
    return q;
  };
  const canal = { on: () => canal, subscribe: () => canal };
  return { supabase: { from: consulta, channel: () => canal, removeChannel: () => {} } };
});
const { bosquejoAItems, quienPasaDelOrden, ponerQuienPasa, quienPasaRecordado, recordarQuienPasa } = await import("../bosquejos.js");
const { sincronizarServiceOrder } = await import("../eventos.js");
const { resolverComando } = await import("../controlRemoto.js");

const bosquejo = {
  titulo: "El buen pastor", citaBase: { ref: "Juan 10:11", version: "RVR1960", text: "Yo soy el buen pastor" },
  ideaCentral: "", mostrarIdea: false, conclusiones: ["Él nos cuida"],
  puntos: [{ id: "p1", titulo: "Nos conoce", nota: "", versiculos: [], subpuntos: [] }],
};
const idsDe = () => { let n = 0; return () => `it${++n}`; };

describe("quién pasa las diapositivas: en el Setlist", () => {
  it("la elección va en todas las diapositivas del bosquejo", () => {
    const items = bosquejoAItems({ ...bosquejo, pasa: "predicador" }, "P", idsDe());
    expect(items.length).toBeGreaterThan(2);
    items.forEach((it) => expect(it.bosquejoPasa).toBe("predicador"));
  });
  it("sin elección (o con un valor raro) no se marca nada: queda como siempre", () => {
    bosquejoAItems(bosquejo, "P", idsDe()).forEach((it) => expect(it.bosquejoPasa).toBeUndefined());
    bosquejoAItems({ ...bosquejo, pasa: "nadie" }, "P", idsDe()).forEach((it) => expect(it.bosquejoPasa).toBeUndefined());
  });
  it("se lee del orden del culto y se cambia sin tocar otras diapositivas", () => {
    const orden = [
      { id: "P", type: "seccion", title: "Predicación" },
      ...bosquejoAItems({ ...bosquejo, pasa: "predicador" }, "P", idsDe()),
      { id: "otro", type: "slide", title: "Ofrenda" },
      { id: "x", type: "slide", bosquejoDe: "OTRO", bosquejoPasa: "predicador" },
    ];
    expect(quienPasaDelOrden(orden, "P")).toBe("predicador");
    expect(quienPasaDelOrden(orden, "NADA")).toBeNull();
    const cambiado = ponerQuienPasa(orden, "P", "multimedia");
    expect(quienPasaDelOrden(cambiado, "P")).toBe("multimedia");
    expect(cambiado.find((it) => it.id === "x").bosquejoPasa).toBe("predicador"); // el de otro bloque, igual
    expect(cambiado.find((it) => it.id === "otro")).toBe(orden.find((it) => it.id === "otro"));
    expect(ponerQuienPasa(orden, "P", "cualquiera")).toBe(orden);
  });
  it("viaja a la base en estructura.pasa, junto con la marca del bosquejo", async () => {
    upserts.length = 0;
    const items = bosquejoAItems({ ...bosquejo, pasa: "multimedia" }, "P", idsDe());
    await sincronizarServiceOrder("ev1", [{ id: "P", type: "seccion", title: "Predicación" }, ...items]);
    const filas = upserts.flat().filter((f) => f.id !== "P");
    expect(filas.length).toBe(items.length);
    filas.forEach((f) => expect(f.estructura).toMatchObject({ bosquejoDe: "P", pasa: "multimedia" }));
  });
  it("cada equipo recuerda lo último que eligió", () => {
    localStorage.clear();
    expect(quienPasaRecordado()).toBeNull();
    recordarQuienPasa("predicador");
    expect(quienPasaRecordado()).toBe("predicador");
    recordarQuienPasa("otra cosa");
    expect(quienPasaRecordado()).toBe("predicador");
  });
});

describe("quién pasa las diapositivas: la computadora que transmite", () => {
  const orden = (pasa) => [
    { id: "P", type: "seccion", title: "Predicación" },
    { id: "t1", type: "slide", bosquejoDe: "P", ...(pasa ? { bosquejoPasa: pasa } : {}) },
    { id: "v1", type: "biblia", bosquejoDe: "P", ...(pasa ? { bosquejoPasa: pasa } : {}) },
  ];
  const slides = [{ slideId: "t1" }, { slideId: "v1" }];
  const ctx = (pasa) => ({ slides, activeIdx: 0, serviceOrder: orden(pasa), adHoc: null, fijada: null });
  const delPredicador = { accion: "siguiente", bloque_id: "P" };
  beforeEach(() => localStorage.clear());

  it("si se acordó que las pasa el predicador, sus órdenes mueven la pantalla", () => {
    expect(resolverComando(delPredicador, ctx("predicador"))).toEqual({ tipo: "avanzar", dir: 1 });
  });
  it("si se acordó que las pasa Multimedia, las órdenes del predicador no mueven nada", () => {
    const r = resolverComando(delPredicador, ctx("multimedia"));
    expect(r.tipo).toBe("ignorar");
    expect(r.motivo).toMatch(/Multimedia/);
  });
  it("un bosquejo enviado antes de esto (sin elección) sigue como siempre", () => {
    expect(resolverComando(delPredicador, ctx(null))).toEqual({ tipo: "avanzar", dir: 1 });
  });
  it("Multimedia siempre puede moverlas, la haya elegido o no", () => {
    expect(resolverComando({ accion: "siguiente" }, ctx("predicador")).tipo).toBe("avanzar");
    expect(resolverComando({ accion: "siguiente" }, ctx("multimedia")).tipo).toBe("avanzar");
  });
});
