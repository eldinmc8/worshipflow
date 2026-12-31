// Guardar una canción (2026-12-30): nada de lo que ya estaba guardado se pierde, aunque la señal se corte a medio guardar
// o dos personas guarden la misma canción.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HIJAS, NUEVA, SIN_SENAL, base, con, consulta, copia, vaciar } from "./apoyo/baseCanciones.js";

vi.mock("../supabaseClient.js", () => ({ supabase: { from: (t) => consulta(t) } }));
const { guardarCancion, guardarCancionImportada, listCancionesCompletas, deleteCancion } = await import("../canciones.js");
// Otro celular o computadora: tiene su propia app abierta y no sabe qué ha mandado este.
const otroEquipo = async () => { vi.resetModules(); return import("../canciones.js"); };
const enBase = async () => (await listCancionesCompletas()).find((c) => c.id === "s1");
const escrituras = () => [...base.pasos];

beforeEach(async () => {
  vi.useFakeTimers();
  vaciar();
  await guardarCancion(copia(NUEVA), { userId: "u1", esNueva: true });
  base.pasos.length = 0;
});
afterEach(() => vi.advanceTimersByTimeAsync(7000)); // la segunda mirada (a los 3 a 6 s) no pasa a la prueba siguiente

describe("guardar una canción", () => {
  it("una canción nueva queda completa y tal como se escribió", async () => {
    expect(await enBase()).toEqual({ ...NUEVA, animacion: undefined, pista: undefined });
    expect(base.db.canciones[0].creado_por).toBe("u1");
  });

  it("guardar sin cambios no escribe nada; cambiar un acorde solo escribe esa parte", async () => {
    const abierta = await enBase();
    await guardarCancion(copia(abierta), { alAbrir: abierta });
    expect(escrituras()).toEqual([]);
    await guardarCancion(con(abierta, (c) => { c.blocks.v2.lines[0] = "[D]Donde el sol"; }), { alAbrir: abierta });
    expect(escrituras()).toEqual(["update secciones_cancion"]);
    expect((await enBase()).blocks.v2.lines[0]).toBe("[D]Donde el sol");
    expect((await enBase()).blocks.v1.lines).toEqual(NUEVA.blocks.v1.lines);
  });

  it("dos personas con la canción abierta: quedan los acordes y la letra de las dos, guarde quien guarde de último", async () => {
    const abierta = await enBase();
    const ana = con(abierta, (c) => { c.blocks.v2.lines = ["[D]Donde el [A]sol", "no se [G]apaga"]; });
    const deLuis = await otroEquipo();
    const luis = con(abierta, (c) => { c.title = "Hay una tierra nueva"; c.blocks.v2.lines = ["Donde ese sol", "no se apaga"]; c.letra.v2 = [["Donde ese sol"], ["no se apaga"]]; c.blocks.p = { badge: "P", label: "Puente", bars: 8, lines: ["[Em]Gloria"] }; c.letra.p = [["Gloria"]]; c.defaultStructure.push("p"); });
    await guardarCancion(ana, { alAbrir: abierta });
    const queda = await deLuis.guardarCancion(luis, { alAbrir: abierta }); // antes, aquí se borraban los acordes de Ana
    expect(queda.blocks.v2.lines).toEqual(["[D]Donde ese [A]sol", "no se [G]apaga"]);
    const final = await enBase();
    expect(final.blocks.v2.lines).toEqual(["[D]Donde ese [A]sol", "no se [G]apaga"]);
    expect(final.letra.v2).toEqual([["Donde ese sol"], ["no se apaga"]]);
    expect(final.title).toBe("Hay una tierra nueva");
    expect(final.defaultStructure).toEqual(["v1", "c", "v2", "c", "p"]);
    // Y Ana, que sigue con su editor abierto, guarda otra vez.
    await guardarCancion(con(ana, (c) => { c.tempo = 80; }), { alAbrir: abierta });
    expect([(await enBase()).title, (await enBase()).tempo, (await enBase()).blocks.p.lines]).toEqual(["Hay una tierra nueva", 80, ["[Em]Gloria"]]);
  });

  it("si otra persona guarda justo entre que se lee y se escribe, se vuelve a juntar", async () => {
    const abierta = await enBase();
    const ana = con(abierta, (c) => { c.blocks.v2.lines = ["[D]Donde el [A]sol", "no se apaga"]; });
    let falta = true;
    base.alHacer = (tabla, op) => {
      // El celular de Luis alcanza a escribir la estrofa 2 y el orden después de que Ana leyó.
      if (falta && tabla === "secciones_cancion" && op === "update") {
        falta = false;
        base.db.secciones_cancion.find((f) => f.clave === "v1").contenido = "[D]Hay una [Bm]tierra\nnueva [G]para mí";
        base.db.canciones[0].titulo = "De Luis";
      }
      return null;
    };
    const queda = await guardarCancion(ana, { alAbrir: abierta });
    expect(queda.blocks.v1.lines[0]).toBe("[D]Hay una [Bm]tierra");
    expect(queda.title).toBe("De Luis");
    expect((await enBase()).blocks.v2.lines[0]).toBe("[D]Donde el [A]sol");
    expect((await enBase()).blocks.v1.lines[0]).toBe("[D]Hay una [Bm]tierra");
  });

  it("si otra persona le puso acordes a la MISMA parte en ese instante, no se pisan: se vuelve a leer y quedan los de las dos", async () => {
    const abierta = await enBase();
    let veces = 2;
    base.alHacer = (tabla, op) => {
      if (tabla === "secciones_cancion" && op === "update" && veces-- > 0) {
        const fila = base.db.secciones_cancion.find((f) => f.clave === "v2");
        fila.contenido = veces ? fila.contenido.replace("apaga", "[Bm]apaga") : fila.contenido.replace("Donde", "[Em]Donde");
      }
      return null;
    };
    const queda = await guardarCancion(con(abierta, (c) => { c.blocks.v2.lines = ["Donde el [A]sol", "no se apaga"]; }), { alAbrir: abierta });
    expect(queda.blocks.v2.lines).toEqual(["[Em]Donde el [A]sol", "no se [Bm]apaga"]);
    expect((await enBase()).blocks.v2.lines).toEqual(["[Em]Donde el [A]sol", "no se [Bm]apaga"]);
  });

  it("la misma canción mandada dos veces a la vez (dos pestañas, o un reintento) no sale doble", async () => {
    const otra = await otroEquipo();
    const nueva = { ...copia(NUEVA), id: "s2" };
    await Promise.all([guardarCancion(copia(nueva)), otra.guardarCancion(copia(nueva))]);
    const quedo = async () => (await listCancionesCompletas()).find((c) => c.id === "s2");
    expect(await quedo()).toEqual({ ...nueva, animacion: undefined, pista: undefined });
    // Y con cambios que agregan diapositivas y repeticiones.
    const abierta = await quedo();
    const larga = con(abierta, (c) => { c.defaultStructure = ["v1", "c", "v2", "c", "v1", "c"]; c.letra.v1 = [["Hay una"], ["tierra"], ["nueva para mí"]]; c.letra.c = []; });
    await Promise.all([guardarCancion(copia(larga), { alAbrir: abierta }), otra.guardarCancion(copia(larga), { alAbrir: abierta })]);
    expect(await quedo()).toEqual(larga);
  });

  it("si la señal se corta a la mitad, nada de lo que ya estaba se pierde, y al repetir queda completa", async () => {
    const abierta = await enBase();
    const editada = con(abierta, (c) => {
      c.blocks.v2.lines = ["[D]Donde el [A]sol", "no se [G]apaga"];
      c.defaultStructure = ["v1", "c", "c", "v2"];
      c.letra.v2 = [["Donde el sol", "no se apaga"]];
    });
    // Falla cada escritura posible, una por una: antes, si se cortaba entre borrar y volver a escribir, la canción quedaba sin
    // orden o sin letra.
    for (const donde of ["update secciones_cancion", "upsert estructura_cancion", "delete estructura_cancion", "upsert diapositivas_letra", "delete diapositivas_letra"]) {
      vaciar();
      await guardarCancion(copia(NUEVA), { esNueva: true });
      base.alHacer = (tabla, op) => (`${op} ${tabla}` === donde ? SIN_SENAL : null);
      const intento = guardarCancion(editada, { alAbrir: { ...abierta, desde: Date.now() } }).then(() => null, (e) => e);
      await vi.advanceTimersByTimeAsync(5000);
      const error = await intento;
      base.alHacer = null;
      const queda = await enBase();
      const textos = (c) => Object.values(c.letra).flat(2);
      expect(textos(queda).length, donde).toBeGreaterThanOrEqual(5);
      expect(queda.defaultStructure.length, donde).toBeGreaterThanOrEqual(4);
      expect(queda.blocks.v1.lines, donde).toEqual(NUEVA.blocks.v1.lines);
      // Borrar lo que sobró puede fallar: ya nadie lo ve. Lo demás se repite y queda completa.
      expect(!!error, donde).toBe(!donde.startsWith("delete"));
      if (error) await guardarCancion(editada, { alAbrir: { ...abierta, desde: Date.now() - 6000 } });
      expect(await enBase(), donde).toEqual(editada);
    }
  });

  it("un corte de un momento se repite solo, sin avisar ni duplicar", async () => {
    let cortes = 2;
    base.alHacer = (tabla, op) => (op === "insert" && cortes-- > 0 ? SIN_SENAL : null);
    const guardada = guardarCancion({ ...copia(NUEVA), id: "s2" }, { esNueva: true });
    await vi.advanceTimersByTimeAsync(5000);
    await guardada;
    expect(base.db.canciones.filter((c) => c.id === "s2")).toHaveLength(1);
    expect(base.db.secciones_cancion.filter((c) => c.cancion_id === "s2")).toHaveLength(3);
  });

  it("canción nueva que se creó pero se cortó antes de sus partes: al guardar otra vez se completa la misma, no queda otra vacía", async () => {
    const nueva = { ...copia(NUEVA), id: "s2" };
    base.alHacer = (tabla, op) => (HIJAS.includes(tabla) && op !== "select" ? SIN_SENAL : null);
    const intento = guardarCancion(nueva, { esNueva: true }).then(() => null, (e) => e);
    await vi.advanceTimersByTimeAsync(5000);
    expect((await intento)?.message).toMatch(/Failed to fetch/);
    base.alHacer = null;
    await guardarCancion(nueva, { esNueva: true });
    expect(base.db.canciones.map((c) => c.id)).toEqual(["s1", "s2"]);
    expect((await listCancionesCompletas()).find((c) => c.id === "s2").blocks).toEqual(NUEVA.blocks);
  });

  it("al importar sin señal no queda una canción a medias", async () => {
    const { id: _id, ...sinId } = copia(NUEVA);
    base.alHacer = (tabla, op) => (HIJAS.includes(tabla) && op !== "select" ? SIN_SENAL : null);
    const intento = guardarCancionImportada(sinId, "u1").then(() => null, (e) => e);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await intento).toBeTruthy();
    expect(base.db.canciones.map((c) => c.id)).toEqual(["s1"]);
    base.alHacer = null;
    const id = await guardarCancionImportada(sinId, "u1");
    expect((await listCancionesCompletas()).find((c) => c.id === id).blocks).toEqual(NUEVA.blocks);
  });

  it("un acorde puesto en un guardado que falló y quitado antes de repetir no vuelve", async () => {
    const abierta = { ...(await enBase()), desde: Date.now() };
    const conUno = con(abierta, (c) => { c.blocks.v2.lines[0] = "[D]Donde el sol"; c.title = "Otro"; });
    base.alHacer = (tabla, op) => (op === "update" && tabla === "canciones" ? SIN_SENAL : null); // la parte sí llega, el título no
    const intento = guardarCancion(conUno, { alAbrir: abierta }).catch(() => {});
    await vi.advanceTimersByTimeAsync(5000);
    await intento;
    expect((await enBase()).blocks.v2.lines[0]).toBe("[D]Donde el sol");
    base.alHacer = null;
    await guardarCancion(con(conUno, (c) => { c.blocks.v2.lines[0] = "Donde el [A]sol"; }), { alAbrir: abierta });
    expect((await enBase()).blocks.v2.lines[0]).toBe("Donde el [A]sol");
  });

  it("quitar una parte la quita; la que otra persona agregó se queda", async () => {
    const abierta = await enBase();
    base.db.secciones_cancion.push({ id: "x", cancion_id: "s1", clave: "p", etiqueta: "Puente", distintivo: "P", compases: 8, contenido: "[Em]Gloria", orden: 3 });
    await guardarCancion(con(abierta, (c) => { delete c.blocks.v2; delete c.letra.v2; c.defaultStructure = ["v1", "c", "c"]; }), { alAbrir: abierta });
    const final = await enBase();
    expect(Object.keys(final.blocks)).toEqual(["v1", "c", "p"]);
    expect(final.letra.v2).toBeUndefined();
    expect(final.defaultStructure).toEqual(["v1", "c", "c"]);
  });

  it("mover partes no vuelve a mandar su letra", async () => {
    const abierta = await enBase();
    const { v1, c, v2 } = abierta.blocks;
    base.alHacer = (tabla, op, filas) => { if (tabla === "secciones_cancion" && op !== "select" && filas.some((f) => "contenido" in f)) throw new Error("no hacía falta"); return null; };
    await guardarCancion({ ...copia(abierta), blocks: { c, v2, v1 } }, { alAbrir: abierta });
    expect(Object.keys((await enBase()).blocks)).toEqual(["c", "v2", "v1"]);
  });

  it("quien solo puede corregir la letra en vivo (Multimedia) no toca los datos de la canción", async () => {
    const abierta = await enBase();
    base.alHacer = (tabla, op) => (tabla === "canciones" && op !== "select" ? { code: "42501", message: "No tienes permiso" } : null);
    await guardarCancion(con(abierta, (c) => { c.letra.v1 = [["Hay una tierra", "nueva para ti"]]; }), { alAbrir: abierta });
    expect((await enBase()).letra.v1).toEqual([["Hay una tierra", "nueva para ti"]]);
    expect((await enBase()).blocks.v1.lines).toEqual(NUEVA.blocks.v1.lines);
    await expect(guardarCancion(con(abierta, (c) => { c.title = "X"; }), { alAbrir: abierta })).rejects.toMatchObject({ code: "42501" });
  });

  it("si la borraron mientras se editaba, lo escrito no se pierde: se crea otra vez", async () => {
    const abierta = await enBase();
    vaciar();
    const editada = con(abierta, (c) => { c.blocks.v2.lines[0] = "[D]Donde el sol"; });
    await guardarCancion(editada, { alAbrir: abierta });
    expect((await enBase()).blocks).toEqual(editada.blocks);
  });

  it("borrarla mientras se está guardando la borra de verdad", async () => {
    const abierta = await enBase();
    const guardando = guardarCancion(con(abierta, (c) => { c.title = "X"; }), { alAbrir: abierta });
    const borrando = deleteCancion("s1");
    await Promise.all([guardando, borrando]);
    expect(base.db.canciones).toEqual([]);
  });

  it("cambiar el tono y que se corte a la mitad: al repetir, ningún acorde sube dos veces", async () => {
    const { transposeLine } = await import("../musicTheory.js");
    const abierta = { ...(await enBase()), desde: Date.now() };
    const enMi = con(abierta, (c) => { c.key = "E"; Object.values(c.blocks).forEach((b) => { b.lines = b.lines.map((l) => transposeLine(l, 2)); }); });
    // Llega una estrofa y nada más: ni la otra parte ni el tono.
    base.alHacer = (tabla, op, filas) => (op === "update" && (tabla === "canciones" || filas[0].clave === "c") ? SIN_SENAL : null);
    const intento = guardarCancion(enMi, { alAbrir: abierta }).then(() => null, (e) => e);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await intento).toBeTruthy();
    base.alHacer = null;
    await guardarCancion(enMi, { alAbrir: abierta });
    expect({ ...(await enBase()), desde: abierta.desde }).toEqual(enMi);
    expect((await enBase()).blocks.v1.lines).toEqual(["[E]Hay una tierra", "nueva [A]para mí"]);
  });

  // Dos equipos guardan en el mismo instante y el segundo escribe encima sin haber visto lo del primero.
  describe("la segunda mirada, unos segundos después", () => {
    const tapar = () => { base.db.diapositivas_letra.find((f) => f.seccion_clave === "v1").texto = "Hay una tierra\nnueva para mí"; };
    const deAna = (c) => con(c, (n) => { n.letra.v1 = [["Hay una tierra", "nueva para ti"]]; });

    it("si otro equipo tapó una diapositiva, regresa; lo que esa persona cambió se queda", async () => {
      const abierta = await enBase();
      await guardarCancion(deAna(abierta), { alAbrir: abierta });
      tapar();
      base.db.canciones[0].titulo = "De Luis";
      await vi.advanceTimersByTimeAsync(7000);
      expect((await enBase()).letra.v1).toEqual([["Hay una tierra", "nueva para ti"]]);
      expect((await enBase()).title).toBe("De Luis");
      // Y es una sola vez: lo que se cambie después es a propósito.
      tapar();
      await vi.advanceTimersByTimeAsync(60000);
      expect((await enBase()).letra.v1).toEqual([["Hay una tierra", "nueva para mí"]]);
    });

    it("si en ese momento no hay señal, insiste", async () => {
      const abierta = await enBase();
      await guardarCancion(deAna(abierta), { alAbrir: abierta });
      tapar();
      let cortes = 2;
      base.alHacer = () => (cortes-- > 0 ? SIN_SENAL : null);
      await vi.advanceTimersByTimeAsync(12000);
      expect((await enBase()).letra.v1).toEqual([["Hay una tierra", "nueva para ti"]]);
    });

    it("una canción que se borró no vuelve a aparecer", async () => {
      const abierta = await enBase();
      await guardarCancion(deAna(abierta), { alAbrir: abierta });
      await deleteCancion("s1");
      await vi.advanceTimersByTimeAsync(7000);
      expect(base.db.canciones).toEqual([]);
      // Tampoco si la borró otra persona.
      await guardarCancion(copia(NUEVA), { esNueva: true });
      await guardarCancion(deAna(await enBase()), { alAbrir: await enBase() });
      vaciar();
      await vi.advanceTimersByTimeAsync(7000);
      expect(base.db.canciones).toEqual([]);
    });
  });

  it("canciones viejas: sin orden, sin diapositivas o con las partes sin numerar, no pierden nada", async () => {
    base.db.secciones_cancion.forEach((f) => { f.orden = null; });
    base.db.estructura_cancion.length = 0;
    base.db.diapositivas_letra.length = 0;
    const { normalizarOrden } = await import("../pasosCancion.js");
    const abierta = normalizarOrden(await enBase());
    expect(abierta.defaultStructure).toEqual(["v1", "c", "v2"]);
    await guardarCancion(con(abierta, (c) => { c.blocks.v2.lines[0] = "[D]Donde el sol"; }), { alAbrir: abierta });
    const final = await enBase();
    expect(final.defaultStructure).toEqual(["v1", "c", "v2"]);
    expect(final.blocks.v1.lines).toEqual(NUEVA.blocks.v1.lines);
    expect(final.blocks.v2.lines[0]).toBe("[D]Donde el sol");
    expect(final.letra.v1).toEqual([["Hay una tierra", "nueva para mí"]]);
  });
});

// Dos o tres equipos guardando la misma canción muchas veces, con cortes de señal al azar.
function azar(semilla) { let s = semilla; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
describe("al azar: varios equipos y señal mala", () => {
  it("al final están todos los acordes que se pusieron, y la canción está completa", async () => {
    let numero = 0;
    for (let s = 1; s <= 40; s++) {
      const r = azar(s * 7919);
      await vi.advanceTimersByTimeAsync(7000); // que terminen las segundas miradas de la ronda anterior
      vaciar();
      await guardarCancion(copia(NUEVA), { esNueva: true });
      const puestos = [];
      const equipos = [];
      for (let n = 0; n < 3; n++) equipos.push(await otroEquipo());
      equipos.forEach((app, n) => { equipos[n] = { app }; });
      for (const e of equipos) { e.abierta = { ...(await enBase()), desde: Date.now() }; e.draft = copia(e.abierta); }
      const libres = Object.entries(NUEVA.blocks).flatMap(([k, b]) => b.lines.flatMap((l, i) => l.split(" ").map((_, j) => [k, i, j]))).filter(([k, i, j]) => !NUEVA.blocks[k].lines[i].split(" ")[j].includes("["));
      for (let vuelta = 0; vuelta < 4; vuelta++) {
        // Cada equipo pone un acorde en una palabra libre distinta y todos guardan a la vez, con la señal cortándose.
        const trabajos = equipos.map((e) => {
          if (!libres.length) return null;
          const [k, i, j] = libres.splice(Math.floor(r() * libres.length), 1)[0];
          const palabras = e.draft.blocks[k].lines[i].split(" ");
          const acorde = `N${numero++}`;
          palabras[j] = `[${acorde}]${palabras[j]}`;
          e.draft.blocks[k].lines[i] = palabras.join(" ");
          puestos.push(acorde);
          return e;
        }).filter(Boolean);
        base.alHacer = () => (r() < 0.12 ? SIN_SENAL : null);
        const pendientes = trabajos.map(async (e) => {
          for (;;) { try { return await e.app.guardarCancion(copia(e.draft), { alAbrir: e.abierta }); } catch { /* se vuelve a tocar Guardar */ } }
        });
        const listos = Promise.all(pendientes);
        let fin = false; listos.then(() => { fin = true; });
        while (!fin) await vi.advanceTimersByTimeAsync(1000);
        const quedo = await listos;
        base.alHacer = null;
        // Algunos cierran el editor y lo abren otra vez; otros siguen con el mismo abierto.
        for (const [n, e] of trabajos.entries()) if (r() < 0.5) { e.abierta = { ...copia(r() < 0.5 ? quedo[n] : await enBase()), desde: Date.now() }; e.draft = copia(e.abierta); }
        await vi.advanceTimersByTimeAsync(5);
      }
      const final = await enBase();
      const todo = Object.values(final.blocks).flatMap((b) => b.lines).join(" ");
      puestos.forEach((a) => expect(todo, `semilla ${s}: ${a}`).toContain(`[${a}]`));
      expect(todo.replace(/\[[^\]]*\]/g, "")).toBe("Hay una tierra nueva para mí Aleluya Donde el sol no se apaga");
      expect(final.defaultStructure).toEqual(NUEVA.defaultStructure);
      expect(final.letra).toEqual(NUEVA.letra);
    }
  }, 60000);
});
