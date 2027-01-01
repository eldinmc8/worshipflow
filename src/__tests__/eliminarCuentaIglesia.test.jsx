// @vitest-environment jsdom
import React from "react"; // eslint-disable-line no-unused-vars
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

// Ventanas de "Eliminar mi iglesia" y "Eliminar mi cuenta" (Eldin, 2027-01-01): no dejan seguir hasta escribir bien la
// confirmación, y muestran el error del servidor sin cerrar la sesión.
const llamar = vi.fn();
const salir = vi.fn(async () => ({}));
vi.mock("../lib/supabaseClient.js", () => ({ callUsersFunction: (...a) => llamar(...a), supabase: { auth: { signOut: (...a) => salir(...a) } } }));
const { EliminarIglesiaModal, EliminarCuentaModal } = await import("../pantallas/ventanas.jsx");

afterEach(() => { cleanup(); llamar.mockReset(); salir.mockClear(); });

describe("Eliminar mi iglesia", () => {
  it("el botón se activa solo con el nombre correcto, y al terminar dice que se canceló el cobro", async () => {
    llamar.mockResolvedValue({ success: true, nombre: "Iglesia Betel", suscripciones_canceladas: 1 });
    render(<EliminarIglesiaModal nombreIglesia="Iglesia Betel" miembros={5} onClose={() => {}} />);
    expect(screen.getByText(/no se puede deshacer/i)).toBeTruthy();
    expect(screen.getByText(/5 personas, también la tuya/)).toBeTruthy();
    const boton = screen.getByRole("button", { name: /Eliminar mi iglesia para siempre/ });
    fireEvent.change(screen.getByLabelText("Nombre de tu iglesia"), { target: { value: "Iglesia Bet" } });
    expect(boton.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Nombre de tu iglesia"), { target: { value: "iglesia betel" } });
    expect(boton.disabled).toBe(false);
    fireEvent.click(boton);
    await waitFor(() => expect(screen.getByText(/no se te volverá a cobrar/)).toBeTruthy());
    expect(llamar).toHaveBeenCalledWith("eliminar-mi-iglesia", { confirmacion: "Iglesia Betel" });
  });
  it("si el servidor dice que no, muestra el mensaje", async () => {
    llamar.mockRejectedValue(new Error("No pudimos cancelar tu suscripción, así que no se borró nada."));
    render(<EliminarIglesiaModal nombreIglesia="Betel" onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("Nombre de tu iglesia"), { target: { value: "Betel" } });
    fireEvent.click(screen.getByRole("button", { name: /para siempre/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/no se borró nada/));
    expect(salir).not.toHaveBeenCalled();
  });
});

describe("Eliminar mi cuenta", () => {
  it("pide escribir ELIMINAR y explica que la iglesia sigue", async () => {
    llamar.mockResolvedValue({ success: true });
    render(<EliminarCuentaModal nombreIglesia="Betel" onClose={() => {}} />);
    expect(screen.getByText(/sigue igual/)).toBeTruthy();
    const boton = screen.getByRole("button", { name: /Eliminar mi cuenta para siempre/ });
    expect(boton.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Escribe ELIMINAR"), { target: { value: "eliminar" } });
    fireEvent.click(boton);
    await waitFor(() => expect(screen.getByText(/Tu cuenta se eliminó/)).toBeTruthy());
    expect(llamar).toHaveBeenCalledWith("eliminar-mi-cuenta", { confirmacion: "eliminar" });
  });
  it("si es el único administrador, lo dice y no borra", async () => {
    llamar.mockRejectedValue(new Error("Eres el único administrador de tu iglesia."));
    render(<EliminarCuentaModal nombreIglesia="Betel" onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText("Escribe ELIMINAR"), { target: { value: "ELIMINAR" } });
    fireEvent.click(screen.getByRole("button", { name: /para siempre/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/único administrador/));
  });
});
