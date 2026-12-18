import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { levantarBaseDePrueba, actuarComo } from "./pgliteHarness.js";

// Migración 20261218000400_finanzas_tesorero_grupo_diezmo.sql: el líder del grupo elige un tesorero para la caja
// de su grupo (los dos la manejan); el diezmo de una venta sale de la caja de la venta y entra a la Caja general.
describe("finanzas: tesorero del grupo y diezmo de ventas (RLS real)", () => {
  let db;
  const A = "11111111-1111-1111-1111-111111111111";
  const PASTOR = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const LIDER = "acacacac-acac-acac-acac-acacacacacac";
  const TESORERO = "abababab-abab-abab-abab-abababababab";
  const OTRO = "adadadad-adad-adad-adad-adadadadadad";
  const ADOS = "cccccccc-cccc-cccc-cccc-cccccccccccc";
  const FIRMA = "data:image/png;base64,AAAA";
  let general, caja, venta;

  beforeAll(async () => {
    db = await levantarBaseDePrueba();
    await db.exec(`
      insert into public.iglesias (id, nombre, slug) values ('${A}', 'Iglesia A', 'iglesia-a');
      insert into auth.users (id, email) values ('${PASTOR}', 'p@x.com'), ('${LIDER}', 'l@x.com'), ('${TESORERO}', 't@x.com'), ('${OTRO}', 'o@x.com');
      insert into public.usuarios (id, email, nombre, rol, iglesia_id, created_at) values
        ('${PASTOR}', 'p@x.com', 'Pastor', 'admin', '${A}', now() - interval '30 days'),
        ('${LIDER}', 'l@x.com', 'Edith', 'miembro', '${A}', now() - interval '5 days'),
        ('${TESORERO}', 't@x.com', 'Tesorera', 'miembro', '${A}', now() - interval '4 days'),
        ('${OTRO}', 'o@x.com', 'Otro', 'miembro', '${A}', now() - interval '3 days');
      insert into public.ministerios (id, nombre, iglesia_id, lider_id) values ('${ADOS}', 'Adolescentes', '${A}', '${LIDER}');
      insert into public.finanzas_config (iglesia_id, activo) values ('${A}', true);
    `);
    await actuarComo(db, PASTOR);
    await db.query(`select public.finanzas_preparar()`);
    general = (await db.query(`select id from public.finanzas_cajas where tipo = 'general'`)).rows[0].id;
    caja = (await db.query(`insert into public.finanzas_cajas (nombre, tipo, ministerio_id) values ('Adolescentes', 'grupo', $1) returning id`, [ADOS])).rows[0].id;
  });

  afterAll(async () => { await db.close(); });

  it("el líder elige al tesorero; el tesorero maneja la caja y no puede cambiarse a sí mismo", async () => {
    await actuarComo(db, TESORERO);
    expect((await db.query(`select * from public.finanzas_estado()`)).rows[0]).toMatchObject({ parcial: false });
    await expect(db.query(`select public.finanzas_caja_tesorero($1, $2)`, [caja, TESORERO])).rejects.toThrow();
    await actuarComo(db, LIDER);
    await db.query(`select public.finanzas_caja_tesorero($1, $2)`, [caja, TESORERO]);
    await actuarComo(db, TESORERO);
    expect((await db.query(`select * from public.finanzas_estado()`)).rows[0]).toMatchObject({ veo: false, parcial: true });
    expect((await db.query(`select id from public.finanzas_cajas`)).rows.map((r) => r.id)).toEqual([caja]);
    await db.query(`insert into public.finanzas_movimientos (caja_id, tipo, monto, categoria) values ($1, 'ingreso', 300, 'Otro')`, [caja]);
    await expect(db.query(`insert into public.finanzas_movimientos (caja_id, tipo, monto, categoria) values ($1, 'gasto', 5, 'x')`, [general])).rejects.toThrow();
    await expect(db.query(`select public.finanzas_caja_tesorero($1, $2)`, [caja, OTRO])).rejects.toThrow();
    venta = (await db.query(`insert into public.finanzas_ventas (caja_id, nombre) values ($1, 'Tostadas') returning id`, [caja])).rows[0].id;
    await actuarComo(db, OTRO);
    expect((await db.query(`select id from public.finanzas_cajas`)).rows).toHaveLength(0);
    expect((await db.query(`select * from public.finanzas_estado()`)).rows[0]).toMatchObject({ parcial: false });
  });

  it("la iglesia elige de qué da el diezmo; solo quien ve todo lo cambia", async () => {
    await actuarComo(db, LIDER);
    expect((await db.query(`select * from public.finanzas_diezmo()`)).rows[0]).toMatchObject({ modo: "no" });
    await expect(db.query(`select public.finanzas_poner_diezmo('ganancia', 10)`)).rejects.toThrow();
    await actuarComo(db, PASTOR);
    await db.query(`select public.finanzas_poner_diezmo('ganancia', 10)`);
    await actuarComo(db, TESORERO);
    const d = (await db.query(`select * from public.finanzas_diezmo()`)).rows[0];
    expect(d.modo).toBe("ganancia");
    expect(Number(d.pct)).toBe(10);
  });

  it("pasar el diezmo: gasto en la caja del grupo, ingreso en la Caja general, y anularlo quita los dos", async () => {
    await actuarComo(db, TESORERO);
    await expect(db.query(`select * from public.finanzas_pagar_diezmo($1, 25, 'Salomón', $2, '')`, [venta, FIRMA])).rejects.toThrow(/firma de quien recibe/);
    const e = (await db.query(`select * from public.finanzas_pagar_diezmo($1, 25, 'Salomón', $2, $2)`, [venta, FIRMA])).rows[0];
    expect(e).toMatchObject({ tipo: "diezmo", de_nombre: "Tesorera", para_nombre: "Salomón", caja_id: caja, origen_caja_id: general });
    await actuarComo(db, OTRO);
    await expect(db.query(`select * from public.finanzas_pagar_diezmo($1, 25, 'X', $2, $2)`, [venta, FIRMA])).rejects.toThrow();
    await actuarComo(db, PASTOR);
    const movs = (await db.query(`select caja_id, tipo, monto, categoria from public.finanzas_movimientos where categoria = 'Diezmo de ventas' order by numero`)).rows;
    expect(movs.map((m) => [m.caja_id, m.tipo, Number(m.monto)])).toEqual([[caja, "gasto", 25], [general, "ingreso", 25]]);
    await actuarComo(db, LIDER);
    await db.query(`select public.finanzas_anular_entrega($1, 'Se anotó mal')`, [e.id]);
    await actuarComo(db, PASTOR);
    expect((await db.query(`select count(*)::int n from public.finanzas_movimientos where categoria = 'Diezmo de ventas' and anulado_en is null`)).rows[0].n).toBe(0);
  });
});
