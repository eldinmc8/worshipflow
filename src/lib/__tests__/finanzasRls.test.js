import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { levantarBaseDePrueba, actuarComo } from "./pgliteHarness.js";

// Migración 20261216000000_finanzas.sql: solo el fundador y quienes él designe ven las finanzas (ni los
// demás admins), solo en iglesias con Finanzas prendido; los movimientos no se editan ni se borran (se anulan)
// y el conteo de la ofrenda pide dos firmas de dos personas distintas.
describe("finanzas (RLS real)", () => {
  let db;
  const A = "11111111-1111-1111-1111-111111111111";
  const B = "22222222-2222-2222-2222-222222222222";
  const PASTOR = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"; // admin más antiguo de A
  const ADMIN2 = "acacacac-acac-acac-acac-acacacacacac"; // otro admin de A (multimedia)
  const TESORERO = "abababab-abab-abab-abab-abababababab"; // miembro de A
  const ADMIN_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
  let general, ayuda;

  const comoBase = () => db.query("reset role");

  beforeAll(async () => {
    db = await levantarBaseDePrueba();
    await db.exec(`
      insert into public.iglesias (id, nombre, slug) values ('${A}', 'Iglesia A', 'iglesia-a'), ('${B}', 'Iglesia B', 'iglesia-b');
      insert into auth.users (id, email) values ('${PASTOR}', 'p@x.com'), ('${ADMIN2}', 'a2@x.com'), ('${TESORERO}', 't@x.com'), ('${ADMIN_B}', 'b@x.com');
      insert into public.usuarios (id, email, nombre, rol, iglesia_id, created_at) values
        ('${PASTOR}', 'p@x.com', 'Pastor', 'admin', '${A}', now() - interval '30 days'),
        ('${ADMIN2}', 'a2@x.com', 'Admin Dos', 'admin', '${A}', now() - interval '5 days'),
        ('${TESORERO}', 't@x.com', 'Tesorero', 'miembro', '${A}', now() - interval '3 days'),
        ('${ADMIN_B}', 'b@x.com', 'Admin B', 'admin', '${B}', now());
    `);
  });

  afterAll(async () => { await db.close(); });

  it("apagado: nadie lo ve, ni el pastor", async () => {
    await actuarComo(db, PASTOR);
    const r = await db.query(`select * from public.finanzas_estado()`);
    expect(r.rows[0]).toMatchObject({ activo: false, veo: false });
    await expect(db.query(`select public.finanzas_preparar()`)).rejects.toThrow(/permiso/);
  });

  it("prendido solo por el super admin: el pastor entra, otro admin no", async () => {
    await actuarComo(db, PASTOR);
    await expect(db.query(`insert into public.finanzas_config (iglesia_id, activo) values ($1, true)`, [A])).rejects.toThrow();
    await comoBase();
    await db.query(`insert into public.finanzas_config (iglesia_id, activo) values ($1, true)`, [A]);
    await actuarComo(db, PASTOR);
    const r = await db.query(`select * from public.finanzas_estado()`);
    expect(r.rows[0]).toMatchObject({ activo: true, veo: true, doy_acceso: true, fundador: PASTOR, moneda: "Q" });
    await db.query(`select public.finanzas_preparar()`);
    await db.query(`select public.finanzas_preparar()`); // dos veces no duplica
    const cajas = await db.query(`select id, tipo from public.finanzas_cajas order by tipo`);
    expect(cajas.rows.map((c) => c.tipo)).toEqual(["ayuda", "general"]);
    ayuda = cajas.rows[0].id; general = cajas.rows[1].id;

    await actuarComo(db, ADMIN2);
    expect((await db.query(`select * from public.finanzas_estado()`)).rows[0].veo).toBe(false);
    expect((await db.query(`select id from public.finanzas_cajas`)).rows).toHaveLength(0);
  });

  it("el pastor designa al tesorero, que entra pero no puede designar a otros", async () => {
    await actuarComo(db, PASTOR);
    await db.query(`insert into public.finanzas_acceso (usuario_id) values ($1)`, [TESORERO]);
    await actuarComo(db, TESORERO);
    expect((await db.query(`select * from public.finanzas_estado()`)).rows[0]).toMatchObject({ veo: true, doy_acceso: false });
    await expect(db.query(`insert into public.finanzas_acceso (usuario_id) values ($1)`, [ADMIN2])).rejects.toThrow();
  });

  it("movimientos: número seguido, no se editan ni se borran, se anulan con motivo", async () => {
    await actuarComo(db, TESORERO);
    const m1 = await db.query(`insert into public.finanzas_movimientos (caja_id, tipo, monto, categoria) values ($1, 'ingreso', 500, 'Diezmo') returning id, numero`, [general]);
    const m2 = await db.query(`insert into public.finanzas_movimientos (caja_id, tipo, monto, categoria) values ($1, 'gasto', 120.5, 'Luz') returning id, numero`, [general]);
    expect([m1.rows[0].numero, m2.rows[0].numero]).toEqual([1, 2]);
    const upd = await db.query(`update public.finanzas_movimientos set monto = 1 where id = $1 returning id`, [m1.rows[0].id]);
    expect(upd.rows).toHaveLength(0);
    const del = await db.query(`delete from public.finanzas_movimientos where id = $1 returning id`, [m1.rows[0].id]);
    expect(del.rows).toHaveLength(0);
    await expect(db.query(`select public.finanzas_anular_movimiento($1, '')`, [m2.rows[0].id])).rejects.toThrow(/por qué/);
    await db.query(`select public.finanzas_anular_movimiento($1, 'Era de otro mes')`, [m2.rows[0].id]);
    const r = await db.query(`select anulado_por, motivo_anulacion from public.finanzas_movimientos where id = $1`, [m2.rows[0].id]);
    expect(r.rows[0]).toMatchObject({ anulado_por: TESORERO, motivo_anulacion: "Era de otro mes" });
    await expect(db.query(`insert into public.finanzas_movimientos (caja_id, tipo, monto) values ($1, 'ingreso', 0)`, [general])).rejects.toThrow();
  });

  it("conteo: pide dos personas distintas y dos firmas; al cerrar entra a ingresos y ya no cambia", async () => {
    await actuarComo(db, TESORERO);
    const lineas = JSON.stringify([{ caja_id: general, categoria: "Diezmo", monto: 860 }, { caja_id: general, categoria: "Ofrenda", monto: 320 }, { caja_id: ayuda, categoria: "Ofrenda de amor", monto: 150 }]);
    const c = await db.query(`insert into public.finanzas_conteos (lineas, contador1, firma1, contador2) values ($1, 'María', 'data:image/png;base64,x', 'maría') returning id`, [lineas]);
    const id = c.rows[0].id;
    await expect(db.query(`select public.finanzas_cerrar_conteo($1)`, [id])).rejects.toThrow(/distintas/);
    await db.query(`update public.finanzas_conteos set contador2 = 'José' where id = $1`, [id]);
    await expect(db.query(`select public.finanzas_cerrar_conteo($1)`, [id])).rejects.toThrow(/firmas/);
    await db.query(`update public.finanzas_conteos set firma2 = 'data:image/png;base64,y' where id = $1`, [id]);
    const t = await db.query(`select public.finanzas_cerrar_conteo($1) as total`, [id]);
    expect(Number(t.rows[0].total)).toBe(1330);
    const movs = await db.query(`select caja_id, monto, conteo_id from public.finanzas_movimientos where conteo_id = $1`, [id]);
    expect(movs.rows).toHaveLength(3);
    const upd = await db.query(`update public.finanzas_conteos set contador1 = 'Otro' where id = $1 returning id`, [id]);
    expect(upd.rows).toHaveLength(0);
    await expect(db.query(`select public.finanzas_cerrar_conteo($1)`, [id])).rejects.toThrow(/cerrado/);
    const otro = await db.query(`insert into public.finanzas_conteos (contador1) values ('Ana') returning id`);
    await expect(db.query(`update public.finanzas_conteos set estado = 'cerrado' where id = $1`, [otro.rows[0].id])).rejects.toThrow();
  });

  it("otra iglesia no ve nada", async () => {
    await comoBase();
    await db.query(`insert into public.finanzas_config (iglesia_id, activo) values ($1, true)`, [B]);
    await actuarComo(db, ADMIN_B);
    expect((await db.query(`select id from public.finanzas_movimientos`)).rows).toHaveLength(0);
    expect((await db.query(`select id from public.finanzas_cajas`)).rows).toHaveLength(0);
    await expect(db.query(`insert into public.finanzas_movimientos (caja_id, tipo, monto) values ($1, 'ingreso', 10)`, [general])).rejects.toThrow();
  });
});
