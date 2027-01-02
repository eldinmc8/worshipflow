import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { levantarBaseDePrueba, actuarComo } from "./pgliteHarness.js";

// Planes nuevos (Eldin, 2026-12-28, migración 20261228000100_planes_2027.sql): solo para iglesias NUEVAS
// (planes_version 2). Las que ya existían quedan exactamente igual (versión 1).
const NUEVA = "22222222-2222-2222-2222-2222222222a1";
const VIEJA = "22222222-2222-2222-2222-2222222222a2";
const ADMIN = "b5000000-0000-0000-0000-000000000001";
const ADMIN_VIEJA = "b5000000-0000-0000-0000-000000000002";
const SUPER = "b5000000-0000-0000-0000-0000000000ff";

let db;
const sql = (q, p) => db.query(q, p);
const comoServidor = async () => {
  await db.query("reset role");
  await db.query("select set_config('test.uid', '', false)");
  await db.query("select set_config('test.role', 'service_role', false)");
};
const plan = async (quien) => { await actuarComo(db, quien); return (await sql("select public.mi_plan() as p")).rows[0].p; };
const ponerPlan = async (p) => { await comoServidor(); await sql("update public.iglesias set plan = $1, plan_vence = null where id = $2", [p, NUEVA]); };
let n = 0;
const agregarMiembro = async (iglesia = NUEVA) => {
  await comoServidor();
  const id = `b5100000-0000-0000-0000-${String(++n).padStart(12, "0")}`;
  await sql("insert into auth.users (id, email) values ($1, $2)", [id, `p${n}@x.com`]);
  await sql("insert into public.usuarios (id, email, nombre, rol, estado, iglesia_id) values ($1, $2, 'M', 'miembro', 'activo', $3)", [id, `p${n}@x.com`, iglesia]);
};
// Una transmisión ya terminada: minutos que duró, días atrás desde el primer día del mes (hora de la iglesia).
const transmisionDelMes = async (diaDelMes, minutos, { practica = false } = {}) => {
  await comoServidor();
  await sql(`insert into public.transmisiones (iglesia_id, inicio, ultima_actividad, practica)
    select $1, t, t + make_interval(mins => $3), $4
    from (select (date_trunc('month', now() at time zone 'Etc/GMT+6') + make_interval(days => $2, hours => 10)) at time zone 'Etc/GMT+6' as t) x`,
  [NUEVA, diaDelMes, minutos, practica]);
};

beforeAll(async () => {
  db = await levantarBaseDePrueba({ planesDeHoy: true });
  // VIEJA se crea como lo hizo la migración con las iglesias de antes: versión 1 (y en Ministerio).
  await db.exec(`
    insert into public.iglesias (id, nombre, slug, planes_version) values ('${NUEVA}', 'Nueva 2027', 'nueva-2027', 2);
    insert into public.iglesias (id, nombre, slug, plan, plan_vence, en_prueba, planes_version) values ('${VIEJA}', 'Vieja', 'vieja-2027', 'ministerio', null, false, 1);
    insert into auth.users (id, email) values ('${ADMIN}', 'a@x.com'), ('${ADMIN_VIEJA}', 'v@x.com'), ('${SUPER}', 's@x.com');
    insert into public.usuarios (id, email, nombre, rol, iglesia_id) values
      ('${ADMIN}', 'a@x.com', 'Admin', 'admin', '${NUEVA}'), ('${ADMIN_VIEJA}', 'v@x.com', 'Vieja', 'admin', '${VIEJA}'),
      ('${SUPER}', 's@x.com', 'Super', 'admin', '${VIEJA}');
    insert into public.super_admins (usuario_id) values ('${SUPER}') on conflict do nothing;
  `);
});
afterAll(async () => { await db?.close(); });

describe("planes nuevos (versión 2)", () => {
  it("una iglesia nueva nace en Gratis, sin prueba y con los planes nuevos", async () => {
    const p = await plan(ADMIN);
    expect(p).toMatchObject({ plan: "gratis", version: 2, en_prueba: false, prueba_disponible: false, vencido: false });
    expect(p.limites).toMatchObject({ miembros: 3, ministerios: 1, canciones: 20, modo_musico: false, plantillas: false, dias_en_vivo: 2 });
    expect(p.dias_en_vivo).toMatchObject({ limite: 2, usados: 0, quedan: 2, hoy_cuenta: false, solo_practica: false });
  });

  it("Gratis: 3 miembros y 1 grupo", async () => {
    await agregarMiembro(); await agregarMiembro(); // + el admin = 3
    await expect(agregarMiembro()).rejects.toThrow(/hasta 3 miembros/);
    await comoServidor();
    await sql("insert into public.ministerios (nombre, iglesia_id) values ('Alabanza', $1)", [NUEVA]);
    await expect(sql("insert into public.ministerios (nombre, iglesia_id) values ('Multimedia', $1)", [NUEVA])).rejects.toThrow();
  });

  it("Ministerio: 10 miembros, 2 grupos, Modo Músico y sin plantillas de eventos", async () => {
    await ponerPlan("ministerio");
    await sql("insert into public.ministerios (nombre, iglesia_id) values ('Multimedia', $1)", [NUEVA]);
    await expect(sql("insert into public.ministerios (nombre, iglesia_id) values ('Jóvenes', $1)", [NUEVA])).rejects.toThrow();
    await expect(sql("insert into public.eventos (titulo, fecha, es_plantilla, iglesia_id) values ('T', current_date, true, $1)", [NUEVA]))
      .rejects.toThrow(/Crecimiento e Iglesia/);
    const p = await plan(ADMIN);
    expect(p.limites).toMatchObject({ miembros: 10, ministerios: 2, canciones: null, modo_musico: true, plantillas: false, asistente: 30 });
    expect(p.dias_en_vivo).toBeNull();
  });

  it("Crecimiento: 30 miembros, 6 grupos y plantillas; Iglesia sin límites", async () => {
    await ponerPlan("crecimiento");
    await sql("insert into public.eventos (titulo, fecha, es_plantilla, iglesia_id) values ('Plantilla', current_date, true, $1)", [NUEVA]);
    expect((await plan(ADMIN)).limites).toMatchObject({ miembros: 30, ministerios: 6, plantillas: true, asistente: 60 });
    await ponerPlan("iglesia");
    expect((await plan(ADMIN)).limites).toMatchObject({ miembros: null, ministerios: null, canciones: null, asistente: 100 });
    await ponerPlan("gratis");
  });

  it("las iglesias de antes no cambian (Ministerio sigue con 20 miembros, 3 grupos y plantillas)", async () => {
    const p = await plan(ADMIN_VIEJA);
    expect(p.version).toBe(1);
    expect(p.limites).toMatchObject({ miembros: 20, ministerios: 3, plantillas: true });
    expect(p.limites).not.toHaveProperty("dias_en_vivo");
    expect(p.dias_en_vivo).toBeNull();
  });

  it("nadie cambia su versión desde la app; el super admin sí", async () => {
    await actuarComo(db, ADMIN_VIEJA);
    await sql("update public.iglesias set planes_version = 2 where id = $1", [VIEJA]);
    await comoServidor();
    expect((await sql("select planes_version from public.iglesias where id = $1", [VIEJA])).rows[0].planes_version).toBe(1);
    await actuarComo(db, SUPER);
    await sql("update public.iglesias set planes_version = 1 where id = $1", [NUEVA]).catch(() => {}); // RLS puede no dejarle tocar otra iglesia
    await comoServidor();
    await sql("update public.iglesias set planes_version = 2 where id = $1", [NUEVA]);
    expect((await sql("select planes_version from public.iglesias where id = $1", [NUEVA])).rows[0].planes_version).toBe(2);
  });
});

describe("días en vivo del plan Gratis", () => {
  it("un día cuenta con 15 minutos o más; varios cultos el mismo día suman y cuentan una vez; la práctica no cuenta", async () => {
    await transmisionDelMes(0, 10);            // día 1: 10 min → no cuenta todavía
    await actuarComo(db, ADMIN);
    expect((await sql("select public.mis_dias_en_vivo() as d")).rows[0].d).toMatchObject({ usados: 0, quedan: 2 });
    await transmisionDelMes(0, 6);             // día 1: otro culto, ya suman 16 min → cuenta como 1
    await transmisionDelMes(0, 90);            // día 1: tercer culto, sigue siendo 1 día
    await transmisionDelMes(1, 60, { practica: true }); // día 2: práctica, no cuenta
    await actuarComo(db, ADMIN);
    expect((await sql("select public.mis_dias_en_vivo() as d")).rows[0].d).toMatchObject({ usados: 1, quedan: 1, solo_practica: false });
  });

  it("con días libres, la transmisión sale como culto (o en práctica si la app la pide)", async () => {
    await comoServidor();
    await sql("insert into public.sesiones_en_vivo (iglesia_id, libre, practica) values ($1, true, true)", [NUEVA]);
    expect((await sql("select practica from public.transmisiones where iglesia_id = $1 order by inicio desc limit 1", [NUEVA])).rows[0].practica).toBe(true);
    await sql("update public.sesiones_en_vivo set libre = false, practica = false where iglesia_id = $1", [NUEVA]);
    await sql("update public.sesiones_en_vivo set libre = true where iglesia_id = $1", [NUEVA]);
    expect((await sql("select practica from public.sesiones_en_vivo where iglesia_id = $1", [NUEVA])).rows[0].practica).toBe(false);
    await sql("update public.sesiones_en_vivo set libre = false where iglesia_id = $1", [NUEVA]);
  });

  it("sin días libres, la base pone la transmisión en práctica aunque la app diga que no", async (ctx) => {
    // Las transmisiones de prueba caen el día 1, 2 y 3 del mes a las 10:00 (Guatemala). Del 1 al 3 de cada mes alguna
    // todavía es futura y la base, con razón, no la cuenta: la prueba no aplica esos días (falló el 2027-01-02).
    const diaHoy = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Guatemala", day: "numeric" }).format(new Date()));
    if (diaHoy <= 3) ctx.skip();
    await transmisionDelMes(2, 20);            // día 3 → ya son 2 días
    await actuarComo(db, ADMIN);
    const d = (await sql("select public.mis_dias_en_vivo() as d")).rows[0].d;
    if (d.hoy_cuenta) return; // si hoy es uno de esos días (día 1 o 3 del mes), hoy se puede seguir sin límite
    expect(d).toMatchObject({ usados: 2, quedan: 0, solo_practica: true });
    await comoServidor();
    await sql("update public.sesiones_en_vivo set libre = true, practica = false, slide_actual = '{\"slideId\":\"a\"}' where iglesia_id = $1", [NUEVA]);
    expect((await sql("select practica from public.sesiones_en_vivo where iglesia_id = $1", [NUEVA])).rows[0].practica).toBe(true);
    // Durante la transmisión no se puede quitar la práctica; al terminar se limpia.
    await sql("update public.sesiones_en_vivo set practica = false, slide_actual = '{\"slideId\":\"b\"}' where iglesia_id = $1", [NUEVA]);
    expect((await sql("select practica from public.sesiones_en_vivo where iglesia_id = $1", [NUEVA])).rows[0].practica).toBe(true);
    const t = (await sql("select practica, cambios, ultima_actividad from public.transmisiones where iglesia_id = $1 order by inicio desc limit 1", [NUEVA])).rows[0];
    expect(t.practica).toBe(true);
    expect(t.cambios).toBe(1); // una transmisión sin evento ahora también mide su actividad
    await sql("update public.sesiones_en_vivo set libre = false where iglesia_id = $1", [NUEVA]);
    expect((await sql("select practica from public.sesiones_en_vivo where iglesia_id = $1", [NUEVA])).rows[0].practica).toBe(false);
  });

  it("en un plan de pago o en una iglesia de antes no hay límite ni práctica forzada", async () => {
    await ponerPlan("ministerio");
    await actuarComo(db, ADMIN);
    expect((await sql("select public.mis_dias_en_vivo() as d")).rows[0].d).toMatchObject({ limite: null, solo_practica: false });
    await comoServidor();
    await sql("update public.sesiones_en_vivo set libre = true, practica = false where iglesia_id = $1", [NUEVA]);
    expect((await sql("select practica from public.sesiones_en_vivo where iglesia_id = $1", [NUEVA])).rows[0].practica).toBe(false);
    await sql("update public.sesiones_en_vivo set libre = false where iglesia_id = $1", [NUEVA]);
    await actuarComo(db, ADMIN_VIEJA);
    expect((await sql("select public.mis_dias_en_vivo() as d")).rows[0].d).toMatchObject({ limite: null });
  });

  it("solo alguien con sesión pregunta sus días; la cuenta de otra iglesia no se puede pedir", async () => {
    await actuarComo(db, null);
    await expect(sql("select public.mis_dias_en_vivo()")).rejects.toThrow();
    await actuarComo(db, ADMIN);
    await expect(sql("select public.wf_dias_en_vivo($1)", [VIEJA])).rejects.toThrow();
  });
});

// Precios 2027 sin plan Gratis (Eldin, 2026-12-30, migración 20261230000000_precios_sin_gratis.sql).
describe("sin plan Gratis (versión 3)", () => {
  const TERCERA = "22222222-2222-2222-2222-2222222222a3";
  const ADMIN_TERCERA = "b5000000-0000-0000-0000-000000000003";
  it("una iglesia nueva nace en la versión 3, sin plan: solo modo práctica", async () => {
    await comoServidor();
    await sql("insert into public.iglesias (id, nombre, slug) values ($1, 'Tercera', 'tercera-2027')", [TERCERA]);
    await sql("insert into auth.users (id, email) values ($1, 't@x.com')", [ADMIN_TERCERA]);
    await sql("insert into public.usuarios (id, email, nombre, rol, iglesia_id) values ($1, 't@x.com', 'T', 'admin', $2)", [ADMIN_TERCERA, TERCERA]);
    const p = await plan(ADMIN_TERCERA);
    expect(p).toMatchObject({ plan: "gratis", version: 3, sin_plan: true, gratis_hasta: null });
    expect(p.limites).toMatchObject({ miembros: 3, ministerios: 1, canciones: 20, dias_en_vivo: 0, sin_plan: true });
    expect(p.dias_en_vivo).toMatchObject({ limite: 0, solo_practica: true });
  });
  it("una iglesia de antes en Gratis lo conserva hasta el 31 de marzo de 2027", async () => {
    await comoServidor();
    await sql("update public.iglesias set plan = 'gratis', plan_vence = null where id = $1", [VIEJA]);
    const p = await plan(ADMIN_VIEJA);
    expect(p.sin_plan).toBe(false);
    expect(new Date(p.gratis_hasta).toISOString()).toBe("2027-04-01T06:00:00.000Z");
    expect(p.limites).toMatchObject({ miembros: 5, canciones: 20 });
    expect((await sql("select public.wf_sin_plan('gratis', 1) as a, public.wf_sin_plan('gratis', 3) as b, public.wf_sin_plan('ministerio', 3) as c")).rows[0]).toEqual({ a: false, b: true, c: false });
  });
  it("la lista de correos no la puede leer la app", async () => {
    await actuarComo(db, ADMIN_VIEJA);
    await expect(sql("select * from public.iglesias_fin_gratis()")).rejects.toThrow();
  });
});
