// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import CodigoDelEnlace, { mensajeErrorCodigo } from "../components/CodigoDelEnlace.jsx";

describe("código de invitación solo por enlace", () => {
  it("sin código no muestra nada", () => {
    const { container } = render(<CodigoDelEnlace codigo="" />);
    expect(container.textContent).toBe("");
  });
  it("con código del enlace muestra la nota y, si falla, Crear sin el código", () => {
    render(<CodigoDelEnlace codigo="promo1" hayError onQuitar={() => {}} />);
    expect(screen.getByText(/Tu enlace trae un beneficio/)).toBeTruthy();
    expect(screen.getByText("Crear sin el código")).toBeTruthy();
  });
  it("traduce los errores del servidor", () => {
    expect(mensajeErrorCodigo("Ese código de invitación ya se usó. Deja el campo vacío")).toMatch(/ya se usó.*Crear sin el código/);
    expect(mensajeErrorCodigo("Ese código de invitación ya venció. Deja el campo vacío")).toMatch(/beneficio.*ya expiró.*Crear sin el código.*forma normal/);
    expect(mensajeErrorCodigo("Código de invitación incorrecto.")).toMatch(/no es válido/);
    expect(mensajeErrorCodigo("Tu sesión venció.")).toBe("Tu sesión venció.");
  });
});
