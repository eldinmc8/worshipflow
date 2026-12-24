import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { levantarBaseDePrueba, actuarComo } from "./pgliteHarness.js";

// Migración 20261216000200_finanzas_ventas.sql: el líder de un grupo ve solo la caja de su grupo; ventas con
// hermanos asignados; el hermano firma al entregar (entra como ingreso con recibo) y el encargado entrega al tesorero.
describe("finanzas: ventas de grupos (RLS real)", () => {
  let db;
  const A = "11111111-1111-1111-1111-111111111111";
  const PASTOR = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const LIDER = "acacacac-acac-acac-acac-acacacacacac"; // líder de Alabanza
  const ENCARGADO = "abababab-abab-abab-abab-abababababab"; // encargado de la venta
  const OTRO = "adadadad-adad-adad-adad-adadadadadad";
  const ALABANZA = "cccccccc-cccc-cccc-cccc-cccccccccccc";
  let cajaAlabanza, general, venta, juan, ana;
  const FIRMA = "data:image/png;base64,AAAA";

  beforeAll(async () => {
    db = await levantarBaseDePrueba();
    await db.exec(`
      insert into public.iglesias (id, nombre, slug) values ('${A}', 'Iglesia A', 'iglesia-a');
      insert into auth.users (id, email) values ('${PASTOR}', 'p@x.com'), ('${LIDER}', 'l@x.com'), ('${ENCARGADO}', 'e@x.com'), ('${OTRO}', 'o@x.com');
      insert into public.usuarios (id, email, nombre, rol, iglesia_id, created_at) values
        ('${PASTOR}', 'p@x.com', 'Pastor', 'admin', '${A}', now() - interval '30 days'),
        ('${LIDER}', 'l@x.com', 'Líder', 'musico', '${A}', now() - interval '5 days'),
        ('${ENCARGADO}', 'e@x.com', 'Encargado', 'miembro', '${A}', now() - interval '4 days'),
        ('${OTRO}', 'o@x.com', 'Otro', 'miembro', '${A}', now() - interval '3 days');
      insert into public.ministerios (id, nombre, iglesia_id, lider_id) values ('${ALABANZA}', 'Alabanza', '${A}', '${LIDER}');
      insert into public.finanzas_config (iglesia_id, activo) values ('${A}', true);
    `);
    await actuarComo(db, PASTOR);
    await db.query(`select public.finanzas_preparar()`);
    general = (await db.query(`select id from public.finanzas_cajas where tipo = 'general'`)).rows[0].id;
    cajaAlabanza = (await db.query(`insert into public.finanzas_cajas (nombre, tipo, ministerio_id) values ('Alabanza', 'grupo', $1) returning id`, [ALABANZA])).rows[0].id;
    await db.query(`insert into public.finanzas_movimientos (caja_id, tipo, monto, categoria) values ($1, 'ingreso', 900, 'Diezmo')`, [general]);
  });

  afterAll(async () => { await db.close(); });

  it("el líder ve solo la caja de su grupo; otro miembro no ve nada", async () => {
    await actuarComo(db, LIDER);
    expect((await db.query(`select * from public.finanzas_estado()`)).rows[0]).toMatchObject({ veo: false, parcial: true });
    expect((await db.query(`select id from public.finanzas_cajas`)).rows.map((r) => r.id)).toEqual([cajaAlabanza]);
    expect((await db.query(`select id from public.finanzas_movimientos`)).rows).toHaveLength(0);
    await expect(db.query(`insert into public.finanzas_movimientos (caja_id, tipo, monto, categoria) values ($1, 'gasto', 5, 'x')`, [general])).rejects.toThrow();
    await expect(db.query(`insert into public.finanzas_cajas (nombre, tipo) values ('Mía', 'otra')`)).rejects.toThrow();
    await actuarComo(db, OTRO);
    expect((await db.query(`select * from public.finanzas_estado()`)).rows[0]).toMatchObject({ veo: false, parcial: false });
    expect((await db.query(`select id from public.finanzas_cajas`)).rows).toHaveLength(0);
  });

  it("el líder crea la venta con hermanos; el encargado la ve, pero no la caja general", async () => {
    await actuarComo(db, LIDER);
    await expect(db.query(`insert into public.finanzas_ventas (caja_id, nombre) values ($1, 'Tamales')`, [general])).rejects.toThrow();
    venta = (await db.query(`insert into public.finanzas_ventas (caja_id, nombre, precio, encargado_id) values ($1, 'Tamales', 10, $2) returning id`, [cajaAlabanza, ENCARGADO])).rows[0].id;
    juan = (await db.query(`insert into public.finanzas_venta_hermanos (venta_id, nombre, cantidad) values ($1, 'Juan', 20) returning id`, [venta])).rows[0].id;
    ana = (await db.query(`insert into public.finanzas_venta_hermanos (venta_id, nombre, cantidad) values ($1, 'Ana', 15) returning id`, [venta])).rows[0].id;
    await actuarComo(db, ENCARGADO);
    expect((await db.query(`select * from public.finanzas_estado()`)).rows[0]).toMatchObject({ parcial: true });
    expect((await db.query(`select id from public.finanzas_ventas`)).rows).toHaveLength(1);
    expect((await db.query(`select id from public.finanzas_venta_hermanos`)).rows).toHaveLength(2);
    expect((await db.query(`select id from public.finanzas_cajas`)).rows.map((r) => r.id)).toEqual([cajaAlabanza]);
    expect((await db.query(`select id from public.finanzas_movimientos`)).rows).toHaveLength(0);
    await actuarComo(db, OTRO);
    expect((await db.query(`select id from public.finanzas_ventas`)).rows).toHaveLength(0);
  });

  it("el hermano firma al entregar: entra a la caja del grupo con recibo numerado", async () => {
    await actuarComo(db, ENCARGADO);
    await expect(db.query(`select * from public.finanzas_recibir_de_hermano($1, $2, 100, '')`, [venta, juan])).rejects.toThrow(/firma/);
    await expect(db.query(`select * from public.finanzas_recibir_de_hermano($1, $2, 100, $3)`, [venta, juan, FIRMA])).rejects.toThrow(/firma de quien recibe/);
    const e1 = (await db.query(`select * from public.finanzas_recibir_de_hermano($1, $2, 150, $3, p_firma2 => $3)`, [venta, juan, FIRMA])).rows[0];
    expect(e1.firma2).toBe(FIRMA);
    const e2 = (await db.query(`select * from public.finanzas_recibir_de_hermano($1, $2, 50, $3, p_firma2 => $3)`, [venta, ana, FIRMA])).rows[0];
    expect([e1.numero, e2.numero]).toEqual([1, 2]);
    expect(e1).toMatchObject({ tipo: "hermano", de_nombre: "Juan", para_nombre: "Encargado", caja_id: cajaAlabanza });
    await expect(db.query(`insert into public.finanzas_entregas (tipo, caja_id, monto, de_nombre, para_nombre, firmo, firma) values ('tesorero', $1, 1, 'a', 'b', 'b', 'x')`, [cajaAlabanza])).rejects.toThrow();
    await actuarComo(db, PASTOR);
    const movs = (await db.query(`select monto, categoria from public.finanzas_movimientos where caja_id = $1 order by numero`, [cajaAlabanza])).rows;
    expect(movs.map((m) => Number(m.monto))).toEqual([150, 50]);
    expect(movs[0].categoria).toBe("Tamales");
  });

  it("entrega al tesorero con firma; el encargado no puede anular; el líder sí", async () => {
    await actuarComo(db, ENCARGADO);
    await expect(db.query(`select * from public.finanzas_entregar_tesorero(null, $1, 200, '', $2)`, [venta, FIRMA])).rejects.toThrow(/quién/);
    await expect(db.query(`select * from public.finanzas_entregar_tesorero(null, $1, 200, 'Tesorero', $2)`, [venta, FIRMA])).rejects.toThrow(/firma de quien entrega/);
    const t = (await db.query(`select * from public.finanzas_entregar_tesorero(null, $1, 200, 'Tesorero', $2, p_firma2 => $2)`, [venta, FIRMA])).rows[0];
    expect(t).toMatchObject({ tipo: "tesorero", para_nombre: "Tesorero", movimiento_id: null, numero: 3 });
    const e1 = (await db.query(`select id from public.finanzas_entregas where numero = 1`)).rows[0].id;
    await expect(db.query(`select public.finanzas_anular_entrega($1, 'error')`, [e1])).rejects.toThrow(/permiso/);
    await actuarComo(db, LIDER);
    await db.query(`select public.finanzas_anular_entrega($1, 'Contó mal')`, [e1]);
    const m = (await db.query(`select anulado_en from public.finanzas_movimientos m join public.finanzas_entregas e on e.movimiento_id = m.id where e.id = $1`, [e1])).rows[0];
    expect(m.anulado_en).not.toBeNull();
  });

  // Desde 2026-12-23 (finanzas sin huecos) el dinero que llega tarde entra aunque la venta esté cerrada.
  it("venta cerrada: el dinero que llega tarde también se recibe con sus dos firmas", async () => {
    await actuarComo(db, LIDER);
    await db.query(`update public.finanzas_ventas set estado = 'cerrada' where id = $1`, [venta]);
    await actuarComo(db, ENCARGADO);
    await expect(db.query(`select * from public.finanzas_recibir_de_hermano($1, $2, 10, $3)`, [venta, juan, FIRMA])).rejects.toThrow(/firma de quien recibe/);
    expect((await db.query(`select * from public.finanzas_recibir_de_hermano($1, $2, 10, $3, p_firma2 => $3)`, [venta, juan, FIRMA])).rows[0].tipo).toBe("hermano");
  });
});

describe("finanzas: venta en mesa (RLS real)", () => {
  let db;
  const A = "11111111-1111-1111-1111-111111111111";
  const PASTOR = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const LIDER = "acacacac-acac-acac-acac-acacacacacac";
  const CAJERA = "abababab-abab-abab-abab-abababababab";
  const OTRO = "adadadad-adad-adad-adad-adadadadadad";
  const DAMAS = "cccccccc-cccc-cccc-cccc-cccccccccccc";
  const FIRMA = "data:image/png;base64,AAAA";
  let caja, mesa;

  beforeAll(async () => {
    db = await levantarBaseDePrueba();
    await db.exec(`
      insert into public.iglesias (id, nombre, slug) values ('${A}', 'Iglesia A', 'iglesia-a');
      insert into auth.users (id, email) values ('${PASTOR}', 'p@x.com'), ('${LIDER}', 'l@x.com'), ('${CAJERA}', 'c@x.com'), ('${OTRO}', 'o@x.com');
      insert into public.usuarios (id, email, nombre, rol, iglesia_id, created_at) values
        ('${PASTOR}', 'p@x.com', 'Pastor', 'admin', '${A}', now() - interval '30 days'),
        ('${LIDER}', 'l@x.com', 'Líder', 'miembro', '${A}', now() - interval '5 days'),
        ('${CAJERA}', 'c@x.com', 'Cajera', 'miembro', '${A}', now() - interval '4 days'),
        ('${OTRO}', 'o@x.com', 'Otro', 'miembro', '${A}', now() - interval '3 days');
      insert into public.ministerios (id, nombre, iglesia_id, lider_id) values ('${DAMAS}', 'Damas', '${A}', '${LIDER}');
      insert into public.finanzas_config (iglesia_id, activo) values ('${A}', true);
    `);
    await actuarComo(db, PASTOR);
    await db.query(`select public.finanzas_preparar()`);
    caja = (await db.query(`insert into public.finanzas_cajas (nombre, tipo, ministerio_id) values ('Damas', 'grupo', $1) returning id`, [DAMAS])).rows[0].id;
  });
  afterAll(async () => { await db.close(); });

  it("la cajera suma con botones, no puede tocar lo vendido a mano, y cierra con firma", async () => {
    await actuarComo(db, LIDER);
    mesa = (await db.query(`insert into public.finanzas_ventas (caja_id, nombre, encargado_id, modo, productos) values ($1, 'Miércoles', $2, 'mesa', $3) returning id`,
      [caja, CAJERA, JSON.stringify([{ id: "t", nombre: "Tostada", precio: 5 }, { id: "a", nombre: "Atol", precio: 6 }])])).rows[0].id;
    await actuarComo(db, CAJERA);
    await db.query(`select public.finanzas_mesa_sumar($1, 't', 1)`, [mesa]);
    await db.query(`select public.finanzas_mesa_sumar($1, 't', 1)`, [mesa]);
    await db.query(`select public.finanzas_mesa_sumar($1, 'a', 1)`, [mesa]);
    const r = (await db.query(`select public.finanzas_mesa_sumar($1, 't', -5) as v`, [mesa])).rows[0].v;
    expect(r).toEqual({ t: 0, a: 1 });
    await db.query(`select public.finanzas_mesa_sumar($1, 't', 3)`, [mesa]);
    await expect(db.query(`select public.finanzas_mesa_sumar($1, 'zz', 1)`, [mesa])).rejects.toThrow(/producto/);
    await actuarComo(db, LIDER);
    await expect(db.query(`update public.finanzas_ventas set vendido = '{"t": 99}' where id = $1`, [mesa])).rejects.toThrow(/a mano/);
    await actuarComo(db, OTRO);
    await expect(db.query(`select public.finanzas_mesa_sumar($1, 't', 1)`, [mesa])).rejects.toThrow(/permiso/);
    await actuarComo(db, CAJERA);
    await expect(db.query(`select * from public.finanzas_cerrar_mesa($1, 20, 'Líder', '')`, [mesa])).rejects.toThrow(/firma/);
    const e = (await db.query(`select * from public.finanzas_cerrar_mesa($1, 20, 'Líder', $2, 8, p_firma2 => $2)`, [mesa, FIRMA])).rows[0];
    expect(e).toMatchObject({ tipo: "mesa", para_nombre: "Líder", de_nombre: "Cajera" });
    await expect(db.query(`select public.finanzas_mesa_sumar($1, 't', 1)`, [mesa])).rejects.toThrow(/cerró/);
    await actuarComo(db, PASTOR);
    const v = (await db.query(`select estado, cierre from public.finanzas_ventas where id = $1`, [mesa])).rows[0];
    expect(v.estado).toBe("cerrada");
    expect(v.cierre).toMatchObject({ vendido: 21, contado: 20, gasto: 8 });
    const movs = (await db.query(`select tipo, monto::float as monto from public.finanzas_movimientos where caja_id = $1 order by numero`, [caja])).rows;
    expect(movs).toEqual([{ tipo: "ingreso", monto: 20 }, { tipo: "gasto", monto: 8 }]);
  });
});

describe("finanzas: venta por pedidos (RLS real)", () => {
  let db;
  const A = "11111111-1111-1111-1111-111111111111";
  const PASTOR = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const LIDER = "acacacac-acac-acac-acac-acacacacacac";
  const ENC = "abababab-abab-abab-abab-abababababab";
  const AYU = "adadadad-adad-adad-adad-adadadadadad";
  const OTRO = "aeaeaeae-aeae-aeae-aeae-aeaeaeaeaeae";
  const DAMAS = "cccccccc-cccc-cccc-cccc-cccccccccccc";
  const FIRMA = "data:image/png;base64,AAAA";
  let caja, venta, juan, p1, p2;

  beforeAll(async () => {
    db = await levantarBaseDePrueba();
    await db.exec(`
      insert into public.iglesias (id, nombre, slug) values ('${A}', 'Iglesia A', 'iglesia-a');
      insert into auth.users (id, email) values ('${PASTOR}', 'p@x.com'), ('${LIDER}', 'l@x.com'), ('${ENC}', 'e@x.com'), ('${AYU}', 'a@x.com'), ('${OTRO}', 'o@x.com');
      insert into public.usuarios (id, email, nombre, rol, iglesia_id, created_at) values
        ('${PASTOR}', 'p@x.com', 'Pastor', 'admin', '${A}', now() - interval '30 days'),
        ('${LIDER}', 'l@x.com', 'Líder', 'miembro', '${A}', now() - interval '5 days'),
        ('${ENC}', 'e@x.com', 'Encargada', 'miembro', '${A}', now() - interval '4 days'),
        ('${AYU}', 'a@x.com', 'Ayudante', 'miembro', '${A}', now() - interval '3 days'),
        ('${OTRO}', 'o@x.com', 'Otro', 'miembro', '${A}', now() - interval '2 days');
      insert into public.ministerios (id, nombre, iglesia_id, lider_id) values ('${DAMAS}', 'Damas', '${A}', '${LIDER}');
      insert into public.finanzas_config (iglesia_id, activo) values ('${A}', true);
    `);
    await actuarComo(db, PASTOR);
    await db.query(`select public.finanzas_preparar()`);
    caja = (await db.query(`insert into public.finanzas_cajas (nombre, tipo, ministerio_id) values ('Damas', 'grupo', $1) returning id`, [DAMAS])).rows[0].id;
    await actuarComo(db, LIDER);
    venta = (await db.query(`insert into public.finanzas_ventas (caja_id, nombre, encargado_id, modo, productos) values ($1, 'Almuerzos', $2, 'pedidos', $3) returning id`,
      [caja, ENC, JSON.stringify([{ id: "al", nombre: "Almuerzo", precio: 25 }, { id: "ta", nombre: "Tamal", precio: 10 }])])).rows[0].id;
  });
  afterAll(async () => { await db.close(); });

  it("la encargada elige ayudantes; el ayudante anota pedidos y la base calcula el total", async () => {
    await actuarComo(db, AYU);
    expect((await db.query(`select id from public.finanzas_ventas`)).rows).toHaveLength(0);
    await actuarComo(db, ENC);
    await db.query(`select public.finanzas_venta_ayudantes($1, $2)`, [venta, [AYU]]);
    await actuarComo(db, AYU);
    expect((await db.query(`select * from public.finanzas_estado()`)).rows[0].parcial).toBe(true);
    juan = (await db.query(`insert into public.finanzas_venta_hermanos (venta_id, nombre) values ($1, 'Juan') returning id`, [venta])).rows[0].id;
    p1 = (await db.query(`insert into public.finanzas_pedidos (venta_id, cliente, lineas, total, entrega_id) values ($1, 'Doña Marta', '{"al": 2, "ta": 3}', 1, $2) returning id, total`, [venta, juan])).rows[0];
    expect(Number(p1.total)).toBe(80);
    p2 = (await db.query(`insert into public.finanzas_pedidos (venta_id, cliente, lineas) values ($1, 'Don José', '{"al": 1}') returning id`, [venta])).rows[0];
    await expect(db.query(`insert into public.finanzas_pedidos (venta_id, cliente, lineas) values ($1, 'X', '{"zz": 1}')`, [venta])).rejects.toThrow(/productos/);
    await expect(db.query(`delete from public.finanzas_pedidos where id = $1 returning id`, [p2.id])).resolves.toMatchObject({ rows: [] });
    await actuarComo(db, OTRO);
    expect((await db.query(`select id from public.finanzas_pedidos`)).rows).toHaveLength(0);
    await expect(db.query(`select public.finanzas_venta_ayudantes($1, $2)`, [venta, [OTRO]])).rejects.toThrow(/permiso/);
  });

  it("pagado: pide quién cobró, ya no cambia, solo el líder lo quita; Juan entrega y entra a la caja", async () => {
    await actuarComo(db, AYU);
    await expect(db.query(`update public.finanzas_pedidos set pagado_en = now() where id = $1`, [p1.id])).rejects.toThrow();
    await db.query(`update public.finanzas_pedidos set pagado_en = now(), cobro_id = $2, entregado_en = now() where id = $1`, [p1.id, juan]);
    await expect(db.query(`update public.finanzas_pedidos set lineas = '{"al": 1}' where id = $1`, [p1.id])).rejects.toThrow(/pagado/);
    await expect(db.query(`update public.finanzas_pedidos set pagado_en = null, cobro_id = null where id = $1`, [p1.id])).rejects.toThrow(/líder/);
    await expect(db.query(`update public.finanzas_pedidos set anulado_en = now() where id = $1`, [p1.id])).rejects.toThrow(/anula/);
    await db.query(`update public.finanzas_pedidos set anulado_en = now() where id = $1`, [p2.id]);
    await actuarComo(db, ENC);
    await db.query(`select * from public.finanzas_recibir_de_hermano($1, $2, 80, $3, p_firma2 => $3)`, [venta, juan, FIRMA]);
    await actuarComo(db, LIDER);
    const m = (await db.query(`select monto::float as monto from public.finanzas_movimientos where caja_id = $1`, [caja])).rows;
    expect(m).toEqual([{ monto: 80 }]);
    await db.query(`update public.finanzas_pedidos set pagado_en = null, cobro_id = null where id = $1`, [p1.id]);
  });
});

// Migración 20261216000700_finanzas_vendedores_caja.sql: la lista "Pueden crear ventas" de cada caja.
describe("finanzas: encargadas de ventas por caja (RLS real)", () => {
  let db, caja, general;
  const A = "11111111-1111-1111-1111-111111111111";
  const PASTOR = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const LIDER = "acacacac-acac-acac-acac-acacacacacac";
  const VENDE = "aeaeaeae-aeae-aeae-aeae-aeaeaeaeaeae";
  const OTRO = "adadadad-adad-adad-adad-adadadadadad";
  const DAMAS = "cccccccc-cccc-cccc-cccc-cccccccccccc";

  beforeAll(async () => {
    db = await levantarBaseDePrueba();
    await db.exec(`
      insert into public.iglesias (id, nombre, slug) values ('${A}', 'Iglesia A', 'iglesia-a');
      insert into auth.users (id, email) values ('${PASTOR}', 'p@x.com'), ('${LIDER}', 'l@x.com'), ('${VENDE}', 'v@x.com'), ('${OTRO}', 'o@x.com');
      insert into public.usuarios (id, email, nombre, rol, iglesia_id, created_at) values
        ('${PASTOR}', 'p@x.com', 'Pastor', 'admin', '${A}', now() - interval '30 days'),
        ('${LIDER}', 'l@x.com', 'Líder', 'miembro', '${A}', now() - interval '5 days'),
        ('${VENDE}', 'v@x.com', 'Edith', 'miembro', '${A}', now() - interval '4 days'),
        ('${OTRO}', 'o@x.com', 'Otro', 'miembro', '${A}', now() - interval '3 days');
      insert into public.ministerios (id, nombre, iglesia_id, lider_id) values ('${DAMAS}', 'Damas', '${A}', '${LIDER}');
      insert into public.finanzas_config (iglesia_id, activo) values ('${A}', true);
    `);
    await actuarComo(db, PASTOR);
    await db.query(`select public.finanzas_preparar()`);
    general = (await db.query(`select id from public.finanzas_cajas where tipo = 'general'`)).rows[0].id;
    caja = (await db.query(`insert into public.finanzas_cajas (nombre, tipo, ministerio_id) values ('Damas', 'grupo', $1) returning id`, [DAMAS])).rows[0].id;
    await db.query(`insert into public.finanzas_movimientos (caja_id, tipo, monto, categoria) values ($1, 'ingreso', 300, 'x')`, [caja]);
  });
  afterAll(async () => { await db.close(); });

  it("solo el líder o quien ve todo pone la lista; quien está en ella crea y cierra sus ventas sin ver la caja", async () => {
    await actuarComo(db, OTRO);
    await expect(db.query(`select public.finanzas_caja_vendedores($1, $2)`, [caja, [OTRO]])).rejects.toThrow();
    await actuarComo(db, LIDER);
    await db.query(`select public.finanzas_caja_vendedores($1, $2)`, [caja, [VENDE]]);

    await actuarComo(db, VENDE);
    expect((await db.query(`select * from public.finanzas_estado()`)).rows[0]).toMatchObject({ veo: false, parcial: true });
    expect((await db.query(`select id from public.finanzas_cajas`)).rows.map((r) => r.id)).toEqual([caja]);
    expect((await db.query(`select id from public.finanzas_movimientos`)).rows).toHaveLength(0);
    await expect(db.query(`insert into public.finanzas_ventas (caja_id, nombre) values ($1, 'Mía')`, [general])).rejects.toThrow();
    const v = (await db.query(`insert into public.finanzas_ventas (caja_id, nombre, encargado_id, modo, productos) values ($1, 'Mesa miércoles', $2, 'mesa', '[{"id":"t","nombre":"Tostadas","precio":5}]') returning id`, [caja, VENDE])).rows[0].id;
    await db.query(`select public.finanzas_mesa_sumar($1, 't', 3)`, [v]);
    await db.query(`update public.finanzas_ventas set estado = 'cerrada' where id = $1`, [v]);
    expect((await db.query(`select estado from public.finanzas_ventas where id = $1`, [v])).rows[0].estado).toBe("cerrada");

    await actuarComo(db, OTRO);
    expect((await db.query(`select id from public.finanzas_ventas`)).rows).toHaveLength(0);
    await expect(db.query(`insert into public.finanzas_ventas (caja_id, nombre) values ($1, 'X')`, [caja])).rejects.toThrow();

    // Si la quitan de la lista ya no crea más, pero sigue viendo la que creó.
    await actuarComo(db, LIDER);
    await db.query(`select public.finanzas_caja_vendedores($1, '{}')`, [caja]);
    await actuarComo(db, VENDE);
    await expect(db.query(`insert into public.finanzas_ventas (caja_id, nombre) values ($1, 'Otra')`, [caja])).rejects.toThrow();
    expect((await db.query(`select id from public.finanzas_ventas`)).rows).toHaveLength(1);
  });
});

// Migración 20261217000000: cambiar el precio actualiza los pedidos sin pagar; los pagados no cambian.
describe("finanzas: cambiar precios de una venta por pedidos", () => {
  let db;
  const A = "11111111-1111-1111-1111-111111111111";
  const PASTOR = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  afterAll(async () => { await db.close(); });
  it("recalcula solo los pedidos sin pagar", async () => {
    db = await levantarBaseDePrueba();
    await db.exec(`
      insert into public.iglesias (id, nombre, slug) values ('${A}', 'Iglesia A', 'iglesia-a');
      insert into auth.users (id, email) values ('${PASTOR}', 'p@x.com');
      insert into public.usuarios (id, email, nombre, rol, iglesia_id, created_at) values ('${PASTOR}', 'p@x.com', 'Pastor', 'admin', '${A}', now() - interval '30 days');
      insert into public.finanzas_config (iglesia_id, activo) values ('${A}', true);
    `);
    await actuarComo(db, PASTOR);
    await db.query(`select public.finanzas_preparar()`);
    const caja = (await db.query(`select id from public.finanzas_cajas where tipo = 'general'`)).rows[0].id;
    const v = (await db.query(`insert into public.finanzas_ventas (caja_id, nombre, modo, productos) values ($1, 'Tamales', 'pedidos', '[{"id":"t","nombre":"Tamal","precio":10}]') returning id`, [caja])).rows[0].id;
    const h = (await db.query(`insert into public.finanzas_venta_hermanos (venta_id, nombre) values ($1, 'Ana') returning id`, [v])).rows[0].id;
    const p1 = (await db.query(`insert into public.finanzas_pedidos (venta_id, cliente, lineas) values ($1, 'Juan', '{"t":3}') returning id`, [v])).rows[0].id;
    const p2 = (await db.query(`insert into public.finanzas_pedidos (venta_id, cliente, lineas, pagado_en, cobro_id) values ($1, 'Luis', '{"t":2}', now(), $2) returning id`, [v, h])).rows[0].id;
    await db.query(`update public.finanzas_ventas set productos = '[{"id":"t","nombre":"Tamal","precio":12}]' where id = $1`, [v]);
    await db.query(`update public.finanzas_pedidos set lineas = lineas where id = $1`, [p1]);
    await db.query(`update public.finanzas_pedidos set entregado_en = now() where id = $1`, [p2]);
    const tot = Object.fromEntries((await db.query(`select id, total from public.finanzas_pedidos`)).rows.map((r) => [r.id, Number(r.total)]));
    expect(tot[p1]).toBe(36);
    expect(tot[p2]).toBe(20);
  });
});
