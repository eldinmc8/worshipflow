import { describe, it, expect, vi } from "vitest";
vi.mock("../lib/supabaseClient.js", () => ({ supabase: { rpc: () => Promise.resolve({ data: null, error: null }) }, callUsersFunction: vi.fn() }));
import { PLANES, PLANES_V1, PLANES_V2, COMPARATIVO, planesDe, planesParaElegir, versionDe, SIN_PLAN } from "../lib/planesDatos.js";
import { planPorId, planActual } from "../lib/planes.js";
import { enlacePago, leerPedidoPago, precioPaddle, pagoConTarjetaListo, PRECIOS_LIVE_NUEVOS, PADDLE_TOKEN } from "../lib/paddle.js";
import { PRECIOS_REALES_V3, precios, cambiosPorSuscripcion } from "../../supabase/functions/paddle-webhook/logica.ts";
import { PRECIO_DESDE, PREGUNTAS, DESCRIPCION_SITIO, DESCRIPCIONES_RUTA, datosEstructurados, resumenParaRobots } from "../lib/sitioWebDatos.js";

const IGLESIA = "3f2b6c1e-8d4a-4b9e-9f1a-2c3d4e5f6a7b";

describe("precios 2027 sin plan Gratis (2026-12-30)", () => {
  it("las iglesias nuevas y la web ven 3 planes de pago, sin Gratis", () => {
    expect(PLANES.map((p) => [p.id, p.precio, p.precioAnual])).toEqual([["ministerio", 17.99, 179.99], ["crecimiento", 39.99, 399.99], ["iglesia", 63.99, 639.99]]);
    expect(planesDe(3)).toBe(PLANES);
    expect(planesDe(undefined)).toBe(PLANES);
    expect(PLANES.some((p) => p.id === "gratis")).toBe(false);
    COMPARATIVO.forEach((g) => g.filas.forEach((f) => expect(f).toHaveLength(PLANES.length + 1)));
    expect(JSON.stringify(PLANES)).not.toMatch(/plan Gratis/);
    expect(PRECIO_DESDE).toBe(17.99);
  });

  it("'gratis' en la versión 3 se llama Sin plan; el Gratis de antes sigue siendo Gratis hasta el corte", () => {
    expect(planPorId("gratis", 3)).toBe(SIN_PLAN);
    expect(planPorId("gratis", 1).nombre).toBe("Gratis");
    expect(planActual({ plan: "gratis", version: 1, sin_plan: true }).nombre).toBe("Sin plan");
    expect(planActual({ plan: "gratis", version: 1, sin_plan: false }).nombre).toBe("Gratis");
    expect(planActual({ plan: "iglesia", version: 1 }).precio).toBe(29.99);
  });

  it("quien ya paga sigue con sus planes; los demás eligen entre los precios nuevos", () => {
    expect(planesParaElegir({ version: 1, tiene_suscripcion: true })).toBe(PLANES_V1);
    expect(planesParaElegir({ version: 2, tiene_suscripcion: true })).toBe(PLANES_V2);
    // Precios de lanzamiento hasta el 31 de marzo de 2027 para las de antes sin suscripción; después, los nuevos.
    const antes = Date.parse("2027-01-15T00:00:00Z"), despues = Date.parse("2027-04-02T00:00:00Z");
    expect(planesParaElegir({ version: 1, plan: "gratis" }, antes).map((p) => p.precio)).toEqual([9.99, 19.99, 29.99]);
    expect(planesParaElegir({ version: 2, plan: "gratis" }, antes).map((p) => p.precio)).toEqual([9.99, 19.99, 29.99]);
    expect(planesParaElegir({ version: 1, plan: "gratis" }, despues)).toBe(PLANES);
    expect(planesParaElegir({ version: 3, plan: "gratis" }, antes)).toBe(PLANES);
    expect(versionDe(planesParaElegir({ version: 1, plan: "gratis" }, antes))).toBe(1);
    expect(versionDe(PLANES)).toBe(3);
    expect(versionDe(PLANES_V2)).toBe(2);
    expect(versionDe(PLANES_V1)).toBe(1);
  });

  it("el enlace de pago lleva v=3 y lee los precios nuevos de Paddle", () => {
    const url = new URL(enlacePago({ plan: "crecimiento", anual: true, iglesiaId: IGLESIA, version: 3 }));
    expect(url.searchParams.get("v")).toBe("3");
    const id = precioPaddle("crecimiento", "anual", PADDLE_TOKEN, 3);
    if (id) expect(leerPedidoPago(url.search)).toMatchObject({ plan: "crecimiento", version: 3, precio: id });
    else expect(leerPedidoPago(url.search)).toBeNull();
  });

  it("los ids de Paddle de la versión 3 coinciden con el aviso de Paddle y no repiten precios viejos", () => {
    for (const plan of ["ministerio", "crecimiento", "iglesia"]) {
      for (const periodo of ["mensual", "anual"]) {
        const id = PRECIOS_LIVE_NUEVOS[plan][periodo];
        if (!id) continue;
        expect(PRECIOS_REALES_V3[id]).toEqual({ plan, periodo });
        expect(id).not.toBe(precioPaddle(plan, periodo, PADDLE_TOKEN, 1));
        expect(id).not.toBe(precioPaddle(plan, periodo, PADDLE_TOKEN, 2));
      }
      expect(pagoConTarjetaListo(plan, 3)).toBe(!!(PRECIOS_LIVE_NUEVOS[plan].mensual && PRECIOS_LIVE_NUEVOS[plan].anual));
    }
    for (const [id, p] of Object.entries(PRECIOS_REALES_V3)) expect(PRECIOS_LIVE_NUEVOS[p.plan][p.periodo]).toBe(id);
  });

  it("pagar con un precio de la versión 3 pasa la iglesia a la versión 3", () => {
    const mapa = { ...precios(), pri_prueba_v3: { plan: "ministerio", periodo: "mensual", version: 3 } };
    const sub = { id: "sub_1", status: "active", items: [{ price: { id: "pri_prueba_v3" } }], current_billing_period: { ends_at: "2027-02-01T00:00:00Z" } };
    expect(cambiosPorSuscripcion(sub, mapa)).toMatchObject({ plan: "ministerio", planes_version: 3 });
    const viejo = { ...sub, items: [{ price: { id: "pri_01m7p4n151m6z06qrwqjxf31dq" } }] };
    expect(cambiosPorSuscripcion(viejo)).not.toHaveProperty("planes_version");
  });

  it("la web no promete plan Gratis ni gratis para siempre", () => {
    const texto = JSON.stringify([PREGUNTAS, DESCRIPCION_SITIO, DESCRIPCIONES_RUTA, datosEstructurados(), resumenParaRobots()]);
    expect(texto).not.toMatch(/plan Gratis (es|trae|para)/i);
    expect(texto).not.toMatch(/para siempre/i);
    expect(texto).not.toMatch(/\$9\.99/);
  });
});

import { cuadroPlan } from "../../supabase/functions/_shared/correoBienvenida.js";
describe("correo de bienvenida sin plan Gratis", () => {
  it("una iglesia de la versión 3 recibe la invitación a elegir su plan", () => {
    const c = cuadroPlan({ plan: "gratis", version: 3 });
    expect(c.titulo).toMatch(/Elige tu plan/);
    expect(c.texto).not.toMatch(/plan Gratis/);
    expect(cuadroPlan({ plan: "gratis", version: 2 }).titulo).toMatch(/plan Gratis/);
  });
});

import { armarCorreoFinGratis } from "../../supabase/functions/_shared/correoFinGratis.js";
describe("correos del fin del Gratis", () => {
  it("el aviso trae los 3 precios, la fecha y la firma; el recordatorio dice miércoles 31", () => {
    const a = armarCorreoFinGratis("aviso");
    expect(a.asunto).toBe("Cambios en los planes de WorshipFlow");
    for (const t of ["$9.99 (USD)", "$19.99 (USD)", "$29.99 (USD)", "después será $63.99", "31 de marzo de 2027", "Eldin Mcfarlane"]) expect(a.texto).toContain(t);
    expect(a.html).toContain("<ol");
    const r = armarCorreoFinGratis("recordatorio");
    expect(r.texto).toContain("miércoles 31 de marzo");
    expect(() => armarCorreoFinGratis("otro")).toThrow();
  });
});
