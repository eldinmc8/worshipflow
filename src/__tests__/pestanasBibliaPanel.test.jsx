// @vitest-environment jsdom
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
vi.mock("../lib/supabaseClient.js", () => ({ supabase: {}, callUsersFunction: vi.fn() }));
vi.mock("../pantallas/compartido.jsx", async (orig) => {
  const real = await orig();
  return {
    ...real,
    fetchBibleBooks: vi.fn(async () => [{ bookid: 43, name: "Juan", chapters: 21 }]),
    fetchBibleChapter: vi.fn(async (v) => [{ verse: 16, text: v === "NTV" ? "Pues Dios amó tanto" : "De tal manera amó Dios" }]),
  };
});
const { BibleLivePanel } = await import("../pantallas/biblia.jsx");
afterEach(() => { cleanup(); localStorage.clear(); });

describe("pestañas en el panel Biblia de la consola", () => {
  it("con un versículo al aire en otra versión ofrece pasarlo, y lo proyecta en la de la pestaña", async () => {
    const onProject = vi.fn();
    localStorage.setItem("wf_biblia_pestanas", JSON.stringify(["RV1960", "NTV"]));
    render(<BibleLivePanel version="NTV" setVersion={() => {}} history={[]} setHistory={() => {}} onProject={onProject}
      liveVerse={{ ref: "Juan 3:16", version: "RV1960", bookId: 43, bookName: "Juan", chapter: 3, verseStart: 16, verseEnd: 16 }} />);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["RV1960", "NTV"]);
    await waitFor(() => screen.getByText("Juan", { selector: "button" }));
    fireEvent.click(screen.getByText("Pasar al aire en NTV"));
    await waitFor(() => expect(onProject).toHaveBeenCalled());
    expect(onProject.mock.calls[0][0]).toMatchObject({ ref: "Juan 3:16", version: "NTV", text: "Pues Dios amó tanto" });
  });

  it("con dos versiones a la vez proyecta las dos juntas", async () => {
    const onProject = vi.fn();
    localStorage.setItem("wf_biblia_pestanas", JSON.stringify(["RV1960", "NTV"]));
    render(<BibleLivePanel version="RV1960" setVersion={() => {}} history={[]} setHistory={() => {}} onProject={onProject}
      liveVerse={{ ref: "Juan 3:16", version: "RV1960", bookId: 43, bookName: "Juan", chapter: 3, verseStart: 16, verseEnd: 16 }} />);
    expect(screen.queryByText(/Pasar al aire/)).toBeNull();
    fireEvent.click(screen.getByText("Dos versiones a la vez"));
    await waitFor(() => screen.getByText("Juan", { selector: "button" }));
    fireEvent.click(screen.getByText("Pasar al aire en RV1960 + NTV"));
    await waitFor(() => expect(onProject).toHaveBeenCalled());
    expect(onProject.mock.calls[0][0]).toMatchObject({ version: "RV1960", text: "De tal manera amó Dios", version2: "NTV", text2: "Pues Dios amó tanto" });
  });
});

describe("versículo resaltado en su capítulo (como YouVersion)", () => {
  const capitulo = [{ verse: 15, text: "para que todo aquel" }, { verse: 16, text: "De tal manera amó Dios" }, { verse: 17, text: "Porque no envió Dios" }];
  const clase = (texto) => screen.getByText(new RegExp(texto), { selector: "button" }).className;

  it("al tocar lo que se buscó sale el capítulo con ese versículo resaltado y los demás opacos", async () => {
    const { fetchBibleChapter } = await import("../pantallas/compartido.jsx");
    fetchBibleChapter.mockImplementation(async () => capitulo);
    const onProject = vi.fn();
    const panel = (liveVerse) => <BibleLivePanel version="RV1960" setVersion={() => {}} history={[]} setHistory={() => {}} onProject={onProject} liveVerse={liveVerse} />;
    const { rerender } = render(panel(null));
    await waitFor(() => screen.getByText("Juan", { selector: "button" }));
    fireEvent.change(screen.getByPlaceholderText(/Libro, cita/), { target: { value: "juan 3:16" } });
    fireEvent.click(await screen.findByText(/De tal manera/, { selector: "button" }));
    await screen.findByText(/Porque no envió/);
    expect(onProject).toHaveBeenCalledTimes(1);
    expect(clase("De tal manera")).toBe("wf-versiculo-resaltado");
    expect(clase("para que todo")).toBe("wf-versiculo-opaco");
    expect(clase("Porque no envió")).toBe("wf-versiculo-opaco");

    // Al avanzar en vivo, el resaltado sigue al versículo al aire.
    rerender(panel({ ref: "Juan 3:17", version: "RV1960", bookId: 43, bookName: "Juan", chapter: 3, verseStart: 17, verseEnd: 17 }));
    await waitFor(() => expect(clase("Porque no envió")).toBe("wf-versiculo-resaltado"));
    expect(clase("De tal manera")).toBe("wf-versiculo-opaco");

    // Abrir el capítulo a mano deja todo normal.
    fireEvent.click(screen.getByText("3", { selector: "button" }));
    await waitFor(() => expect(clase("De tal manera")).toBe(""));
  });
});
