import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { levantarBaseDePrueba, actuarComo } from "./pgliteHarness.js";

// Migración 20261218000000_finanzas_inversion_venta.sql: pedir para invertir, gastos de la venta,
// devolver lo que sobró (a la caja o al hermano) y devolverle al hermano lo que puso.
describe("finanzas: inversión de una venta (RLS real)", () => {
  let db;
  const A = "11111111-1111-1111-1111-111111111111";
  const PASTOR = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const ENCARGADA = "abababab-abab-abab-abab-abababababab";
  const OTRO = "adadadad-adad-adad-adad-adadadadadad";
  const F = "data:image/png;base64,AAAA";
  let general, venta;
  const saldo = async (caja) => Number((await db.query(`select coalesce(sum(case when tipo = 'ingreso' then monto else -monto end), 0) s from public.finanzas_movimientos where caja_id = $1 and anulado_en is null`, [caja])).rows[0].s);

  beforeAll(async () => {
    db = await levantarBaseDePrueba();
    await db.exec(`
      insert into public.iglesias (id, nombre, slug) values ('${A}', 'Iglesia A', 'iglesia-a');
      insert into auth.users (id, email) values ('${PASTOR}', 'p@x.com'), ('${ENCARGADA}', 'e@x.com'), ('${OTRO}', 'o@x.com');
      insert into public.usuarios (id, email, nombre, rol, iglesia_id, created_at) values
        ('${PASTOR}', 'p@x.com', 'Pastor', 'admin', '${A}', now() - interval '30 days'),
        ('${ENCARGADA}', 'e@x.com', 'Encargada', 'miembro', '${A}', now() - interval '4 days'),
        ('${OTRO}', 'o@x.com', 'Otro', 'miembro', '${A}', now() - interval '3 days');
      insert into public.finanzas_config (iglesia_id, activo) values ('${A}', true);
    `);
    await actuarComo(db, PASTOR);
    await db.query(`select public.finanzas_preparar()`);
    general = (await db.query(`select id from public.finanzas_cajas where tipo = 'general'`)).rows[0].id;
    await db.query(`insert into public.finanzas_movimientos (caja_id, tipo, monto, categoria) values ($1, 'ingreso', 1000, 'Diezmo')`, [general]);
    venta = (await db.query(`insert into public.finanzas_ventas (caja_id, nombre, encargado_id, modo, productos) values ($1, 'Almuerzos', $2, 'pedidos', '[{"id":"a","nombre":"Almuerzo","precio":30}]') returning id`, [general, ENCARGADA])).rows[0].id;
  });

  afterAll(async () => { await db.close(); });

  it("pedir Q500 de la caja, gastar Q410 y devolver Q90: la caja queda con Q410 menos", async () => {
    await actuarComo(db, ENCARGADA);
    expect((await db.query(`select nombre from public.finanzas_cajas_nombres()`)).rows.map((r) => r.nombre)).toEqual(["Caja general"]);
    expect((await db.query(`select puedo_sacar from public.finanzas_cajas_nombres()`)).rows[0].puedo_sacar).toBe(false);
    // La encargada no le baja a la Caja general (Eldin, 2026-12-18): lo anota quien la maneja.
    await expect(db.query(`select * from public.finanzas_inversion_recibir($1, 500, $2, 'Tesorero', $3, $3)`, [venta, general, F])).rejects.toThrow(/Solo el tesorero/);
    await actuarComo(db, PASTOR);
    await expect(db.query(`select * from public.finanzas_inversion_recibir($1, 500, $2, 'Tesorero', $3, '')`, [venta, general, F])).rejects.toThrow(/firma de quien recibe/);
    const e = (await db.query(`select * from public.finanzas_inversion_recibir($1, 500, $2, 'Tesorero', $3, $3)`, [venta, general, F])).rows[0];
    await actuarComo(db, ENCARGADA);
    expect(e).toMatchObject({ tipo: "inversion", de_nombre: "Tesorero", para_nombre: "Encargada", origen_caja_id: general });
    await expect(db.query(`insert into public.finanzas_venta_gastos (venta_id, descripcion, monto) values ($1, 'Directo', 1)`, [venta])).rejects.toThrow();
    await db.query(`select * from public.finanzas_anotar_gasto_venta($1, 'Pollo', 300)`, [venta]);
    await db.query(`select * from public.finanzas_anotar_gasto_venta($1, 'Arroz', 110)`, [venta]);
    await expect(db.query(`select * from public.finanzas_inversion_devolver($1, 100, $2, 'Tesorero', $3, $3)`, [venta, general, F])).rejects.toThrow(/sobra/);
    await db.query(`select * from public.finanzas_inversion_devolver($1, 90, $2, 'Tesorero', $3, $3)`, [venta, general, F]);
    await actuarComo(db, PASTOR);
    expect(await saldo(general)).toBe(590);
    await actuarComo(db, OTRO);
    expect((await db.query(`select id from public.finanzas_venta_gastos`)).rows).toHaveLength(0);
    await expect(db.query(`select * from public.finanzas_inversion_recibir($1, 5, $2, 'X', $3, $3)`, [venta, general, F])).rejects.toThrow(/permiso/);
  });

  it("un hermano pone Q200 de su bolsa: se le devuelve lo que sobró y luego lo gastado desde la caja", async () => {
    await actuarComo(db, ENCARGADA);
    await db.query(`select * from public.finanzas_inversion_recibir($1, 200, null, 'Juan', $2, $2)`, [venta, F]);
    await db.query(`select * from public.finanzas_anotar_gasto_venta($1, 'Tortillas', 150)`, [venta]);
    await expect(db.query(`select * from public.finanzas_inversion_devolver($1, 50, null, 'Pedro', $2, $2)`, [venta, F])).rejects.toThrow(/solo se le puede/);
    await db.query(`select * from public.finanzas_inversion_devolver($1, 50, null, 'juan', $2, $2)`, [venta, F]);
    await expect(db.query(`select * from public.finanzas_inversion_reembolsar($1, 160, 'Juan', $2, $2)`, [venta, F])).rejects.toThrow(/solo se le debe/);
    const r = (await db.query(`select * from public.finanzas_inversion_reembolsar($1, 150, 'Juan', $2, $2)`, [venta, F])).rows[0];
    expect(r).toMatchObject({ tipo: "reembolso", para_nombre: "Juan" });
    await actuarComo(db, PASTOR);
    expect(await saldo(general)).toBe(440);
  });

  it("un gasto lo anula quien lo anotó o quien ve todo, no otro", async () => {
    await actuarComo(db, ENCARGADA);
    const g = (await db.query(`select * from public.finanzas_anotar_gasto_venta($1, 'Error', 5, null, true)`, [venta])).rows[0].id;
    await db.query(`update public.finanzas_venta_gastos set monto = 1 where id = $1`, [g]).catch(() => {});
    expect(Number((await db.query(`select monto from public.finanzas_venta_gastos where id = $1`, [g])).rows[0].monto)).toBe(5);
    await db.query(`select public.finanzas_anular_gasto_venta($1, 'Me equivoqué')`, [g]);
    await actuarComo(db, PASTOR);
    expect(await saldo(general)).toBe(440);
    await actuarComo(db, ENCARGADA);
    await actuarComo(db, OTRO);
    await expect(db.query(`select public.finanzas_anular_gasto_venta($1, 'x')`, [g])).rejects.toThrow(/permiso/);
  });

  it("un gasto sin inversión sale directo de la caja de la venta", async () => {
    await actuarComo(db, ENCARGADA);
    await expect(db.query(`select * from public.finanzas_anotar_gasto_venta($1, 'Gas', 25)`, [venta])).rejects.toThrow(/De lo que entró/);
    const g = (await db.query(`select * from public.finanzas_anotar_gasto_venta($1, 'Gas', 25, null, true)`, [venta])).rows[0];
    expect(g).toMatchObject({ de_la_venta: true });
    expect(g.movimiento_id).toBeTruthy();
    await actuarComo(db, PASTOR);
    expect(await saldo(general)).toBe(415);
  });
});
