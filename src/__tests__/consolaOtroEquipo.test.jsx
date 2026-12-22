// @vitest-environment jsdom
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, within } from "@testing-library/react";

vi.mock("../lib/supabaseClient.js", () => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, in: () => q, maybeSingle: async () => ({ data: null, error: null }), single: async () => ({ data: null, error: null }), then: (r) => r({ data: [], error: null }) };
  return { supabase: { from: () => q, rpc: async () => ({ data: null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; }, send: async () => {} }), removeChannel: () => {}, storage: { from: () => ({ list: async () => ({ data: [] }), getPublicUrl: () => ({ data: { publicUrl: "" } }) }) }, auth: { getSession: async () => ({ data: { session: null } }) } }, callUsersFunction: async () => ({}) };
});
const { MultimediaControl } = await import("../pantallas/envivo.jsx");
afterEach(cleanup);
beforeEach(() => { localStorage.clear(); });
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };

const lamina = (id, title) => ({ slideId: id, type: "slide", title, subtitle: "", bg: "#1B2029", bgType: "color" });
const slides = [lamina("t1", "Bienvenida"), lamina("t2", "Ofrenda")];
const orden = slides.map((s) => ({ id: s.slideId, type: "slide", title: s.title, subtitle: "", bg: s.bg, bgType: "color" }));

// Otra computadora transmite (2026-12-22): antes esta consola se veía como si mandara y nada salía en la pantalla.
describe("consola mientras transmite otro equipo", () => {
  const pintar = (sinMando) => {
    const goto = vi.fn(); const gotoPlanSlide = vi.fn();
    render(<MultimediaControl eventTitle="Culto" serviceOrder={orden} library={[]} slides={slides} activeIdx={0} adHocIdx={0} goto={goto} gotoPlanSlide={gotoPlanSlide} blanked={false} setBlanked={() => {}} current={slides[0]} next={slides[1]} onEnd={() => {}} canEnd liveOwner="Ana" liveStyle={{ theme: "stage", font: "elegante" }} setLiveStyle={() => {}} isCompact={false} myIglesiaId="igl" onOpenPublicScreen={() => {}} onReordenarOrden={() => {}} onAddLiveSlide={() => {}} onEditLiveSlide={() => {}} onOcultar={() => {}} sinMando={sinMando} />);
    return { goto, gotoPlanSlide };
  };
  it("lo dice, no muestra botones que no harían nada y ofrece tomar el control", () => {
    const onTomar = vi.fn();
    pintar({ quien: "Ana", onTomar, avisar: () => {} });
    expect(screen.getByText(/Ana está transmitiendo desde otro equipo/)).toBeTruthy();
    expect(screen.getByText("La pantalla la maneja Ana")).toBeTruthy();
    expect(screen.queryByText("Siguiente")).toBe(null);
    expect(screen.queryByText("Negro")).toBe(null);
    const botones = screen.getAllByText("Tomar el control aquí");
    expect(botones.length).toBe(2); // la franja de arriba y el botón grande de abajo
    fireEvent.click(botones[1]);
    expect(onTomar).toHaveBeenCalledTimes(1);
  });
  it("con la misma cuenta en las dos computadoras, dice 'otro equipo'", () => {
    pintar({ quien: null, onTomar: () => {}, avisar: () => {} });
    expect(screen.getByText(/Otro equipo está transmitiendo este culto/)).toBeTruthy();
    expect(screen.getByText("La pantalla se maneja desde otro equipo")).toBeTruthy();
  });
  it("las flechas avisan en vez de mover, y tocar el orden solo muestra sus diapositivas", () => {
    const avisar = vi.fn();
    const { goto, gotoPlanSlide } = pintar({ quien: "Ana", onTomar: () => {}, avisar });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(avisar).toHaveBeenCalledTimes(1);
    expect(goto).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByLabelText("Orden del culto")).getByText("Ofrenda").closest(".orden-fila"));
    expect(gotoPlanSlide).not.toHaveBeenCalled();
  });
  it("quien sí transmite tiene su mando de siempre", () => {
    const { goto } = pintar(null);
    expect(screen.queryByText("Tomar el control aquí")).toBe(null);
    fireEvent.click(screen.getByText("Siguiente"));
    expect(goto).toHaveBeenCalledWith(1);
  });
});
