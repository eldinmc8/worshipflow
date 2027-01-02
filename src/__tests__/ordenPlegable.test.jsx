// @vitest-environment jsdom
// Orden del culto plegable (pedido de Eldin, 2027-01-01): en la pestaña Biblia el orden del culto nace
// plegado como una franja; al tocarla se abre encima, y al tocar algo adentro se vuelve a esconder.
// En las demás pestañas sigue fijo, con "Esconder" para plegarlo. Cada computadora lo recuerda.
import React, { useState } from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, within } from "@testing-library/react";
import { leerOrdenPlegado, guardarOrdenPlegado, pestanaDelOrden, ORDEN_PLEGADO_INICIAL } from "../lib/ordenPlegable.js";

vi.mock("../lib/supabaseClient.js", () => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, in: () => q, maybeSingle: async () => ({ data: null, error: null }), single: async () => ({ data: null, error: null }), then: (r) => r({ data: [], error: null }) };
  return { supabase: { from: () => q, rpc: async () => ({ data: null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; }, send: async () => {} }), removeChannel: () => {}, storage: { from: () => ({ list: async () => ({ data: [] }), getPublicUrl: () => ({ data: { publicUrl: "" } }) }) }, auth: { getSession: async () => ({ data: { session: null } }) } }, callUsersFunction: async () => ({}) };
});
vi.mock("../lib/confirm.js", () => ({ confirmDialog: vi.fn(async () => true) }));
globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => [] }));
const { MultimediaControl } = await import("../pantallas/envivo.jsx");
afterEach(cleanup);
beforeEach(() => localStorage.clear());
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };

describe("preferencia del orden plegado", () => {
  it("nace plegado en la Biblia y fijo en las demás pestañas", () => {
    expect(leerOrdenPlegado()).toEqual(ORDEN_PLEGADO_INICIAL);
    expect(pestanaDelOrden("biblia")).toBe("biblia");
    expect(pestanaDelOrden("transmision")).toBe("otras");
    expect(pestanaDelOrden("estilo")).toBe("otras");
  });
  it("recuerda lo elegido y aguanta datos dañados", () => {
    guardarOrdenPlegado({ biblia: false, otras: true });
    expect(leerOrdenPlegado()).toEqual({ biblia: false, otras: true });
    localStorage.setItem("wf_orden_plegado", "{roto");
    expect(leerOrdenPlegado()).toEqual(ORDEN_PLEGADO_INICIAL);
  });
});

const orden = [
  { id: "b1", type: "seccion", title: "Bienvenida" },
  { id: "t1", type: "slide", title: "Aviso de ayuno", subtitle: "", bg: "#1B2029", bgType: "color" },
  { id: "t2", type: "slide", title: "Ofrenda", subtitle: "", bg: "#1B2029", bgType: "color" },
];
const aviso = { slideId: "t1", type: "slide", title: "Aviso de ayuno", subtitle: "", bg: "#1B2029", bgType: "color" };
const ofrenda = { slideId: "t2", type: "slide", title: "Ofrenda", subtitle: "", bg: "#1B2029", bgType: "color" };

function Consola({ gotoPlanSlide = () => {} }) {
  const [liveStyle, setLiveStyle] = useState({ theme: "stage", font: "elegante" });
  return <MultimediaControl eventTitle="Culto" serviceOrder={orden} library={[]} slides={[aviso, ofrenda]} activeIdx={0} adHocIdx={0} goto={() => {}} gotoPlanSlide={gotoPlanSlide} blanked={false} setBlanked={() => {}} current={aviso} next={null} onEnd={() => {}} canEnd liveOwner="yo" liveStyle={liveStyle} setLiveStyle={setLiveStyle} isCompact={false} myIglesiaId="igl" onOpenPublicScreen={() => {}} onReordenarOrden={() => {}} onAddLiveSlide={() => {}} onEditLiveSlide={() => {}} onOcultar={() => {}} onQuitarDelOrden={() => {}} onInsertarItems={() => {}} />;
}
const ordenVisible = () => screen.getByLabelText("Orden del culto").style.display !== "none";

describe("Consola: orden del culto plegable", () => {
  it("en Transmisión está fijo y se puede esconder", () => {
    render(<Consola />);
    expect(ordenVisible()).toBe(true);
    fireEvent.click(screen.getByLabelText("Esconder el orden del culto"));
    expect(ordenVisible()).toBe(false);
    expect(screen.getByLabelText("Abrir el orden del culto")).toBeTruthy();
    expect(leerOrdenPlegado().otras).toBe(true);
  });
  it("en la Biblia nace plegado, se abre con un toque y se esconde al tocar algo adentro", () => {
    const gotoPlanSlide = vi.fn();
    render(<Consola gotoPlanSlide={gotoPlanSlide} />);
    fireEvent.click(screen.getByText("Biblia"));
    expect(ordenVisible()).toBe(false);
    fireEvent.click(screen.getByLabelText("Abrir el orden del culto"));
    expect(ordenVisible()).toBe(true);
    fireEvent.click(within(screen.getByLabelText("Orden del culto")).getByText("Ofrenda"));
    expect(gotoPlanSlide).toHaveBeenCalledWith(1);
    expect(ordenVisible()).toBe(false);
  });
  it("abierto encima se cierra con Escape, y \"Dejar abierto\" lo deja fijo en esa pestaña", () => {
    render(<Consola />);
    fireEvent.click(screen.getByText("Biblia"));
    fireEvent.click(screen.getByLabelText("Abrir el orden del culto"));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(ordenVisible()).toBe(false);
    fireEvent.click(screen.getByLabelText("Abrir el orden del culto"));
    fireEvent.click(screen.getByLabelText("Dejar abierto"));
    expect(ordenVisible()).toBe(true);
    expect(screen.queryByLabelText("Abrir el orden del culto")).toBeNull();
    expect(leerOrdenPlegado().biblia).toBe(false);
  });
});
