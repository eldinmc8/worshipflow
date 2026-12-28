import { describe, it, expect, vi } from "vitest";
vi.mock("../lib/supabaseClient.js", () => ({ supabase: { rpc: () => Promise.resolve({ data: null, error: null }) }, callUsersFunction: vi.fn() }));
import { readFileSync } from "node:fs";
import { armarCorreoPrimerCulto, enlaceWhatsAppAyuda } from "../../supabase/functions/_shared/correoPrimerCulto.js";
import { textoDiasPrueba, textoBarraPrueba } from "../components/PruebaPlan.jsx";
import { PREGUNTAS as PREGUNTAS_FRECUENTES } from "../lib/sitioWebDatos.js";

describe("prueba de 14 días sin tarjeta", () => {
  it("crear-iglesia ya no da prueba: arranca en Gratis (planes nuevos, 2026-12-28)", () => {
    const src = readFileSync("supabase/functions/crear-iglesia/index.ts", "utf8");
    expect(src).not.toMatch(/DIAS_PRUEBA/);
    expect(src).toMatch(/plan: "gratis", plan_vence: null, en_prueba: false, prueba_usada: true/);
  });

  it("dice bien los días que quedan", () => {
    expect(textoDiasPrueba(5)).toBe("te quedan 5 días");
    expect(textoDiasPrueba(1)).toBe("te queda 1 día");
    expect(textoDiasPrueba(0)).toBe("hoy es el último día");
    expect(textoBarraPrueba(9)).toBe("Te quedan 9 días de prueba gratis");
    expect(textoBarraPrueba(1)).toBe("Te queda 1 día de prueba gratis");
    expect(textoBarraPrueba(0)).toBe("Tu prueba gratis vence hoy");
  });

  it("la página web ya no promete ninguna prueba gratis", () => {
    const textos = [readFileSync("src/SitioWeb.jsx", "utf8"), readFileSync("src/lib/sitioWebDatos.js", "utf8"), JSON.stringify(PREGUNTAS_FRECUENTES ?? "")].join("\n");
    expect(textos).not.toMatch(/30 días (gratis )?el plan Iglesia/);
    expect(textos).not.toMatch(/registrando una tarjeta/);
    expect(textos).not.toMatch(/14 días (gratis )?(del|el) plan Iglesia/);
    expect(textos).not.toMatch(/[Pp]rueba gratis de 14 días/);
  });
});

describe("correo del primer culto", () => {
  it("lleva el WhatsApp de Eldin y el nombre de la iglesia", () => {
    const c = armarCorreoPrimerCulto({ nombre: "Ana", iglesia: "Iglesia <Fe>" });
    expect(c.asunto).toMatch(/primer culto/);
    expect(c.html).toContain("wa.me/50239816407");
    expect(c.html).toContain("Iglesia &lt;Fe&gt;");
    expect(c.texto).toContain("Hola Ana:");
    expect(c.texto).toContain("Prueba la proyección ahora");
    expect(enlaceWhatsAppAyuda("X")).toContain(encodeURIComponent("(X)"));
  });
});
