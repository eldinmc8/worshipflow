import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, beforeAll, afterAll, vi } from "vitest";
import { levantarBaseDePrueba, actuarComo } from "./pgliteHarness.js";

vi.mock("../supabaseClient.js", () => ({ supabase: {} }));
import { porEntregarAlTesorero, diezmoDeVenta, resumenInversion, resumenPeriodo, saldosPorCaja } from "../finanzas.js";

// Migración 20261223000000_finanzas_sin_huecos.sql (Eldin, 2026-12-23: "que no falte ningún flujo de entrega de dinero").
const MIGRACIONES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "supabase", "migrations");
const leer = (archivo) => fs.readFileSync(path.join(MIGRACIONES, archivo), "utf8");

const A = "11111111-1111-1111-1111-111111111111";
const B = "22222222-2222-2222-2222-222222222222"; // otra iglesia, sin Finanzas
const PASTOR = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const LIDER = "acacacac-acac-acac-acac-acacacacacac";
const MARTA = "abababab-abab-abab-abab-abababababab"; // encargada de las ventas
const TESORERO = "adadadad-adad-adad-adad-adadadadadad"; // tesorero de la iglesia (no es admin)
const OTRO = "afafafaf-afaf-afaf-afaf-afafafafafaf";
const PASTOR_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const JOVENES = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const FIRMA = "data:image/png;base64,AAAA", FIRMA2 = "data:image/png;base64,BBBB";
const uno = async (db, sql, p = []) => (await db.query(sql, p)).rows[0];
const filas = async (db, sql, p = []) => (await db.query(sql, p)).rows;
const comoDueno = async (db) => { await db.query("reset role"); };

describe("finanzas sin huecos (RLS real)", () => {
  let db, general, ayuda, caja;
  const saldo = async (id) => {
    await actuarComo(db, PASTOR);
    return saldosPorCaja(await filas(db, "select * from public.finanzas_movimientos"))[id] || 0;
  };
  const como = async (quien, sql, p = []) => { await actuarComo(db, quien); return uno(db, sql, p); };
  // Lo que ve la app de una venta, para comparar sus cuentas con las de la base.
  const cuentas = async (venta) => {
    await comoDueno(db);
    const v = await uno(db, "select * from public.finanzas_ventas where id = $1", [venta]);
    const entregas = await filas(db, "select * from public.finanzas_entregas where venta_id = $1", [venta]);
    const gastos = await filas(db, "select * from public.finanzas_venta_gastos where venta_id = $1", [venta]);
    const cobrado = Number((await uno(db, "select coalesce(sum(total), 0) as t from public.finanzas_pedidos where venta_id = $1 and pagado_en is not null and anulado_en is null", [venta])).t);
    const cfg = await uno(db, "select diezmo_ventas as modo, diezmo_pct as pct from public.finanzas_config where iglesia_id = $1", [A]);
    const base = await uno(db, "select greatest(0, public.wf_venta_en_manos($1)) as manos, public.wf_diezmo_que_falta($1) as diezmo", [venta]);
    const enManos = porEntregarAlTesorero(v, entregas, gastos);
    const falta = diezmoDeVenta(v, entregas, resumenInversion(v, entregas, gastos, cobrado), cfg).falta;
    expect([enManos, falta]).toEqual([Number(base.manos), Number(base.diezmo)]); // la app y la base dicen lo mismo
    return { enManos, falta, estado: v.estado, cierre: v.cierre };
  };
  // Mesa de tostadas a Q10: Marta vende n y la cierra.
  const mesaAbierta = async (nombre, vendidas) => {
    const v = await como(LIDER, `insert into public.finanzas_ventas (caja_id, nombre, modo, encargado_id, productos) values ($1, $2, 'mesa', $3, '[{"id":"t","nombre":"Tostada","precio":10}]') returning id`, [caja, nombre, MARTA]);
    if (vendidas) await como(MARTA, "select public.finanzas_mesa_sumar($1, 't', $2)", [v.id, vendidas]);
    return v.id;
  };
  const cerrarMesa = (venta, contado, gasto = 0) => como(MARTA, "select * from public.finanzas_cerrar_mesa($1, $2, 'Marta', $3, $4, p_firma2 => $3)", [venta, contado, FIRMA, gasto]);

  beforeAll(async () => {
    db = await levantarBaseDePrueba();
    await db.exec(`
      insert into public.iglesias (id, nombre, slug) values ('${A}', 'Iglesia A', 'iglesia-a'), ('${B}', 'Iglesia B', 'iglesia-b');
      insert into auth.users (id, email) values ('${PASTOR}', 'p@x.com'), ('${LIDER}', 'l@x.com'), ('${MARTA}', 'm@x.com'), ('${TESORERO}', 't@x.com'), ('${OTRO}', 'o@x.com'), ('${PASTOR_B}', 'b@x.com');
      insert into public.usuarios (id, email, nombre, rol, iglesia_id, created_at) values
        ('${PASTOR}', 'p@x.com', 'Pastor', 'admin', '${A}', now() - interval '30 days'), ('${LIDER}', 'l@x.com', 'Lidia', 'musico', '${A}', now() - interval '9 days'),
        ('${MARTA}', 'm@x.com', 'Marta', 'miembro', '${A}', now() - interval '8 days'), ('${TESORERO}', 't@x.com', 'Tomás', 'miembro', '${A}', now() - interval '7 days'),
        ('${OTRO}', 'o@x.com', 'Otro', 'miembro', '${A}', now() - interval '6 days'), ('${PASTOR_B}', 'b@x.com', 'Pastor B', 'admin', '${B}', now() - interval '30 days');
      insert into public.ministerios (id, nombre, iglesia_id, lider_id) values ('${JOVENES}', 'Jóvenes', '${A}', '${LIDER}');
      insert into public.finanzas_config (iglesia_id, activo) values ('${A}', true);
    `);
    await actuarComo(db, PASTOR);
    await db.query("select public.finanzas_preparar()");
    general = (await uno(db, "select id from public.finanzas_cajas where tipo = 'general'")).id;
    ayuda = (await uno(db, "select id from public.finanzas_cajas where tipo = 'ayuda'")).id;
    caja = (await uno(db, "insert into public.finanzas_cajas (nombre, tipo, ministerio_id) values ('Jóvenes', 'grupo', $1) returning id", [JOVENES])).id;
    await db.query("select public.finanzas_poner_diezmo('ganancia', 10)");
    await db.query("select public.finanzas_caja_tesorero($1, $2)", [general, TESORERO]);
    await db.query("insert into public.finanzas_movimientos (caja_id, tipo, monto, categoria) values ($1, 'ingreso', 500, 'Ofrenda'), ($2, 'ingreso', 80, 'Ofrenda de amor')", [general, ayuda]);
  });
  afterAll(async () => { await db.close(); });

  // La base cuenta en hora de Londres; el día de un movimiento es el de la iglesia (de noche salía con el del día siguiente).
  it("lo que anotan las funciones lleva la fecha de la iglesia, no la de Londres", async () => {
    for (const zona of ["Pacific/Kiritimati", "Etc/GMT+12"]) { // una va un día adelante o la otra un día atrás, a cualquier hora
      await comoDueno(db);
      await db.query("update public.iglesias set zona_horaria = $2 where id = $1", [A, zona]);
      const e = await como(PASTOR, "select movimiento_id from public.finanzas_dar_dinero($1, 1, 'Prueba', 'Ana', $2, $2)", [general, FIRMA]);
      const m = await uno(db, "select fecha::text as fecha from public.finanzas_movimientos where id = $1", [e.movimiento_id]);
      expect(m.fecha).toBe(new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()));
      const suelto = await uno(db, "insert into public.finanzas_movimientos (caja_id, tipo, monto, categoria) values ($1, 'ingreso', 1, 'Prueba') returning fecha::text as fecha", [general]);
      expect(suelto.fecha).toBe(m.fecha);
    }
    await comoDueno(db);
    await db.query("delete from public.finanzas_movimientos where categoria = 'Prueba' and tipo = 'ingreso'");
    await db.query("delete from public.finanzas_entregas where tipo = 'salida'");
    await db.query("delete from public.finanzas_movimientos where categoria = 'Prueba'");
    await db.query("update public.iglesias set zona_horaria = 'America/Guatemala' where id = $1", [A]);
  });

  it("se puede correr dos veces sin romper nada", async () => {
    await comoDueno(db);
    await db.exec(leer("20261223000000_finanzas_sin_huecos.sql"));
  });

  it("finanzas_estado: dice la versión y el tesorero de la iglesia; en otra iglesia o para otro miembro, nada", async () => {
    expect(await como(PASTOR, "select * from public.finanzas_estado()")).toMatchObject({ activo: true, veo: true, version: 2, tesorero_id: TESORERO, tesorero_nombre: "Tomás" });
    expect(await como(OTRO, "select * from public.finanzas_estado()")).toMatchObject({ activo: true, veo: false, parcial: false, tesorero_id: null, fundador: null });
    expect(await como(PASTOR_B, "select * from public.finanzas_estado()")).toMatchObject({ activo: false, veo: false, parcial: false, tesorero_id: null });
  });

  it("las piezas internas no se pueden llamar desde la app", async () => {
    for (const sql of [`select public.wf_saldo_caja('${general}')`, `select public.wf_venta_en_manos('${general}')`, `select public.wf_diezmo_que_falta('${general}')`,
      `select public.wf_avisar_finanzas('${PASTOR}', 'x', 'y')`, `select public.wf_mover_diezmo('${general}', 5, 'a', 'b')`, `select public.wf_anular_entrega_completa('${general}', 'x')`]) {
      await actuarComo(db, OTRO);
      await expect(db.query(sql), sql).rejects.toThrow(/permission denied/);
      await actuarComo(db, null);
      await expect(db.query(sql), sql).rejects.toThrow(/permission denied/);
    }
    await expect(db.query("select * from public.finanzas_estado()")).rejects.toThrow(/permission denied/);
  });

  describe("la encargada entrega al tesorero con el diezmo incluido", () => {
    let mesa;
    it("al cerrar la mesa conserva la pestaña y ve lo que tiene por entregar", async () => {
      mesa = await mesaAbierta("Tostadas", 10);
      const e = await cerrarMesa(mesa, 100, 20);
      expect(e.movimiento2_id).not.toBeNull(); // su gasto de ingredientes queda unido al cierre
      expect(await como(MARTA, "select * from public.finanzas_estado()")).toMatchObject({ parcial: true, tesorero_nombre: "Tomás" });
      expect(await cuentas(mesa)).toMatchObject({ enManos: 80, falta: 8, estado: "cerrada" });
    });

    it("no entrega más de lo que hay ni más diezmo del que toca", async () => {
      await actuarComo(db, MARTA);
      const entregar = (monto, diezmo) => db.query("select * from public.finanzas_entregar_tesorero(null, $1, $2, 'Tomás', $3, p_firma2 => $3, p_diezmo => $4)", [mesa, monto, FIRMA, diezmo]);
      await expect(entregar(100.01, 0)).rejects.toThrow(/solo hay Q 100\.00 por entregar/);
      await expect(entregar(80, 20)).rejects.toThrow(/diezmo que falta de esta venta es Q 8\.00/);
      await expect(entregar(5, 8)).rejects.toThrow(/no puede ser más que lo que entregas/);
      await expect(db.query("select * from public.finanzas_pagar_diezmo($1, 30, 'Tomás', $2, $2)", [mesa, FIRMA])).rejects.toThrow(/diezmo que falta/);
      await actuarComo(db, OTRO);
      await expect(entregar(10, 0)).rejects.toThrow(/permiso/);
    });

    it("un solo recibo: el diezmo pasa a la Caja general y lo demás sigue siendo del grupo", async () => {
      const antes = [await saldo(general), await saldo(caja)];
      const e = await como(MARTA, "select * from public.finanzas_entregar_tesorero(null, $1, 80, 'Tomás', $2, p_firma2 => $3, p_diezmo => 8)", [mesa, FIRMA, FIRMA2]);
      expect(e).toMatchObject({ tipo: "tesorero", de_nombre: "Marta", para_nombre: "Tomás", firma: FIRMA, firma2: FIRMA2, forma: "mano", por_confirmar: false });
      expect([Number(e.monto), Number(e.diezmo)]).toEqual([80, 8]);
      expect([await saldo(general), await saldo(caja)]).toEqual([antes[0] + 8, antes[1] - 8]);
      expect(await cuentas(mesa)).toMatchObject({ enManos: 0, falta: 0 });
      // En el informe de toda la iglesia el diezmo no es dinero nuevo ni gastado.
      const r = resumenPeriodo(await (async () => { await actuarComo(db, PASTOR); return filas(db, "select *, fecha::text as fecha from public.finanzas_movimientos"); })());
      expect(r.entreCajas).toBe(8);
      expect(r.ingresos.map((x) => x.categoria)).not.toContain("Diezmo de ventas");
      expect(r.saldoFinal).toBe(660); // 500 + 80 de antes + 100 de la mesa − 20 de ingredientes
    });

    it("la encargada no pierde la pestaña al terminar; anular la entrega devuelve las dos cajas", async () => {
      expect(await como(MARTA, "select * from public.finanzas_estado()")).toMatchObject({ parcial: true });
      const e = await como(MARTA, "select id from public.finanzas_entregas where venta_id = $1 and tipo = 'tesorero'", [mesa]);
      await expect(db.query("select public.finanzas_anular_entrega($1, 'mal')", [e.id])).rejects.toThrow(/permiso/);
      const antes = [await saldo(general), await saldo(caja)];
      await como(LIDER, "select public.finanzas_anular_entrega($1, 'Contó mal')", [e.id]);
      expect([await saldo(general), await saldo(caja)]).toEqual([antes[0] - 8, antes[1] + 8]);
      expect(await cuentas(mesa)).toMatchObject({ enManos: 80, falta: 8 });
    });
  });

  describe("el tesorero no está: confirma desde su teléfono", () => {
    let mesa, e;
    it("sin su firma queda por confirmar y le llega el aviso con la pestaña", async () => {
      mesa = await mesaAbierta("Tamales", 5);
      await cerrarMesa(mesa, 50);
      await actuarComo(db, MARTA);
      await expect(db.query("select * from public.finanzas_entregar_tesorero(null, $1, 50, 'Alguien', p_firma2 => $2)", [mesa, FIRMA])).rejects.toThrow(/firma de quien recibe/);
      e = await uno(db, "select * from public.finanzas_entregar_tesorero(null, $1, 50, '', p_firma2 => $2, p_para_usuario => $3)", [mesa, FIRMA, OTRO]);
      expect(e).toMatchObject({ por_confirmar: true, firma: null, para_nombre: "Otro", para_usuario_id: OTRO });
      expect(await como(OTRO, "select * from public.finanzas_estado()")).toMatchObject({ parcial: true, veo: false });
      const pend = await filas(db, "select * from public.finanzas_me_entregaron()");
      expect(pend).toHaveLength(1);
      expect(pend[0]).toMatchObject({ de_nombre: "Marta", concepto: "Tamales", caja: "Jóvenes", por_confirmar: true });
      expect(await filas(db, "select titulo, cuerpo from public.notificaciones")).toEqual([
        { titulo: "Confirma el dinero que recibiste", cuerpo: "Marta dice que te entregó Q 50.00 de Tamales. Ábrelo en Finanzas y confirma si lo recibiste." }]);
      // Ve solo esa entrega: ni la venta ni el dinero de la caja.
      expect(await filas(db, "select id from public.finanzas_entregas")).toEqual([{ id: e.id }]);
      expect(await filas(db, "select id from public.finanzas_ventas")).toHaveLength(0);
      expect(await filas(db, "select id from public.finanzas_movimientos")).toHaveLength(0);
    });

    it("solo él confirma: 'no lo recibí' la anula y el dinero vuelve a quedar por entregar", async () => {
      await actuarComo(db, MARTA);
      await expect(db.query("select * from public.finanzas_confirmar_entrega($1, true, $2)", [e.id, FIRMA])).rejects.toThrow(/permiso/);
      await actuarComo(db, OTRO);
      await expect(db.query("select * from public.finanzas_confirmar_entrega($1, true)", [e.id])).rejects.toThrow(/Falta tu firma/);
      await expect(db.query("select * from public.finanzas_confirmar_entrega($1, false)", [e.id])).rejects.toThrow(/Escribe qué pasó/);
      const r = await uno(db, "select * from public.finanzas_confirmar_entrega($1, false, p_motivo => 'No la vi')", [e.id]);
      expect(r).toMatchObject({ por_confirmar: false, motivo_anulacion: "No lo recibió: No la vi" });
      expect(r.anulada_en).not.toBeNull();
      expect((await cuentas(mesa)).enManos).toBe(50);
      expect((await como(MARTA, "select titulo from public.notificaciones")).titulo).toBe("Dinero no recibido");
      expect(await como(OTRO, "select * from public.finanzas_estado()")).toMatchObject({ parcial: false });
      expect(await filas(db, "select id from public.finanzas_me_entregaron()")).toHaveLength(0);
    });

    it("'sí, lo recibí' queda con su firma; antes de eso quien la anotó la puede anular", async () => {
      const entregar = () => como(MARTA, "select * from public.finanzas_entregar_tesorero(null, $1, 50, '', p_firma2 => $2, p_para_usuario => $3)", [mesa, FIRMA, TESORERO]);
      const mal = await entregar();
      await db.query("select public.finanzas_anular_entrega($1, 'Era otra persona')", [mal.id]);
      const bien = await entregar();
      const r = await como(TESORERO, "select * from public.finanzas_confirmar_entrega($1, true, $2)", [bien.id, FIRMA2]);
      expect(r).toMatchObject({ por_confirmar: false, firma: FIRMA2, firma2: FIRMA });
      await expect(db.query("select * from public.finanzas_confirmar_entrega($1, true, $2)", [bien.id, FIRMA2])).rejects.toThrow(/ya estaba confirmada/);
      // Después la sigue encontrando, con el nombre de la venta; nadie más ve lo que él recibió.
      expect((await filas(db, "select * from public.finanzas_me_entregaron()")).find((x) => x.id === bien.id)).toMatchObject({ por_confirmar: false, concepto: "Tamales" });
      await actuarComo(db, OTRO);
      expect(await filas(db, "select id from public.finanzas_me_entregaron()")).toHaveLength(0);
      await actuarComo(db, MARTA);
      await expect(db.query("select public.finanzas_anular_entrega($1, 'x')", [bien.id])).rejects.toThrow(/permiso/);
      expect((await cuentas(mesa)).enManos).toBe(0);
    });
  });

  it("una venta que no da diezmo: lo decide quien maneja la caja y ya no queda nada pendiente", async () => {
    const v = await mesaAbierta("Para la hermana enferma", 20);
    await cerrarMesa(v, 200);
    expect(await cuentas(v)).toMatchObject({ enManos: 200, falta: 20 });
    // Marta (la encargada) no lo decide: ni siquiera llega a cambiar la venta.
    await actuarComo(db, MARTA);
    expect((await db.query("update public.finanzas_ventas set sin_diezmo = true where id = $1 returning id", [v])).rows).toEqual([]);
    await actuarComo(db, LIDER);
    await db.query("update public.finanzas_ventas set sin_diezmo = true where id = $1", [v]);
    expect(await cuentas(v)).toMatchObject({ enManos: 200, falta: 0 });
    await actuarComo(db, MARTA);
    await expect(db.query("select public.finanzas_pagar_diezmo($1, 20, 'Tomás', $2, $2)", [v, FIRMA])).rejects.toThrow(/diezmo que falta/);
    await actuarComo(db, LIDER);
    await db.query("update public.finanzas_ventas set sin_diezmo = false where id = $1", [v]);
    expect(await cuentas(v)).toMatchObject({ falta: 20 });
  });

  it("quien crea ventas sin manejar la caja tampoco decide el diezmo de la suya", async () => {
    await actuarComo(db, LIDER);
    await db.query("select public.finanzas_caja_vendedores($1, $2)", [caja, [OTRO]]);
    const v = await como(OTRO, `insert into public.finanzas_ventas (caja_id, nombre, modo, encargado_id, creado_por, productos) values ($1, 'Rifa', 'mesa', $2, $2, '[{"id":"t","nombre":"Número","precio":5}]') returning id`, [caja, OTRO]);
    await expect(db.query("update public.finanzas_ventas set sin_diezmo = true where id = $1", [v.id])).rejects.toThrow(/quien maneja la caja/);
    await actuarComo(db, OTRO);
    await db.query("update public.finanzas_ventas set nombre = 'Rifa de diciembre' where id = $1", [v.id]); // lo demás sí
    await actuarComo(db, LIDER);
    await db.query("select public.finanzas_caja_vendedores($1, $2)", [caja, []]);
  });

  it("al activar el diezmo se elige si cuentan las ventas que ya terminaron", async () => {
    await actuarComo(db, PASTOR);
    await db.query("select public.finanzas_poner_diezmo('no', 10)");
    const vieja = await mesaAbierta("Antes del diezmo", 10); await cerrarMesa(vieja, 100);
    const enCurso = await mesaAbierta("Mesa de hoy", 10);
    await actuarComo(db, LIDER);
    await expect(db.query("select public.finanzas_poner_diezmo('ganancia', 10, false)")).rejects.toThrow();
    await actuarComo(db, PASTOR);
    await db.query("select public.finanzas_poner_diezmo('ganancia', 10, false)");
    expect((await cuentas(vieja)).falta).toBe(0);
    await cerrarMesa(enCurso, 100);
    expect((await cuentas(enCurso)).falta).toBe(10); // la que seguía abierta sí da
    // Cambiar el porcentaje después no vuelve a tocar las ventas; y activarlo "con las anteriores" sí las cuenta.
    await actuarComo(db, PASTOR);
    await db.query("select public.finanzas_poner_diezmo('ganancia', 20, false)");
    expect((await cuentas(enCurso)).falta).toBe(20);
    await actuarComo(db, PASTOR);
    await db.query("select public.finanzas_poner_diezmo('no', 10)");
    const otra = await mesaAbierta("Otra de antes", 10); await cerrarMesa(otra, 100);
    await actuarComo(db, PASTOR);
    await db.query("select public.finanzas_poner_diezmo('ganancia', 10)");
    expect((await cuentas(otra)).falta).toBe(10);
  });

  it("por el banco: pide la boleta y no la firma de quien recibe; si lo anota el tesorero, dice quién entregó", async () => {
    const mesa = await mesaAbierta("Atol", 4);
    await cerrarMesa(mesa, 40);
    await actuarComo(db, MARTA);
    await expect(db.query("select * from public.finanzas_entregar_tesorero(null, $1, 15, 'Cuenta de la iglesia', p_firma2 => $2, p_forma => 'banco')", [mesa, FIRMA])).rejects.toThrow(/número de la boleta/);
    await expect(db.query("select * from public.finanzas_entregar_tesorero(null, $1, 15, 'Cuenta de la iglesia', p_firma2 => $2, p_forma => 'banco', p_comprobante => $3)", [mesa, FIRMA, `${A}/ventas/${general}/x.jpg`])).rejects.toThrow(/no es de esta entrega/);
    const e = await uno(db, "select * from public.finanzas_entregar_tesorero(null, $1, 15, 'Cuenta de la iglesia', p_firma2 => $2, p_forma => 'banco', p_comprobante => $3)", [mesa, FIRMA, `${A}/ventas/${mesa}/x.jpg`]);
    expect(e).toMatchObject({ forma: "banco", firma: null, por_confirmar: false });
    const e2 = await como(PASTOR, "select * from public.finanzas_entregar_tesorero(null, $1, 15, 'Pastor', $2, p_firma2 => $3, p_entrega => 'Marta')", [mesa, FIRMA, FIRMA2]);
    expect(e2).toMatchObject({ de_nombre: "Marta", para_nombre: "Pastor" });
    // El tesorero vio el depósito en la cuenta y lo anota él: basta con su firma.
    await expect(db.query("select * from public.finanzas_entregar_tesorero(null, $1, 10, 'Pastor', p_nota => 'Boleta 9', p_entrega => 'Marta', p_forma => 'banco', p_para_usuario => $2)", [mesa, PASTOR])).rejects.toThrow(/firma/);
    const e3 = await uno(db, "select * from public.finanzas_entregar_tesorero(null, $1, 10, 'Pastor', $3, 'Boleta 9', p_entrega => 'Marta', p_forma => 'banco', p_para_usuario => $2)", [mesa, PASTOR, FIRMA]);
    expect(e3).toMatchObject({ de_nombre: "Marta", firma: FIRMA, firma2: null, por_confirmar: false, nota: "Boleta 9" });
    expect((await cuentas(mesa)).enManos).toBe(0);
  });

  it("dinero de una caja que no viene de una venta: hasta lo que hay, y solo quien maneja la caja", async () => {
    const hay = await saldo(caja);
    const entregar = (monto) => db.query("select * from public.finanzas_entregar_tesorero($1, null, $2, 'Tomás', $3, p_firma2 => $3)", [caja, monto, FIRMA]);
    await actuarComo(db, MARTA);
    await expect(entregar(1)).rejects.toThrow(/permiso/);
    await actuarComo(db, LIDER);
    await expect(entregar(hay + 1)).rejects.toThrow(/Esa caja solo tiene/);
    expect((await entregar(hay)).rows[0]).toMatchObject({ venta_id: null, tipo: "tesorero", movimiento_id: null });
    expect(await saldo(caja)).toBe(hay); // sigue siendo del grupo, solo que ya lo tiene el tesorero
  });

  describe("volver a abrir la mesa", () => {
    it("el cierre anterior se anula solo: al cerrarla otra vez el dinero se cuenta una vez", async () => {
      const antes = await saldo(caja);
      const mesa = await mesaAbierta("Reabierta", 10);
      await cerrarMesa(mesa, 100, 20);
      await como(LIDER, "update public.finanzas_ventas set estado = 'abierta' where id = $1", [mesa]);
      expect(await saldo(caja)).toBe(antes);
      expect(await cuentas(mesa)).toMatchObject({ enManos: 0, estado: "abierta", cierre: null });
      await cerrarMesa(mesa, 90, 20);
      expect(await saldo(caja)).toBe(antes + 70);
      expect((await cuentas(mesa)).enManos).toBe(70);
    });

    it("anular el recibo del cierre (o uno de sus movimientos) también la vuelve a abrir", async () => {
      const antes = await saldo(caja);
      const mesa = await mesaAbierta("Anulada", 3);
      const e = await cerrarMesa(mesa, 30, 5);
      await como(LIDER, "select public.finanzas_anular_movimiento($1, 'Se contó mal')", [e.movimiento2_id]);
      expect(await saldo(caja)).toBe(antes);
      expect(await cuentas(mesa)).toMatchObject({ estado: "abierta", cierre: null });
    });

    it("sin ventas la encargada la cierra sin contar dinero; con ventas, no", async () => {
      const vacia = await mesaAbierta("Vacía", 0), llena = await mesaAbierta("Llena", 2);
      await como(MARTA, "select public.finanzas_cerrar_venta($1)", [vacia]);
      expect((await cuentas(vacia)).estado).toBe("cerrada");
      await actuarComo(db, MARTA);
      await expect(db.query("select public.finanzas_cerrar_venta($1)", [llena])).rejects.toThrow(/contando el dinero/);
      await actuarComo(db, OTRO);
      await expect(db.query("select public.finanzas_cerrar_venta($1)", [llena])).rejects.toThrow(/permiso/);
    });
  });

  describe("lo que quedó de antes de este cambio", () => {
    // Como lo guardaba la base vieja: sin formas, sin máximo y con un cierre por cada vez que se cerró la mesa.
    const vieja = (venta, tipo, monto, extra = {}) => uno(db, `insert into public.finanzas_entregas (iglesia_id, caja_id, venta_id, tipo, monto, de_nombre, para_nombre, firmo, firma, movimiento_id, numero)
      values ($1, $2, $3, $4, $5, 'Marta', 'Tomás', 'Tomás', $6, $7, (select coalesce(max(numero), 0) + 1 from public.finanzas_entregas where iglesia_id = $1)) returning id`, [A, caja, venta, tipo, monto, FIRMA, extra.movimiento || null]);
    const otraVez = () => db.exec(leer("20261223000000_finanzas_sin_huecos.sql"));

    it("el diezmo que se pasó después de entregar todo queda como de cuentas; el que se pasó antes, no", async () => {
      const despues = await mesaAbierta("Diezmo después", 10); await cerrarMesa(despues, 100);
      const antes = await mesaAbierta("Diezmo antes", 10); await cerrarMesa(antes, 100);
      await comoDueno(db);
      await vieja(despues, "tesorero", 100); const d1 = await vieja(despues, "diezmo", 10);
      const d2 = await vieja(antes, "diezmo", 10); await vieja(antes, "tesorero", 90); const r2 = await vieja(antes, "reembolso", 30);
      await otraVez(); await otraVez();
      const formas = Object.fromEntries((await filas(db, "select id, forma from public.finanzas_entregas where id = any($1)", [[d1.id, d2.id, r2.id]])).map((x) => [x.id, x.forma]));
      expect([formas[d1.id], formas[d2.id], formas[r2.id]]).toEqual(["cuentas", "mano", "cuentas"]);
      await comoDueno(db); expect((await uno(db, "select public.wf_venta_en_manos($1) as a, public.wf_venta_en_manos($2) as b", [despues, antes]))).toEqual({ a: "0.00", b: "0.00" });
    });

    it("se había entregado todo aunque hubo compras: no queda una deuda escondida", async () => {
      const mesa = await mesaAbierta("Todo con compras", 10);
      await como(MARTA, "select * from public.finanzas_anotar_gasto_venta($1, 'Masa', 40, p_de_la_venta => true)", [mesa]);
      await cerrarMesa(mesa, 100);
      await comoDueno(db);
      await vieja(mesa, "tesorero", 100);
      await otraVez(); await otraVez();
      expect((await uno(db, "select public.wf_venta_en_manos($1) as a", [mesa])).a).toBe("0.00");
    });

    it("una mesa contada dos veces: se anula cualquiera de los dos cierres y queda bien", async () => {
      for (const cual of ["viejo", "nuevo"]) {
        const antes = await saldo(caja);
        const mesa = await mesaAbierta(`Dos cierres ${cual}`, 10);
        const nuevo = await cerrarMesa(mesa, 100);
        await comoDueno(db);
        const m = await uno(db, "insert into public.finanzas_movimientos (iglesia_id, caja_id, tipo, monto, categoria, numero) values ($1, $2, 'ingreso', 100, 'Dos cierres', (select max(numero) + 1 from public.finanzas_movimientos where iglesia_id = $1)) returning id", [A, caja]);
        const repetido = await vieja(mesa, "mesa", 100, { movimiento: m.id });
        expect(await saldo(caja)).toBe(antes + 200);
        await como(LIDER, "select public.finanzas_anular_entrega($1, 'Estaba dos veces')", [cual === "viejo" ? repetido.id : nuevo.id]);
        if (cual === "nuevo") { expect(await saldo(caja)).toBe(antes); await cerrarMesa(mesa, 100); }
        expect(await saldo(caja)).toBe(antes + 100);
        expect((await cuentas(mesa))).toMatchObject({ enManos: 100, estado: "cerrada" });
      }
    });
  });

  it("dinero que llega tarde: entra aunque la venta esté cerrada (en una mesa abierta, no)", async () => {
    const v = (await como(LIDER, "insert into public.finanzas_ventas (caja_id, nombre, precio, encargado_id) values ($1, 'Rifa', 10, $2) returning id", [caja, MARTA])).id;
    const h = (await uno(db, "insert into public.finanzas_venta_hermanos (venta_id, nombre, cantidad) values ($1, 'Juan', 5) returning id", [v])).id;
    await como(MARTA, "select public.finanzas_cerrar_venta($1)", [v]);
    const recibir = (venta, hermano, extra = "", p = []) => db.query(`select * from public.finanzas_recibir_de_hermano($1, $2, 50, ${extra || "$3, p_firma2 => $3"})`, [venta, hermano, FIRMA, ...p]);
    expect((await recibir(v, h)).rows[0]).toMatchObject({ tipo: "hermano", de_nombre: "Juan" });
    expect((await cuentas(v)).enManos).toBe(50);
    // Lo mandó por el banco: con el número de la boleta y sin su firma.
    await actuarComo(db, MARTA);
    await expect(recibir(v, h, "null, p_firma2 => $3, p_forma => 'banco'")).rejects.toThrow(/número de la boleta/);
    expect((await recibir(v, h, "null, 'Boleta 123', $3, 'banco'")).rows[0]).toMatchObject({ forma: "banco", firma: null, nota: "Boleta 123" });
    const mesa = await mesaAbierta("Con gente", 1);
    const p = (await como(MARTA, "insert into public.finanzas_venta_hermanos (venta_id, nombre) values ($1, 'Ana') returning id", [mesa])).id;
    await expect(recibir(mesa, p)).rejects.toThrow(/se cuenta al cerrarla/);
    await cerrarMesa(mesa, 10);
    expect((await recibir(mesa, p)).rows[0].tipo).toBe("hermano");
    expect((await cuentas(mesa)).enManos).toBe(60);
  });

  describe("anular quita todo lo que venía junto", () => {
    it("el diezmo se anula en las dos cajas, desde cualquiera de sus movimientos", async () => {
      const mesa = await mesaAbierta("Diezmo aparte", 10);
      await cerrarMesa(mesa, 100);
      for (const [quien, cual] of [[LIDER, "movimiento_id"], [TESORERO, "movimiento2_id"]]) {
        const antes = [await saldo(general), await saldo(caja)];
        const e = await como(MARTA, "select * from public.finanzas_pagar_diezmo($1, 10, 'Tomás', $2, $2)", [mesa, FIRMA]);
        expect(e.forma).toBe("mano");
        expect(await cuentas(mesa)).toMatchObject({ enManos: 90, falta: 0 });
        await como(quien, "select public.finanzas_anular_movimiento($1, 'Mal anotado')", [e[cual]]);
        expect([await saldo(general), await saldo(caja)]).toEqual(antes);
        expect(await cuentas(mesa)).toMatchObject({ enManos: 100, falta: 10 });
      }
      // Si el tesorero ya tenía todo, el diezmo solo cambia de caja: no baja lo que falta entregar.
      await como(MARTA, "select * from public.finanzas_entregar_tesorero(null, $1, 100, 'Tomás', $2, p_firma2 => $2)", [mesa, FIRMA]);
      expect((await como(LIDER, "select * from public.finanzas_pagar_diezmo($1, 10, 'Tomás', $2, $2)", [mesa, FIRMA])).forma).toBe("cuentas");
      expect(await cuentas(mesa)).toMatchObject({ enManos: 0, falta: 0 });
    });

    it("anular el gasto de una compra desde Movimientos también anula la compra", async () => {
      const mesa = await mesaAbierta("Con compra", 10);
      await como(MARTA, "select * from public.finanzas_anotar_gasto_venta($1, 'Queso', 30, null, true)", [mesa]);
      await cerrarMesa(mesa, 100);
      expect(await cuentas(mesa)).toMatchObject({ enManos: 70, falta: 7 });
      const g = await como(LIDER, "select movimiento_id from public.finanzas_venta_gastos where venta_id = $1", [mesa]);
      await db.query("select public.finanzas_anular_movimiento($1, 'Era de otra venta')", [g.movimiento_id]);
      expect(await cuentas(mesa)).toMatchObject({ enManos: 100, falta: 10 });
    });
  });

  it("de una caja a otra: hasta lo que hay, con las dos firmas; de Ayuda a necesitados no sale", async () => {
    const antes = [await saldo(general), await saldo(caja)];
    const pasar = (de, a, monto) => db.query("select * from public.finanzas_pasar_entre_cajas($1, $2, $3, '', 'Tomás', $4, $5, 'Para el sonido')", [de, a, monto, FIRMA, FIRMA2]);
    await actuarComo(db, LIDER);
    await expect(pasar(general, caja, 5)).rejects.toThrow(/permiso/);
    await expect(pasar(caja, caja, 5)).rejects.toThrow(/dos cajas distintas/);
    await expect(pasar(caja, general, antes[1] + 1)).rejects.toThrow(/Jóvenes solo tiene/);
    const e = (await pasar(caja, general, 25)).rows[0];
    expect(e).toMatchObject({ tipo: "traspaso", de_nombre: "Lidia", para_nombre: "Tomás", firma: FIRMA, firma2: FIRMA2 });
    expect([await saldo(general), await saldo(caja)]).toEqual([antes[0] + 25, antes[1] - 25]);
    await expect(pasar(ayuda, general, 5)).rejects.toThrow(/solo para ayudar/);
    expect((await pasar(general, ayuda, 10)).rows[0].tipo).toBe("traspaso");
    // Lo anula quien maneja cualquiera de las dos cajas, desde cualquiera de los dos movimientos.
    await como(TESORERO, "select public.finanzas_anular_movimiento($1, 'No era')", [e.movimiento2_id]);
    expect([await saldo(general), await saldo(caja)]).toEqual([antes[0] - 10, antes[1]]);
    expect((await filas(db, "select nombre from public.finanzas_cajas_nombres()")).map((c) => c.nombre)).toEqual(["Caja general", "Jóvenes"]);
  });

  it("darle dinero a una persona deja su firma y sale de la caja", async () => {
    const antes = await saldo(ayuda);
    const dar = (quien, firma2) => como(quien, "select * from public.finanzas_dar_dinero($1, 30, 'Ayuda social', 'Doña Rosa', $2, $3, 'Medicina')", [ayuda, FIRMA, firma2]);
    await expect(dar(LIDER, FIRMA2)).rejects.toThrow(/permiso/);
    await expect(dar(PASTOR, "")).rejects.toThrow(/firma de quien recibe/);
    const e = await dar(PASTOR, FIRMA2);
    expect(e).toMatchObject({ tipo: "salida", de_nombre: "Pastor", para_nombre: "Doña Rosa" });
    expect(await saldo(ayuda)).toBe(antes - 30);
    expect(await uno(db, "select categoria, nota from public.finanzas_movimientos where id = $1", [e.movimiento_id])).toEqual({ categoria: "Ayuda social", nota: "A Doña Rosa · Medicina" });
  });

  it("la caja que prestó para comprar recibe de vuelta lo que puso, y no más", async () => {
    const mesa = await mesaAbierta("Con préstamo", 10);
    const antes = await saldo(general);
    await como(PASTOR, "select * from public.finanzas_inversion_recibir($1, 60, $2, 'Pastor', $3, $3)", [mesa, general, FIRMA]);
    await como(MARTA, "select * from public.finanzas_anotar_gasto_venta($1, 'Pollo', 50, null, false)", [mesa]);
    const inv = await como(LIDER, "select id from public.finanzas_entregas where venta_id = $1 and tipo = 'inversion'", [mesa]);
    await expect(db.query("select public.finanzas_anular_entrega($1, 'x')", [inv.id])).rejects.toThrow(/ya se compró/);
    await cerrarMesa(mesa, 100);
    await como(MARTA, "select * from public.finanzas_inversion_devolver($1, 10, $2, 'Tomás', $3, $3)", [mesa, general, FIRMA]);
    const devolver = (monto) => como(MARTA, "select * from public.finanzas_inversion_reembolsar($1, $2, 'Tomás', $3, $3, p_caja => $4)", [mesa, monto, FIRMA, general]);
    await expect(devolver(51)).rejects.toThrow(/solo se le debe Q 50\.00/);
    await devolver(50);
    expect(await saldo(general)).toBe(antes);
    expect(await cuentas(mesa)).toMatchObject({ enManos: 50, falta: 5 });
    await expect(devolver(1)).rejects.toThrow(/solo se le debe/);
  });

  describe("las compras que se pagaron con otro dinero", () => {
    const entregar = (venta, monto) => como(MARTA, "select * from public.finanzas_entregar_tesorero(null, $1, $2, 'Tomás', $3, p_firma2 => $3)", [venta, monto, FIRMA]);
    const tarde = async (venta, monto) => {
      const h = await como(MARTA, "insert into public.finanzas_venta_hermanos (venta_id, nombre) values ($1, 'Ana') returning id", [venta]);
      await como(MARTA, "select * from public.finanzas_recibir_de_hermano($1, $2, $3, $4, p_firma2 => $4)", [venta, h.id, monto, FIRMA]);
    };

    it("se descuentan, pero puede entregar todo lo que tiene; el dinero que llegue después no se esconde", async () => {
      const mesa = await mesaAbierta("Con compras", 10);
      const g = await como(MARTA, "select * from public.finanzas_anotar_gasto_venta($1, 'Tortillas', 40, p_de_la_venta => true)", [mesa]);
      await cerrarMesa(mesa, 100);
      expect((await cuentas(mesa)).enManos).toBe(60);
      await actuarComo(db, MARTA);
      await expect(entregar(mesa, 100.5)).rejects.toThrow(/solo hay Q 100\.00/);
      const e = await entregar(mesa, 100);
      expect(Number(e.de_mas)).toBe(40);
      expect((await cuentas(mesa)).enManos).toBe(0);
      await tarde(mesa, 15);
      expect((await cuentas(mesa)).enManos).toBe(15);
      // Si la compra se anula después, no aparece dinero que nadie tiene.
      await como(LIDER, "select public.finanzas_anular_gasto_venta($1, 'Era de otra venta')", [g.id]);
      expect((await cuentas(mesa)).enManos).toBe(15);
      // Y si se anula la entrega, vuelve a estar todo en su mano.
      await como(LIDER, "select public.finanzas_anular_entrega($1, 'Se contó mal')", [e.id]);
      expect((await cuentas(mesa)).enManos).toBe(115);
    });

    it("si salieron del dinero de la mesa, el recibo dice lo contado de verdad y no se entrega más que eso", async () => {
      const mesa = await mesaAbierta("Con ingredientes", 10);
      await actuarComo(db, MARTA);
      const cerrar = (hay) => db.query("select * from public.finanzas_cerrar_mesa($1, 100, 'Marta', $2, 30, p_firma2 => $2, p_hay => $3)", [mesa, FIRMA, hay]);
      await expect(cerrar(100.5)).rejects.toThrow(/Revisa cuánto dinero contaste/);
      await expect(cerrar(-1)).rejects.toThrow(/Revisa cuánto dinero contaste/);
      const antes = await saldo(caja);
      await actuarComo(db, MARTA);
      await cerrar(70);
      expect((await cuentas(mesa)).cierre).toMatchObject({ vendido: 100, contado: 100, hay: 70, gasto: 30 });
      expect((await cuentas(mesa)).enManos).toBe(70);
      expect(await saldo(caja)).toBe(antes + 70);
      await expect(entregar(mesa, 71)).rejects.toThrow(/solo hay Q 70\.00/);
      expect(Number((await entregar(mesa, 70)).de_mas)).toBe(0);
      expect((await cuentas(mesa)).enManos).toBe(0);
    });

    it("devolver la inversión cuando ya se entregó todo es solo de cuentas: no tapa lo que llegue después", async () => {
      const mesa = await mesaAbierta("Con inversión", 10);
      await como(PASTOR, "select * from public.finanzas_inversion_recibir($1, 30, $2, 'Tomás', $3, $3)", [mesa, general, FIRMA]);
      await cerrarMesa(mesa, 100);
      await entregar(mesa, 100);
      const e = await como(PASTOR, "select * from public.finanzas_inversion_reembolsar($1, 20, 'Tomás', $2, $2, p_caja => $3)", [mesa, FIRMA, general]);
      expect(e.forma).toBe("cuentas");
      await tarde(mesa, 15);
      expect((await cuentas(mesa)).enManos).toBe(15);
      expect((await como(PASTOR, "select * from public.finanzas_inversion_reembolsar($1, 10, 'Tomás', $2, $2, p_caja => $3)", [mesa, FIRMA, general])).forma).toBe("mano");
      expect((await cuentas(mesa)).enManos).toBe(5);
    });

    it("una compra que se anota después de entregar todo tampoco tapa lo que llegue después", async () => {
      const mesa = await mesaAbierta("Compra olvidada", 10);
      await cerrarMesa(mesa, 100);
      const e = await entregar(mesa, 100);
      const g = await como(MARTA, "select * from public.finanzas_anotar_gasto_venta($1, 'Pollo', 40, p_de_la_venta => true)", [mesa]);
      expect((await cuentas(mesa)).enManos).toBe(0);
      await tarde(mesa, 15);
      expect((await cuentas(mesa)).enManos).toBe(15);
      await como(LIDER, "select public.finanzas_anular_gasto_venta($1, 'Estaba repetida')", [g.id]);
      expect((await cuentas(mesa)).enManos).toBe(15);
      await como(LIDER, "select public.finanzas_anular_entrega($1, 'Se contó mal')", [e.id]);
      expect((await cuentas(mesa)).enManos).toBe(115);
      // Con la venta abierta (varios días) sí se descuenta de lo que entre después.
      const v = (await como(LIDER, "insert into public.finanzas_ventas (caja_id, nombre, precio, encargado_id) values ($1, 'Dos días', 10, $2) returning id", [caja, MARTA])).id;
      await tarde(v, 100); await entregar(v, 100);
      await como(MARTA, "select * from public.finanzas_anotar_gasto_venta($1, 'Pollo', 40, p_de_la_venta => true)", [v]);
      await tarde(v, 100);
      expect((await cuentas(v)).enManos).toBe(60);
    });

    it("nadie marcó los botones: lo vendido es lo que se contó", async () => {
      const mesa = await mesaAbierta("Sin botones", 0);
      await cerrarMesa(mesa, 55);
      expect((await cuentas(mesa)).cierre).toMatchObject({ vendido: 55, contado: 55, hay: 55 });
    });
  });

  it("la ofrenda contada dice quién se la llevó, una sola vez", async () => {
    await actuarComo(db, PASTOR);
    const c = await uno(db, `insert into public.finanzas_conteos (fecha, lineas, contador1, firma1, contador2, firma2) values (current_date, $1, 'Pastor', $2, 'Otro', $2) returning id`,
      [JSON.stringify([{ caja_id: general, categoria: "Ofrenda", monto: 120 }]), FIRMA]);
    await expect(db.query("select public.finanzas_conteo_entregar($1, 'Tomás', $2)", [c.id, FIRMA])).rejects.toThrow(/todavía no está cerrado/);
    await db.query("select public.finanzas_cerrar_conteo($1)", [c.id]);
    await expect(db.query("select public.finanzas_conteo_entregar($1, 'Tomás', '')", [c.id])).rejects.toThrow(/firma de quien se lo lleva/);
    await db.query("select public.finanzas_conteo_entregar($1, 'Tomás', $2)", [c.id, FIRMA2]);
    expect(await uno(db, "select lo_lleva, firma3 from public.finanzas_conteos where id = $1", [c.id])).toEqual({ lo_lleva: "Tomás", firma3: FIRMA2 });
    await expect(db.query("select public.finanzas_conteo_entregar($1, 'Otro', $2)", [c.id, FIRMA])).rejects.toThrow(/ya dice quién/);
    await actuarComo(db, LIDER);
    await expect(db.query("select public.finanzas_conteo_entregar($1, 'Otro', $2)", [c.id, FIRMA])).rejects.toThrow(/permiso/);
  });

  // PGlite no trae Storage: se pone un sustituto mínimo y se corre el archivo real de las reglas de fotos.
  it("fotos: el líder sube y abre las de su caja; la boleta la abre quien la confirma; los demás no", async () => {
    await comoDueno(db);
    await db.exec(`create schema storage; create table storage.objects (bucket_id text, name text); alter table storage.objects enable row level security;
      create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1] $$;
      grant usage on schema storage to authenticated; grant select, insert on storage.objects to authenticated;`);
    await db.exec(leer("20261223000100_finanzas_recibos_caja_storage.sql"));
    const subir = (ruta) => db.query("insert into storage.objects (bucket_id, name) values ('finanzas-recibos', $1)", [ruta]);
    const ver = async (quien) => { await actuarComo(db, quien); return (await filas(db, "select name from storage.objects order by name")).map((x) => x.name); };
    const deCaja = `${A}/cajas/${caja}/a.jpg`, deGeneral = `${A}/cajas/${general}/b.jpg`, vieja = `${A}/vieja.jpg`;
    await actuarComo(db, LIDER);
    await subir(deCaja);
    await expect(subir(deGeneral)).rejects.toThrow();
    await expect(subir(`${A}/suelta.jpg`)).rejects.toThrow();
    await expect(subir(`${B}/cajas/${caja}/c.jpg`)).rejects.toThrow();
    await actuarComo(db, TESORERO);
    await subir(deGeneral);
    await comoDueno(db);
    await subir(vieja);
    expect(await ver(LIDER)).toEqual([deCaja]);
    expect(await ver(OTRO)).toEqual([]);
    // Una foto vieja (en la carpeta de la iglesia) de un movimiento de su caja, y una boleta que le toca confirmar.
    await como(PASTOR, "insert into public.finanzas_movimientos (caja_id, tipo, monto, categoria, recibo_path) values ($1, 'gasto', 5, 'Otro', $2) returning id", [caja, vieja]);
    expect(await ver(LIDER)).toEqual([deCaja, vieja]);
    await como(LIDER, "select * from public.finanzas_entregar_tesorero($1, null, 5, '', p_firma2 => $2, p_forma => 'banco', p_comprobante => $3, p_para_usuario => $4)", [caja, FIRMA, deCaja, OTRO]);
    expect(await ver(OTRO)).toEqual([deCaja]);
  });
});
