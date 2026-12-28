import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { levantarBaseDePrueba, actuarComo } from "./pgliteHarness.js";

// Prueba la migración 20261115000000_planes_suscripcion.sql: Gratis (5 miembros, 20 canciones desde 2026-11-13,
// 1 ministerio, sin plantillas, asistente 5/día), Ministerio (20 miembros, 3 ministerios, 30/día),
// Iglesia (ilimitado, 100/día), prueba de 14 días para iglesias nuevas, y plan vencido = Gratis.
// Desde el 2026-12-28 esto es la versión 1 de los planes: la tienen las iglesias creadas antes (planes_version = 1),
// por eso IG se crea aquí como una de esas. La versión 2 (iglesias nuevas) se prueba en planes2027.test.js.
const IG = "11111111-1111-1111-1111-1111111111e1";
const IG_VIEJA = "11111111-1111-1111-1111-1111111111e2";
const ADMIN = "a5000000-0000-0000-0000-000000000001";
const ELDIN = "a5000000-0000-0000-0000-0000000000ff";

let db;
const sql = (q, p) => db.query(q, p);
const comoServidor = async () => { await db.query("reset role"); await db.query("select set_config('test.uid', '', false)"); };
let n = 0;
const agregarMiembro = async (estado = "activo") => {
  await comoServidor();
  const id = `a5100000-0000-0000-0000-${String(++n).padStart(12, "0")}`;
  await sql("insert into auth.users (id, email) values ($1, $2)", [id, `m${n}@x.com`]);
  await sql("insert into public.usuarios (id, email, nombre, rol, estado, iglesia_id) values ($1, $2, 'M', 'miembro', $3, $4)", [id, `m${n}@x.com`, estado, IG]);
  return id;
};
const ponerPlan = async (plan, vence = null) => {
  await comoServidor();
  await sql("update public.iglesias set plan = $1, plan_vence = $2, en_prueba = false where id = $3", [plan, vence, IG]);
};

beforeAll(async () => {
  db = await levantarBaseDePrueba({ planesDeHoy: true });
  // IG_VIEJA simula una iglesia que ya existía antes de los planes (fundadora, sin vencimiento).
  await db.exec(`
    insert into public.iglesias (id, nombre, slug, plan, plan_vence, en_prueba, prueba_usada, planes_version)
      values ('${IG}', 'Nueva', 'planes-nueva', 'iglesia', now() + interval '14 days', true, false, 1);
    insert into public.iglesias (id, nombre, slug, plan, plan_vence, en_prueba, planes_version) values ('${IG_VIEJA}', 'Vieja', 'planes-vieja', 'iglesia', null, false, 1);
    insert into auth.users (id, email) values ('${ADMIN}', 'admin@x.com'), ('${ELDIN}', 'eldin@x.com');
    insert into public.usuarios (id, email, nombre, rol, iglesia_id) values
      ('${ADMIN}', 'admin@x.com', 'Admin', 'admin', '${IG}'), ('${ELDIN}', 'eldin@x.com', 'Eldin', 'admin', '${IG_VIEJA}');
    insert into public.super_admins (usuario_id) values ('${ELDIN}') on conflict do nothing;
  `);
});
afterAll(async () => { await db?.close(); });

describe("planes de suscripción", () => {
  it("una iglesia nueva arranca con 14 días de prueba del plan Iglesia", async () => {
    await actuarComo(db, ADMIN);
    const p = (await sql("select public.mi_plan() as p")).rows[0].p;
    expect(p.plan).toBe("iglesia");
    expect(p.en_prueba).toBe(true);
    const dias = (new Date(p.vence).getTime() - Date.now()) / 86400000;
    expect(dias).toBeGreaterThan(13);
    expect(dias).toBeLessThanOrEqual(14);
    expect(p.limites.miembros).toBeNull();
  });

  it("Gratis: hasta 5 miembros activos; los inactivos no cuentan y no se cuelan al reactivarlos", async () => {
    await ponerPlan("gratis");
    for (let i = 0; i < 4; i++) await agregarMiembro(); // + el admin = 5
    await expect(agregarMiembro()).rejects.toThrow(/hasta 5 miembros/);
    const inactivo = await agregarMiembro("inactivo");
    await comoServidor();
    await expect(sql("update public.usuarios set estado = 'activo' where id = $1", [inactivo])).rejects.toThrow(/hasta 5 miembros/);
    // Editar a alguien que ya estaba activo sigue funcionando.
    await sql("update public.usuarios set nombre = 'Otro' where id = $1", [ADMIN]);
  });

  it("Gratis: 1 ministerio y sin plantillas de eventos", async () => {
    await comoServidor();
    await sql("insert into public.ministerios (nombre, iglesia_id) values ('Alabanza', $1)", [IG]);
    await expect(sql("insert into public.ministerios (nombre, iglesia_id) values ('Jóvenes', $1)", [IG])).rejects.toThrow(/1 ministerio/);
    await expect(sql("insert into public.eventos (titulo, fecha, es_plantilla, iglesia_id) values ('T', current_date, true, $1)", [IG])).rejects.toThrow(/plantillas/);
    await sql("insert into public.eventos (titulo, fecha, iglesia_id) values ('Culto', current_date, $1)", [IG]);
  });

  // Límites de canciones desde 2026-11-13 (migración 20261121000000): gratis 20 · ministerio 75 · crecimiento 200.
  it("Gratis: hasta 20 canciones", async () => {
    await comoServidor();
    const ya = Number((await sql("select count(*) as c from public.canciones where iglesia_id = $1", [IG])).rows[0].c);
    for (let i = ya; i < 20; i++) await sql("insert into public.canciones (titulo, iglesia_id) values ($1, $2)", [`C${i}`, IG]);
    await expect(sql("insert into public.canciones (titulo, iglesia_id) values ('Una más', $1)", [IG])).rejects.toThrow(/20 canciones/);
  });

  it("Ministerio: sube a 20 miembros, más canciones, plantillas y Modo Músico", async () => {
    await ponerPlan("ministerio");
    await agregarMiembro();
    await sql("insert into public.canciones (titulo, iglesia_id) values ('Una más', $1)", [IG]);
    await sql("insert into public.eventos (titulo, fecha, es_plantilla, iglesia_id) values ('Plantilla', current_date, true, $1)", [IG]);
    await actuarComo(db, ADMIN);
    const p = (await sql("select public.mi_plan() as p")).rows[0].p;
    expect(p.limites).toMatchObject({ miembros: 20, modo_musico: true, ministerios: 3, canciones: null });
    expect(p.uso.miembros).toBe(6);
  });

  it("Ministerio: canciones sin tope (2026-11-26); al bajar a Gratis conserva las suyas pero no agrega", async () => {
    await comoServidor();
    const ya = Number((await sql("select count(*) as c from public.canciones where iglesia_id = $1", [IG])).rows[0].c);
    for (let i = ya; i < 80; i++) await sql("insert into public.canciones (titulo, iglesia_id) values ($1, $2)", [`M${i}`, IG]);
    await ponerPlan("gratis");
    await comoServidor();
    expect(Number((await sql("select count(*) as c from public.canciones where iglesia_id = $1", [IG])).rows[0].c)).toBe(80);
    await expect(sql("insert into public.canciones (titulo, iglesia_id) values ('Otra', $1)", [IG])).rejects.toThrow(/20 canciones/);
    await ponerPlan("ministerio");
  });

  it("pantalla de escenario y OBS: solo desde Ministerio (se pregunta sin sesión)", async () => {
    await comoServidor();
    await sql("set role anon");
    expect((await sql("select public.pantallas_extra_permitidas($1) as ok", [IG])).rows[0].ok).toBe(true);
    await ponerPlan("gratis");
    await sql("set role anon");
    expect((await sql("select public.pantallas_extra_permitidas($1) as ok", [IG])).rows[0].ok).toBe(false);
    await ponerPlan("ministerio");
  });

  it("un plan vencido cuenta como Gratis, sin borrar nada", async () => {
    await ponerPlan("ministerio", new Date(Date.now() - 86400000).toISOString());
    await actuarComo(db, ADMIN);
    const p = (await sql("select public.mi_plan() as p")).rows[0].p;
    expect(p.plan).toBe("gratis");
    expect(p.vencido).toBe(true);
    expect(p.limites.modo_musico).toBe(false);
    expect(p.uso.miembros).toBe(6); // nadie se borró; solo no se puede agregar
    await expect(agregarMiembro()).rejects.toThrow(/hasta 5 miembros/);
  });

  it("asistente: el tope es el menor entre el plan y el de la consola", async () => {
    await comoServidor();
    await sql("update public.iglesias set limite_asistente_diario = 100 where id = $1", [IG]);
    await ponerPlan("gratis");
    expect((await sql("select public.reservar_mensaje_asistente($1) as r", [IG])).rows[0].r.limite).toBe(5);
    await ponerPlan("ministerio");
    expect((await sql("select public.reservar_mensaje_asistente($1) as r", [IG])).rows[0].r.limite).toBe(30);
    await ponerPlan("iglesia");
    expect((await sql("select public.reservar_mensaje_asistente($1) as r", [IG])).rows[0].r.limite).toBe(100);
    await sql("update public.iglesias set limite_asistente_diario = 20 where id = $1", [IG]);
    expect((await sql("select public.reservar_mensaje_asistente($1) as r", [IG])).rows[0].r.limite).toBe(20);
  });

  it("solo el super administrador cambia el plan, y eso termina la prueba", async () => {
    await actuarComo(db, ADMIN);
    await expect(sql("select public.cambiar_plan_iglesia($1, 'iglesia', null, null)", [IG])).rejects.toThrow(/super administrador/);
    await expect(sql("select * from public.planes_plataforma()")).rejects.toThrow();
    await actuarComo(db, ELDIN);
    await sql("select public.cambiar_plan_iglesia($1, 'ministerio', now() + interval '31 days', 'Transferencia')", [IG]);
    const r = (await sql("select * from public.planes_plataforma() where iglesia_id = $1", [IG])).rows[0];
    expect(r).toMatchObject({ plan: "ministerio", plan_efectivo: "ministerio", plan_nota: "Transferencia", en_prueba: false });
    const vieja = (await sql("select * from public.planes_plataforma() where iglesia_id = $1", [IG_VIEJA])).rows[0];
    expect(vieja).toMatchObject({ plan: "iglesia", plan_vence: null });
  });

  it("un código entregado antes de los planes da plan fundador; uno nuevo ya no da prueba (2026-12-28)", async () => {
    await comoServidor();
    // El código viejo se simula marcándolo como lo hace la migración.
    await sql("insert into public.codigos_invitacion (codigo, plan_fundadora) values ('viejo0000001', true), ('nuevo0000001', false)");
    await sql("insert into public.iglesias (id, nombre, slug) values ('11111111-1111-1111-1111-1111111111e3', 'Con código viejo', 'cod-viejo'), ('11111111-1111-1111-1111-1111111111e4', 'Con código nuevo', 'cod-nuevo')");
    await sql("update public.codigos_invitacion set usado_at = now(), iglesia_id = '11111111-1111-1111-1111-1111111111e3' where codigo = 'viejo0000001'");
    await sql("update public.codigos_invitacion set usado_at = now(), iglesia_id = '11111111-1111-1111-1111-1111111111e4' where codigo = 'nuevo0000001'");
    const r = (await sql("select slug, plan, plan_vence, en_prueba from public.iglesias where slug in ('cod-viejo', 'cod-nuevo') order by slug")).rows;
    expect(r[0]).toMatchObject({ slug: "cod-nuevo", plan: "gratis", en_prueba: false, plan_vence: null });
    expect(r[1]).toMatchObject({ slug: "cod-viejo", plan: "iglesia", plan_vence: null, en_prueba: false });
  });

  it("Crecimiento: 50 miembros, 6 ministerios, 60 mensajes al día", async () => {
    await actuarComo(db, ELDIN);
    await sql("select public.cambiar_plan_iglesia($1, 'crecimiento', null, null)", [IG]);
    await actuarComo(db, ADMIN);
    const p = (await sql("select public.mi_plan() as p")).rows[0].p;
    expect(p.plan).toBe("crecimiento");
    expect(p.limites).toMatchObject({ miembros: 50, ministerios: 6, modo_musico: true, plantillas: true, canciones: null });
  });

  it("Iglesia: canciones ilimitadas", async () => {
    await actuarComo(db, ELDIN);
    await sql("select public.cambiar_plan_iglesia($1, 'iglesia', null, null)", [IG]);
    await actuarComo(db, ADMIN);
    expect((await sql("select public.mi_plan() as p")).rows[0].p.limites.canciones).toBeNull();
  });

  it("la prueba con tarjeta se ofrece una sola vez y no a iglesias con plan Iglesia sin vencimiento", async () => {
    await ponerPlan("gratis");
    await actuarComo(db, ADMIN);
    let p = (await sql("select public.mi_plan() as p")).rows[0].p;
    expect(p.prueba_disponible).toBe(true);
    expect(p.creada).toBeTruthy();
    await comoServidor();
    await sql("update public.iglesias set prueba_usada = true where id = $1", [IG]);
    await actuarComo(db, ADMIN);
    expect((await sql("select public.mi_plan() as p")).rows[0].p.prueba_disponible).toBe(false);
    await actuarComo(db, ELDIN);
    expect((await sql("select public.mi_plan() as p")).rows[0].p.prueba_disponible).toBe(false);
  });
});
