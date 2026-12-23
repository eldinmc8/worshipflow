import { describe, it, expect } from "vitest";
import { armarCorreoProyectaDomingo, VIDEO_EN_VIVO } from "../../supabase/functions/_shared/correoProyectaDomingo.js";
import { TODOS_TUTORIALES } from "../lib/videosTutoriales.js";

describe("correo proyecta tu primer culto este domingo", () => {
  it("dice los días que quedan, la iglesia y los pasos", () => {
    const c = armarCorreoProyectaDomingo({ nombre: "Ana", iglesia: "Iglesia <Luz>", dias: 5 });
    expect(c.asunto).toBe("Te quedan 5 días de prueba: proyecta tu primer culto este domingo");
    expect(c.html).toContain("Iglesia &lt;Luz&gt;");
    expect(c.html).not.toContain("<Luz>");
    for (const b of ["Culto de ejemplo", "Proyectar este culto", "Abrir proyección", "Enlace para unirse"]) expect(c.texto).toContain(b);
    expect(c.texto).toContain("wa.me/50239816407");
  });
  it("1 día en singular y sin nombre", () => {
    const c = armarCorreoProyectaDomingo({ nombre: "", iglesia: "", dias: 0.4 });
    expect(c.asunto).toContain("1 día de prueba");
    expect(c.texto.startsWith("Hola:")).toBe(true);
  });
  it("el video existe en los tutoriales", () => {
    expect(TODOS_TUTORIALES.some((v) => VIDEO_EN_VIVO.endsWith(v.id))).toBe(true);
  });
});
