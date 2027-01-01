// @vitest-environment jsdom
// Cobrar al crear (Eldin, 2027-01-01): la iglesia elige su plan en el formulario, se crea y va directo al pago.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const signUp = vi.fn();
const callUsersFunction = vi.fn(() => Promise.resolve({}));
const irAPagar = vi.fn(() => true);

vi.mock("../lib/supabaseClient.js", () => ({
  supabase: { auth: { signUp: (...a) => signUp(...a), resend: vi.fn(), signInWithOAuth: vi.fn() } },
  callUsersFunction: (...a) => callUsersFunction(...a),
}));
vi.mock("../lib/lanzamiento.js", () => ({
  useLanzamiento: () => ({ lanzado: true, dias: 0, horas: 0, minutos: 0, segundos: 0 }),
  fechaLanzamientoTexto: () => "30 de noviembre",
}));
vi.mock("../lib/anuncios.js", () => ({ cargarAnuncios: vi.fn(), registrarEvento: vi.fn(() => Promise.resolve()) }));
vi.mock("../lib/pagoTrasCrear.js", async (original) => ({ ...(await original()), irAPagarAlCrear: (...a) => irAPagar(...a) }));

import CrearIglesia from "../CrearIglesia.jsx";
import SinIglesia from "../SinIglesia.jsx";

const ID = "0f0e5c1a-1111-4222-8333-444455556666";
afterEach(cleanup);
beforeEach(() => { vi.clearAllMocks(); try { localStorage.clear(); } catch { /* */ } window.history.replaceState(null, "", "/?crear-iglesia"); });

function llenar() {
  fireEvent.change(screen.getByPlaceholderText("Ej. Iglesia Fe y Esperanza"), { target: { value: "Sala Evangélica" } });
  fireEvent.change(screen.getByPlaceholderText("Ej. María López"), { target: { value: "Ana Pérez" } });
  fireEvent.change(screen.getByLabelText("País de tu número"), { target: { value: "GT" } });
  fireEvent.change(screen.getByLabelText("Tu WhatsApp"), { target: { value: "3981 6407" } });
}

describe("enlace de pago al crear", () => {
  it("usa los precios nuevos (v=3), el plan, el periodo, la iglesia y el correo", async () => {
    const { enlacePagoAlCrear } = await vi.importActual("../lib/pagoTrasCrear.js");
    const { leerPedidoPago } = await import("../lib/paddle.js");
    const url = enlacePagoAlCrear({ iglesiaId: ID, correo: "ana@ejemplo.com", plan: "iglesia", periodo: "anual" });
    expect(url).toMatch(/^https:\/\/worshipflowapp\.com\/web\/pagar\?/);
    const pedido = leerPedidoPago(new URL(url).search);
    expect(pedido).toMatchObject({ plan: "iglesia", periodo: "anual", iglesia: ID, version: 3, correo: "ana@ejemplo.com" });
  });

  it("el plan viene de la dirección, del registro, del equipo o es Crecimiento", async () => {
    const { planInicial, recordarPlanAlCrear } = await vi.importActual("../lib/pagoTrasCrear.js");
    expect(planInicial({ search: "" })).toEqual({ plan: "crecimiento", periodo: "mensual" });
    expect(planInicial({ search: "?plan=iglesia&periodo=anual" })).toEqual({ plan: "iglesia", periodo: "anual" });
    expect(planInicial({ search: "?plan=gratis", meta: { plan_elegido: "ministerio" } })).toEqual({ plan: "ministerio", periodo: "mensual" });
    recordarPlanAlCrear({ plan: "ministerio", periodo: "anual" });
    expect(planInicial({ search: "" })).toEqual({ plan: "ministerio", periodo: "anual" });
  });

  it("sin el id de la iglesia no sale de la app y deja abrir Tu plan", async () => {
    const { irAPagarAlCrear, vieneAPagar } = await vi.importActual("../lib/pagoTrasCrear.js");
    const ir = vi.fn();
    expect(irAPagarAlCrear({ iglesiaId: undefined, plan: "iglesia" }, ir)).toBe(false);
    expect(ir).not.toHaveBeenCalled();
    expect(vieneAPagar()).toBe(true);
  });
});

describe("Crear mi iglesia con correo", () => {
  it("guarda el plan elegido con el registro (sobrevive a confirmar el correo)", async () => {
    signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: null }, error: null });
    render(<CrearIglesia />);
    llenar();
    fireEvent.change(screen.getByPlaceholderText("Correo"), { target: { value: "ana@ejemplo.com" } });
    fireEvent.change(screen.getByPlaceholderText(/Mínimo 8/), { target: { value: "Clave1234x" } });
    fireEvent.click(screen.getByText("Anual · 2 meses gratis"));
    fireEvent.click(screen.getByRole("radio", { name: /Iglesia/ }));
    fireEvent.click(screen.getByText("Crear mi iglesia", { selector: "button" }));
    await waitFor(() => expect(screen.getByText("Confirma tu correo")).toBeTruthy());
    expect(signUp.mock.calls[0][0].options.data).toMatchObject({ plan_elegido: "iglesia", periodo_elegido: "anual" });
  });

  it("con sesión de una vez: crea la iglesia y va directo al pago", async () => {
    signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: { access_token: "t" } }, error: null });
    callUsersFunction.mockResolvedValue({ success: true, iglesia_id: ID });
    render(<CrearIglesia />);
    llenar();
    fireEvent.change(screen.getByPlaceholderText("Correo"), { target: { value: "ana@ejemplo.com" } });
    fireEvent.change(screen.getByPlaceholderText(/Mínimo 8/), { target: { value: "Clave1234x" } });
    fireEvent.click(screen.getByText("Crear mi iglesia", { selector: "button" }));
    await waitFor(() => expect(irAPagar).toHaveBeenCalledTimes(1));
    expect(callUsersFunction.mock.calls[0][0]).toBe("crear-iglesia");
    expect(irAPagar.mock.calls[0][0]).toEqual({ iglesiaId: ID, correo: "ana@ejemplo.com", plan: "crecimiento", periodo: "mensual" });
  });
});

describe("formulario corto (Google o correo confirmado)", () => {
  it("toma el plan del registro, crea la iglesia (con su origen) y va al pago", async () => {
    callUsersFunction.mockResolvedValue({ success: true, iglesia_id: ID });
    const onCreada = vi.fn();
    const session = { user: { email: "ana@ejemplo.com", user_metadata: { nombre: "Ana", iglesia_nombre: "Sala Evangélica", telefono: "+50239816407", plan_elegido: "ministerio", periodo_elegido: "anual" } } };
    render(<SinIglesia session={session} onCreada={onCreada} onSalir={vi.fn()} />);
    expect(screen.getByRole("radio", { name: /Ministerio/ }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByText("Crear mi iglesia", { selector: "button" }));
    await waitFor(() => expect(irAPagar).toHaveBeenCalledTimes(1));
    expect(callUsersFunction.mock.calls[0][1]).toHaveProperty("origen");
    expect(irAPagar.mock.calls[0][0]).toEqual({ iglesiaId: ID, correo: "ana@ejemplo.com", plan: "ministerio", periodo: "anual" });
    expect(onCreada).not.toHaveBeenCalled();
  });
});
