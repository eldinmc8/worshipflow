// Guardar canciones contra una base de verdad (Postgres en memoria con las migraciones, los permisos y las reglas de la app):
// lo que en guardarCancion.test.js se prueba con una base de mentira, aquí tiene que pasar por la real.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { levantarBaseDePrueba, actuarComo } from "./pgliteHarness.js";
import { NUEVA as DE_MENTIRA, con } from "./apoyo/baseCanciones.js";

let db;
// Arma el mismo SQL que Supabase: un insert de varias filas lleva las columnas de todas, y a la que le falte una va en null.
function consulta(tabla) {
  let op = "select", filas = [], una = false, limite = "";
  const donde = [], orden = [], valores = [];
  const t = `public."${tabla}"`;
  const valor = (v) => `$${valores.push(v)}`;
  const armar = () => {
    const filtro = donde.length ? ` where ${donde.join(" and ")}` : "";
    if (op === "select") return `select * from ${t}${filtro}${orden.length ? ` order by ${orden.join(", ")}` : ""}${limite}`;
    if (op === "delete") return `delete from ${t}${filtro} returning *`;
    const cols = [...new Set(filas.flatMap((f) => Object.keys(f)))].map((c) => `"${c}"`);
    if (op === "update") {
      const fila = `json_populate_record(null::${t}, ${valor(JSON.stringify(filas[0]))}::json)`;
      return `update ${t} set ${cols.map((c) => `${c} = (${fila}).${c}`).join(", ")}${filtro} returning *`;
    }
    const encima = op === "upsert" ? ` on conflict (id) do update set ${cols.map((c) => `${c} = excluded.${c}`).join(", ")}` : "";
    return `insert into ${t} (${cols}) select ${cols} from json_populate_recordset(null::${t}, ${valor(JSON.stringify(filas))}::json)${encima} returning *`;
  };
  const estado = { 42501: 403, 23505: 409, 23503: 409 };
  const ejecutar = async () => {
    try {
      const { rows } = await db.query(armar(), valores);
      return { data: una ? rows[0] ?? null : rows, error: null, status: 200 };
    } catch (e) {
      return { data: null, error: { code: e.code, message: e.message, hint: e.hint }, status: estado[e.code] || 400 };
    }
  };
  const api = {
    select: () => api,
    eq: (c, v) => { donde.push(`"${c}" = ${valor(v)}`); return api; },
    in: (c, v) => { donde.push(`"${c}" = any(${valor(v)})`); return api; },
    is: (c) => { donde.push(`"${c}" is null`); return api; },
    order: (c) => { orden.push(`"${c}" asc`); return api; },
    range: (a, b) => { limite = ` limit ${b - a + 1} offset ${a}`; return api; },
    single: () => { una = true; return api; },
    maybeSingle: () => { una = true; return api; },
    then: (ok, mal) => ejecutar().then(ok, mal),
  };
  ["insert", "update", "upsert", "delete"].forEach((x) => { api[x] = (d) => { op = x; filas = d ? [d].flat() : []; return api; }; });
  return api;
}
vi.mock("../supabaseClient.js", () => ({ supabase: { from: (t) => consulta(t) } }));
const { guardarCancion, listCancionesCompletas, deleteCancion } = await import("../canciones.js");

const IG = "11111111-1111-1111-1111-111111111111", OTRA = "22222222-2222-2222-2222-222222222222";
const U = {
  admin: "a0000000-0000-0000-0000-000000000001", multimedia: "a0000000-0000-0000-0000-000000000002",
  miembro: "a0000000-0000-0000-0000-000000000003", deOtra: "a0000000-0000-0000-0000-000000000004",
};
const como = (quien) => actuarComo(db, U[quien]);
// Como el editor SQL: sin permisos de por medio. Después sigue el administrador.
async function servidor(sql) {
  await db.query("reset role");
  await db.query("select set_config('test.uid', '', false)");
  const { rows } = await db.query(sql);
  await como("admin");
  return rows;
}
// Cada prueba con su propia canción.
let numero = 0, NUEVA;
const idNuevo = () => `c0000000-0000-4000-8000-${String(++numero).padStart(12, "0")}`;
const enBase = async () => (await listCancionesCompletas()).find((c) => c.id === NUEVA.id);
const cuantas = async () => {
  const de = (tabla) => `(select count(*)::int from public.${tabla} where cancion_id = '${NUEVA.id}')`;
  const [r] = await servidor(`select ${de("secciones_cancion")} as partes, ${de("estructura_cancion")} as orden, ${de("diapositivas_letra")} as letra`);
  return [r.partes, r.orden, r.letra];
};
const cambiarParte = (clave, contenido) => servidor(`update public.secciones_cancion set contenido = ${contenido} where cancion_id = '${NUEVA.id}' and clave = '${clave}'`);

beforeAll(async () => {
  db = await levantarBaseDePrueba();
  await db.exec(`
    insert into public.iglesias (id, nombre, slug) values ('${IG}', 'Una', 'una'), ('${OTRA}', 'Otra', 'otra');
    insert into auth.users (id, email) values ${Object.values(U).map((id) => `('${id}', '${id}@x.com')`).join(",")};
    insert into public.usuarios (id, email, nombre, rol, iglesia_id) values ${Object.entries(U).map(([q, id]) => `('${id}', '${id}@x.com', '${q}', '${q === "deOtra" ? "admin" : q}', '${q === "deOtra" ? OTRA : IG}')`).join(",")};
  `);
}, 60000);
afterAll(() => db?.close());
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  await como("admin");
  NUEVA = { ...DE_MENTIRA, id: idNuevo() };
  await guardarCancion(NUEVA, { userId: U.admin, esNueva: true });
});
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe("guardar canciones en la base real", () => {
  it("la canción nueva queda completa, y editarla escribe encima sin dejar filas de más", async () => {
    const abierta = await enBase();
    expect(abierta).toMatchObject(NUEVA);
    expect(await servidor(`select iglesia_id, creado_por from public.canciones where id = '${NUEVA.id}'`)).toEqual([{ iglesia_id: IG, creado_por: U.admin }]);
    const editada = con(abierta, (c) => {
      c.key = "E"; c.tempo = 80;
      c.blocks.v2.lines = ["[D]Donde el [A]sol", "no se [G]apaga"];
      c.blocks.p = { badge: "P", label: "Puente", bars: 4, lines: ["[Em]Gloria"] };
      delete c.blocks.c; delete c.letra.c;
      c.letra.v1 = [["Hay una tierra"], ["nueva para mí"]]; c.letra.v2 = [["Donde el sol", "no se apaga"]]; c.letra.p = [["Gloria"]];
      c.defaultStructure = ["v1", "v2", "p", "p"];
    });
    await guardarCancion(editada, { userId: U.admin, alAbrir: abierta });
    expect(await enBase()).toEqual(editada);
    expect(await cuantas()).toEqual([3, 3, 4]);
    // Más corta que antes: no quedan sobras.
    const corta = con(editada, (c) => { c.defaultStructure = ["p"]; c.letra.v1 = []; });
    await guardarCancion(corta, { userId: U.admin, alAbrir: editada });
    expect(await enBase()).toEqual(corta);
    expect(await cuantas()).toEqual([3, 1, 2]);
  });

  it("dos personas en la misma estrofa: quedan los acordes de las dos, también si la parte es larguísima o estaba vacía", async () => {
    const abierta = await enBase();
    await cambiarParte("v2", "E'Donde el [Bm]sol\\nno se apaga'");
    await guardarCancion(con(abierta, (c) => { c.blocks.v2.lines[0] = "[D]Donde el sol"; }), { alAbrir: abierta });
    expect((await enBase()).blocks.v2.lines).toEqual(["[D]Donde el [Bm]sol", "no se apaga"]);
    await cambiarParte("c", "null");
    const vacia = await enBase(), larga = Array.from({ length: 300 }, (_, i) => `[G]Aleluya ${i} al [D]Señor`);
    await guardarCancion(con(vacia, (c) => { c.blocks.c.lines = larga; }), { alAbrir: vacia });
    const conLarga = await enBase();
    expect(conLarga.blocks.c.lines).toEqual(larga);
    await guardarCancion(con(conLarga, (c) => { c.blocks.c.lines[299] = "[Em]Amén"; }), { alAbrir: conLarga });
    expect((await enBase()).blocks.c.lines[299]).toBe("[Em]Amén");
  });

  it("Multimedia corrige la letra en vivo, pero no el título; un miembro no cambia nada", async () => {
    const abierta = await enBase();
    await como("multimedia");
    const corregida = con(abierta, (c) => { c.letra.v1 = [["Hay una tierra"], ["nueva para ti"]]; });
    await guardarCancion(corregida, { userId: U.multimedia, alAbrir: abierta });
    expect(await enBase()).toEqual(corregida);
    await expect(guardarCancion(con(corregida, (c) => { c.title = "X"; }), { alAbrir: corregida })).rejects.toMatchObject({ code: "42501" });
    await como("miembro");
    const vacia = con(corregida, (c) => { c.blocks.v1.lines = ["nada"]; c.letra.v1 = []; c.defaultStructure = []; });
    await expect(guardarCancion(vacia, { alAbrir: corregida })).rejects.toMatchObject({ code: "42501" });
    expect(await enBase()).toEqual(corregida);
  });

  it("nadie de otra iglesia puede escribir encima, ni con el mismo id", async () => {
    const abierta = await enBase();
    await como("deOtra");
    expect(await listCancionesCompletas()).toEqual([]);
    const ajena = con(abierta, (c) => { c.title = "Ajena"; });
    expect(await guardarCancion(ajena, { alAbrir: abierta }).then(() => null, (e) => e)).toBeTruthy();
    await como("admin");
    expect(await enBase()).toEqual(abierta);
  });

  it("al borrarla no queda nada suyo", async () => {
    await deleteCancion(NUEVA.id);
    expect(await cuantas()).toEqual([0, 0, 0]);
  });

  it("con el tope del plan no se crea y se dice por qué; las que ya estaban se siguen pudiendo editar", async () => {
    await servidor(`insert into public.canciones (titulo, tonalidad, categoria, iglesia_id) select 'Canción ' || n, 'C', 'himno', '${IG}' from generate_series(1, 20) n`);
    await servidor(`update public.iglesias set plan = 'gratis', plan_vence = null, en_prueba = false where id = '${IG}'`);
    await expect(guardarCancion({ ...NUEVA, id: idNuevo() }, { userId: U.admin, esNueva: true })).rejects.toMatchObject({ hint: "limite_plan_canciones" });
    const abierta = await enBase();
    await guardarCancion(con(abierta, (c) => { c.blocks.v2.lines[0] = "[D]Donde el sol"; }), { alAbrir: abierta });
    expect((await enBase()).blocks.v2.lines[0]).toBe("[D]Donde el sol");
  });
});
