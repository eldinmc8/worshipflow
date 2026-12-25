// @vitest-environment jsdom
import React from "react"; // eslint-disable-line no-unused-vars
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";

// ¿Quién pasa las diapositivas del sermón? (pedido de Eldin, 2026-12-25): la elección al enviar el bosquejo y lo que
// cambia en el Modo Predicar del celular.
const mandados = [];
vi.mock("../lib/supabaseClient.js", () => ({
  supabase: { from: () => ({ insert: async (fila) => { mandados.push(fila); return { error: null }; } }) },
  callUsersFunction: vi.fn(),
}));
const { bosquejoAItems } = await import("../lib/bosquejos.js");
const { default: ModoPredicar } = await import("../components/ModoPredicar.jsx");
const { default: BosquejoWizard } = await import("../components/BosquejoWizard.jsx");
afterEach(cleanup);
beforeEach(() => { mandados.length = 0; localStorage.clear(); });

const bosquejo = {
  titulo: "El buen pastor", citaBase: { ref: "Juan 10:11", version: "RVR1960", text: "Yo soy el buen pastor" },
  ideaCentral: "", mostrarIdea: false, conclusiones: [],
  puntos: [{ id: "p1", titulo: "Nos conoce", nota: "Contar la historia", versiculos: [], subpuntos: [] }],
};
let n = 0;
const items = bosquejoAItems(bosquejo, "pred", () => `it${++n}`);
const serviceOrder = [{ id: "pred", type: "seccion", title: "Predicación" }, ...items];
const titulo = items[0];

describe("Modo Predicar según quién pasa las diapositivas", () => {
  it("si las pasa quien predica, el botón grande de abajo mueve la pantalla", async () => {
    render(<ModoPredicar bosquejo={bosquejo} serviceOrder={serviceOrder} bloqueId="pred" enVivo slideAlAire={{ slideId: titulo.id }}
      control={{ bloqueId: "pred" }} pasa="predicador" onClose={() => {}} />);
    expect(screen.getByText(/Tú pasas tus diapositivas/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Paso siguiente" })).toBeNull(); // ya no hay dos filas de botones
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Diapositiva siguiente en la pantalla" })); });
    expect(mandados).toEqual([{ accion: "siguiente", item_id: null, bloque_id: "pred" }]);
  });
  it("un control de presentación (flechas) también mueve la pantalla", async () => {
    render(<ModoPredicar bosquejo={bosquejo} serviceOrder={serviceOrder} bloqueId="pred" enVivo slideAlAire={{ slideId: titulo.id }}
      control={{ bloqueId: "pred" }} pasa="predicador" onClose={() => {}} />);
    await act(async () => { fireEvent.keyDown(window, { key: "PageDown" }); });
    expect(mandados).toEqual([{ accion: "siguiente", item_id: null, bloque_id: "pred" }]);
  });
  it("antes de que su bosquejo salga en pantalla, los botones solo pasan sus notas", () => {
    render(<ModoPredicar bosquejo={bosquejo} serviceOrder={serviceOrder} bloqueId="pred" enVivo slideAlAire={null}
      control={{ bloqueId: "pred" }} pasa="predicador" onClose={() => {}} />);
    expect(screen.getByText(/Cuando tu bosquejo salga en pantalla/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Paso siguiente" }));
    expect(screen.getByText("Contar la historia")).toBeTruthy();
    expect(mandados).toEqual([]);
  });
  it("si las pasa Multimedia, quien predica solo ve sus notas y por qué no tiene botones de pantalla", () => {
    render(<ModoPredicar bosquejo={bosquejo} serviceOrder={serviceOrder} bloqueId="pred" enVivo slideAlAire={{ slideId: titulo.id }}
      control={null} sinControl="Se acordó que tus diapositivas las pasa Multimedia." pasa="multimedia" onClose={() => {}} />);
    expect(screen.queryByRole("button", { name: /en la pantalla/ })).toBeNull();
    expect(screen.getByText(/las pasa Multimedia/)).toBeTruthy();
    expect(screen.getByText(/siguiendo a Multimedia/)).toBeTruthy();
  });
});

describe("al enviar el bosquejo se elige quién pasa las diapositivas", () => {
  const abrir = (props = {}) => render(
    <BosquejoWizard inicial={{ ...bosquejo, enviadoAt: null }} tituloBloque="Predicación" tituloEvento="Domingo"
      onGuardar={async (b) => b} onEnviar={props.onEnviar || (async () => ({}))} onClose={() => {}} BibliaSelector={() => null} {...props} />,
  );
  const irARevisar = () => fireEvent.click(screen.getByRole("button", { name: "Paso 5: Revisar" }));

  it("por defecto las pasa Multimedia, y lo elegido viaja al enviar", async () => {
    const onEnviar = vi.fn(async () => ({}));
    abrir({ onEnviar });
    await act(async () => { irARevisar(); });
    expect(screen.getByRole("radio", { name: /Multimedia/ }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: /Yo, desde mi celular/ }));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /enviar a Multimedia/ })); });
    expect(onEnviar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "El buen pastor", pasa: "predicador" }));
  });
  it("el siguiente bosquejo propone lo último que eligió en este equipo", async () => {
    localStorage.setItem("wf_bosquejo_quien_pasa", "predicador");
    abrir();
    await act(async () => { irARevisar(); });
    expect(screen.getByRole("radio", { name: /Yo, desde mi celular/ }).getAttribute("aria-checked")).toBe("true");
  });
  it("ya enviado, cambiarlo se aplica de una vez sin volver a enviar", async () => {
    const onCambiarQuienPasa = vi.fn();
    const onEnviar = vi.fn();
    render(<BosquejoWizard inicial={{ ...bosquejo, enviadoAt: "2026-12-20T10:00:00Z" }} quienPasa="multimedia" onCambiarQuienPasa={onCambiarQuienPasa}
      tituloBloque="Predicación" tituloEvento="Domingo" onGuardar={async (b) => b} onEnviar={onEnviar} onClose={() => {}} BibliaSelector={() => null} />);
    fireEvent.click(screen.getByRole("radio", { name: /Yo, desde mi celular/ }));
    expect(onCambiarQuienPasa).toHaveBeenCalledWith("predicador");
    expect(onEnviar).not.toHaveBeenCalled();
  });
  it("quien solo lo lee ve lo que se eligió, sin poder cambiarlo", () => {
    render(<BosquejoWizard inicial={{ ...bosquejo, enviadoAt: "2026-12-20T10:00:00Z" }} quienPasa="predicador" soyPredicador={false} bloqueado soloLectura
      tituloBloque="Predicación" tituloEvento="Domingo" onGuardar={async (b) => b} onEnviar={async () => ({})} onClose={() => {}} BibliaSelector={() => null} />);
    const opcion = screen.getByRole("radio", { name: /Quien predica, desde su celular/ });
    expect(opcion.getAttribute("aria-checked")).toBe("true");
    expect(opcion.disabled).toBe(true);
  });
});
