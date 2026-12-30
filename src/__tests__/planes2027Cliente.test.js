import { describe, it, expect, vi } from "vitest";
vi.mock("../lib/supabaseClient.js", () => ({ supabase: { rpc: () => Promise.resolve({ data: null, error: null }) }, callUsersFunction: vi.fn() }));
import { PLANES, PLANES_V1, PLANES_V2, COMPARATIVO, COMPARATIVO_V2, planesDe } from "../lib/planesDatos.js";
import { tiene, funcionesDe, planPorId, nombrePlanRequerido } from "../lib/planes.js";
import { enlacePago, leerPedidoPago, precioPaddle, pagoConTarjetaListo, PRECIOS_LIVE_NUEVOS, PADDLE_TOKEN } from "../lib/paddle.js";
import { PRECIOS_REALES_V2 } from "../../supabase/functions/paddle-webhook/logica.ts";
import { tieneLimiteDias, baseConPractica, decidirInicio, textoQuedan, cuandoVuelven } from "../lib/diasEnVivo.js";

const IGLESIA = "3f2b6c1e-8d4a-4b9e-9f1a-2c3d4e5f6a7b";

describe("planes nuevos (2026-12-28)", () => {
  it("precios nuevos para iglesias nuevas; las de antes conservan los suyos", () => {
    expect(PLANES_V2.map((p) => p.precio)).toEqual([0, 9.99, 24.99, 39.99]);
    expect(PLANES_V1.map((p) => p.precio)).toEqual([0, 9.99, 19.99, 29.99]);
    expect(planesDe(1)).toBe(PLANES_V1);
    expect(planesDe(2)).toBe(PLANES_V2);
    expect(planesDe(undefined)).toBe(PLANES); // página web, sin sesión
    expect(planPorId("iglesia", 1).precio).toBe(29.99);
    expect(planPorId("iglesia", 2).precio).toBe(39.99);
  });

  it("Crecimiento sale como Más popular y nadie promete prueba gratis", () => {
    expect(PLANES_V2.filter((p) => p.destacado).map((p) => [p.id, p.destacado])).toEqual([["crecimiento", "Más popular"]]);
    const texto = JSON.stringify([PLANES_V2, COMPARATIVO_V2]);
    expect(texto).not.toMatch(/prueba/i);
    expect(texto).toMatch(/2 días en vivo al mes/);
    COMPARATIVO_V2.forEach((g) => g.filas.forEach((f) => expect(f).toHaveLength(5)));
  });

  it("Finanzas pide plan Iglesia en los planes nuevos (Crecimiento en los de antes)", () => {
    expect(funcionesDe({ version: 2 }).finanzas.plan).toBe("iglesia");
    expect(funcionesDe({ version: 1 }).finanzas.plan).toBe("crecimiento");
    expect(tiene({ plan: "crecimiento", version: 2 }, "finanzas")).toBe(false);
    expect(tiene({ plan: "crecimiento", version: 1 }, "finanzas")).toBe(true);
    expect(tiene({ plan: "iglesia", version: 2 }, "finanzas")).toBe(true);
    expect(nombrePlanRequerido("finanzas", { version: 2 })).toBe("Iglesia");
    expect(tiene({ plan: "ministerio", version: 2 }, "pantallas_extra")).toBe(true);
  });
});

describe("pago con los precios nuevos", () => {
  it("el enlace de una iglesia nueva lleva v=2 y la de antes no", () => {
    const nuevo = enlacePago({ plan: "ministerio", anual: false, iglesiaId: IGLESIA, version: 2 });
    expect(new URL(nuevo).searchParams.get("v")).toBe("2");
    expect(leerPedidoPago(new URL(nuevo).search)).toMatchObject({ plan: "ministerio", version: 2, precio: precioPaddle("ministerio", "mensual") });
    expect(new URL(enlacePago({ plan: "ministerio", anual: false, iglesiaId: IGLESIA, version: 1 })).searchParams.get("v")).toBeNull();
    expect(new URL(enlacePago({ beneficio: true, iglesiaId: IGLESIA, version: 2 })).searchParams.get("v")).toBeNull();
  });

  it("Ministerio sigue con el mismo precio de Paddle; los ids nuevos coinciden con el aviso de Paddle", () => {
    expect(precioPaddle("ministerio", "mensual", PADDLE_TOKEN, 2)).toBe(precioPaddle("ministerio", "mensual", PADDLE_TOKEN, 1));
    expect(pagoConTarjetaListo("ministerio", 2)).toBe(true);
    expect(pagoConTarjetaListo("crecimiento", 2)).toBe(true);
    expect(pagoConTarjetaListo("iglesia", 2)).toBe(true);
    expect(Object.keys(PRECIOS_REALES_V2)).toHaveLength(4);
    for (const plan of ["crecimiento", "iglesia"]) {
      for (const periodo of ["mensual", "anual"]) {
        const id = precioPaddle(plan, periodo, PADDLE_TOKEN, 2);
        expect(PRECIOS_REALES_V2[id]).toEqual({ plan, periodo });
        // Ningún precio nuevo puede ser uno viejo (las iglesias de antes no cambian de precio).
        expect(id).not.toBe(precioPaddle(plan, periodo, PADDLE_TOKEN, 1));
      }
    }
    for (const [id, p] of Object.entries(PRECIOS_REALES_V2)) expect(precioPaddle(p.plan, p.periodo, PADDLE_TOKEN, 2)).toBe(id);
  });
});

describe("días en vivo", () => {
  it("solo el Gratis de los planes nuevos tiene límite", () => {
    expect(tieneLimiteDias({ limites: { dias_en_vivo: 2 } })).toBe(true);
    expect(tieneLimiteDias({ limites: { dias_en_vivo: null } })).toBe(false);
    expect(tieneLimiteDias({ limites: {} })).toBe(false);
    expect(tieneLimiteDias(null)).toBe(false);
    expect(baseConPractica({ limites: { dias_en_vivo: null } })).toBe(true);
    expect(baseConPractica({ limites: { miembros: 5 } })).toBe(false); // iglesia de antes, o la base sin la migración
  });

  it("pregunta culto o ensayo solo si hoy todavía no cuenta", () => {
    expect(decidirInicio(null)).toBe("culto");
    expect(decidirInicio({ limite: null })).toBe("culto");
    expect(decidirInicio({ limite: 2, quedan: 1, hoy_cuenta: true })).toBe("culto");
    expect(decidirInicio({ limite: 2, quedan: 1, hoy_cuenta: false })).toBe("preguntar");
    expect(decidirInicio({ limite: 2, quedan: 0, hoy_cuenta: false })).toBe("preguntar");
  });

  it("textos", () => {
    expect(textoQuedan({ quedan: 1, limite: 2 })).toBe("Te queda 1 de tus 2 días en vivo de este mes.");
    expect(textoQuedan({ quedan: 2, limite: 2 })).toBe("Te quedan 2 de tus 2 días en vivo de este mes.");
    expect(cuandoVuelven(new Date(2026, 11, 28))).toBe("el 1 de enero");
    expect(cuandoVuelven(new Date(2027, 0, 5))).toBe("el 1 de febrero");
  });
});

describe("consola: cada iglesia con los precios de su versión", async () => {
  const { planDe, enlaceDeCobro } = await import("../lib/consolaIglesias.js");
  it("las de antes con los precios de siempre; las nuevas con los nuevos y su enlace con v=2", () => {
    expect(planDe("iglesia").precio).toBe(29.99);
    expect(planDe("iglesia", 2).precio).toBe(39.99);
    const nueva = { id: IGLESIA, planes_version: 2, plan: "gratis" };
    expect(new URL(enlaceDeCobro(nueva, { plan: "crecimiento" })).searchParams.get("v")).toBe("2");
    expect(new URL(enlaceDeCobro({ id: IGLESIA, plan: "gratis" }, { plan: "crecimiento" })).searchParams.get("v")).toBeNull();
  });
  it("la consola pide planes_version a la base y la deja en cada iglesia", async () => {
    vi.doMock("../lib/supabaseClient.js", () => ({ supabase: {}, callUsersFunction: () => {} }));
    const { armarIglesias } = await import("../lib/consolaDatos.js");
    const fuente = (await import("../lib/consolaDatos.js?raw")).default;
    expect(fuente).toMatch(/const COLUMNAS = "[^"]*\bplanes_version\b/);
    const [r] = armarIglesias({ iglesias: [{ id: IGLESIA, nombre: "Nueva", plan: "gratis", planes_version: 2 }] });
    expect(r.planes_version).toBe(2);
    expect(planDe(r.plan, r.planes_version).nombre).toBe("Gratis");
    expect(planDe("crecimiento", r.planes_version).precio).toBe(24.99);
  });
});
