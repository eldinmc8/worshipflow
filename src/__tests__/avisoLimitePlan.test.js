import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../lib/monitoreo.js", () => ({ reportarError: vi.fn() }));

import { notifyError, subscribeToast, esLimiteDelPlan } from "../lib/toast.js";
import { reportarError } from "../lib/monitoreo.js";

describe("aviso de tope del plan", () => {
  beforeEach(() => { vi.clearAllMocks(); vi.spyOn(console, "error").mockImplementation(() => {}); });

  it("muestra el mensaje real de la base cuando la iglesia llegó al tope de canciones", () => {
    const vistos = [];
    const quitar = subscribeToast((t) => vistos.push(t));
    const err = { code: "P0001", message: "Tu plan permite hasta 20 canciones. Mejora tu plan en Ajustes → Plan para agregar más.", hint: "limite_plan_canciones", details: null };
    notifyError("No se pudo guardar la canción", err);
    quitar();
    expect(vistos).toHaveLength(1);
    expect(vistos[0].message).toBe(err.message);
    expect(vistos[0].type).toBe("error");
    expect(reportarError).not.toHaveBeenCalled();
  });

  it("si trae un botón (una canción que se guardó sin señal), dice cuál fue y deja el botón", () => {
    const vistos = [];
    const quitar = subscribeToast((t) => vistos.push(t));
    const boton = { label: "Descartar", onClick: () => {} };
    notifyError('No se pudo guardar "Santo"', { hint: "limite_plan_canciones", message: "Tu plan permite hasta 20 canciones." }, boton);
    quitar();
    expect(vistos[0].message).toBe('No se pudo guardar "Santo": Tu plan permite hasta 20 canciones.');
    expect(vistos[0].accion).toBe(boton);
  });

  it("un error cualquiera sigue con el aviso de siempre", () => {
    const vistos = [];
    const quitar = subscribeToast((t) => vistos.push(t));
    notifyError("No se pudo guardar la canción", { code: "23505", message: "duplicate key" });
    quitar();
    expect(vistos[0].message).toBe("No se pudo guardar la canción. Inténtalo de nuevo.");
    expect(reportarError).toHaveBeenCalled();
  });

  it("reconoce el tope por el hint, por la marca de la función o por el texto", () => {
    expect(esLimiteDelPlan({ hint: "limite_plan_miembros" })).toBe(true);
    expect(esLimiteDelPlan({ limite_plan: "miembros" })).toBe(true);
    expect(esLimiteDelPlan({ message: "Tu plan permite hasta 1 ministerio(s)." })).toBe(true);
    expect(esLimiteDelPlan({ message: "otra cosa" })).toBe(false);
    expect(esLimiteDelPlan(null)).toBe(false);
  });
});
