// @vitest-environment jsdom
// Doble suscripción (Eldin, 2026-12-29): Bethesda pagó dos veces en noviembre. La página de pago no abre un segundo pago
// a una iglesia que ya tiene suscripción, y el aviso de Paddle de otra suscripción (cancelada o atrasada) no baja el plan
// mientras la guardada sigue viva.
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import { esAvisoDeOtraSuscripcion } from "../../supabase/functions/paddle-webhook/logica.ts";

const IGLESIA = "4baa82b1-f5b0-4ca0-9191-0b51b583cfa7";
const cargarPaddle = vi.fn(() => new Promise(() => {}));
let yaSuscrita = true;
vi.mock("../lib/supabaseClient.js", () => ({ supabase: {}, callUsersFunction: vi.fn() }));
vi.mock("../lib/paddle.js", async (original) => ({
  ...(await original()),
  consultarSuscripcion: async () => yaSuscrita,
  consultarBeneficio: async () => null,
  cargarPaddle: (...a) => cargarPaddle(...a),
}));
const { default: SitioWeb } = await import("../SitioWeb.jsx");
const { consultarSuscripcion: consultarDeVerdad } = await vi.importActual("../lib/paddle.js");

afterEach(() => { cleanup(); vi.unstubAllGlobals(); cargarPaddle.mockClear(); });
const abrir = () => {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ pais: "GT" }) })));
  window.history.pushState({}, "", `/web/pagar?plan=iglesia&periodo=mensual&iglesia=${IGLESIA}`);
  return render(<SitioWeb />);
};

describe("página de pago con una suscripción viva", () => {
  it("no abre Paddle y manda a Tu plan", async () => {
    yaSuscrita = true;
    const { container } = abrir();
    await screen.findByText("Tu iglesia ya tiene una suscripción");
    expect(container.textContent).toMatch(/no abrimos un segundo pago/);
    expect(screen.getByText("Abrir Tu plan").closest("a").getAttribute("href")).toMatch(/planes=1/);
    expect(cargarPaddle).not.toHaveBeenCalled();
  });
  it("sin suscripción sigue el pago de siempre", async () => {
    yaSuscrita = false;
    abrir();
    await vi.waitFor(() => expect(cargarPaddle).toHaveBeenCalled());
    expect(screen.queryByText("Tu iglesia ya tiene una suscripción")).toBeNull();
  });
});

describe("pregunta a la base si ya paga", () => {
  it("true, false; si falla, null (pago normal)", async () => {
    const si = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(true) });
    expect(await consultarDeVerdad(IGLESIA, { fetchFn: si, url: "https://x.supabase.co", llave: "pk" })).toBe(true);
    expect(si.mock.calls[0][0]).toBe("https://x.supabase.co/rest/v1/rpc/suscripcion_para_pago");
    expect(JSON.parse(si.mock.calls[0][1].body)).toEqual({ p_iglesia: IGLESIA });
    const no = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(false) });
    expect(await consultarDeVerdad(IGLESIA, { fetchFn: no, url: "u", llave: "k" })).toBe(false);
    const roto = vi.fn().mockRejectedValue(new Error("sin red"));
    expect(await consultarDeVerdad(IGLESIA, { fetchFn: roto, url: "u", llave: "k" })).toBeNull();
    const sinMigracion = vi.fn().mockResolvedValue({ ok: false, json: () => Promise.resolve({}) });
    expect(await consultarDeVerdad(IGLESIA, { fetchFn: sinMigracion, url: "u", llave: "k" })).toBeNull();
    expect(await consultarDeVerdad("no-es-id", { fetchFn: si, url: "u", llave: "k" })).toBeNull();
  });
});

describe("aviso de Paddle de otra suscripción", () => {
  const ahora = Date.parse("2026-12-29T12:00:00Z");
  const guardada = { paddle_suscripcion_id: "sub_viva", pago_estado: "trialing", plan_vence: "2027-01-10T00:00:00Z" };
  it("otra cancelada o atrasada con la guardada viva: no se toca el plan", () => {
    expect(esAvisoDeOtraSuscripcion(guardada, { id: "sub_vieja", status: "canceled" }, ahora)).toBe(true);
    expect(esAvisoDeOtraSuscripcion(guardada, { id: "sub_vieja", status: "past_due" }, ahora)).toBe(true);
    expect(esAvisoDeOtraSuscripcion({ ...guardada, pago_estado: "past_due", plan_vence: "2026-12-01T00:00:00Z" }, { id: "sub_vieja", status: "canceled" }, ahora)).toBe(true);
  });
  it("la misma suscripción, una nueva activa o la guardada ya vencida: se aplica como siempre", () => {
    expect(esAvisoDeOtraSuscripcion(guardada, { id: "sub_viva", status: "canceled" }, ahora)).toBe(false);
    expect(esAvisoDeOtraSuscripcion(guardada, { id: "sub_nueva", status: "active" }, ahora)).toBe(false);
    expect(esAvisoDeOtraSuscripcion(guardada, { id: "sub_nueva", status: "trialing" }, ahora)).toBe(false);
    expect(esAvisoDeOtraSuscripcion({ ...guardada, pago_estado: "canceled" }, { id: "sub_vieja", status: "canceled" }, ahora)).toBe(false);
    expect(esAvisoDeOtraSuscripcion({ ...guardada, plan_vence: "2026-12-01T00:00:00Z" }, { id: "sub_vieja", status: "canceled" }, ahora)).toBe(false);
    expect(esAvisoDeOtraSuscripcion(null, { id: "sub_vieja", status: "canceled" }, ahora)).toBe(false);
    expect(esAvisoDeOtraSuscripcion({ paddle_suscripcion_id: null }, { id: "sub_vieja", status: "canceled" }, ahora)).toBe(false);
  });
});
