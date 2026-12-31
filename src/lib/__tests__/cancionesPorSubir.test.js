// @vitest-environment jsdom
// Lo que se guarda sin señal queda anotado en el equipo y se sube solo (2026-12-30).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NUEVA, SIN_SENAL, base, con, consulta, copia, vaciar } from "./apoyo/baseCanciones.js";

vi.mock("../supabaseClient.js", () => ({ supabase: { from: (t) => consulta(t) } }));
let app; // la app abierta en este equipo: { guardarSinPerder, … } y lo de canciones.js
const abrirApp = async () => { vi.resetModules(); app = { ...(await import("../canciones.js")), ...(await import("../cancionesPorSubir.js")) }; };
const YO = { userId: "u1", iglesiaId: "i1" };
const enBase = async (id = "s1") => (await app.listCancionesCompletas()).find((c) => c.id === id);
const anotadas = () => Object.keys(JSON.parse(localStorage.getItem("worshipflow_canciones_por_subir_u1") || "{}"));
const sinSenal = () => { base.alHacer = () => SIN_SENAL; };
const conSenal = () => { base.alHacer = null; };
// Espera a que termine, adelantando el reloj (los reintentos esperan unos segundos).
async function listo(promesa) {
  let fin = false;
  const p = Promise.resolve(promesa).finally(() => { fin = true; });
  p.catch(() => {});
  while (!fin) await vi.advanceTimersByTimeAsync(500);
  return p;
}
const guardar = (cancion, alAbrir, mas) => listo(app.guardarSinPerder(cancion, { ...YO, alAbrir, ...mas }));
const acordes = (c) => c.blocks.v2.lines;
const poner = (c, ...lineas) => con(c, (n) => { n.blocks.v2.lines = lineas; });

beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear();
  vaciar();
  await abrirApp();
  await listo(app.guardarCancion(copia(NUEVA), { esNueva: true }));
});
afterEach(() => vi.advanceTimersByTimeAsync(7000));

describe("canciones guardadas sin señal", () => {
  it("queda en el equipo, se sigue viendo y se sube sola una vez al volver la señal", async () => {
    const abierta = await enBase(), editada = poner(abierta, "[D]Donde el [A]sol", "no se [G]apaga");
    sinSenal();
    expect(await guardar(editada, abierta)).toEqual({ cancion: editada, pendiente: true });
    expect(app.conLoPorSubir([abierta], { ...YO, alDia: false })).toEqual([editada]);
    const alSubir = vi.fn(), alFallar = vi.fn();
    await listo(app.subirPendientes({ ...YO, alSubir, alFallar })); // todavía sin señal
    expect(anotadas()).toEqual(["s1"]);
    conSenal();
    await listo(app.subirPendientes({ ...YO, alSubir, alFallar }));
    expect(acordes(await enBase())).toEqual(acordes(editada));
    expect([alSubir.mock.calls.length, alFallar.mock.calls.length, anotadas()]).toEqual([1, 0, []]);
    base.pasos.length = 0;
    await listo(app.subirPendientes({ ...YO, alSubir, alFallar }));
    expect(base.pasos).toEqual([]);
  });

  it("si se cierra la app a medio guardar, al abrirla otra vez termina de subir sin regresar lo que otra persona cambió", async () => {
    const abierta = await enBase();
    const editada = con(poner(abierta, "[D]Donde el [A]sol", "no se apaga"), (c) => { c.letra.v2 = [["Donde el sol", "no se apaga"]]; });
    base.alHacer = (tabla, op) => (tabla === "diapositivas_letra" && op === "upsert" ? new Promise(() => {}) : null); // los acordes llegan, las diapositivas no
    app.guardarSinPerder(editada, { ...YO, alAbrir: abierta });
    await vi.advanceTimersByTimeAsync(100);
    expect(acordes(await enBase())).toEqual(["[D]Donde el [A]sol", "no se apaga"]);
    conSenal();
    base.db.secciones_cancion.find((f) => f.clave === "v2").contenido = "[D]Donde el [E]sol\nno se [G]apaga"; // alguien más los corrige
    await abrirApp();
    expect(acordes(app.conLoPorSubir([await enBase()], YO)[0])).toEqual(["[D]Donde el [E]sol", "no se [G]apaga"]);
    await listo(app.subirPendientes(YO));
    expect(acordes(await enBase())).toEqual(["[D]Donde el [E]sol", "no se [G]apaga"]);
    expect((await enBase()).letra.v2).toEqual([["Donde el sol", "no se apaga"]]);
    expect(anotadas()).toEqual([]);
  });

  it("varios guardados sin señal de la misma canción suben juntos, y lo de las demás personas se ve encima", async () => {
    const abierta = await enBase(), una = poner(abierta, "[D]Donde el sol", "no se apaga"), dos = poner(una, "[D]Donde el sol", "no se [G]apaga");
    sinSenal();
    await guardar(una, abierta);
    expect((await guardar(dos, una)).pendiente).toBe(true);
    conSenal();
    base.db.canciones[0].titulo = "Hay una tierra nueva";
    base.db.secciones_cancion.find((f) => f.clave === "v2").contenido = "Donde el [A]sol\nno se apaga";
    const [vista] = app.conLoPorSubir([await enBase()], YO);
    expect([vista.title, ...acordes(vista)]).toEqual(["Hay una tierra nueva", "[D]Donde el [A]sol", "no se [G]apaga"]);
    await listo(app.subirPendientes(YO));
    expect(await enBase()).toEqual(vista);
  });

  it("guardar otra vez mientras la primera va en camino: vale la más nueva y no se pierde nada", async () => {
    const abierta = await enBase(), una = poner(abierta, "[D]Donde el sol", "no se apaga");
    base.alHacer = () => new Promise((ok) => { setTimeout(ok, 300); });
    const primera = app.guardarSinPerder(una, { ...YO, alAbrir: abierta });
    await vi.advanceTimersByTimeAsync(400);
    const segunda = guardar(poner(una, "[D]Donde el sol", "no se [G]apaga"), abierta);
    expect((await listo(primera)).cancion).toBeNull(); // la que manda es la segunda
    expect((await segunda).pendiente).toBe(false);
    conSenal();
    expect(acordes(await enBase())).toEqual(["[D]Donde el sol", "no se [G]apaga"]);
    expect(anotadas()).toEqual([]);
  });

  it("una canción nueva sin señal se crea después, una sola vez", async () => {
    const nueva = { ...copia(NUEVA), id: "s2", title: "Otra" };
    sinSenal();
    expect((await guardar(nueva, null, { esNueva: true })).pendiente).toBe(true);
    expect(app.conLoPorSubir([], { ...YO, alDia: false }).map((c) => c.title)).toEqual(["Otra"]);
    conSenal();
    await abrirApp();
    await Promise.all([listo(app.subirPendientes(YO)), listo(app.subirPendientes(YO))]);
    expect((await enBase("s2")).blocks).toEqual(NUEVA.blocks);
    expect(base.db.canciones).toHaveLength(2);
  });

  it("con señal muy mala no deja esperando: contesta a los 12 segundos y avisa cuando termina de subir", async () => {
    const abierta = await enBase(), editada = poner(abierta, "[D]Donde el sol", "no se apaga"), alSubir = vi.fn();
    let soltar;
    const atorada = new Promise((ok) => { soltar = ok; });
    base.alHacer = () => atorada;
    expect(await guardar(editada, abierta, { alSubir })).toEqual({ cancion: editada, pendiente: true });
    expect(alSubir).not.toHaveBeenCalled();
    expect(anotadas()).toEqual(["s1"]);
    conSenal(); soltar();
    await vi.advanceTimersByTimeAsync(1000);
    expect(acordes(alSubir.mock.calls[0][0])).toEqual(acordes(editada));
    expect([acordes(await enBase()), anotadas()]).toEqual([acordes(editada), []]);
  });

  it("sin permiso: falla como cualquier guardado y no queda anotada; si se supo después, avisa una vez y se puede descartar", async () => {
    const abierta = await enBase(), editada = con(abierta, (c) => { c.title = "X"; });
    const sinPermiso = () => { base.alHacer = (tabla, op) => (op === "update" ? { code: "42501", message: "No tienes permiso", status: 403 } : null); };
    sinPermiso();
    await expect(guardar(editada, abierta)).rejects.toMatchObject({ code: "42501" });
    expect(anotadas()).toEqual([]);
    sinSenal();
    await guardar(editada, abierta);
    sinPermiso();
    const alFallar = vi.fn();
    await listo(app.subirPendientes({ ...YO, alFallar }));
    await listo(app.subirPendientes({ ...YO, alFallar })); // no se insiste
    expect(alFallar).toHaveBeenCalledTimes(1);
    expect(app.conLoPorSubir([abierta], { ...YO, alDia: false })[0].title).toBe("X"); // lo escrito sigue a la vista
    await listo(app.subirPendientes({ ...YO, alFallar, conFallo: true })); // al abrir la app se prueba otra vez
    expect(alFallar).toHaveBeenCalledTimes(2);
    app.olvidarPendientes("u1", ["s1"]);
    conSenal();
    await listo(app.subirPendientes({ ...YO, conFallo: true }));
    expect((await enBase()).title).toBe("Tierra nueva");
  });

  it("lo de otra iglesia ni se ve ni se sube hasta volver a ella; lo que se borró no regresa", async () => {
    const abierta = await enBase();
    sinSenal();
    await guardar(poner(abierta, "[D]Donde el sol", "no se apaga"), abierta);
    conSenal();
    const otra = { ...YO, iglesiaId: "i2" };
    expect(app.conLoPorSubir([], otra)).toEqual([]);
    await listo(app.subirPendientes(otra));
    expect([acordes(await enBase()), anotadas()]).toEqual([acordes(abierta), ["s1"]]);
    app.olvidarPendientes("u1", ["s1"]); // al borrarla
    await listo(app.deleteCancion("s1"));
    await listo(app.subirPendientes(YO));
    expect(base.db.canciones).toEqual([]);
  });

  it("si el equipo no tiene espacio para anotarla, se guarda igual y sin señal lo dice", async () => {
    const abierta = await enBase(), editada = poner(abierta, "[D]Donde el sol", "no se apaga");
    const lleno = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("QuotaExceededError"); });
    sinSenal();
    await expect(guardar(editada, abierta)).rejects.toMatchObject({ status: 0 });
    conSenal();
    expect((await guardar(editada, abierta)).pendiente).toBe(false);
    expect(acordes(await enBase())).toEqual(acordes(editada));
    lleno.mockRestore();
  });
});
