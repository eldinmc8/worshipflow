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

  // Sin plan (Eldin, 2027-01-01): 2 transmisiones de prueba en modo práctica y a la tercera, elegir plan.
  it("sin plan con transmisiones de prueba: transmite en práctica", () => {
    const onElegir = vi.fn();
    render(<VentanaDiasEnVivo dias={{ limite: 0, quedan: 0, usados: 0, practicas: { limite: 2, usadas: 1, quedan: 1 } }} onElegir={onElegir} />);
    expect(screen.getByText(/Te queda 1 de tus 2 transmisiones de prueba/)).toBeTruthy();
    fireEvent.click(screen.getByText("Transmitir en modo práctica"));
    expect(onElegir).toHaveBeenLastCalledWith("practica");
  });

  it("sin plan y sin transmisiones de prueba: solo elegir plan", () => {
    const onElegir = vi.fn();
    render(<VentanaDiasEnVivo dias={{ limite: 0, quedan: 0, usados: 0, practicas: { limite: 2, usadas: 2, quedan: 0 } }} onElegir={onElegir} />);
    expect(screen.getByText("Elige tu plan para seguir")).toBeTruthy();
    expect(screen.queryByText(/modo práctica$/)).toBeNull();
    expect(screen.queryByText("Transmitir en modo práctica")).toBeNull();
    fireEvent.click(screen.getByText("Elegir mi plan"));
    expect(onElegir).toHaveBeenLastCalledWith("planes");
  });

  it("el texto de las transmisiones de prueba", async () => {
    const { textoPracticas } = await import("../lib/diasEnVivo.js");
    expect(textoPracticas({ limite: 2, quedan: 2 })).toBe("Tienes 2 transmisiones de prueba en modo práctica.");
    expect(textoPracticas({ limite: 2, quedan: 0 })).toBe("Ya usaste tus 2 transmisiones de prueba.");
  });

  it("la marca de agua dice Modo práctica y no estorba los toques", () => {
    render(<MarcaPractica />);
    const marca = screen.getByTestId("marca-practica");
    expect(marca.textContent).toMatch(/Modo práctica/);
    expect(marca.style.pointerEvents).toBe("none");
  });
});
