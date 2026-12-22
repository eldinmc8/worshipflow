// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { partesOcultas, mostrarParte } from "../lib/ordenEvento.js";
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
