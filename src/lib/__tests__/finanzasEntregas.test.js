import { describe, expect, it, vi } from "vitest";
vi.mock("../supabaseClient.js", () => ({ supabase: {} }));
import {
  categoriasUsadas, conteosSinEntregar, cuentaDeMesa, diaDe, diezmoDeVenta, dineroPendiente, entregasDelMes, esAvisoDeFinanzas, personaPorNombre,
  porEntregarAlTesorero, quienesReciben, quienTiene, rangoMes, resumenInversion, resumenPeriodo, sacadoAlCerrar, topePorEntregar, ventasTerminadasSinDiezmo,
} from "../finanzas.js";
import { pdfReciboEntrega } from "../finanzasPdf.js";

// Finanzas sin huecos (Eldin, 2026-12-23): entregar el dinero en cualquier circunstancia. Lo que hace la base va en finanzasSinHuecosRls.
const cajas = [{ id: "g", tipo: "general", nombre: "Caja general" }, { id: "j", tipo: "grupo", nombre: "Jóvenes" }];

describe("cerrar la mesa: cuánto debe haber", () => {
  it("si las compras salieron de ese dinero, ya no está en la mesa", () => {
    expect(cuentaDeMesa({ total: 300, compras: 80, extra: 20 })).toMatchObject({ pagado: 100, sacado: 100, debe: 200, hay: 200, entro: 300, diferencia: 0 });
  });
  it("si se pagaron con otro dinero, debe estar todo", () => {
    expect(cuentaDeMesa({ total: 300, compras: 100, conEsteDinero: false, hay: 290 })).toMatchObject({ sacado: 0, debe: 300, entro: 290, diferencia: -10 });
  });
  it("las compras gastaron todo: hay cero y entró lo que se vendió", () => {
    expect(cuentaDeMesa({ total: 50, compras: 80 })).toMatchObject({ sacado: 50, debe: 0, hay: 0, entro: 50 });
  });
  it("sin tocar los botones se le cree a lo que se contó", () => {
    expect(cuentaDeMesa({ total: 0, compras: 40, hay: 60 })).toMatchObject({ sacado: 40, entro: 100 });
  });
  it("una mesa que se cerró antes de este cambio no tiene nada sacado", () => {
    expect(sacadoAlCerrar({ contado: 300, gasto: 100 })).toBe(0);
    expect(sacadoAlCerrar({ contado: 300, hay: 200 })).toBe(100);
    expect(sacadoAlCerrar(null)).toBe(0);
  });
});

describe("cuánto se puede entregar", () => {
  const venta = { id: "v" };
  const compra = [{ venta_id: "v", monto: 40, de_la_venta: true }];
  it("se descuentan las compras, pero puede entregar todo lo que tiene en la mano", () => {
    const e = [{ venta_id: "v", tipo: "hermano", monto: 100 }];
    expect([porEntregarAlTesorero(venta, e, compra), topePorEntregar(venta, e)]).toEqual([60, 100]);
  });
  it("si entregó todo (las compras se pagaron con otro dinero), lo que llegue después no se esconde", () => {
    const e = [{ venta_id: "v", tipo: "hermano", monto: 100 }, { venta_id: "v", tipo: "tesorero", monto: 100, de_mas: 40 }];
    expect(porEntregarAlTesorero(venta, e, compra)).toBe(0);
    expect(porEntregarAlTesorero(venta, [...e, { venta_id: "v", tipo: "hermano", monto: 15 }], compra)).toBe(15);
  });
  it("el diezmo que ya tenía el tesorero solo cambia de caja: no baja lo que tiene quien vendió", () => {
    const e = (forma) => [{ venta_id: "v", tipo: "hermano", monto: 100 }, { venta_id: "v", tipo: "tesorero", monto: 90 }, { venta_id: "v", tipo: "diezmo", monto: 10, forma }];
    expect(topePorEntregar(venta, e("cuentas"))).toBe(10);
    expect(topePorEntregar(venta, e("mano"))).toBe(0);
  });
});

describe("dinero por entregar (portada)", () => {
  const ventas = [
    { id: "a", nombre: "Tostadas", modo: "mesa", estado: "cerrada", caja_id: "j", encargado_id: "marta", cierre: { contado: 300, hay: 200, gasto: 0 } },
    { id: "b", nombre: "Rifa", modo: "hermanos", estado: "abierta", caja_id: "j", encargado_id: "marta" },
    { id: "c", nombre: "Cena", modo: "pedidos", estado: "cerrada", caja_id: "j", productos: [{ id: "p", nombre: "Plato", precio: 25 }] },
    { id: "d", nombre: "Atol", modo: "hermanos", estado: "cerrada", caja_id: "j" },
    { id: "e", nombre: "Bazar", modo: "hermanos", estado: "cerrada", caja_id: "j" },
  ];
  const datos = {
    ventas, hermanos: [{ id: "h", venta_id: "c", nombre: "Pedro" }], gastos: [{ venta_id: "a", monto: 100, de_la_venta: true }],
    pedidos: [{ id: "1", venta_id: "c", lineas: { p: 1 }, total: 25, pagado_en: "x", cobro_id: "h" }],
    entregas: [
      { numero: 1, venta_id: "a", tipo: "mesa", monto: 300, para_nombre: "Marta" },
      { numero: 2, venta_id: "b", tipo: "hermano", monto: 50, para_nombre: "Lidia" },
      { numero: 3, venta_id: "d", tipo: "hermano", monto: 40, para_nombre: "Lidia" }, { numero: 4, venta_id: "d", tipo: "tesorero", monto: 40, diezmo: 4, para_nombre: "Tomás" },
      { numero: 5, venta_id: "e", tipo: "hermano", monto: 80, para_nombre: "Lidia" }, { numero: 6, venta_id: "e", tipo: "tesorero", monto: 80, para_nombre: "Tomás" },
    ],
  };
  const lista = dineroPendiente({ datos, cajas, diezmo: { modo: "ganancia", pct: 10 }, miembros: [{ id: "marta", nombre: "Marta" }] });
  it("primero las cerradas, en orden alfabético, y sin las que ya se entregaron", () => {
    expect(lista.map((x) => x.venta.nombre)).toEqual(["Bazar", "Cena", "Tostadas", "Rifa"]);
  });
  it("dice cuánto y quién lo tiene", () => {
    const de = Object.fromEntries(lista.map((x) => [x.venta.id, x]));
    expect(de.a).toMatchObject({ enManos: 200, quien: "Marta", diezmoFalta: 20 });
    expect(de.b).toMatchObject({ enManos: 50, quien: "Lidia", abierta: true });
    expect(de.c.sinRecoger).toEqual([{ id: "h", nombre: "Pedro", monto: 25 }]);
    expect(de.e).toMatchObject({ enManos: 0, quien: "Tomás", diezmoFalta: 8 }); // ya entregado: el diezmo lo pasa el tesorero
  });
  it("lo depositado en el banco no lo tiene ninguna persona", () => {
    const e = [{ numero: 1, venta_id: "a", tipo: "mesa", para_nombre: "Marta" }, { numero: 2, venta_id: "a", tipo: "tesorero", forma: "banco", para_nombre: "Cuenta de la iglesia" }];
    expect(quienTiene({ id: "a" }, e, { entregado: true })).toBe("Marta");
  });
});

describe("diezmo de las ventas", () => {
  const venta = { id: "v", estado: "cerrada", caja_id: "j" };
  const entregas = [{ venta_id: "v", tipo: "hermano", monto: 200 }, { venta_id: "v", tipo: "tesorero", monto: 150, diezmo: 15 }];
  const inv = resumenInversion(venta, entregas, []);
  it("cuenta el que se incluyó al entregarle al tesorero", () => {
    expect(diezmoDeVenta(venta, entregas, inv, { modo: "ganancia", pct: 10 })).toMatchObject({ toca: 20, pagado: 15, falta: 5 });
  });
  it("una venta marcada como que no da diezmo no pide nada", () => {
    expect(diezmoDeVenta({ ...venta, sin_diezmo: true }, entregas, inv, { modo: "ganancia", pct: 10 })).toMatchObject({ toca: 0, falta: 0, pagado: 15 });
  });
  it("al activarlo pregunta solo por ventas terminadas, con dinero y que nunca dieron", () => {
    const v = (id, mas) => ({ id, estado: "cerrada", caja_id: "j", ...mas });
    const ventas = [v("si"), v("abierta", { estado: "abierta" }), v("no-da", { sin_diezmo: true }), v("general", { caja_id: "g" }), v("sin-dinero"), v("ya-dio")];
    const con = ["si", "abierta", "no-da", "general", "ya-dio"].map((id) => ({ venta_id: id, tipo: "hermano", monto: 10 }));
    expect(ventasTerminadasSinDiezmo({ ventas, entregas: [...con, { venta_id: "ya-dio", tipo: "tesorero", monto: 10, diezmo: 1 }] }, cajas).map((x) => x.id)).toEqual(["si"]);
  });
});

describe("lo que solo cambia de caja no es dinero nuevo", () => {
  const movs = [
    { id: 1, caja_id: "j", tipo: "ingreso", monto: 200, categoria: "Rifa", fecha: "2026-12-10" },
    { id: 2, caja_id: "j", tipo: "gasto", monto: 20, categoria: "Diezmo de ventas", fecha: "2026-12-10" },
    { id: 3, caja_id: "g", tipo: "ingreso", monto: 20, categoria: "Diezmo de ventas", fecha: "2026-12-10" },
  ];
  it("viendo toda la iglesia no se suma dos veces", () => {
    expect(resumenPeriodo(movs, rangoMes(2026, 11))).toMatchObject({ entro: 200, salio: 0, saldoFinal: 200, entreCajas: 20 });
  });
  it("viendo una sola caja sí entra o sí sale", () => {
    expect(resumenPeriodo(movs, { ...rangoMes(2026, 11), cajaIds: ["g"] })).toMatchObject({ entro: 20, salio: 0, entreCajas: 0 });
    expect(resumenPeriodo(movs, { ...rangoMes(2026, 11), cajaIds: ["j"] })).toMatchObject({ entro: 200, salio: 20, saldoFinal: 180 });
  });
  it("no ofrece como categoría de un toque lo que la app pone sola", () => {
    const m = ["Rifa", "Paso entre cajas", "Sonido"].map((categoria) => ({ tipo: "ingreso", categoria }));
    expect(categoriasUsadas(m, "ingreso", [{ nombre: "Rifa" }])).toEqual(["Sonido"]);
  });
});

describe("personas, fechas y avisos", () => {
  const miembros = [{ id: "t", nombre: "Tomás Ruiz" }, { id: "l", nombre: "Lidia Paz" }, { id: "x", nombre: "Ana Toj" }, { id: "y", nombre: "ana toj" }];
  it("a quién entregar: tesorero del grupo, el de la iglesia y el líder, sin repetir", () => {
    const r = quienesReciben({ caja: { tipo: "grupo", tesorero_id: "t" }, tesorero: { id: "t", nombre: "Tomás Ruiz" }, liderId: "l", miembros });
    expect(r.map((p) => [p.nombre, p.papel])).toEqual([["Tomás Ruiz", "tesorero del grupo"], ["Lidia Paz", "líder del grupo"]]);
    expect(quienesReciben({ miembros })).toEqual([]);
  });
  it("un nombre escrito avisa solo si es de una persona, no de dos", () => {
    expect(personaPorNombre(miembros, " tomás ruiz ")?.id).toBe("t");
    expect(personaPorNombre(miembros, "Ana Toj")).toBeNull();
    expect(personaPorNombre(miembros, "")).toBeNull();
  });
  it("un recibo del domingo en la noche es del domingo", () => {
    expect(diaDe(new Date(2026, 11, 20, 23, 30).toISOString())).toBe("2026-12-20");
    expect(diaDe(null)).toBe("");
  });
  it("entregas del mes: solo dinero que cambió de manos, la última primero", () => {
    const dia = (d) => new Date(2026, 11, d, 12).toISOString();
    const e = [{ numero: 1, tipo: "tesorero", caja_id: "j", creado_en: dia(5) }, { numero: 2, tipo: "hermano", caja_id: "j", creado_en: dia(6) }, { numero: 3, tipo: "traspaso", caja_id: "g", origen_caja_id: "j", creado_en: dia(7) },
      { numero: 4, tipo: "salida", caja_id: "g", creado_en: dia(8) }, { numero: 5, tipo: "tesorero", caja_id: "j", creado_en: new Date(2026, 10, 30, 12).toISOString() }];
    expect(entregasDelMes(e, rangoMes(2026, 11)).map((x) => x.numero)).toEqual([4, 3, 1]);
    expect(entregasDelMes(e, { ...rangoMes(2026, 11), cajaId: "j" }).map((x) => x.numero)).toEqual([3, 1]);
  });
  it("la ofrenda sin entregar: solo de los últimos días y con la base nueva", () => {
    const c = [{ id: 1, estado: "cerrado", fecha: "2026-12-20", lleva_en: null }, { id: 2, estado: "cerrado", fecha: "2026-12-20", lleva_en: "x" }, { id: 3, estado: "cerrado", fecha: "2026-12-01", lleva_en: null }, { id: 4, estado: "cerrado", fecha: "2026-12-20" }, { id: 5, estado: "abierto", fecha: "2026-12-20", lleva_en: null }];
    expect(conteosSinEntregar(c, "2026-12-23").map((x) => x.id)).toEqual([1]);
  });
  it("los avisos de dinero abren Finanzas; los demás no", () => {
    expect(["Confirma el dinero que recibiste", "Te toca cobrar en Rifa", "Te asignaron a un evento", ""].map(esAvisoDeFinanzas)).toEqual([true, true, false, false]);
  });
});

describe("recibo en PDF", () => {
  const texto = async (entrega) => (await pdfReciboEntrega({ iglesia: "Iglesia", moneda: "Q", entrega: { numero: 1, monto: 100, de_nombre: "Marta", para_nombre: "Tomas", creado_en: "2026-12-20T12:00:00Z", ...entrega }, venta: { nombre: "Rifa" }, caja: { nombre: "Jovenes" }, cajaDestino: "Caja general" })).text();
  it("entregarle al tesorero no dice que el dinero pasó de caja; un paso entre cajas sí", async () => {
    const tesorero = await texto({ tipo: "tesorero", diezmo: 10 });
    expect(tesorero).not.toMatch(/\(Pas. a\)/);
    expect(tesorero).toContain("de esta entrega pasaron a la Caja general");
    expect(await texto({ tipo: "traspaso" })).toMatch(/\(Pas. a\)/);
  });
});
