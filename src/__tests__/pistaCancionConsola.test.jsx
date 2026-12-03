// @vitest-environment jsdom
// Pista de una canción en la consola (pedido de Eldin, 2026-12-03).
import React, { useState } from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen, within } from "@testing-library/react";

vi.mock("../lib/supabaseClient.js", () => {
  const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, in: () => q, maybeSingle: async () => ({ data: null, error: null }), single: async () => ({ data: null, error: null }), then: (r) => r({ data: [], error: null }) };
  return { supabase: { from: () => q, rpc: async () => ({ data: null, error: null }), channel: () => ({ on() { return this; }, subscribe() { return this; }, send: async () => {} }), removeChannel: () => {}, storage: { from: () => ({ list: async () => ({ data: [] }), getPublicUrl: () => ({ data: { publicUrl: "" } }) }) }, auth: { getSession: async () => ({ data: { session: null } }) } }, callUsersFunction: async () => ({}) };
});
const audio = vi.hoisted(() => ({ reproducirAudio: vi.fn() }));
vi.mock("../lib/audioCulto.js", async (orig) => ({ ...(await orig()), reproducirAudio: audio.reproducirAudio }));
globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => [] }));
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };
const { MultimediaControl } = await import("../pantallas/envivo.jsx");
const { EditorPista } = await import("../components/PistaCancion.jsx");

const orden = [{ id: "t1", type: "slide", title: "Bienvenidos", bg: "#1B2029", bgType: "color" }, { id: "c1", type: "cancion", songId: "s1" }];
const bienvenida = { slideId: "t1", type: "slide", title: "Bienvenidos", bg: "#1B2029", bgType: "color" };
const canto = { slideId: "c1-0-0", type: "cancion", songId: "s1", songTitle: "Santo", blockLabel: "Coro", lines: ["Santo", "Santo"] };
const libreria = (pista) => [{ id: "s1", title: "Santo", key: "C", blocks: {}, letra: {}, defaultStructure: [], pista }];

function Consola({ current, pista, onGuardarPista = () => {} }) {
  const [liveStyle, setLiveStyle] = useState({ theme: "azul", font: "elegante" });
  return <MultimediaControl eventTitle="Culto" serviceOrder={orden} library={libreria(pista)} slides={[bienvenida, canto]} activeIdx={current === canto ? 1 : 0} adHocIdx={0} goto={() => {}} gotoPlanSlide={() => {}} blanked={false} setBlanked={() => {}} current={current} next={null} onEnd={() => {}} canEnd liveOwner="yo" liveStyle={liveStyle} setLiveStyle={setLiveStyle} isCompact={false} myIglesiaId="igl" onOpenPublicScreen={() => {}} onReordenarOrden={() => {}} onAddLiveSlide={() => {}} onEditLiveSlide={() => {}} onOcultar={() => {}} onQuitarDelOrden={() => {}} onInsertarItems={() => {}} onGuardarPista={onGuardarPista} />;
}

beforeEach(() => audio.reproducirAudio.mockClear());
afterEach(cleanup);

describe("Pista de la canción en la consola", () => {
  it("con la canción al aire sale el reproductor y ▶ pone la pista (con repetir)", () => {
    render(<Consola current={canto} pista={{ url: "https://youtu.be/dQw4w9WgXcQ", nombre: "Pista Santo", autoplay: false, repetir: true }} />);
    const tarjeta = screen.getAllByTestId("tarjeta-pista")[0];
    expect(within(tarjeta).getByText("Pista Santo")).toBeTruthy();
    fireEvent.click(within(tarjeta).getByLabelText("Reproducir la pista"));
    expect(audio.reproducirAudio).toHaveBeenCalledWith(expect.objectContaining({ url: "https://youtu.be/dQw4w9WgXcQ", origen: "pista", item: "c1", repetir: true }));
  });

  it("'Arrancar sola' se guarda en la canción", () => {
    const onGuardarPista = vi.fn();
    render(<Consola current={canto} pista={{ url: "https://a.com/santo.mp3" }} onGuardarPista={onGuardarPista} />);
    fireEvent.click(within(screen.getAllByTestId("tarjeta-pista")[0]).getByText("Arrancar sola"));
    expect(onGuardarPista).toHaveBeenCalledWith("s1", expect.objectContaining({ url: "https://a.com/santo.mp3", autoplay: true }));
  });

  it("sin pista, o con otra cosa al aire, no sale", () => {
    render(<Consola current={bienvenida} pista={{ url: "https://a.com/santo.mp3" }} />);
    expect(screen.queryByTestId("tarjeta-pista")).toBeNull();
    cleanup();
    render(<Consola current={canto} pista={null} />);
    expect(screen.queryByTestId("tarjeta-pista")).toBeNull();
  });
});

describe("Pista en Datos de la canción", () => {
  it("se pega un enlace de YouTube y se activan repetir y arrancar sola", () => {
    let pista = null;
    function Caja() {
      const [p, setP] = useState(null);
      pista = p;
      return <EditorPista iglesiaId="igl" pista={p} onChange={setP} />;
    }
    render(<Caja />);
    fireEvent.click(screen.getByText("Mejor pegar un enlace (YouTube o MP3)"));
    fireEvent.change(screen.getByPlaceholderText("Enlace de YouTube o de un .mp3"), { target: { value: "https://youtu.be/dQw4w9WgXcQ" } });
    expect(screen.getByText(/solo se oirá el sonido/)).toBeTruthy();
    fireEvent.click(screen.getByText("Repetir"));
    fireEvent.click(screen.getByText("Arrancar sola"));
    expect(pista).toMatchObject({ url: "https://youtu.be/dQw4w9WgXcQ", repetir: true, autoplay: true });
    fireEvent.click(screen.getByText("Quitar la pista"));
    expect(pista).toBeNull();
  });
});
