import { describe, expect, it, vi } from "vitest";
vi.mock("../supabaseClient.js", () => ({ supabase: {} }));
import { leerMonto, formatoMonto, resumenPeriodo, saldosPorCaja, faltaParaCerrar, totalConteo, lineasIniciales, rangoMes, categoriasUsadas, ordenarCajas } from "../finanzas.js";
import { pdfInforme, pdfComprobante, textoPdf } from "../finanzasPdf.js";

const G = "general", A = "ayuda";
const movs = [
  { id: 1, numero: 1, caja_id: G, tipo: "ingreso", monto: 1000, categoria: "Diezmo", fecha: "2026-11-29" },
  { id: 2, numero: 2, caja_id: G, tipo: "ingreso", monto: 500, categoria: "Ofrenda", fecha: "2026-12-06" },
  { id: 3, numero: 3, caja_id: G, tipo: "gasto", monto: 640, categoria: "Luz", fecha: "2026-12-12" },
  { id: 4, numero: 4, caja_id: A, tipo: "ingreso", monto: 150, categoria: "Ofrenda de amor", fecha: "2026-12-13" },
  { id: 5, numero: 5, caja_id: G, tipo: "gasto", monto: 999, categoria: "Renta", fecha: "2026-12-10", anulado_en: "2026-12-10T10:00:00Z" },
];

describe("finanzas: montos", () => {
  it("lee lo que escribe la gente", () => {
    expect(leerMonto("1,200")).toBe(1200);
    expect(leerMonto("1,200.50")).toBe(1200.5);
    expect(leerMonto("1.200,50")).toBe(1200.5);
    expect(leerMonto("Q 35")).toBe(35);
    expect(leerMonto("12.5")).toBe(12.5);
    expect(leerMonto("")).toBeNull();
    expect(leerMonto("0")).toBeNull();
  });
  it("da formato con la moneda", () => {
    expect(formatoMonto(1234.5, "Q")).toBe("Q 1,234.50");
    expect(formatoMonto(-20, "$")).toBe("− $ 20.00");
  });
});

describe("finanzas: resumen", () => {
  it("cuenta el mes sin lo anulado y con el saldo anterior", () => {
    const r = resumenPeriodo(movs, rangoMes(2026, 11));
    expect(r).toMatchObject({ entro: 650, salio: 640, saldoAnterior: 1000, saldoFinal: 1010 });
    expect(r.ingresos.map((x) => x.categoria)).toEqual(["Ofrenda", "Ofrenda de amor"]);
    expect(r.porCaja).toEqual({ general: 860, ayuda: 150 });
    expect(r.movimientos[0].id).toBe(4);
  });
  it("una sola caja", () => {
    const r = resumenPeriodo(movs, { ...rangoMes(2026, 11), cajaIds: [A] });
    expect(r).toMatchObject({ entro: 150, salio: 0, saldoFinal: 150 });
  });
  it("saldo actual por caja", () => {
    expect(saldosPorCaja(movs)).toEqual({ general: 860, ayuda: 150 });
  });
  it("cajas: general y ayuda primero", () => {
    expect(ordenarCajas([{ tipo: "otra", nombre: "B" }, { tipo: "ayuda", nombre: "Z" }, { tipo: "general", nombre: "Y" }]).map((c) => c.tipo)).toEqual(["general", "ayuda", "otra"]);
  });
  it("ofrece las categorías propias ya usadas", () => {
    expect(categoriasUsadas([...movs, { tipo: "gasto", categoria: "Sonido" }], "gasto")).toEqual(["Sonido"]);
  });
});

describe("finanzas: conteo", () => {
  const cajas = [{ id: G, tipo: "general" }, { id: A, tipo: "ayuda" }];
  it("arranca con diezmos, ofrendas y ofrenda de amor", () => {
    expect(lineasIniciales(cajas).map((l) => [l.caja_id, l.categoria])).toEqual([[G, "Diezmo"], [G, "Ofrenda"], [A, "Ofrenda de amor"]]);
  });
  it("pide montos, dos personas distintas y dos firmas", () => {
    const lineas = [{ monto: "860" }, { monto: "320.5" }];
    expect(totalConteo(lineas)).toBe(1180.5);
    expect(faltaParaCerrar({ lineas: [] })).toMatch(/monto/);
    expect(faltaParaCerrar({ lineas, contador1: "Ana", contador2: "" })).toMatch(/nombres/);
    expect(faltaParaCerrar({ lineas, contador1: "Ana", contador2: "ana " })).toMatch(/distintas/);
    expect(faltaParaCerrar({ lineas, contador1: "Ana", contador2: "José", firma1: "x" })).toMatch(/firmas/);
    expect(faltaParaCerrar({ lineas, contador1: "Ana", contador2: "José", firma1: "x", firma2: "y" })).toBeNull();
  });
});

describe("finanzas: PDF", () => {
  it("el texto del PDF no lleva signos que la letra no tiene", () => {
    expect(textoPdf("− ₡ 5 🙏 Iglesia Jesús")).toBe("- CRC 5  Iglesia Jesús");
  });
  it("arma el informe y el comprobante", async () => {
    const resumen = resumenPeriodo(movs, rangoMes(2026, 11));
    const inf = await pdfInforme({ iglesia: "Iglesia de prueba", moneda: "Q", periodo: "Diciembre 2026", resumen, cajas: [{ id: G, nombre: "Caja general" }, { id: A, nombre: "Ayuda a necesitados" }] });
    expect(inf.size).toBeGreaterThan(2000);
    const comp = await pdfComprobante({ iglesia: "Iglesia de prueba", moneda: "Q", movimiento: movs[2], caja: { nombre: "Caja general" }, anotadoPor: "Tesorero" });
    expect(comp.size).toBeGreaterThan(1500);
  });
});

describe("resumenVenta", async () => {
  const { resumenVenta } = await import("../finanzas.js");
  it("cuenta lo de cada hermano, la meta, lo entregado al tesorero y lo que queda en manos del encargado", () => {
    const venta = { id: "v", precio: 10 };
    const hermanos = [{ id: "j", venta_id: "v", nombre: "Juan", cantidad: 20 }, { id: "a", venta_id: "v", nombre: "ana", cantidad: 15 }, { id: "x", venta_id: "otra", nombre: "X", cantidad: 5 }];
    const entregas = [
      { venta_id: "v", tipo: "hermano", hermano_id: "j", monto: "200" },
      { venta_id: "v", tipo: "hermano", hermano_id: "a", monto: "50" },
      { venta_id: "v", tipo: "hermano", hermano_id: "a", monto: "30", anulada_en: "2026-12-16" },
      { venta_id: "v", tipo: "tesorero", monto: "180" },
    ];
    const r = resumenVenta(venta, hermanos, entregas);
    expect(r.hermanos.map((h) => h.nombre)).toEqual(["ana", "Juan"]);
    expect(r.hermanos[0]).toMatchObject({ meta: 150, entrego: 50, falta: 100, completo: false });
    expect(r.hermanos[1]).toMatchObject({ meta: 200, entrego: 200, falta: 0, completo: true });
    expect(r).toMatchObject({ juntado: 250, meta: 350, alTesorero: 180, enManos: 70, cantidad: 35 });
  });
  it("sin precio no hay meta ni 'falta'", () => {
    const r = resumenVenta({ id: "v" }, [{ id: "j", venta_id: "v", nombre: "Juan", cantidad: 0 }], []);
    expect(r.hermanos[0]).toMatchObject({ meta: 0, falta: 0, completo: false });
  });
});

describe("venta en mesa", async () => {
  const { totalMesa, limpiarProductos, ultimaMesa } = await import("../finanzas.js");
  it("suma lo vendido por producto y deja fuera productos sin precio", () => {
    const productos = limpiarProductos([{ nombre: " Tostada ", precio: "5" }, { nombre: "Atol", precio: "6.50" }, { nombre: "Sin precio", precio: "" }]);
    expect(productos.map((p) => [p.nombre, p.precio])).toEqual([["Tostada", 5], ["Atol", 6.5]]);
    const v = { productos, vendido: { [productos[0].id]: 4, [productos[1].id]: 2 } };
    expect(totalMesa(v)).toMatchObject({ total: 33, piezas: 6 });
  });
  it("trae los productos de la última mesa de esa caja", () => {
    const ventas = [
      { modo: "mesa", caja_id: "a", productos: [{ id: "1" }], creado_en: "2026-12-02" },
      { modo: "mesa", caja_id: "a", productos: [{ id: "2" }], creado_en: "2026-12-09" },
      { modo: "mesa", caja_id: "b", productos: [{ id: "3" }], creado_en: "2026-12-15" },
      { modo: "hermanos", caja_id: "a", creado_en: "2026-12-16" },
    ];
    expect(ultimaMesa(ventas, "a").productos[0].id).toBe("2");
    expect(ultimaMesa(ventas, "c")).toBeNull();
  });
});

describe("venta por pedidos", async () => {
  const { resumenPedidos, textoWhatsAppPedidos } = await import("../finanzas.js");
  const venta = { id: "v", nombre: "Almuerzos", productos: [{ id: "al", nombre: "Almuerzo", precio: 25 }, { id: "ta", nombre: "Tamal", precio: 10 }] };
  const hermanos = [{ id: "j", venta_id: "v", nombre: "Juan" }, { id: "a", venta_id: "v", nombre: "Ana" }];
  const pedidos = [
    { id: "1", venta_id: "v", cliente: "Doña Marta", lineas: { al: 2, ta: 3 }, total: 80, pagado_en: "x", cobro_id: "j", entregado_en: "x", entrega_id: "j" },
    { id: "2", venta_id: "v", cliente: "Don José", lineas: { al: 1 }, total: 25 },
    { id: "3", venta_id: "v", cliente: "Anulado", lineas: { al: 9 }, total: 225, anulado_en: "x" },
  ];
  const entregas = [{ venta_id: "v", tipo: "hermano", hermano_id: "j", monto: 50 }];
  it("cuenta qué preparar, lo cobrado, lo que falta y quién tiene dinero", () => {
    const r = resumenPedidos(venta, pedidos, hermanos, entregas);
    expect(r.preparar.map((p) => [p.nombre, p.cantidad])).toEqual([["Almuerzo", 3], ["Tamal", 3]]);
    expect(r).toMatchObject({ total: 105, cobrado: 80, porCobrar: 25 });
    expect(r.sinPagar.map((p) => p.cliente)).toEqual(["Don José"]);
    expect(r.personas.map((h) => [h.nombre, h.tiene])).toEqual([["Ana", 0], ["Juan", 30]]);
  });
  it("arma la lista para WhatsApp", () => {
    const t = textoWhatsAppPedidos(venta, resumenPedidos(venta, pedidos, hermanos, entregas), "Q");
    expect(t).toContain("• 3 Almuerzo");
    expect(t).toContain("1. Doña Marta: 2 Almuerzo, 3 Tamal = Q 80.00 · lo lleva Juan (entregado, pagado)");
    expect(t).toContain("2. Don José: 1 Almuerzo = Q 25.00 (FALTA PAGAR)");
    expect(t).not.toContain("Anulado");
  });
});

describe("resumenInversion (Eldin, 2026-12-18)", async () => {
  const { resumenInversion, firmasDeEntrega } = await import("../finanzas.js");
  const { pdfResumenVenta, pdfReciboEntrega } = await import("../finanzasPdf.js");
  const venta = { id: "v", nombre: "Almuerzos" };
  const entregas = [
    { id: 1, numero: 1, venta_id: "v", tipo: "inversion", monto: 500, origen_caja_id: "g", de_nombre: "Tesorero", para_nombre: "Ana", firma: "E", firma2: "R" },
    { id: 2, numero: 2, venta_id: "v", tipo: "inversion", monto: 200, origen_caja_id: null, de_nombre: "Juan", para_nombre: "Ana" },
    { id: 3, numero: 3, venta_id: "v", tipo: "devolucion", monto: 90, origen_caja_id: "g", de_nombre: "Ana", para_nombre: "Tesorero" },
    { id: 4, numero: 4, venta_id: "v", tipo: "hermano", monto: 900, de_nombre: "Ana", para_nombre: "Ana" },
    { id: 5, numero: 5, venta_id: "v", tipo: "devolucion", monto: 10, origen_caja_id: null, de_nombre: "Ana", para_nombre: "juan " },
    { id: 6, numero: 6, venta_id: "v", tipo: "inversion", monto: 999, origen_caja_id: "g", de_nombre: "X", anulada_en: "2026-12-18" },
  ];
  const gastos = [{ id: "a", venta_id: "v", descripcion: "Pollo", monto: 400 }, { id: "b", venta_id: "v", descripcion: "Arroz", monto: 200 }, { id: "c", venta_id: "v", descripcion: "Error", monto: 5, anulado_en: "x" }];
  it("cuenta lo recibido, gastado, lo que sobra, lo que se le debe al hermano y la ganancia", () => {
    const r = resumenInversion(venta, entregas, gastos);
    expect(r).toMatchObject({ invertido: 700, gastado: 600, devuelto: 100, enManos: 0, entro: 900, ganancia: 300 });
    expect(r.seDebe).toEqual([expect.objectContaining({ persona: "Juan", puso: 200, devuelto: 10, puedeVolver: 190 })]);
    expect(r.origenes.find((o) => o.cajaId === "g")).toMatchObject({ puso: 500, devuelto: 90 });
  });
  it("un gasto pagado con lo que entró de la venta no baja lo que sobra de la inversión", () => {
    const r = resumenInversion(venta, entregas.slice(0, 1), [{ id: "x", venta_id: "v", descripcion: "Gas", monto: 25, de_la_venta: true }, { id: "y", venta_id: "v", descripcion: "Pollo", monto: 100 }]);
    expect(r).toMatchObject({ gastado: 125, enManos: 400 });
  });
  it("en pedidos cuenta lo cobrado aunque todavía no se pase a la caja", () => {
    const r = resumenInversion(venta, entregas.slice(0, 1), [{ id: "y", venta_id: "v", descripcion: "Pollo", monto: 480 }, { id: "z", venta_id: "v", descripcion: "Carbón", monto: 50, de_la_venta: true }], 1000);
    expect(r).toMatchObject({ entro: 1000, gastado: 530, ganancia: 470 });
  });
  it("divide un gasto: primero lo que sobra de la inversión y el resto de la venta", async () => {
    const { dividirGasto } = await import("../finanzas.js");
    expect(dividirGasto(50, 20)).toEqual({ deInversion: 20, deVenta: 30 });
    expect(dividirGasto(10, 20)).toEqual({ deInversion: 10, deVenta: 0 });
    expect(dividirGasto(50, 0)).toEqual({ deInversion: 0, deVenta: 50 });
  });
  it("en una entrega de inversión, firma es de quien entrega", () => {
    expect(firmasDeEntrega(entregas[0])).toEqual({ entrega: { nombre: "Tesorero", firma: "E" }, recibe: { nombre: "Ana", firma: "R" } });
  });
  it("arma el PDF del resumen y el recibo", async () => {
    const r = resumenInversion(venta, entregas, gastos);
    expect((await pdfResumenVenta({ iglesia: "Iglesia", moneda: "Q", venta, caja: { nombre: "Caja general" }, resumen: r, nombreCaja: () => "Caja general" })).size).toBeGreaterThan(1500);
    expect((await pdfReciboEntrega({ iglesia: "Iglesia", moneda: "Q", entrega: entregas[0], venta, caja: { nombre: "Caja general" } })).size).toBeGreaterThan(1500);
  });
});

describe("porEntregarAlTesorero (prueba de todos los flujos, 2026-12-18)", async () => {
  const { porEntregarAlTesorero } = await import("../finanzas.js");
  it("resta lo que se pagó con el dinero de la venta y lo ya entregado", () => {
    const venta = { id: "v" };
    const entregas = [
      { venta_id: "v", tipo: "hermano", monto: 225 },
      { venta_id: "v", tipo: "inversion", monto: 200 },
      { venta_id: "v", tipo: "reembolso", monto: 150 },
      { venta_id: "v", tipo: "tesorero", monto: 10 },
      { venta_id: "v", tipo: "hermano", monto: 99, anulada_en: "2026-12-18" },
    ];
    const gastos = [{ venta_id: "v", monto: 60, de_la_venta: true }, { venta_id: "v", monto: 150 }, { venta_id: "v", monto: 5, de_la_venta: true, anulado_en: "x" }];
    expect(porEntregarAlTesorero(venta, entregas, gastos)).toBe(5);
  });
  it("en la mesa cuenta el cierre y quita los ingredientes", () => {
    const venta = { id: "m", cierre: { contado: 25, gasto: 5 } };
    expect(porEntregarAlTesorero(venta, [{ venta_id: "m", tipo: "mesa", monto: 25 }], [])).toBe(20);
    expect(porEntregarAlTesorero(venta, [{ venta_id: "m", tipo: "mesa", monto: 25 }, { venta_id: "m", tipo: "tesorero", monto: 20 }], [])).toBe(0);
  });
});
