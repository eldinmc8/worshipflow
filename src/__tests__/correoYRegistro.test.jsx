// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const signUp = vi.fn();
const resend = vi.fn(() => Promise.resolve({ error: null }));
const updateUser = vi.fn(() => Promise.resolve({ error: null }));
const callUsersFunction = vi.fn(() => Promise.resolve({}));

vi.mock("../lib/supabaseClient.js", () => ({
  supabase: { auth: { signUp: (...a) => signUp(...a), resend: (...a) => resend(...a), updateUser: (...a) => updateUser(...a), signInWithOAuth: vi.fn() } },
  callUsersFunction: (...a) => callUsersFunction(...a),
}));
vi.mock("../lib/lanzamiento.js", () => ({
  useLanzamiento: () => ({ lanzado: true, dias: 0, horas: 0, minutos: 0, segundos: 0 }),
  fechaLanzamientoTexto: () => "30 de noviembre",
}));

import CrearIglesia from "../CrearIglesia.jsx";
import { ChangeEmailModal } from "../pantallas/ventanas.jsx";

afterEach(cleanup);
beforeEach(() => { vi.clearAllMocks(); try { localStorage.clear(); } catch { /* */ } });

function llenar() {
  fireEvent.change(screen.getByPlaceholderText("Ej. Iglesia Fe y Esperanza"), { target: { value: "Sala Evangélica" } });
  fireEvent.change(screen.getByPlaceholderText("Ej. María López"), { target: { value: "Ana Pérez" } });
  fireEvent.change(screen.getByLabelText("País de tu número"), { target: { value: "GT" } });
  fireEvent.change(screen.getByLabelText("Tu WhatsApp"), { target: { value: "3981 6407" } });
  fireEvent.change(screen.getByPlaceholderText("Correo"), { target: { value: "Ana@Ejemplo.com" } });
  fireEvent.change(screen.getByPlaceholderText(/Mínimo 8/), { target: { value: "Clave1234x" } });
}

describe("Registro con correo y contraseña", () => {
  it("manda el correo de confirmación en vez de crear la cuenta ya confirmada", async () => {
    signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: null }, error: null });
    render(<CrearIglesia />);
    llenar();
    fireEvent.click(screen.getByText("Crear mi iglesia", { selector: "button" }));
    await waitFor(() => expect(screen.getByText("Confirma tu correo")).toBeTruthy());
    expect(signUp).toHaveBeenCalledTimes(1);
    expect(signUp.mock.calls[0][0].email).toBe("ana@ejemplo.com");
    expect(signUp.mock.calls[0][0].options.data.iglesia_nombre).toBe("Sala Evangélica");
    expect(signUp.mock.calls[0][0].options.data.telefono).toBe("+50239816407");
    expect(callUsersFunction).not.toHaveBeenCalled();
  });

  it("pide el WhatsApp antes de registrar (Eldin, 2026-12-20)", async () => {
    render(<CrearIglesia />);
    llenar();
    fireEvent.change(screen.getByLabelText("Tu WhatsApp"), { target: { value: "123" } });
    fireEvent.click(screen.getByText("Crear mi iglesia", { selector: "button" }));
    await waitFor(() => expect(screen.getByText(/8 dígitos/)).toBeTruthy());
    expect(signUp).not.toHaveBeenCalled();
  });

  it("deja reenviar el correo", async () => {
    signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: null }, error: null });
    render(<CrearIglesia />);
    llenar();
    fireEvent.click(screen.getByText("Crear mi iglesia", { selector: "button" }));
    await waitFor(() => screen.getByText("Confirma tu correo"));
    fireEvent.click(screen.getByText("Mandar el correo otra vez"));
    await waitFor(() => expect(resend).toHaveBeenCalledWith(expect.objectContaining({ type: "signup", email: "ana@ejemplo.com" })));
  });

  it("deja corregir el correo escrito mal", async () => {
    signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: null }, error: null });
    render(<CrearIglesia />);
    llenar();
    fireEvent.click(screen.getByText("Crear mi iglesia", { selector: "button" }));
    await waitFor(() => screen.getByText("Confirma tu correo"));
    fireEvent.click(screen.getByText(/Me equivoqué de correo/));
    expect(screen.getByPlaceholderText("Correo").value).toBe("");
    expect(screen.getByPlaceholderText("Ej. Iglesia Fe y Esperanza").value).toBe("Sala Evangélica");
  });

  it("avisa si el correo ya tiene cuenta", async () => {
    signUp.mockResolvedValue({ data: { user: { identities: [] }, session: null }, error: null });
    render(<CrearIglesia />);
    llenar();
    fireEvent.click(screen.getByText("Crear mi iglesia", { selector: "button" }));
    await waitFor(() => expect(screen.getByText(/ya tiene cuenta/)).toBeTruthy());
  });
});

describe("Cambiar mi correo", () => {
  it("pide a Supabase el cambio y explica que hay que confirmar", async () => {
    render(<ChangeEmailModal emailActual="mal@ejemplo.com" onClose={() => {}} />);
    fireEvent.change(screen.getByPlaceholderText("Correo nuevo"), { target: { value: "Bien@Ejemplo.com" } });
    fireEvent.click(screen.getByText("Enviar enlace de confirmación"));
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ email: "bien@ejemplo.com" }, expect.anything()));
    expect(screen.getByText(/Te mandamos un enlace a bien@ejemplo.com/)).toBeTruthy();
  });
});
