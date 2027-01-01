// @vitest-environment jsdom
// Iglesia sin plan (Eldin, 2027-01-01): barra en la computadora y pastilla en el teléfono, solo administradores.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

const estado = vi.hoisted(() => ({ plan: null }));
vi.mock("../lib/supabaseClient.js", () => ({ supabase: { rpc: () => Promise.resolve({ data: null, error: null }) }, callUsersFunction: vi.fn() }));
vi.mock("../lib/planes.js", async (original) => ({ ...(await original()), usePlan: () => estado.plan, abrirPlanes: vi.fn() }));
import { abrirPlanes } from "../lib/planes.js";
import { BarraSinPlan, PastillaSinPlan, textoSinPlan } from "../components/PruebaPlan.jsx";

beforeEach(() => { abrirPlanes.mockClear(); });
afterEach(cleanup);

describe("aviso de iglesia sin plan", () => {
  it("el administrador lo ve y abre los planes", () => {
    estado.plan = { plan: "gratis", plan_contratado: "gratis", sin_plan: true, soy_admin: true };
    render(<><BarraSinPlan /><PastillaSinPlan /></>);
    expect(screen.getByText("Tu iglesia aún no tiene plan. Elige uno para transmitir tu culto")).toBeTruthy();
    fireEvent.click(screen.getByText("Ver planes"));
    fireEvent.click(screen.getByText("Sin plan"));
    expect(abrirPlanes).toHaveBeenCalledTimes(2);
  });
  it.each([
    ["sin permiso de administrador", { plan: "gratis", sin_plan: true, soy_admin: false }],
    ["con plan pagado", { plan: "ministerio", sin_plan: false, soy_admin: true }],
    ["en el Gratis de antes", { plan: "gratis", sin_plan: false, soy_admin: true }],
    ["mientras carga", null],
  ])("no sale %s", (_, plan) => {
    estado.plan = plan;
    const { container } = render(<><BarraSinPlan /><PastillaSinPlan /></>);
    expect(container.innerHTML).toBe("");
  });
  it("a quien se le venció un plan le dice que ya no tiene", () => {
    expect(textoSinPlan({ plan_contratado: "ministerio" })).toMatch(/ya no tiene plan/);
  });
});
