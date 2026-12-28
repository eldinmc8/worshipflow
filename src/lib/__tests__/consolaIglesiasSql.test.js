import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { actuarComo, levantarBaseDePrueba } from "./pgliteHarness.js";

// Prueba 20261228000000_consola_iglesias.sql: el último uso de verdad, las notas y los "Listo" de la consola nueva.
const IG_A = "11111111-1111-1111-1111-1111111111c8", IG_B = "11111111-1111-1111-1111-1111111111d8", IG_C = "11111111-1111-1111-1111-1111111111e8";
const U = { eldin: "a8000000-0000-0000-0000-000000000001", ana: "a8000000-0000-0000-0000-000000000002", mario: "a8000000-0000-0000-0000-000000000003", beto: "a8000000-0000-0000-0000-000000000004" };
const horas = (fecha) => (Date.now() - new Date(fecha)) / 3600000;

let db;
const sql = (q, p) => db.query(q, p);
const comoServidor = async () => { await db.query("reset role"); await db.query("select set_config('test.uid', '', false)"); };
const resumen = async (id) => (await sql("select public.resumen_plataforma() as r")).rows[0].r.find((x) => x.id === id);

beforeAll(async () => {
  db = await levantarBaseDePrueba();
  await db.exec(`
    set timezone = 'America/Guatemala'; -- refreshed_at no trae zona: es UTC sin importar la zona de la base
    insert into public.iglesias (id, nombre, slug) values ('${IG_A}', 'Con la app abierta', 'uso-a'), ('${IG_B}', 'Dormida', 'uso-b'), ('${IG_C}', 'Sin nadie', 'uso-c');
    insert into auth.users (id, email, last_sign_in_at) values
      ('${U.eldin}', 'e@x.com', now() - interval '50 days'), ('${U.ana}', 'a@x.com', now() - interval '40 days'),
      ('${U.mario}', 'm@x.com', null), ('${U.beto}', 'b@x.com', now() - interval '45 days');
    insert into public.usuarios (id, email, nombre, rol, estado, iglesia_id) values
      ('${U.ana}', 'a@x.com', 'Ana', 'admin', 'activo', '${IG_A}'), ('${U.mario}', 'm@x.com', 'Mario', 'miembro', 'activo', '${IG_A}'),
      ('${U.beto}', 'b@x.com', 'Beto', 'admin', 'activo', '${IG_B}'), ('${U.eldin}', 'e@x.com', 'Eldin', 'admin', 'activo', '${IG_B}');
    insert into public.super_admins (usuario_id) values ('${U.eldin}') on conflict do nothing;
    -- Ana inició sesión hace 40 días, pero la app renovó su sesión hace 2 horas. Beto dejó de usarla hace 30 días.
    insert into auth.sessions (user_id, created_at, updated_at, refreshed_at) values
      ('${U.ana}', now() - interval '40 days', now() - interval '39 days', (now() at time zone 'utc') - interval '2 hours'),
      ('${U.ana}', now() - interval '60 days', now() - interval '60 days', null),
      ('${U.beto}', now() - interval '45 days', now() - interval '30 days', null);
  `);
});
afterAll(async () => { await db?.close(); });

describe("último uso de verdad", () => {
  it("cuenta la última vez que la app renovó la sesión, no solo el día en que se inició", async () => {
    await actuarComo(db, U.eldin);
    const a = await resumen(IG_A), b = await resumen(IG_B), c = await resumen(IG_C);
    expect(a).toMatchObject({ uso_real: true, usuarios: 2, ingresaron_7d: 1, nunca_entraron: 1 });
    expect(horas(a.ultimo_ingreso)).toBeGreaterThan(1.9);
    expect(horas(a.ultimo_ingreso)).toBeLessThan(2.2);
    expect(b).toMatchObject({ ingresaron_7d: 0, nunca_entraron: 0 });
    expect(Math.round(horas(b.ultimo_ingreso) / 24)).toBe(30);
    expect(c).toMatchObject({ usuarios: 0, ingresaron_7d: 0, nunca_entraron: 0, ultimo_ingreso: null });
  });

  it("lo mismo por persona, con las columnas de siempre", async () => {
    await actuarComo(db, U.eldin);
    const { rows } = await sql("select * from public.usuarios_iglesia_plataforma($1)", [IG_A]);
    expect(rows.map((x) => x.nombre)).toEqual(["Ana", "Mario"]);
    expect(Object.keys(rows[0])).toEqual(["id", "nombre", "email", "rol", "estado", "creado", "ultimo_ingreso"]);
    expect(horas(rows[0].ultimo_ingreso)).toBeLessThan(2.2);
    expect(rows[1].ultimo_ingreso).toBeNull();
  });

  it("solo el super admin", async () => {
    await actuarComo(db, U.ana);
    await expect(sql("select public.resumen_plataforma()")).rejects.toThrow(/super administrador/);
    await expect(sql("select * from public.usuarios_iglesia_plataforma($1)", [IG_A])).rejects.toThrow(/super administrador/);
    await actuarComo(db, null);
    await expect(sql("select public.resumen_plataforma()")).rejects.toThrow(/permission denied/);
  });
});

describe("notas y «Listo» de la consola", () => {
  it("el super admin las escribe, las lee y las borra", async () => {
    await actuarComo(db, U.eldin);
    const nota = (await sql("insert into public.consola_notas (iglesia_id, texto) values ($1, 'Llamar en enero') returning id", [IG_A])).rows[0];
    expect((await sql("select texto from public.consola_notas")).rows).toEqual([{ texto: "Llamar en enero" }]);
    await sql("delete from public.consola_notas where id = $1", [nota.id]);
    expect((await sql("select 1 from public.consola_notas")).rows).toHaveLength(0);
    for (const en of ["2026-12-28T10:00:00Z", "2026-12-29T10:00:00Z"]) await sql("insert into public.consola_atendidos (clave, en) values ('prueba:x', $1) on conflict (clave) do update set en = excluded.en", [en]);
    expect((await sql("select clave, en from public.consola_atendidos")).rows).toEqual([{ clave: "prueba:x", en: new Date("2026-12-29T10:00:00Z") }]);
    await expect(sql("insert into public.consola_notas (iglesia_id, texto) values ($1, '')", [IG_A])).rejects.toThrow(/check/);
    await expect(sql("insert into public.consola_notas (iglesia_id, texto) values ($1, repeat('a', 2001))", [IG_A])).rejects.toThrow(/check/);
  });

  it("nadie más las ve ni las escribe, ni el administrador de esa iglesia", async () => {
    await actuarComo(db, U.eldin);
    await sql("insert into public.consola_notas (iglesia_id, texto) values ($1, 'Solo mía')", [IG_A]);
    await actuarComo(db, U.ana);
    expect((await sql("select * from public.consola_notas")).rows).toHaveLength(0);
    expect((await sql("select * from public.consola_atendidos")).rows).toHaveLength(0);
    await expect(sql("insert into public.consola_notas (iglesia_id, texto) values ($1, 'Hola')", [IG_A])).rejects.toThrow(/row-level security/);
    await expect(sql("insert into public.consola_atendidos (clave) values ('x')")).rejects.toThrow(/row-level security/);
    expect((await sql("delete from public.consola_notas returning id")).rows).toHaveLength(0);
    await actuarComo(db, null);
    expect((await sql("select * from public.consola_notas").catch(() => ({ rows: [] }))).rows).toHaveLength(0);
  });

  it("al borrar la iglesia se van sus notas, y el SQL se puede correr otra vez sin perder nada", async () => {
    await comoServidor();
    await sql("insert into public.consola_notas (iglesia_id, texto) values ($1, 'De la que se va')", [IG_C]);
    await sql("delete from public.iglesias where id = $1", [IG_C]);
    await db.exec(fs.readFileSync("supabase/migrations/20261228000000_consola_iglesias.sql", "utf8"));
    expect((await sql("select texto from public.consola_notas")).rows).toEqual([{ texto: "Solo mía" }]);
  });
});
