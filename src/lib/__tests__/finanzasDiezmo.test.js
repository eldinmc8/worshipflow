import { describe, expect, it, vi } from "vitest";
vi.mock("../supabaseClient.js", () => ({ supabase: {} }));
import { diezmoDeVenta, resumenInversion, porEntregarAlTesorero, resumenVenta } from "../finanzas.js";

// Diezmo de las ventas (Eldin, 2026-12-18): de la ganancia (lo que entró menos lo gastado) o de lo vendido.
describe("diezmo de una venta", () => {
  const venta = { id: "v1", estado: "cerrada" };
  const entregas = [
    { venta_id: "v1", tipo: "hermano", monto: 300 },
    { venta_id: "v1", tipo: "hermano", monto: 200 },
    { venta_id: "v1", tipo: "diezmo", monto: 20 },
    { venta_id: "v1", tipo: "diezmo", monto: 99, anulada_en: "2026-12-18" },
  ];
  const gastos = [{ venta_id: "v1", monto: 150, de_la_venta: true }];
  const inv = resumenInversion(venta, entregas, gastos);

  it("de la ganancia: 10 % de (500 − 150) = 35; ya se pasaron 20, faltan 15", () => {
    expect(diezmoDeVenta(venta, entregas, inv, { modo: "ganancia", pct: 10 })).toMatchObject({ base: 350, toca: 35, pagado: 20, falta: 15 });
  });
  it("de lo vendido: 10 % de 500 = 50", () => {
    expect(diezmoDeVenta(venta, entregas, inv, { modo: "vendido", pct: 10 })).toMatchObject({ base: 500, toca: 50, falta: 30 });
  });
  it("si la iglesia no da diezmo de ventas no se pide nada", () => {
    expect(diezmoDeVenta(venta, entregas, inv, { modo: "no", pct: 10 })).toMatchObject({ toca: 0, falta: 0 });
  });
  it("con pérdida no hay diezmo", () => {
    const i2 = resumenInversion(venta, entregas, [{ venta_id: "v1", monto: 900, de_la_venta: true }]);
    expect(diezmoDeVenta(venta, entregas, i2, { modo: "ganancia", pct: 10 })).toMatchObject({ base: 0, toca: 0, falta: 0 });
  });
  it("lo que ya se pasó de diezmo ya no está por entregar al tesorero", () => {
    expect(porEntregarAlTesorero(venta, entregas, gastos)).toBe(330);
    expect(resumenVenta({ id: "v1" }, [], entregas).enManos).toBe(480);
  });
});
