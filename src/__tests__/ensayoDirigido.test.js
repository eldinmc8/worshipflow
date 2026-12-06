import { describe, it, expect, vi } from "vitest";

vi.mock("../lib/supabaseClient.js", () => ({ supabase: {} }));
import { canalDeEnsayo, estadoRecibido } from "../lib/ensayoDirigido.js";

describe("Dirigir a los músicos fuera de vivo", () => {
  it("cada ensayo tiene su propio canal", () => {
    expect(canalDeEnsayo("evento", "e1")).toBe("ensayo-evento-e1");
    expect(canalDeEnsayo("repertorio", "r1")).toBe("ensayo-repertorio-r1");
    expect(canalDeEnsayo("evento", "e1")).not.toBe(canalDeEnsayo("evento", "e2"));
    expect(canalDeEnsayo("cancion", null)).toBeNull();
  });
  it("marca el heartbeat con la hora de este equipo, no la del líder", () => {
    const ahora = new Date("2026-12-06T12:00:00Z");
    const e = estadoRecibido({ liderId: "d1", liderNombre: "Ana", songItemId: "i2", sectionIdx: 3, heartbeat: "2020-01-01T00:00:00Z" }, ahora);
    expect(e).toEqual({ liderId: "d1", liderNombre: "Ana", songItemId: "i2", sectionIdx: 3, heartbeat: ahora.toISOString() });
  });
  it("sin líder = nadie dirige", () => {
    expect(estadoRecibido({ liderId: null })).toBeNull();
    expect(estadoRecibido(null)).toBeNull();
  });
});
