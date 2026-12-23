import { describe, it, expect } from "vitest";
import { armarCorreoPagoFallido, tocaAvisarPagoFallido, PORTAL_PAGOS } from "../../supabase/functions/_shared/correoPagoFallido.js";

const CUANDO = "2026-12-22T03:44:17Z";
const AHORA = new Date("2026-12-22T03:45:00Z").getTime();

describe("correo de pago fallido", () => {
  it("solo sale con el aviso past_due, y no si llega muy tarde", () => {
    expect(tocaAvisarPagoFallido("subscription.past_due", { status: "past_due" }, CUANDO, AHORA)).toBe(true);
    // Paddle manda también "updated" por el mismo cobro: ese no cuenta.
    expect(tocaAvisarPagoFallido("subscription.updated", { status: "past_due" }, CUANDO, AHORA)).toBe(false);
    expect(tocaAvisarPagoFallido("subscription.activated", { status: "active" }, CUANDO, AHORA)).toBe(false);
    expect(tocaAvisarPagoFallido("subscription.past_due", { status: "past_due" }, CUANDO, AHORA + 5 * 86400000)).toBe(false);
  });

  it("lleva el nombre, la iglesia, el plan, el enlace y el WhatsApp", () => {
    const c = armarCorreoPagoFallido({ nombre: "Ana", iglesia: "Iglesia <Demo>", plan: "iglesia", enGratis: false });
    expect(c.texto).toContain("Hola Ana, ¡Dios te bendiga!");
    expect(c.texto).toContain("plan Iglesia de Iglesia <Demo>");
    expect(c.html).toContain("Iglesia &lt;Demo&gt;");
    for (const t of [c.html, c.texto]) {
      expect(t).toContain(PORTAL_PAGOS);
      expect(t).toContain("+502 3981 6407");
    }
  });

  it("dice la verdad sobre el plan: sigue activo o ya está en Gratis", () => {
    expect(armarCorreoPagoFallido({ iglesia: "X", plan: "iglesia", enGratis: false }).texto).toContain("sigue con su plan");
    expect(armarCorreoPagoFallido({ iglesia: "X", plan: "iglesia", enGratis: true }).texto).toContain("queda en el plan Gratis");
  });
});
