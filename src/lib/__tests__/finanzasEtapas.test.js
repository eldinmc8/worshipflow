import { describe, expect, it, vi } from "vitest";
vi.mock("../supabaseClient.js", () => ({ supabase: {} }));
import { estadoEtapas, etapasDe } from "../finanzas.js";

// Venta por etapas (Eldin, 2026-12-18): Planificar → Comprar → Vender → Cerrar → Entregar.
const caja = { id: "c1", tipo: "grupo" };
const vacio = { entregas: [], gastos: [], pedidos: [], hermanos: [] };
const pedidos = (estado = "abierta") => ({ id: "v1", modo: "pedidos", estado, caja_id: "c1", productos: [{ id: "a", nombre: "Tamal", precio: 10 }] });

describe("etapas de una venta", () => {
  it("cada hermano vende no tiene Comprar ni Cerrar", () => {
    expect(etapasDe("hermanos")).toEqual(["planificar", "vender", "entregar"]);
    expect(etapasDe("pedidos")).toHaveLength(5);
  });

  it("una venta nueva empieza en Comprar y pasa a Vender al tocar Siguiente o al anotar un pedido", () => {
    expect(estadoEtapas({ venta: pedidos(), datos: vacio, caja }).actual).toBe("comprar");
    expect(estadoEtapas({ venta: pedidos(), datos: vacio, caja, paso: "vender" }).actual).toBe("vender");
    const datos = { ...vacio, pedidos: [{ id: "p1", venta_id: "v1", lineas: { a: 2 }, total: 20 }] };
    expect(estadoEtapas({ venta: pedidos(), datos, caja }).actual).toBe("vender");
  });

  it("en pedidos, Cerrar pasa con la venta abierta y pide recoger el dinero de quien cobró", () => {
    const datos = { ...vacio, hermanos: [{ id: "h1", venta_id: "v1", nombre: "Ana" }], pedidos: [{ id: "p1", venta_id: "v1", lineas: { a: 2 }, total: 20, pagado_en: "x", cobro_id: "h1" }] };
    const e = estadoEtapas({ venta: pedidos(), datos, caja, paso: "cerrar" });
    expect(e.actual).toBe("cerrar");
    expect(e.porRecoger.map((h) => h.nombre)).toEqual(["Ana"]);
  });

  it("cerrada: falta el diezmo o el tesorero → Entregar; todo entregado → Terminada", () => {
    const diezmo = { modo: "ganancia", pct: 10 };
    const entregas = [{ venta_id: "v1", tipo: "hermano", monto: 100, hermano_id: "h1" }];
    const datos = { ...vacio, entregas, hermanos: [{ id: "h1", venta_id: "v1", nombre: "Ana" }] };
    const e = estadoEtapas({ venta: pedidos("cerrada"), datos, caja, diezmo });
    expect(e.actual).toBe("entregar");
    expect(e.diezmoFalta).toBe(10);
    expect(e.alTesorero).toBe(100);
    const listo = { ...datos, entregas: [...entregas, { venta_id: "v1", tipo: "diezmo", monto: 10 }, { venta_id: "v1", tipo: "tesorero", monto: 90 }] };
    expect(estadoEtapas({ venta: pedidos("cerrada"), datos: listo, caja, diezmo }).actual).toBe("terminada");
  });

  it("si sobró dinero para comprar, Cerrar pide devolverlo", () => {
    const datos = { ...vacio, entregas: [{ venta_id: "v1", tipo: "inversion", monto: 200, origen_caja_id: "c9" }], gastos: [{ venta_id: "v1", monto: 150, de_la_venta: false }] };
    const e = estadoEtapas({ venta: pedidos("cerrada"), datos, caja });
    expect(e.actual).toBe("cerrar");
    expect(e.devolver).toBe(true);
  });

  it("la Caja general no paga diezmo a sí misma", () => {
    const datos = { ...vacio, entregas: [{ venta_id: "v1", tipo: "mesa", monto: 50 }, { venta_id: "v1", tipo: "tesorero", monto: 50 }] };
    const venta = { id: "v1", modo: "mesa", estado: "cerrada", productos: [] };
    expect(estadoEtapas({ venta, datos, caja: { tipo: "general" }, diezmo: { modo: "vendido", pct: 10 } }).actual).toBe("terminada");
  });
});
