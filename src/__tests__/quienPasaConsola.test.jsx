// @vitest-environment jsdom
import React, { useState } from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, within, act } from "@testing-library/react";

// ¿Quién pasa las diapositivas del sermón? (pedido de Eldin, 2026-12-25): en la consola, Multimedia ve si las pasa el
// predicador desde su celular y lo puede cambiar.
vi.mock("../lib/supabaseClient.js", () => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, in: () => q, maybeSingle: async () => ({ data: null, error: null }), single: async () => ({ data: null, error: null }), then: (r) => r({ data: [], error: null }) };
  return { supabase: { from: () => q, rpc: async () => ({ data: null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; }, send: async () => {} }), removeChannel: () => {}, storage: { from: () => ({ list: async () => ({ data: [] }), getPublicUrl: () => ({ data: { publicUrl: "" } }) }) }, auth: { getSession: async () => ({ data: { session: null } }) } }, callUsersFunction: async () => ({}) };
});
const { MultimediaControl } = await import("../pantallas/envivo.jsx");
const { resolverConfirm } = await import("../lib/confirm.js");
afterEach(cleanup);
beforeEach(() => { localStorage.clear(); });
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };

const ordenCon = (pasa) => [
  { id: "b1", type: "seccion", title: "Bienvenida" },
  { id: "t0", type: "slide", title: "Bienvenidos", subtitle: "", bg: "#1B2029", bgType: "color" },
  { id: "pred", type: "seccion", title: "Predicación", encargados: [{ id: "e1", n: "Pedro Gómez", usuarioId: "u1", status: "confirmado" }] },
  { id: "t1", type: "slide", title: "La gracia que transforma", subtitle: "", bg: "#1B2029", bgType: "color", bosquejoDe: "pred", bosquejoPasa: pasa },
  { id: "t2", type: "slide", title: "La gracia nos encuentra", subtitle: "", bg: "#1B2029", bgType: "color", bosquejoDe: "pred", bosquejoPasa: pasa },
];
const diapositiva = (id, title) => ({ slideId: id, type: "slide", title, subtitle: "", bg: "#1B2029", bgType: "color" });
const slides = [diapositiva("t0", "Bienvenidos"), diapositiva("t1", "La gracia que transforma"), diapositiva("t2", "La gracia nos encuentra")];

function Consola({ pasa, alAire, onQuienPasa }) {
  const [liveStyle, setLiveStyle] = useState({ theme: "stage", font: "elegante" });
  return <MultimediaControl eventTitle="Culto" serviceOrder={ordenCon(pasa)} library={[]} slides={slides} activeIdx={alAire} adHocIdx={0} goto={() => {}} gotoPlanSlide={() => {}} blanked={false} setBlanked={() => {}} current={slides[alAire]} next={slides[alAire + 1] || null} onEnd={() => {}} canEnd liveOwner="yo" liveStyle={liveStyle} setLiveStyle={setLiveStyle} isCompact={false} myIglesiaId="igl" onOpenPublicScreen={() => {}} onReordenarOrden={() => {}} onAddLiveSlide={() => {}} onEditLiveSlide={() => {}} onOcultar={() => {}} onQuienPasa={onQuienPasa} />;
}

describe("la consola y quién pasa las diapositivas del sermón", () => {
  it("con el sermón al aire, avisa que lo pasa el predicador y deja pasarlas a Multimedia", async () => {
    const onQuienPasa = vi.fn();
    render(<Consola pasa="predicador" alAire={1} onQuienPasa={onQuienPasa} />);
    expect(screen.getByText(/Pedro pasa sus diapositivas desde su celular/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Las paso yo" }));
    await act(async () => { resolverConfirm(true); });
    expect(onQuienPasa).toHaveBeenCalledWith("pred", "multimedia");
  });
  it("si no es el sermón lo que está al aire, no hay aviso", () => {
    render(<Consola pasa="predicador" alAire={0} onQuienPasa={vi.fn()} />);
    expect(screen.queryByText(/pasa sus diapositivas desde su celular/)).toBeNull();
  });
  it("si las pasa Multimedia, no hay aviso, y en el orden del culto se ve quién las pasa", async () => {
    const onQuienPasa = vi.fn();
    render(<Consola pasa="multimedia" alAire={1} onQuienPasa={onQuienPasa} />);
    expect(screen.queryByText(/pasa sus diapositivas desde su celular/)).toBeNull();
    const lista = screen.getByLabelText("Orden del culto");
    fireEvent.click(within(lista).getByRole("button", { name: "Las diapositivas del sermón las pasas tú" }));
    await act(async () => { resolverConfirm(true); });
    expect(onQuienPasa).toHaveBeenCalledWith("pred", "predicador");
  });
  it("si dice que no, no cambia nada", async () => {
    const onQuienPasa = vi.fn();
    render(<Consola pasa="predicador" alAire={1} onQuienPasa={onQuienPasa} />);
    fireEvent.click(screen.getByRole("button", { name: "Las paso yo" }));
    await act(async () => { resolverConfirm(false); });
    expect(onQuienPasa).not.toHaveBeenCalled();
  });
});
