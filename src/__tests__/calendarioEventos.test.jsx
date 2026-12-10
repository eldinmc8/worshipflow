// @vitest-environment jsdom
// Eventos → Calendario por mes: cuadrícula que empieza en lunes, pasar de mes y ver los eventos del día.
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import CalendarioEventos from "../components/CalendarioEventos.jsx";
import { semanasDelMes, eventosDelMesPorDia, diaInicialDelMes } from "../lib/calendarioEventos.js";

afterEach(cleanup);
beforeEach(() => sessionStorage.clear());

describe("calendarioEventos", () => {
  it("diciembre 2026 empieza en martes (lunes primero)", () => {
    const s = semanasDelMes(2026, 11);
    expect(s[0]).toEqual([null, 1, 2, 3, 4, 5, 6]);
    expect(s.flat().filter(Boolean).length).toBe(31);
  });
  it("agrupa por día y ordena por hora; sin eventos el mes no marca día", () => {
    const evs = [{ id: "b", date: "2027-01-03", hora: "17:00" }, { id: "a", date: "2027-01-03", hora: "10:00" }, { id: "c", date: null }];
    const p = eventosDelMesPorDia(evs, 2027, 0);
    expect(p[3].map((e) => e.id)).toEqual(["a", "b"]);
    expect(diaInicialDelMes(p, 2027, 0, new Date(2026, 11, 10))).toBe(3);
    expect(diaInicialDelMes({}, 2027, 1, new Date(2026, 11, 10))).toBe(null);
  });
  it("pasa al mes siguiente y muestra los eventos del primer día con eventos", () => {
    const hoy = new Date();
    const sig = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 7);
    const iso = `${sig.getFullYear()}-${String(sig.getMonth() + 1).padStart(2, "0")}-07`;
    render(<CalendarioEventos events={[{ id: "e1", title: "Culto de jóvenes", date: iso }]} renderEvento={(ev) => <div key={ev.id}>{ev.title}</div>} />);
    expect(screen.queryByText("Culto de jóvenes")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mes siguiente" }));
    expect(screen.getByText("Culto de jóvenes")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hoy" }));
    expect(screen.queryByText("Culto de jóvenes")).toBeNull();
  });
});
