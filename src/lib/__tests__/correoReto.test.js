import { describe, it, expect } from "vitest";
import { armarCorreoReto, ENLACE_RETO, PASOS_RETO } from "../../../supabase/functions/_shared/correoReto.js";

describe("correo del Reto de diciembre", () => {
  it("trae los 5 pasos, el precio, el plazo y el enlace al reto", () => {
    const c = armarCorreoReto({ nombre: "Ana", iglesia: "Iglesia <Central>" });
    expect(PASOS_RETO).toHaveLength(5);
    expect(c.asunto).toContain("$9.99");
    expect(c.texto).toContain("Hola Ana:");
    expect(c.texto).toContain("31 de diciembre");
    expect(c.texto).not.toMatch(/domingo/i);
    expect(c.html).toContain(ENLACE_RETO);
    expect(c.html).toContain("Iglesia &lt;Central&gt;");
  });
  it("sin nombre saluda igual", () => {
    expect(armarCorreoReto({}).texto.startsWith("Hola:")).toBe(true);
  });
});
