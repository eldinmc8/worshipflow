import { describe, expect, it } from "vitest";
import { cuerpoPaddle, desdePaddle, errorDelCupon, finDelDia, limpiarCodigo, resumenCupon, sirvePara, textoPlanes, textoUsos } from "../../../supabase/functions/_shared/cupones.js";
import { leerPedidoPago, opcionesCheckout } from "../paddle.js";
import { enlaceDeCobro, precioDelEnlace } from "../consolaIglesias.js";

// Cupones de descuento desde la consola (Eldin, 2026-12-28): lo que se valida, lo que se le manda a Paddle y cómo se lee.
const bueno = { codigo: "PAUTA25", tipo: "porcentaje", valor: 25, planes: ["iglesia"], pagos: 1, usos: null, vence: null, nota: "" };
const AHORA = Date.parse("2026-12-28T12:00:00Z");
const PRODUCTOS = { ministerio: "pro_min", crecimiento: "pro_cre", iglesia: "pro_igl" };

describe("revisar un cupón antes de crearlo", () => {
  it("acepta uno bien hecho", () => {
    expect(errorDelCupon(bueno, AHORA)).toBeNull();
    expect(errorDelCupon({ ...bueno, tipo: "monto", valor: 10.5, planes: ["ministerio", "crecimiento"], pagos: null, usos: 50, vence: "2027-01-31" }, AHORA)).toBeNull();
  });
  it("rechaza código, valor, planes, pagos, usos o fecha que no sirven", () => {
    for (const malo of [
      { codigo: "AB" }, { codigo: "CON ESPACIO" }, { codigo: "ñandú" },
      { valor: 0 }, { valor: 101 }, { valor: Number.NaN }, { tipo: "monto", valor: 1001 }, { tipo: "monto", valor: 1.005 }, { tipo: "regalo" },
      { planes: [] }, { planes: ["gratis"] },
      { pagos: 0 }, { pagos: 2.5 }, { pagos: 37 }, { usos: 0 },
      { vence: "2026-12-27" }, { vence: "2026-02-30" }, { vence: "mañana" },
    ]) expect(errorDelCupon({ ...bueno, ...malo }, AHORA), JSON.stringify(malo)).toBeTruthy();
  });
  it("hoy todavía vale como fecha de vencimiento (en Guatemala)", () => {
    expect(errorDelCupon({ ...bueno, vence: "2026-12-28" }, Date.parse("2026-12-29T03:00:00Z"))).toBeNull(); // 9 p. m. del 28 en Guatemala
  });
  it("el código queda en mayúsculas, sin espacios ni tildes", () => {
    expect(limpiarCodigo(" pauta enero ")).toBe("PAUTAENERO");
    expect(limpiarCodigo("Año-Nuevo 2027")).toBe("ANONUEVO2027");
    expect(limpiarCodigo("x".repeat(40))).toHaveLength(32);
  });
});

describe("lo que se le manda a Paddle", () => {
  it("porcentaje solo en el primer pago, para los productos de los planes", () => {
    expect(cuerpoPaddle({ ...bueno, planes: ["iglesia", "ministerio"] }, PRODUCTOS)).toEqual({
      description: "Cupón PAUTA25: 25 % de descuento solo en el primer pago, ministerio e iglesia",
      enabled_for_checkout: true, code: "PAUTA25", type: "percentage", amount: "25",
      recur: false, maximum_recurring_intervals: null, usage_limit: null, restrict_to: ["pro_igl", "pro_min"], expires_at: null,
    });
  });
  it("monto en centavos de dólar, por varios pagos, con límite, vencimiento y nota", () => {
    const b = cuerpoPaddle({ ...bueno, tipo: "monto", valor: 10.5, pagos: 3, usos: 20, vence: "2027-01-31", nota: "Iglesia Betel" }, PRODUCTOS);
    expect(b).toMatchObject({ type: "flat", amount: "1050", currency_code: "USD", recur: true, maximum_recurring_intervals: 3, usage_limit: 20, expires_at: "2027-02-01T05:59:59.000Z" });
    expect(b.description).toBe("Cupón PAUTA25: $10.50 de descuento en los primeros 3 pagos, plan iglesia. Iglesia Betel");
  });
  it("en todos los pagos: recurre sin tope", () => {
    expect(cuerpoPaddle({ ...bueno, pagos: null }, PRODUCTOS)).toMatchObject({ recur: true, maximum_recurring_intervals: null });
  });
  it("si falta el producto de un plan, no manda nada", () => {
    expect(() => cuerpoPaddle({ ...bueno, planes: ["crecimiento"] }, { iglesia: "pro_igl" })).toThrow();
  });
  it("el último día vale hasta las 11:59 p. m. de Guatemala", () => {
    expect(finDelDia("2027-01-31")).toBe("2027-02-01T05:59:59.000Z");
  });
});

describe("leer un descuento de Paddle", () => {
  const paddle = { id: "dsc_1", code: "ESPECIAL3", status: "active", type: "flat", amount: "2000", currency_code: "USD", recur: true, maximum_recurring_intervals: 3, usage_limit: null, times_used: 2, restrict_to: ["pri_igl_mensual"], expires_at: null, description: "Plan Iglesia, 3 meses a $9.99" };
  it("con precio o producto, dice el plan y el periodo", () => {
    const c = desdePaddle(paddle, { precios: { pri_igl_mensual: { plan: "iglesia", periodo: "mensual" } } });
    expect(c).toMatchObject({ codigo: "ESPECIAL3", tipo: "monto", valor: 20, pagos: 3, usados: 2, planes: [{ plan: "iglesia", periodo: "mensual" }], otros: false });
    expect(resumenCupon(c)).toBe("$20 de descuento en los primeros 3 pagos");
    expect(textoUsos(c)).toBe("Usado 2 veces");
    expect(desdePaddle({ ...paddle, type: "percentage", amount: "15", recur: false, restrict_to: ["pro_cre"] }, { productos: { pro_cre: "crecimiento" } })).toMatchObject({ tipo: "porcentaje", valor: 15, pagos: 1, planes: [{ plan: "crecimiento", periodo: null }] });
  });
  it("un producto que no es de WorshipFlow no se confunde con «todos los planes»", () => {
    const c = desdePaddle({ ...paddle, restrict_to: ["pro_otro"] });
    expect(c.planes).toEqual([]);
    expect(c.otros).toBe(true);
    expect(sirvePara(c, "iglesia", "mensual")).toBe(false);
  });
});

describe("¿sirve para este pago?", () => {
  const c = { estado: "active", usos: 10, usados: 3, vence: null, planes: [{ plan: "iglesia", periodo: "mensual" }, { plan: "ministerio", periodo: null }], otros: false };
  it("según plan y periodo", () => {
    expect(sirvePara(c, "iglesia", "mensual")).toBe(true);
    expect(sirvePara(c, "iglesia", "anual")).toBe(false);
    expect(sirvePara(c, "ministerio", "anual")).toBe(true);
    expect(sirvePara(c, "crecimiento", "mensual")).toBe(false);
    expect(sirvePara({ ...c, planes: [] }, "crecimiento", "anual")).toBe(true);
  });
  it("no si está desactivado, agotado o vencido", () => {
    expect(sirvePara({ ...c, estado: "archived" }, "iglesia", "mensual")).toBe(false);
    expect(sirvePara({ ...c, usados: 10 }, "iglesia", "mensual")).toBe(false);
    expect(sirvePara({ ...c, vence: "2020-01-01T00:00:00Z" }, "iglesia", "mensual")).toBe(false);
  });
  it("los planes se nombran como en la app", () => {
    expect(textoPlanes(["iglesia", "ministerio"])).toBe("Ministerio e Iglesia");
    expect(textoPlanes(["crecimiento", "ministerio"])).toBe("Ministerio y Crecimiento");
    expect(textoPlanes(["crecimiento"])).toBe("Plan Crecimiento");
    expect(textoPlanes(["iglesia", "ministerio", "crecimiento"])).toBe("Todos los planes");
  });
});

describe("el enlace de pago con cupón", () => {
  const r = { id: "11111111-2222-3333-4444-555555555555", nombre: "Iglesia Betel", plan: "gratis" };
  const cupon = { codigo: "PAUTA25", tipo: "porcentaje", valor: 25, pagos: 1 };
  it("lleva el código y el checkout lo pone solo", () => {
    const enlace = enlaceDeCobro(r, { plan: "crecimiento", anual: false, cupon });
    expect(enlace).toMatch(/plan=crecimiento&periodo=mensual&iglesia=11111111-2222-3333-4444-555555555555&codigo=PAUTA25$/);
    const pedido = leerPedidoPago(enlace.slice(enlace.indexOf("?")));
    expect(pedido.codigo).toBe("PAUTA25");
    expect(opcionesCheckout(pedido).discountCode).toBe("PAUTA25");
    expect(precioDelEnlace(r, { plan: "crecimiento", cupon })).toMatch(/al mes, con 25 % de descuento solo en el primer pago$/);
  });
  it("sin cupón, todo igual que antes", () => {
    expect(enlaceDeCobro(r, { plan: "iglesia" })).not.toMatch(/codigo=/);
    expect(precioDelEnlace(r, { plan: "iglesia" })).toMatch(/al mes$/);
  });
});
