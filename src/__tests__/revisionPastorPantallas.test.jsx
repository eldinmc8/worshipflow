// @vitest-environment jsdom
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, act, within } from "@testing-library/react";

// El pastor revisa los bosquejos (pedido de Eldin, 2026-12-25): la pantalla del pastor y lo que ve quien predica.
vi.mock("../lib/supabaseClient.js", () => ({ supabase: {}, callUsersFunction: vi.fn() }));
const { default: RevisarBosquejo } = await import("../components/RevisarBosquejo.jsx");
const { default: BosquejoWizard } = await import("../components/BosquejoWizard.jsx");
afterEach(cleanup);
beforeEach(() => localStorage.clear());

const bosquejo = {
  titulo: "La gracia que transforma", citaBase: { ref: "Efesios 2:8", version: "RVR1960", text: "Por gracia sois salvos" },
  ideaCentral: "Dios nos ama primero", mostrarIdea: false,
  puntos: [{ id: "p1", titulo: "Nos encuentra", nota: "Contar lo de Zaqueo", versiculos: [], subpuntos: [] }],
  conclusiones: ["Ven a Él"],
};
const revisionPorRevisar = { bloqueId: "B", eventoId: "E", estado: "por_revisar", copia: bosquejo, comentarios: [], enviadoPor: "u1", enviadoAt: new Date().toISOString(), historial: [{ tipo: "enviado", nombre: "Pedro", at: new Date().toISOString() }] };

describe("el pastor revisa", () => {
  it("comenta una parte y escribe cómo quedaría; lo devuelve con sus comentarios", async () => {
    const onDevolver = vi.fn(async () => {});
    const onClose = vi.fn();
    render(<RevisarBosquejo revision={revisionPorRevisar} nombrePredicador="Pedro" tituloEvento="Domingo" onDevolver={onDevolver} onClose={onClose} />);
    expect(screen.getByText(/Pedro te lo mandó/)).toBeTruthy();
    // Sin comentarios no se puede devolver
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /^Devolver/ })); });
    expect(screen.getByRole("alert").textContent).toMatch(/por lo menos un comentario/);
    expect(onDevolver).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Comentar: Punto 1" }));
    fireEvent.change(screen.getByLabelText("Tu comentario"), { target: { value: "Agrega un versículo" } });
    fireEvent.click(screen.getByRole("button", { name: "Escribir cómo quedaría" }));
    expect(screen.getByLabelText("Así quedaría").value).toBe("Nos encuentra"); // empieza con lo que tenía
    fireEvent.change(screen.getByLabelText("Así quedaría"), { target: { value: "La gracia nos encuentra" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar comentario" }));
    expect(screen.getByText("Agrega un versículo")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Comentario general"), { target: { value: "Muy buen mensaje" } });

    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Devolver con 2 comentarios" })); });
    expect(onDevolver).toHaveBeenCalledTimes(1);
    const [comentarios, aprobar] = onDevolver.mock.calls[0];
    expect(aprobar).toBe(false);
    expect(comentarios).toEqual(expect.arrayContaining([
      expect.objectContaining({ parte: "punto:p1", texto: "Agrega un versículo", original: "Nos encuentra", sugerencia: "La gracia nos encuentra" }),
      expect.objectContaining({ parte: "general", texto: "Muy buen mensaje" }),
    ]));
    expect(onClose).toHaveBeenCalled();
    expect(localStorage.getItem("wf_revision_borrador_B")).toBeNull(); // ya se mandó: se borra el borrador
  });
  it("lo que lleva escrito no se pierde si cierra la ventana", () => {
    const { unmount } = render(<RevisarBosquejo revision={revisionPorRevisar} onDevolver={vi.fn()} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Comentario general"), { target: { value: "Lo sigo mañana" } });
    unmount();
    render(<RevisarBosquejo revision={revisionPorRevisar} onDevolver={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByLabelText("Comentario general").value).toBe("Lo sigo mañana");
  });
  it("aprobarlo no pide comentarios", async () => {
    const onDevolver = vi.fn(async () => {});
    render(<RevisarBosquejo revision={revisionPorRevisar} onDevolver={onDevolver} onClose={vi.fn()} />);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Aprobar" })); });
    expect(onDevolver).toHaveBeenCalledWith([], true);
  });
  it("si viene corregido, ve lo que pidió antes y si se aplicó", () => {
    const corregido = { ...bosquejo, puntos: [{ ...bosquejo.puntos[0], titulo: "La gracia nos encuentra" }] };
    const revision = { ...revisionPorRevisar, copia: corregido, comentarios: [{ id: "c1", parte: "punto:p1", texto: "Más claro", original: "Nos encuentra", sugerencia: "La gracia nos encuentra" }] };
    render(<RevisarBosquejo revision={revision} onDevolver={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText(/Es la versión corregida/)).toBeTruthy();
    expect(screen.getByText("LO QUE PEDISTE ANTES")).toBeTruthy();
    expect(screen.getByText("Aplicada")).toBeTruthy();
  });
});

describe("quien predica ve la revisión en su bosquejo", () => {
  const abrir = (props) => render(
    <BosquejoWizard inicial={{ ...bosquejo, enviadoAt: null }} tituloBloque="Predicación" tituloEvento="Domingo" onGuardar={async (x) => x}
      onEnviar={vi.fn(async () => ({}))} onClose={() => {}} BibliaSelector={() => null} {...props} />,
  );
  const irARevisar = async () => { await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Paso 5: Revisar" })); }); };

  it("con pastor en la iglesia, ofrece mandárselo y lo manda ya guardado", async () => {
    const onPedirRevision = vi.fn(async () => ({}));
    const onGuardar = vi.fn(async (x) => x);
    abrir({ revisionDisponible: true, onPedirRevision, onGuardar });
    await irARevisar();
    expect(screen.getByText("Revisión del pastor")).toBeTruthy();
    expect(screen.getByRole("button", { name: /enviar a Multimedia/ })).toBeTruthy(); // no es obligatorio: Multimedia sigue a la mano
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Enviar al pastor" })); });
    expect(onPedirRevision).toHaveBeenCalledWith(expect.objectContaining({ titulo: "La gracia que transforma" }));
  });
  it("si la iglesia lo pide, el botón principal es mandarlo al pastor (no a Multimedia)", async () => {
    abrir({ revisionDisponible: true, revisionObligatoria: true, onPedirRevision: vi.fn(async () => ({})) });
    await irARevisar();
    expect(screen.queryByRole("button", { name: /enviar a Multimedia/ })).toBeNull();
    expect(screen.getByText(/Tu iglesia pide que el pastor lo revise/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /Enviar al pastor/ }).length).toBe(1);
  });
  it("mientras lo tiene el pastor, lo dice; aprobado, ya va a Multimedia", async () => {
    const enviadoAt = new Date().toISOString();
    const { unmount } = abrir({ revisionDisponible: true, revisionObligatoria: true, revision: { estado: "por_revisar", copia: bosquejo, comentarios: [], enviadoAt } });
    await irARevisar();
    expect(screen.getByText("Con el pastor")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Está con el pastor/ }).disabled).toBe(true);
    unmount();
    abrir({ revisionDisponible: true, revisionObligatoria: true, revision: { estado: "aprobado", copia: bosquejo, comentarios: [], revisadoAt: enviadoAt } });
    await irARevisar();
    expect(screen.getByText("Aprobado por el pastor")).toBeTruthy();
    expect(screen.getByRole("button", { name: /enviar a Multimedia/ })).toBeTruthy();
  });
  it("devuelto: ve cada comentario junto a su parte y aplica la corrección con un toque", async () => {
    const revision = { estado: "devuelto", copia: bosquejo, revisadoAt: new Date().toISOString(), comentarios: [
      { id: "c1", parte: "titulo", texto: "Más corto", original: "La gracia que transforma", sugerencia: "Gracia que transforma" },
      { id: "c2", parte: "general", texto: "Muy buen mensaje" },
    ] };
    abrir({ revisionDisponible: true, revision });
    await irARevisar();
    expect(screen.getByText("El pastor te lo devolvió con 2 comentarios")).toBeTruthy();
    expect(screen.getByText(/Te falta 1 cambio por aplicar/)).toBeTruthy();
    expect(screen.getByText("Muy buen mensaje")).toBeTruthy();
    // Ir al título desde el resumen y aplicar la corrección
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Título · corrección/ })); });
    expect(screen.getByText("Más corto")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Aplicar este cambio" }));
    expect(screen.getByPlaceholderText("Ej. La gracia que transforma").value).toBe("Gracia que transforma");
    expect(screen.getByText("Aplicada")).toBeTruthy();
  });
  it("quien solo lo lee (o el pastor mismo predicando) no ve nada de la revisión", async () => {
    abrir({ revisionDisponible: false });
    await irARevisar();
    expect(screen.queryByText("Revisión del pastor")).toBeNull();
    const dialogo = screen.getByRole("dialog", { name: "Bosquejo del sermón" });
    expect(within(dialogo).getByRole("button", { name: /enviar a Multimedia/ })).toBeTruthy();
  });
});
