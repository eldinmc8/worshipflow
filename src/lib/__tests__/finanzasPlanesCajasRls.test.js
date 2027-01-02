import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { levantarBaseDePrueba, actuarComo } from "./pgliteHarness.js";

// Migración 20270102000000_finanzas_planes_y_cajas.sql (Eldin, 2027-01-02):
// 1) Finanzas solo en Crecimiento e Iglesia: la base revisa el plan. La enciende desde la app el dueño de Finanzas
//    (el administrador activo más antiguo si nunca se encendió); otro admin no.
// 2) Una caja no queda en negativo: un gasto anotado desde la app y "darle dinero a una persona" revisan el saldo.
describe("finanzas: planes Crecimiento e Iglesia y cajas sin negativo (RLS real)", () => {
  let db;
  const A = "11111111-1111-1111-1111-111111111111"; // Crecimiento
  const B = "22222222-2222-2222-2222-222222222222"; // Ministerio
  const PASTOR = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"; // admin más antiguo de A
  const ADMIN2 = "acacacac-acac-acac-acac-acacacacacac"; // otro admin de A
  const ADMIN_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

  const uno = async (sql, params = []) => (await db.query(sql, params)).rows[0];
  const comoBase = () => db.query("reset role");
  const general = async () => (await uno(`select id from public.finanzas_cajas where iglesia_id = $1 and tipo = 'general'`, [A])).id;
  const anotar = (caja, tipo, monto) => db.query(
    `insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, fecha, creado_por) values ($1, $2, $3, $4, 'Prueba', current_date, $5)`,
    [A, caja, tipo, monto, PASTOR]);

  beforeAll(async () => {
    db = await levantarBaseDePrueba();
    await db.exec(`
      insert into public.iglesias (id, nombre, slug, plan, plan_vence) values ('${A}', 'Iglesia A', 'iglesia-a', 'crecimiento', null), ('${B}', 'Iglesia B', 'iglesia-b', 'ministerio', null);
      insert into auth.users (id, email) values ('${PASTOR}', 'p@x.com'), ('${ADMIN2}', 'a2@x.com'), ('${ADMIN_B}', 'b@x.com');
      insert into public.usuarios (id, email, nombre, rol, iglesia_id, created_at) values
        ('${PASTOR}', 'p@x.com', 'Pastor', 'admin', '${A}', now() - interval '30 days'),
        ('${ADMIN2}', 'a2@x.com', 'Admin Dos', 'admin', '${A}', now() - interval '5 days'),
        ('${ADMIN_B}', 'b@x.com', 'Admin B', 'admin', '${B}', now());
    `);
  });

  afterAll(async () => { await db.close(); });

  it("en Ministerio no se enciende, y aunque esté encendida no se ve", async () => {
    await actuarComo(db, ADMIN_B);
    expect((await uno(`select public.finanzas_plan_estado() as e`)).e).toMatchObject({ plan_ok: false, encendida: false, puedo_encender: true });
    await expect(db.query(`select public.finanzas_activar()`)).rejects.toThrow(/Crecimiento e Iglesia/);
    await comoBase();
    await db.query(`insert into public.finanzas_config (iglesia_id, activo) values ($1, true)`, [B]);
    await actuarComo(db, ADMIN_B);
    expect(await uno(`select activo, veo from public.finanzas_estado()`)).toMatchObject({ activo: false, veo: false });
  });

  it("en Crecimiento solo la enciende el administrador principal", async () => {
    await actuarComo(db, ADMIN2);
    expect((await uno(`select public.finanzas_plan_estado() as e`)).e).toMatchObject({ plan_ok: true, encendida: false, puedo_encender: false, dueno: "Pastor" });
    await expect(db.query(`select public.finanzas_activar()`)).rejects.toThrow(/Pastor/);
    await actuarComo(db, PASTOR);
    expect((await uno(`select public.finanzas_activar() as e`)).e).toMatchObject({ encendida: true });
    await db.query(`select public.finanzas_preparar()`);
    expect(await uno(`select activo, veo, fundador from public.finanzas_estado()`)).toMatchObject({ activo: true, veo: true, fundador: PASTOR });
    await actuarComo(db, ADMIN2);
    expect((await uno(`select veo from public.finanzas_estado()`)).veo).toBe(false);
  });

  it("un gasto no deja la caja en negativo", async () => {
    await actuarComo(db, PASTOR);
    const caja = await general();
    await anotar(caja, "ingreso", 100);
    await expect(anotar(caja, "gasto", 150)).rejects.toThrow(/solo tiene/);
    await anotar(caja, "gasto", 40);
    await expect(db.query(`select public.finanzas_dar_dinero($1, 61, 'Ayuda', 'Ana', 'f1', 'f2')`, [caja])).rejects.toThrow(/solo tiene/);
    await db.query(`select public.finanzas_dar_dinero($1, 60, 'Ayuda', 'Ana', 'f1', 'f2')`, [caja]);
    await expect(anotar(caja, "gasto", 0.01)).rejects.toThrow(/solo tiene/);
    await comoBase();
    expect(Number((await uno(`select public.wf_saldo_caja($1) as s`, [caja])).s)).toBe(0);
  });

  it("quien no maneja la caja no pregunta cuánto hay", async () => {
    const caja = await general();
    await actuarComo(db, ADMIN_B);
    await expect(db.query(`select public.wf_revisar_saldo($1, 1)`, [caja])).rejects.toThrow(/permiso/);
    await actuarComo(db, ADMIN2);
    await expect(db.query(`select public.wf_revisar_saldo($1, 1)`, [caja])).rejects.toThrow(/permiso/);
  });

  it("si la iglesia baja de plan, Finanzas se esconde sin borrar nada y vuelve al subir", async () => {
    await comoBase();
    await db.query(`update public.iglesias set plan = 'ministerio' where id = $1`, [A]);
    await actuarComo(db, PASTOR);
    expect(await uno(`select activo, veo from public.finanzas_estado()`)).toMatchObject({ activo: false, veo: false });
    await comoBase();
    expect(Number((await uno(`select count(*) as n from public.finanzas_movimientos where iglesia_id = $1`, [A])).n)).toBe(3);
    await db.query(`update public.iglesias set plan = 'iglesia' where id = $1`, [A]);
    await actuarComo(db, PASTOR);
    expect((await uno(`select veo from public.finanzas_estado()`)).veo).toBe(true);
  });
});
