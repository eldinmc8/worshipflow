// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
vi.mock("../lib/supabaseClient.js", () => ({ supabase: { rpc: async () => ({ data: null, error: null }) } }));
vi.mock("../lib/plantillasIglesia.js", () => ({ listarPlantillasIglesia: async () => [], guardarPlantillaIglesia: vi.fn(), borrarPlantillaIglesia: vi.fn() }));
import EditorDiapositivas from "../components/EditorDiapositivas.jsx";
import { nuevaDiapositiva, nuevaCapaTexto } from "../lib/diapositivas.js";

const abrir = (props = {}) => {
  const onGuardar = vi.fn();
  const diapositivas = [{ ...nuevaDiapositiva(), capas: [nuevaCapaTexto({ texto: "Hola" })] }];
  render(<EditorDiapositivas titulo="Anuncios" diapositivas={diapositivas} onGuardar={onGuardar} onCerrar={() => {}} {...props} />);
  return { onGuardar, diapositivas };
};
const barra = () => screen.getByRole("toolbar", { name: "Agregar a la diapositiva" });

beforeEach(() => { window.innerWidth = 1366; globalThis.ResizeObserver ||= class { observe() {} disconnect() {} }; });
afterEach(cleanup);

describe("editor de diapositivas: herramientas a la izquierda", () => {
  it("busca un dibujo, lo agrega y lo guarda con su dirección corta; lo que ya estaba no cambia", () => {
    const { onGuardar, diapositivas } = abrir();
    fireEvent.change(screen.getByLabelText("Buscar elementos"), { target: { value: "guitarra" } });
    fireEvent.click(screen.getByRole("button", { name: "Guitarra" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Listo" })[0]);
    const guardado = JSON.stringify(onGuardar.mock.calls[0]);
    expect(guardado).toContain('"/elementos/guitar.svg"');
    expect(guardado).toContain('"color":"#FFFFFF"');
    expect(guardado).toContain(JSON.stringify(diapositivas[0].capas[0]));
  });

  it("deshacer quita el dibujo", () => {
    const { onGuardar } = abrir();
    fireEvent.click(screen.getByRole("button", { name: "Cruz" }));
    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Listo" })[0]);
    expect(JSON.stringify(onGuardar.mock.calls[0])).not.toContain("/elementos/");
  });

  it("el color del elemento y los fondos listos se cambian a la derecha", () => {
    const { onGuardar } = abrir();
    fireEvent.click(screen.getByRole("button", { name: "Fondo Escenario" }));
    fireEvent.click(screen.getByRole("button", { name: "Cruz" }));
    expect(screen.getByText("Elemento")).toBeTruthy();
    expect(document.querySelector('[data-elemento="/elementos/cross.svg"]')).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Listo" })[0]);
    expect(JSON.stringify(onGuardar.mock.calls[0])).toContain('"/fondos-diseno/escenario.jpg"');
  });

  it("siguen todas las formas de agregar: plantillas, texto, imagen, formas, íconos y fondo", () => {
    abrir();
    expect(within(barra()).getAllByRole("button").map((b) => b.textContent)).toEqual(["Plantillas", "Elementos", "Texto", "Imagen", "Formas", "Íconos", "Fondo"]);
    fireEvent.click(within(barra()).getByText("Plantillas"));
    expect(screen.getByTestId("galeria-disenos")).toBeTruthy();
    expect(screen.getByText("Guardar esta como plantilla")).toBeTruthy();
    fireEvent.click(within(barra()).getByText("Íconos"));
    expect(screen.getByLabelText("Buscar íconos")).toBeTruthy();
  });

  it("una diapositiva nueva abre en las plantillas", () => {
    abrir({ nueva: true });
    expect(within(barra()).getByText("Plantillas").closest("button").getAttribute("aria-pressed")).toBe("true");
  });
});
