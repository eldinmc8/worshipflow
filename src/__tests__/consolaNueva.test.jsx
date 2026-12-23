// @vitest-environment jsdom
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen } from "@testing-library/react";

vi.mock("../lib/supabaseClient.js", () => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, in: () => q, maybeSingle: async () => ({ data: null, error: null }), single: async () => ({ data: null, error: null }), then: (r) => r({ data: [], error: null }) };
  return { supabase: { from: () => q, rpc: async () => ({ data: null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; }, send: async () => {} }), removeChannel: () => {}, storage: { from: () => ({ list: async () => ({ data: [] }), getPublicUrl: () => ({ data: { publicUrl: "" } }) }) }, auth: { getSession: async () => ({ data: { session: null } }) } }, callUsersFunction: async () => ({}) };
});
const { ponerAspectoNuevo } = await import("../lib/aspecto.js");
const { MultimediaControl } = await import("../pantallas/envivo.jsx");
afterEach(cleanup);
beforeEach(() => { localStorage.clear(); });
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };

// Aspecto nuevo (2026-12-23): sin encabezado ni cinta de Transmisión, nada de lo que vivía ahí se pierde.
describe("consola con el aspecto nuevo", () => {
  const canto = (id, bloque) => ({ slideId: id, type: "cancion", songId: "c1", songTitle: "Canto", blockLabel: bloque, blockKey: bloque, lines: ["letra"], itemId: "o1" });
  const letra = [canto("a", "Estrofa 1"), canto("b", "Coro")];
  const pintar = () => {
    const onNotificaciones = vi.fn();
    render(<MultimediaControl eventTitle="Culto" serviceOrder={[{ id: "o1", type: "cancion", songId: "c1", title: "Canto" }]} library={[]} slides={letra} activeIdx={0} adHocIdx={0} goto={() => {}} gotoPlanSlide={() => {}} blanked={false} setBlanked={() => {}} current={letra[0]} next={letra[1]} onEnd={() => {}} canEnd liveOwner="Ana" liveStyle={{}} setLiveStyle={() => {}} onNotificaciones={onNotificaciones} sinLeer={3} />);
    return onNotificaciones;
  };
  afterEach(() => ponerAspectoNuevo(false));
  it("la campana, 'Desde biblioteca' y las cuatro pestañas siguen a la mano", () => {
    ponerAspectoNuevo(true);
    const abrir = pintar();
    fireEvent.click(screen.getByLabelText("Notificaciones: 3 sin leer"));
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(screen.getAllByText("Desde biblioteca").length).toBe(1);
    ["Transmisión", "Biblia", "Estilo", "Insertar"].forEach((t) => expect(screen.getByText(t)).toBeTruthy());
  });
  it("con el aspecto anterior no aparece la campana en la consola", () => {
    ponerAspectoNuevo(false);
    pintar();
    expect(screen.queryByLabelText(/Notificaciones/)).toBe(null);
    expect(screen.getAllByText("Desde biblioteca").length).toBe(1);
  });
});
