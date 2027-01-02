// @vitest-environment jsdom
// Ajustes → Conectar con tu IA (Eldin, 2027-01-02): la dirección, copiar y una pestaña por app.
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../lib/toast.js", () => ({ showToast: vi.fn() }));
import ConectarConClaude from "../components/ConectarConClaude.jsx";
import { DIRECCION_CONECTOR, textoQuePuedeHacer, partesConNegrita, APPS_IA } from "../lib/conectarIA.js";
import { metadatosRecurso } from "../../api/_conector/protocolo.js";

afterEach(cleanup);

describe("Conectar con tu IA", () => {
  it("muestra la dirección del conector y la copia", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<ConectarConClaude plan={{ plan: "iglesia", sin_plan: false }} />);
    expect(screen.getByTestId("direccion-conector").textContent).toBe("https://app.worshipflowapp.com/mcp");
    fireEvent.click(screen.getByLabelText("Copiar la dirección"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("https://app.worshipflowapp.com/mcp"));
    expect(await screen.findByText("Copiada")).toBeTruthy();
  });

  it("una pestaña por app, cada una con sus pasos; Gemini avisa que es solo en Estados Unidos", () => {
    render(<ConectarConClaude plan={null} />);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Claude", "ChatGPT", "Gemini"]);
    expect(screen.getByText("Agregar conector personalizado")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "ChatGPT" }));
    expect(screen.getByText("Add custom MCP server")).toBeTruthy();
    expect(screen.queryByText(/Estados Unidos/)).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Gemini" }));
    expect(screen.getByText(/Estados Unidos/)).toBeTruthy();
    expect(screen.getByText("Add a custom app")).toBeTruthy();
  });

  it("la dirección es la misma que anuncia el conector", () => {
    expect(metadatosRecurso("https://app.worshipflowapp.com", { url: "https://x.supabase.co" }).resource).toBe(DIRECCION_CONECTOR);
  });

  it("dice qué puede hacer según el plan", () => {
    expect(textoQuePuedeHacer({ plan: "ministerio", sin_plan: false })).toMatch(/armar el orden del culto/);
    expect(textoQuePuedeHacer({ plan: "gratis", sin_plan: false })).toMatch(/armar el orden del culto/);
    expect(textoQuePuedeHacer({ plan: "crecimiento", sin_plan: true })).toMatch(/armar el orden del culto/);
    expect(textoQuePuedeHacer(null)).toBe("");
  });

  it("negritas de los pasos", () => {
    expect(partesConNegrita("Toca **Next** ya")).toEqual([{ negrita: false, texto: "Toca " }, { negrita: true, texto: "Next" }, { negrita: false, texto: " ya" }]);
    expect(APPS_IA.every((a) => a.pasos.length >= 3)).toBe(true);
  });
});
