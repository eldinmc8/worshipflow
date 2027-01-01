import { describe, it, expect } from "vitest";
import { avisoBosquejoQueToca, fechaDelCulto, textoAvisoBosquejo, HORA_MS } from "../../supabase/functions/_shared/avisoBosquejo.js";

describe("avisos del bosquejo al predicador", () => {
  const inicio = Date.UTC(2027, 0, 3, 16, 0); // domingo 3 de enero, 10:00 en Guatemala

  it("avisa 3 días antes y otra vez dentro de las 24 horas", () => {
    expect(avisoBosquejoQueToca(inicio, inicio - 80 * HORA_MS)).toBe(null);
    expect(avisoBosquejoQueToca(inicio, inicio - 72 * HORA_MS)).toBe("tres_dias");
    expect(avisoBosquejoQueToca(inicio, inicio - 30 * HORA_MS)).toBe("tres_dias");
    expect(avisoBosquejoQueToca(inicio, inicio - 24 * HORA_MS)).toBe("dia");
    expect(avisoBosquejoQueToca(inicio, inicio - 1 * HORA_MS)).toBe("dia");
  });

  it("no avisa de cultos que ya empezaron ni con fechas rotas", () => {
    expect(avisoBosquejoQueToca(inicio, inicio)).toBe(null);
    expect(avisoBosquejoQueToca(inicio, inicio + HORA_MS)).toBe(null);
    expect(avisoBosquejoQueToca(NaN, inicio)).toBe(null);
  });

  it("dice el día del culto en el aviso de 3 días", () => {
    expect(fechaDelCulto("2027-01-03")).toBe("domingo 3 de enero");
    expect(fechaDelCulto("2027-02-26")).toBe("viernes 26 de febrero");
    expect(textoAvisoBosquejo("tres_dias", { titulo: "Culto", fecha: "2027-01-03" }).cuerpo).toContain("el domingo 3 de enero");
    expect(textoAvisoBosquejo("dia", { titulo: "Culto", fecha: "2027-01-03" }).cuerpo).toContain("en menos de un día");
  });
});
