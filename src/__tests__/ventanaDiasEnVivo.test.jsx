// @vitest-environment jsdom
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
vi.mock("../lib/supabaseClient.js", () => ({ supabase: { rpc: () => Promise.resolve({ data: null, error: null }) }, callUsersFunction: vi.fn() }));
import VentanaDiasEnVivo from "../components/VentanaDiasEnVivo.jsx";
import MarcaPractica from "../components/MarcaPractica.jsx";

afterEach(cleanup);

describe("antes de transmitir en el plan Gratis", () => {
  it("con días libres: culto o ensayo", () => {
    const onElegir = vi.fn();
    render(<VentanaDiasEnVivo dias={{ limite: 2, quedan: 1, usados: 1 }} onElegir={onElegir} />);
    expect(screen.getByText("¿Es un culto o un ensayo?")).toBeTruthy();
    expect(screen.getByText(/Te queda 1 de tus 2 días en vivo/)).toBeTruthy();
    fireEvent.click(screen.getByText("Transmitir el culto"));
    expect(onElegir).toHaveBeenLastCalledWith("culto");
    fireEvent.click(screen.getByText("Ensayar en modo práctica"));
    expect(onElegir).toHaveBeenLastCalledWith("practica");
  });

  it("sin días: solo práctica o ver planes", () => {
    const onElegir = vi.fn();
    render(<VentanaDiasEnVivo dias={{ limite: 2, quedan: 0, usados: 2 }} onElegir={onElegir} />);
    expect(screen.getByText("Ya usaste tus días en vivo de este mes")).toBeTruthy();
    expect(screen.queryByText("Transmitir el culto")).toBeNull();
    fireEvent.click(screen.getByText("Ver planes"));
    expect(onElegir).toHaveBeenLastCalledWith("planes");
  });

  it("la marca de agua dice Modo práctica y no estorba los toques", () => {
    render(<MarcaPractica />);
    const marca = screen.getByTestId("marca-practica");
    expect(marca.textContent).toMatch(/Modo práctica/);
    expect(marca.style.pointerEvents).toBe("none");
  });
});
