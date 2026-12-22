// Reglas de "llevar el culto desde el teléfono" (2026-12-22), sin pantalla: qué sigue, dónde retomar al recargar, quién
// lleva la transmisión, qué es un teléfono y qué pasa con las órdenes que llegan mientras el teléfono dormía.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const base = { filas: [] };
const quitados = [];
vi.mock("../lib/supabaseClient.js", () => {
  // Lo mínimo de la tabla comandos_en_vivo: ordenar, "desde" y tope.
  const consulta = () => {
    const f = { sube: true, desde: null, tope: 1000 };
    const q = {
      select: () => q, eq: () => q,
      order: (_c, o) => { f.sube = o.ascending; return q; },
      gte: (_c, v) => { f.desde = v; return q; },
      limit: (n) => { f.tope = n; return q; },
      then: (ok) => {
        const filas = base.filas.filter((r) => !f.desde || r.creado_at >= f.desde)
          .sort((a, b) => (f.sube ? 1 : -1) * a.creado_at.localeCompare(b.creado_at)).slice(0, f.tope);
        return Promise.resolve({ data: filas, error: null }).then(ok);
      },
    };
    return q;
  };
  const canal = { on: () => canal, subscribe: () => canal };
  return { supabase: { from: consulta, channel: () => canal, removeChannel: (c) => quitados.push(c) }, callUsersFunction: vi.fn() };
});

const { queSigue } = await import("../lib/avanzarDiapositiva.js");
const { dondeSeguir, sueltoDesde } = await import("../lib/retomarAlAire.js");
const { equipoDeFila, estiloSinViaje, esteEquipoLleva, esTelefono, soloMiraLaConsola } = await import("../lib/equipo.js");
const { gestoDeLado, esApple } = await import("../lib/pantallaTelefono.js");
const { suscribirComandos, partesAlAire, itemDeDiapositiva, REVISAR_MS, DORMIDO_MS } = await import("../lib/controlRemoto.js");
const { pasosPrepararCulto } = await import("../lib/prepararCulto.js");
const { esCultoDemo } = await import("../lib/guiaCultoDemo.js");

describe("queSigue: lo que pasa al tocar Siguiente o Anterior", () => {
  it("en el orden del culto pasa a la de al lado", () => {
    expect(queSigue({ dir: 1, current: { type: "cancion" }, navIdx: 3 })).toEqual({ tipo: "ir", indice: 4 });
    expect(queSigue({ dir: -1, current: { type: "cancion" }, navIdx: 3 })).toEqual({ tipo: "ir", indice: 2 });
  });
  it("un versículo suelto salta al de al lado solo en el borde de lo improvisado", () => {
    const juan = { type: "biblia", bookId: 43 };
    expect(queSigue({ dir: 1, current: juan, navIdx: 0, totalSuelto: 2 })).toEqual({ tipo: "ir", indice: 1 });
    expect(queSigue({ dir: 1, current: juan, navIdx: 1, totalSuelto: 2 })).toEqual({ tipo: "versiculo", dir: 1 });
    expect(queSigue({ dir: -1, current: juan, navIdx: 0, totalSuelto: 2 })).toEqual({ tipo: "versiculo", dir: -1 });
    // Dentro del orden del culto (sin nada improvisado) nunca se sale a otro versículo.
    expect(queSigue({ dir: 1, current: juan, navIdx: 0 })).toEqual({ tipo: "ir", indice: 1 });
  });
  it("el predicador en el borde de su bosquejo solo puede revelar pasos", () => {
    expect(queSigue({ dir: 1, current: { type: "slide" }, navIdx: 5, soloPasos: true })).toEqual({ tipo: "nada" });
  });
});

describe("volver a lo que estaba al aire después de recargar", () => {
  const slides = [{ slideId: "a" }, { slideId: "b", lines: ["Santo"] }];
  it("si está en el orden del culto, sigue en esa diapositiva", () => {
    expect(dondeSeguir({ id: "b", diapositiva: { slideId: "b" } }, { slides })).toEqual({ tipo: "orden", indice: 1 });
  });
  it("si era algo suelto que este equipo recuerda, vuelve completo", () => {
    const guardado = { label: "Aquí está mi corazón", slides: [{ slideId: "x1", lines: ["uno"] }, { slideId: "x2", lines: ["dos"] }] };
    const r = dondeSeguir({ id: "x2", diapositiva: { slideId: "x2", lines: ["dos"] } }, { slides, guardado });
    expect(r).toEqual({ tipo: "suelto", suelto: guardado, indice: 1 });
  });
  it("si no lo recuerda, deja esa misma diapositiva: nunca salta a la primera del culto", () => {
    const r = dondeSeguir({ id: "z", diapositiva: { slideId: "z", title: "Aviso" }, etiqueta: "Aviso" }, { slides });
    expect(r.tipo).toBe("suelto"); expect(r.indice).toBe(0);
    expect(r.suelto).toEqual({ label: "Aviso", slides: [{ slideId: "z", title: "Aviso" }] });
  });
  it("una parte de un versículo largo vuelve con el versículo entero, en la misma parte", () => {
    const partes = [{ type: "biblia", slideId: "v-1", reference: "Juan 3:16 (1/2)", text: "Porque de tal manera" }, { type: "biblia", slideId: "v-2", reference: "Juan 3:16 (2/2)", text: "amó Dios al mundo" }];
    const armar = () => partes;
    const alAire = { ...partes[1], baseSlideId: "v", baseReference: "Juan 3:16", baseText: "Porque de tal manera amó Dios al mundo", parte: 2, partes: 2 };
    const r = sueltoDesde(alAire, null, armar);
    expect(r.indice).toBe(1);
    expect(r.suelto.slides[0]).toMatchObject({ slideId: "v", reference: "Juan 3:16", text: "Porque de tal manera amó Dios al mundo" });
    expect(r.suelto.slides[0]).not.toHaveProperty("parte");
  });
});

describe("quién lleva la transmisión", () => {
  it("el equipo viaja en la diapositiva y, sin nada al aire, en el estilo", () => {
    expect(equipoDeFila({ slide_actual: { equipo: "tel" }, estilo_en_vivo: { equipoSinDiapositiva: "pc" } })).toBe("tel");
    expect(equipoDeFila({ slide_actual: null, estilo_en_vivo: { equipoSinDiapositiva: "tel" } })).toBe("tel");
    expect(equipoDeFila({ slide_actual: null, estilo_en_vivo: null })).toBeNull();
  });
  it("lo que se agrega al estilo solo para el viaje no se queda en el estilo de la iglesia", () => {
    expect(estiloSinViaje({ theme: "stage", equipoSinDiapositiva: "tel", escenarioSinDiapositiva: {} })).toEqual({ theme: "stage" });
    const limpio = { theme: "stage" };
    expect(estiloSinViaje(limpio)).toBe(limpio); // sin nada que quitar, el mismo objeto (no redibuja de más)
    expect(estiloSinViaje(null)).toBeNull();
  });
  it("un teléfono lleva el culto solo si la sesión dice que es él; una computadora, también si no lo dice", () => {
    const yo = { userId: "u", liveOwnerId: "u", miEquipo: "tel" };
    expect(esteEquipoLleva({ ...yo, equipoEnVivo: "tel", isCompact: true })).toBe(true);
    expect(esteEquipoLleva({ ...yo, equipoEnVivo: "pc", isCompact: true })).toBe(false);
    expect(esteEquipoLleva({ ...yo, equipoEnVivo: null, isCompact: true })).toBe(false);
    expect(esteEquipoLleva({ ...yo, equipoEnVivo: null, isCompact: false })).toBe(true);
    expect(esteEquipoLleva({ ...yo, liveOwnerId: "otro", equipoEnVivo: "tel", isCompact: true })).toBe(false);
  });
  it("con un teléfono transmitiendo, la computadora solo mira", () => {
    expect(soloMiraLaConsola({ practica: null, hayEnVivo: true, esteEquipo: false })).toBe(true);
    expect(soloMiraLaConsola({ practica: { eventId: "e" }, hayEnVivo: true, esteEquipo: false })).toBe(false);
  });
  it("un teléfono acostado sigue siendo un teléfono; una tablet o una computadora no lo son", () => {
    const con = (width, height, dedo = true) => ({ screen: { width, height }, matchMedia: () => ({ matches: dedo }) });
    expect(esTelefono(con(412, 915))).toBe(true);
    expect(esTelefono(con(915, 412))).toBe(true);
    expect(esTelefono(con(810, 1080))).toBe(false);
    expect(esTelefono(con(1440, 900, false))).toBe(false);
    expect(esTelefono(con(500, 500, false))).toBe(false); // ventana chica en una computadora
    expect(esTelefono(null)).toBe(false);
  });
});

describe("el dedo y el tipo de teléfono", () => {
  it("de lado pasa; un toque o bajar la pantalla no", () => {
    expect(gestoDeLado(-90, 8)).toBe(1);
    expect(gestoDeLado(90, -8)).toBe(-1);
    expect(gestoDeLado(-12, 3)).toBe(0);
    expect(gestoDeLado(-60, 80)).toBe(0);
  });
  it("reconoce iPhone y iPad (que se presenta como una Mac con pantalla táctil)", () => {
    expect(esApple({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" })).toBe(true);
    expect(esApple({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", maxTouchPoints: 5 })).toBe(true);
    expect(esApple({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", maxTouchPoints: 0 })).toBe(false);
    expect(esApple({ userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 7)", maxTouchPoints: 5 })).toBe(false);
  });
});

describe("órdenes que llegan mientras el teléfono dormía", () => {
  const T0 = Date.parse("2026-12-22T15:00:00Z");
  const orden = (id, ms, accion = "siguiente") => ({ id, accion, creado_at: new Date(T0 + ms).toISOString() });
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); base.filas = [orden("vieja", -5000)]; });
  afterEach(() => { vi.useRealTimers(); });
  const pasar = (ms) => vi.advanceTimersByTimeAsync(ms);
  // Dormir = el reloj del mundo avanza y el teléfono no revisa nada.
  const dormir = (ms) => vi.setSystemTime(Date.now() + ms);

  it("la que ya estaba al empezar no mueve nada; una nueva sí, y una sola vez", async () => {
    const hechas = []; const parar = suscribirComandos("i", (c) => hechas.push(c.id), { siDurmio: "saltar" });
    await pasar(REVISAR_MS + 10);
    base.filas.push(orden("n1", 1600)); await pasar(REVISAR_MS * 3);
    expect(hechas).toEqual(["n1"]); parar();
  });
  it("al despertar no hace de golpe lo que tocaron mientras dormía, pero sí lo recién tocado", async () => {
    const hechas = []; const parar = suscribirComandos("i", (c) => hechas.push(c.id), { siDurmio: "saltar" });
    await pasar(REVISAR_MS * 2);
    dormir(120000);
    for (let i = 0; i < 8; i++) base.filas.push(orden(`dormida${i}`, 20000 + i * 1000));
    base.filas.push(orden("recien", Date.now() - T0 - 1000));
    await pasar(REVISAR_MS * 2);
    expect(hechas).toEqual(["recien"]);
    // Ya al día, vuelve a obedecer con normalidad.
    base.filas.push(orden("despues", Date.now() - T0)); await pasar(REVISAR_MS * 2);
    expect(hechas).toEqual(["recien", "despues"]); parar();
  });
  it("una computadora (sin 'saltar') hace todo, como siempre", async () => {
    const hechas = []; const parar = suscribirComandos("i", (c) => hechas.push(c.id));
    await pasar(REVISAR_MS * 2); dormir(DORMIDO_MS * 6);
    base.filas.push(orden("a", 20000), orden("b", 21000)); await pasar(REVISAR_MS * 2);
    expect(hechas).toEqual(["a", "b"]); parar();
    expect(quitados.length).toBeGreaterThan(0);
  });
});

describe("saltar a una parte de la canción que está al aire", () => {
  const orden = [{ id: "sec", type: "seccion" }, { id: "c1", type: "cancion", songId: "s1" }, { id: "t1", type: "slide" }];
  const s = (slideId, sectionLabel) => ({ slideId, type: "cancion", sectionLabel });
  const slides = [s("c1-0-0", "Estrofa 1"), s("c1-0-1", "Estrofa 1"), s("c1-1-0", "Coro"), s("c1-2-0", "Estrofa 2"), { slideId: "t1", type: "slide" }];
  it("una por parte, en el orden del culto, y marca la que suena", () => {
    const p = partesAlAire(orden, slides, slides[1]);
    expect(p.map((x) => x.destino)).toEqual(["c1-0", "c1-1", "c1-2"]);
    expect(p.map((x) => x.activa)).toEqual([true, false, false]);
    expect(p.every((x) => x.corto)).toBe(true);
  });
  it("con un texto o un versículo al aire no hay partes", () => {
    expect(partesAlAire(orden, slides, slides[4])).toEqual([]);
    expect(partesAlAire(orden, slides, null)).toEqual([]);
    expect(itemDeDiapositiva(orden, slides[4]).id).toBe("t1");
  });
});

describe("los pasos del primer culto cuando el teléfono también proyecta", () => {
  const demo = { id: "d", title: "Culto de ejemplo", date: "2026-12-27", serviceOrder: [{ id: "c", type: "cancion", songId: "f1" }] };
  const datos = { library: [{ id: "f1", title: "Santo" }], events: [demo], hoy: new Date(2026, 11, 22) };
  it("ya no obliga a abrirlo en la computadora", () => {
    expect(esCultoDemo(demo)).toBe(true);
    expect(pasosPrepararCulto(datos).pasos.map((p) => p.clave)).toEqual(["canciones", "culto", "computadora", "proyectar"]);
    const { pasos, evento } = pasosPrepararCulto({ ...datos, telefonoProyecta: true });
    expect(pasos.map((p) => p.clave)).toEqual(["canciones", "culto", "proyectar"]);
    expect(pasos[2].detalle).toMatch(/Smart TV/);
    expect(evento).toBe(demo);
  });
});
