// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { partesOcultas, mostrarParte, contenidoDeParte } from "../lib/ordenEvento.js";
import OrdenCancionEvento from "../components/OrdenCancionEvento.jsx";

vi.mock("../lib/supabaseClient.js", () => ({ supabase: { from: () => ({}) } }));

afterEach(cleanup);

const song = {
  id: "s1", title: "Mi canción", key: "Cm",
  blocks: { V1: { label: "Estrofa 1", lines: ["a"] }, C: { label: "Coro", lines: ["b"] }, V2: { label: "Estrofa 2", lines: ["c"] } },
  defaultStructure: ["V1", "C", "V2", "C"],
};

describe("Ocultar partes solo en una lista (2026-12-22)", () => {
  it("una parte que se repite no está oculta mientras quede una vez", () => {
    expect(partesOcultas(song, ["V1", "C", "V2"])).toEqual([]);
    expect(partesOcultas(song, ["C", "V2", "C"])).toEqual(["V1"]);
  });
  it("mostrar la devuelve a su lugar del cancionero", () => {
    expect(mostrarParte(song, ["C", "V2", "C"], "V1")).toEqual(["V1", "C", "V2", "C"]);
    expect(mostrarParte(song, ["V1", "C", "C"], "V2")).toEqual(["V1", "C", "V2", "C"]);
    expect(mostrarParte(song, [], "V2")).toEqual(["V2"]);
    expect(song.defaultStructure).toEqual(["V1", "C", "V2", "C"]);
  });
  it("ocultar la estrofa 1 en un culto guarda solo el orden de ese culto", () => {
    const onGuardar = vi.fn();
    render(<OrdenCancionEvento song={song} item={{}} library={[song]} onGuardar={onGuardar} onCerrar={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Ocultar Estrofa 1" }));
    expect(screen.getByRole("button", { name: "Mostrar Estrofa 1" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onGuardar).toHaveBeenCalledWith(["C", "V2", "C"]);
  });
});

describe("Ver la letra y agregar varias partes de otra canción (2026-12-26)", () => {
  const conLetra = {
    ...song,
    blocks: { ...song.blocks, INS: { label: "Instrumental", lines: ["[C] [G]"] } },
    letra: { V1: [["Bueno es Dios", "Grande es Él"], ["Por siempre"]], C: [["Aleluya"]], V2: [], INS: [] },
    defaultStructure: ["V1", "INS", "C", "V2"],
  };
  const otra = {
    id: "s2", title: "Otra", key: "Cm", defaultStructure: ["V1", "C"],
    blocks: { V1: { label: "Estrofa", lines: ["Santo"] }, C: { label: "Coro", lines: ["Digno"] }, P: { label: "Puente", lines: ["Rey"] } },
  };
  it("saca la letra, y en una parte instrumental sus acordes", () => {
    expect(contenidoDeParte(conLetra, "V1").lineas).toEqual(["Bueno es Dios", "Grande es Él", "Por siempre"]);
    expect(contenidoDeParte(conLetra, "V2").lineas).toEqual(["c"]);
    expect(contenidoDeParte(conLetra, "INS")).toEqual({ lineas: [["C", "G"]], soloAcordes: true });
  });
  it("se ve el primer renglón y al tocar la parte sale completa", () => {
    render(<OrdenCancionEvento song={conLetra} item={{}} library={[conLetra]} onGuardar={vi.fn()} onCerrar={vi.fn()} />);
    expect(screen.getByText("Bueno es Dios")).toBeTruthy();
    expect(screen.queryByText(/Por siempre/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver letra de Estrofa 1" }));
    expect(screen.getByText(/Por siempre/)).toBeTruthy();
  });
  const abrirOtra = (onGuardar) => {
    render(<OrdenCancionEvento song={song} item={{}} library={[song, otra]} onGuardar={onGuardar} onCerrar={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Parte de otra canción" }));
    fireEvent.click(screen.getByRole("button", { name: "Otra" }));
    fireEvent.click(screen.getByRole("button", { name: "Puente" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Estrofa" })[0]);
  };
  const esperado = [...song.defaultStructure, "otra~s2~P", "otra~s2~V1"];
  it("agrega varias partes de un solo, en el orden en que se marcaron", () => {
    const onGuardar = vi.fn();
    abrirOtra(onGuardar);
    fireEvent.click(screen.getByRole("button", { name: "Agregar 2 partes" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onGuardar).toHaveBeenCalledWith(esperado);
  });
  it("lo marcado no se pierde si se toca Guardar directamente", () => {
    const onGuardar = vi.fn();
    abrirOtra(onGuardar);
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onGuardar).toHaveBeenCalledWith(esperado);
  });
});
