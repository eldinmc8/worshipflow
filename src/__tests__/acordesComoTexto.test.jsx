// @vitest-environment jsdom
// Eldin, 2026-12-30: "en 2 de las canciones, los acordes que le coloqué no están". Escribiendo los acordes como
// texto, una coma de más en la letra (o un corchete abierto) hacía que la app dejara de guardar todo lo que
// seguía, y el aviso quedaba tapado. Aquí se usa el editor de verdad, de los toques hasta lo que se guarda.
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
vi.mock("../lib/supabaseClient.js", () => ({ supabase: { from: () => ({ select: () => ({ order: async () => ({ data: [], error: null }) }) }), channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: () => {} }, callUsersFunction: vi.fn() }));
import { SongEditor } from "../pantallas/canciones.jsx";

afterEach(() => { cleanup(); vi.useRealTimers(); });
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || function () {};

const LETRA = [["Tribulación no habrá", "Donde mora Jesús"], ["Tribulación no habrá", "Donde mora mi Salvador"]];
const cancion = () => ({
  id: "s1", title: "Hay una tierra nueva", key: "D", artist: "Unknown", tempo: "", themes: "", category: "corito", defaultStructure: ["a", "b"],
  blocks: { a: { badge: "V1", label: "Estrofa 1", bars: 8, lines: LETRA.flat() }, b: { badge: "V2", label: "Estrofa 2", bars: 8, lines: LETRA.flat() } },
  letra: { a: LETRA, b: LETRA },
});
async function abrir(song = cancion()) {
  const onSave = vi.fn(async () => {});
  render(<SongEditor song={song} isAdminViewer onCancel={() => {}} onSave={onSave} />);
  const paso = (nombre) => fireEvent.click(screen.getByRole("tab", { name: new RegExp(nombre) }));
  const guardar = async () => {
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Guardar" })); });
    return onSave.mock.calls.at(-1)[0];
  };
  const comoTexto = () => { paso("Acordes"); fireEvent.click(screen.getByRole("button", { name: /Escribir como texto/ })); return screen.getAllByLabelText("Acordes como texto"); };
  return { paso, guardar, comoTexto };
}
const ponerCursor = (cuadro, desde, hasta = desde) => { act(() => { cuadro.focus(); cuadro.setSelectionRange(desde, hasta); }); fireEvent.click(cuadro); };
const tocar = (acorde) => fireEvent.click(screen.getAllByRole("button").find((b) => b.closest(".barra-acordes-tonalidad") && b.firstChild?.textContent === acorde));

describe("Escribir los acordes como texto", () => {
  it("lo que se ve escrito es lo que se guarda, aunque se cuele una coma en la letra", async () => {
    const { comoTexto, guardar } = await abrir();
    const [, dos] = comoTexto();
    ponerCursor(dos, 0);
    fireEvent.change(dos, { target: { value: "Tribulac[D]ión no habrá\nDonde mora Je[Em]sús,\nTribulación no habrá\nDonde mora mi Salvador" } });
    fireEvent.change(dos, { target: { value: "Tribulac[D]ión no habrá\nDonde mora Je[Em]sús,\n[A]Tribulac[Em]ión no hab[A]rá\nDonde mo[G]ra mi Sa[A]lvad[D]or" } });
    expect((await screen.findByRole("status")).textContent).toContain("Tus acordes sí se guardan");
    const bien = ["Tribulac[D]ión no habrá", "Donde mora Je[Em]sús", "[A]Tribulac[Em]ión no hab[A]rá", "Donde mo[G]ra mi Sa[A]lvad[D]or"];
    const guardada = await guardar();
    expect(guardada.blocks.b.lines).toEqual(bien);
    expect(guardada.letra.b).toEqual(LETRA);
    // "Arreglar" deja la letra de siempre con todos los acordes, y el aviso se va.
    fireEvent.click(screen.getByRole("button", { name: "Arreglar" }));
    expect(dos.value).toBe(bien.join("\n"));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("al pasar a otra parte, el cuadro enseña lo que quedó guardado", async () => {
    const { comoTexto } = await abrir();
    const [uno, dos] = comoTexto();
    ponerCursor(uno, 0);
    fireEvent.change(uno, { target: { value: "[D]Tribulacion no\nDonde mora Je[Em]sús\nTribulación no habrá\nDonde mora mi Salvador" } });
    ponerCursor(dos, 0);
    expect(uno.value).toBe("[D]Tribulación no habrá\nDonde mora Je[Em]sús\nTribulación no habrá\nDonde mora mi Salvador");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("toques seguidos en la barra: ninguno se pierde ni borra la palabra marcada", async () => {
    const { comoTexto, guardar } = await abrir();
    const [uno] = comoTexto();
    ponerCursor(uno, 0, "Tribulación".length); // el doble toque del celular marca la palabra
    act(() => { tocar("D"); tocar("G"); tocar("A"); });
    expect(uno.value.split("\n")[0]).toBe("[D][G][A]Tribulación no habrá");
    expect((await guardar()).blocks.a.lines[0]).toBe("[D][G][A]Tribulación no habrá");
  });

  it("un corchete sin cerrar no detiene el guardado, y solo se avisa si se queda así", async () => {
    vi.useFakeTimers();
    const { comoTexto, guardar } = await abrir();
    const [uno] = comoTexto();
    ponerCursor(uno, 0);
    fireEvent.change(uno, { target: { value: "Tribulac[D]ión no habrá\nDonde mora Jes[Emús\nTribulación no hab[A]rá\nDonde mora mi Salvador" } });
    expect(screen.queryByRole("status")).toBeNull();
    act(() => { vi.advanceTimersByTime(3000); });
    expect(screen.getByRole("status").textContent).toContain("Renglón 2");
    expect((await guardar()).blocks.a.lines).toEqual(["Tribulac[D]ión no habrá", "Donde mora Jes[Em]ús", "Tribulación no hab[A]rá", "Donde mora mi Salvador"]);
  });
});

describe("Tocar palabras", () => {
  it("un acorde después de la última letra también se ve, y se puede quitar", async () => {
    const song = cancion();
    song.blocks.a.lines = ["Tribulación no habrá[Bm]", "Donde mora Jesús"];
    const { paso, guardar } = await abrir(song);
    paso("Acordes");
    fireEvent.click(screen.getByText("Bm").closest("button"));
    expect(screen.getByRole("button", { name: "Después de la palabra" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Quitar Bm" }));
    expect((await guardar()).blocks.a.lines[0]).toBe("Tribulación no habrá");
  });
});

describe("Corregir la letra en el paso Letra", () => {
  it("los acordes siguen ahí al cambiar una palabra, un renglón entero y al guardar", async () => {
    const song = cancion();
    song.blocks.a.lines = ["Tribulac[D]ión no habrá", "Donde mora Je[Em]sús", "[A]Tribulac[Em]ión no hab[A]rá", "Donde mo[G]ra mi Sa[A]lvad[D]or"];
    const { paso, guardar } = await abrir(song);
    paso("Letra");
    fireEvent.change(screen.getByLabelText("Letra de Estrofa 1"), { target: { value: "Tribulación no hay\nDonde vive Jesús\n\nLlanto ya no habrá\nDonde mora mi Señor" } });
    const g = await guardar();
    expect(g.blocks.a.lines.join("\n").match(/\[[^\]]+\]/g)).toEqual(["[D]", "[Em]", "[A]", "[Em]", "[A]", "[G]", "[A]", "[D]"]);
    expect(g.blocks.a.lines.map((l) => l.replace(/\[[^\]]+\]/g, ""))).toEqual(["Tribulación no hay", "Donde vive Jesús", "Llanto ya no habrá", "Donde mora mi Señor"]);
    paso("Acordes");
    expect(screen.getAllByText("Em")).toHaveLength(2); // y se ven encima de la letra nueva
  });
});
