// @vitest-environment jsdom
// Cita de varios versículos en el orden del culto (2026-12-03, pedido de una iglesia y de Eldin): queda
// como UN elemento, pero se proyecta un versículo por diapositiva.
import { describe, it, expect, vi } from "vitest";

vi.mock("../lib/supabaseClient.js", () => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, in: () => q, maybeSingle: async () => ({ data: null, error: null }), single: async () => ({ data: null, error: null }), then: (r) => r({ data: [], error: null }) };
  return { supabase: { from: () => q, rpc: async () => ({ data: null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; }, send: async () => {} }), removeChannel: () => {}, storage: { from: () => ({ list: async () => ({ data: [] }), getPublicUrl: () => ({ data: { publicUrl: "" } }) }) }, auth: { getSession: async () => ({ data: { session: null } }) } }, callUsersFunction: async () => ({}) };
});
window.matchMedia ||= () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
const { buildSlides } = await import("../PrototipoWorshipFlow.jsx");
const { expandirVersiculosLargos } = await import("../lib/dividirTexto.js");

const cita = {
  id: "c1", type: "biblia", reference: "Juan 3:16-18", version: "RV1960", text: "a b c", bookId: 43, bookName: "Juan", chapter: 3, verseStart: 16, verseEnd: 18,
  versos: [{ verse: 16, text: "Porque de tal manera" }, { verse: 17, text: "Porque no envió Dios" }, { verse: 18, text: "El que en él cree" }],
};

describe("Cita de varios versículos", () => {
  it("un versículo por diapositiva, cada una con su cita", () => {
    const s = buildSlides([cita], []);
    expect(s.map((x) => x.reference)).toEqual(["Juan 3:16", "Juan 3:17", "Juan 3:18"]);
    expect(s.every((x) => x.citaDe === "c1" && x.baseSlideId === "c1" && x.slideId.startsWith("c1~"))).toBe(true);
    expect(s[1].text).toBe("Porque no envió Dios");
  });
  it("un versículo largo partido sigue perteneciendo a su elemento", () => {
    const largo = { ...cita, versos: [{ verse: 16, text: Array(90).fill("palabra").join(" ") }, { verse: 17, text: "corto" }] };
    const s = expandirVersiculosLargos(buildSlides([largo], []), 40);
    expect(s.length).toBeGreaterThan(2);
    expect(s.every((x) => x.baseSlideId === "c1")).toBe(true);
  });
  it("sin el texto de cada versículo sale como antes", () => {
    const { versos, ...vieja } = cita; // eslint-disable-line no-unused-vars
    expect(buildSlides([vieja], []).map((x) => x.slideId)).toEqual(["c1"]);
  });
});
