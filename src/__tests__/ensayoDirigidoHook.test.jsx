// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";

// Canal falso de Realtime: lo que un equipo manda le llega a los demás del mismo canal (no a sí mismo).
const canales = {};
vi.mock("../lib/supabaseClient.js", () => ({
  supabase: {
    channel: (nombre) => {
      const ch = { nombre, oyentes: {}, on(_t, { event }, fn) { this.oyentes[event] = fn; return this; },
        subscribe(cb) { (canales[nombre] ||= []).push(ch); cb?.("SUBSCRIBED"); return ch; },
        send({ event, payload }) { (canales[nombre] || []).filter((c) => c !== ch).forEach((c) => c.oyentes[event]?.({ payload })); } };
      return ch;
    },
    removeChannel: (ch) => { canales[ch.nombre] = (canales[ch.nombre] || []).filter((c) => c !== ch); },
  },
}));
import { useEnsayoDirigido } from "../lib/ensayoDirigido.js";

describe("useEnsayoDirigido", () => {
  it("el líder dirige y quien llega después se entera de quién dirige", () => {
    const lider = renderHook(() => useEnsayoDirigido("ensayo-evento-1", "A"));
    act(() => lider.result.current.actualizar({ liderId: "A", liderNombre: "Ana", songItemId: "i1", sectionIdx: 0 }));
    const musico = renderHook(() => useEnsayoDirigido("ensayo-evento-1", "B"));
    expect(musico.result.current.estado?.liderNombre).toBe("Ana");
    act(() => lider.result.current.actualizar({ songItemId: "i2", sectionIdx: 1 }));
    expect(musico.result.current.estado).toMatchObject({ songItemId: "i2", sectionIdx: 1 });
    // Otro culto no se mezcla.
    const otro = renderHook(() => useEnsayoDirigido("ensayo-evento-2", "C"));
    expect(otro.result.current.estado).toBeNull();
    act(() => lider.result.current.actualizar({ liderId: null, liderNombre: null }));
    expect(musico.result.current.estado).toBeNull();
  });
});
