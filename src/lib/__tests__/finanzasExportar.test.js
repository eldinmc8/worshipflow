import { describe, expect, it, vi } from "vitest";
vi.mock("../supabaseClient.js", () => ({ supabase: {} }));
import { datosParaExportar, nombreArchivoExportar, pdfTodasLasFinanzas } from "../finanzasPdf.js";

// Exportar todas las finanzas en PDF (Eldin, 2027-01-02): cada caja con su saldo corrido; lo anulado se ve y no cuenta.
describe("exportar finanzas", () => {
  const cajas = [
    { id: "b", nombre: "Ayuda a necesitados", tipo: "ayuda" },
    { id: "a", nombre: "Caja general", tipo: "general" },
    { id: "z", nombre: "Vieja", tipo: "otra", archivada: true },
  ];
  const movimientos = [
    { id: 1, numero: 2, caja_id: "a", tipo: "gasto", monto: 30, fecha: "2026-12-20", categoria: "Luz" },
    { id: 2, numero: 1, caja_id: "a", tipo: "ingreso", monto: 100, fecha: "2026-12-06", categoria: "Ofrenda" },
    { id: 3, numero: 3, caja_id: "a", tipo: "gasto", monto: 50, fecha: "2026-12-21", categoria: "Agua", anulado_en: "2026-12-22", motivo_anulacion: "Repetido" },
    { id: 4, numero: 4, caja_id: "b", tipo: "ingreso", monto: 20, fecha: "2026-12-06", categoria: "Ofrenda de amor" },
    { id: 5, numero: 5, caja_id: "z", tipo: "ingreso", monto: 5, fecha: "2026-11-01", categoria: "Otro" },
  ];
  const entregas = [{ id: "e", numero: 1, tipo: "hermano", venta_id: "v", caja_id: "a", monto: 40 }, { id: "f", numero: 2, tipo: "mesa", venta_id: "v", caja_id: "a", monto: 10, anulada_en: "x" }];
  const ventas = [{ id: "v", nombre: "Tamales", caja_id: "a", estado: "cerrada", creado_en: "2026-12-10" }];

  it("ordena las cajas, lleva el saldo y no cuenta lo anulado", () => {
    const d = datosParaExportar({ cajas, movimientos, entregas, ventas });
    expect(d.porCaja.map((x) => x.caja.nombre)).toEqual(["Caja general", "Ayuda a necesitados", "Vieja"]);
    const general = d.porCaja[0];
    expect(general.movimientos.map((m) => [m.numero, m.saldo])).toEqual([[1, 100], [2, 70], [3, 70]]);
    expect(general.saldo).toBe(70);
    expect(d.total).toBe(90); // la caja archivada no suma
    expect(d.entro).toBe(125);
    expect(d.salio).toBe(30);
    expect(d.entregas[0].tipoTexto).toBe("Recibido de un hermano");
    expect(d.ventas[0]).toMatchObject({ cajaTexto: "Caja general", estadoTexto: "Cerrada", entro: 40 });
  });

  it("arma el PDF con todo", async () => {
    const blob = await pdfTodasLasFinanzas({ iglesia: "Iglesia A", moneda: "Q", cajas, movimientos, entregas, ventas, hoy: new Date(2027, 0, 2) });
    expect(blob.size).toBeGreaterThan(1000);
  });

  it("nombre del archivo sin caracteres raros", () => {
    expect(nombreArchivoExportar("Iglesia A/B", new Date(2027, 0, 2))).toBe("Finanzas Iglesia A-B 2027-01-02.pdf");
  });
});
