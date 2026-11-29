// @vitest-environment jsdom
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { lineasBeneficio, diasParaPlazo } from "../lib/beneficios.js";
import VentanaBeneficio from "../components/VentanaBeneficio.jsx";

afterEach(cleanup);
const ahora = new Date("2026-11-30T12:00:00Z").getTime();

describe("textos del beneficio", () => {
  it("fase 1: 6 meses gratis y $9.99 congelado", () => {
    const l = lineasBeneficio("fase_1");
    expect(l[0]).toMatch(/^6 meses gratis/);
    expect(l.join(" ")).toMatch(/\$9\.99.*congelado/);
    expect(l.length).toBe(2);
  });
  it("fase 2 y lista de espera", () => {
    expect(lineasBeneficio("fase_2")[1]).toMatch(/6 meses a \$9\.99/);
    expect(lineasBeneficio("lista_espera")[0]).toMatch(/^1 mes gratis/);
    expect(lineasBeneficio("nada")).toEqual([]);
  });
  it("días que quedan, hacia arriba, y null si no hay plazo o ya pasó", () => {
    expect(diasParaPlazo("2026-12-07T05:59:00Z", ahora)).toBe(7);
    expect(diasParaPlazo("2026-11-30T14:00:00Z", ahora)).toBe(1);
    expect(diasParaPlazo("2026-11-29T00:00:00Z", ahora)).toBeNull();
    expect(diasParaPlazo(null, ahora)).toBeNull();
  });
});

describe("ventana del beneficio", () => {
  const b = { grupo: "fase_1", plazo_hasta: "2026-12-07T05:59:00Z", activado_en: null };
  it("muestra el beneficio, los días y qué pasa si no lo toman", () => {
    render(<VentanaBeneficio beneficio={b} ahora={ahora} onActivar={() => {}} onAhoraNo={() => {}} />);
    expect(screen.getByText(/Te quedan 7 días/)).toBeTruthy();
    expect(screen.getByText(/pasa al plan Gratis/)).toBeTruthy();
  });
  it("Activar y Ahora no llaman a lo suyo", () => {
    const activar = vi.fn(); const no = vi.fn();
    render(<VentanaBeneficio beneficio={b} ahora={ahora} onActivar={activar} onAhoraNo={no} />);
    fireEvent.click(screen.getByText("Activar beneficio"));
    fireEvent.click(screen.getByText("Ahora no"));
    expect(activar).toHaveBeenCalledTimes(1);
    expect(no).toHaveBeenCalledTimes(1);
  });
  it("sin grupo no muestra nada", () => {
    const { container } = render(<VentanaBeneficio beneficio={null} onActivar={() => {}} onAhoraNo={() => {}} />);
    expect(container.innerHTML).toBe("");
  });
});
