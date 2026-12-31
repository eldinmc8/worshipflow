// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { renderHook } from "@testing-library/react";
afterEach(cleanup);

vi.mock("../lib/supabaseClient.js", () => ({ supabase: {} }));
import { tonoDeLista, acordesParaPanel, leerAcordeEscrito, acordeParaMi, acordeVisible, mensajeAcorde, ACORDE_CADUCA_MS } from "../lib/acordesEnVivo.js";
import { useAcordesEnVivo, AcordeParaMusicos, PanelAcordesEnVivo } from "../components/AcordesEnVivo.jsx";

describe("Acordes en vivo: tonalidad y acordes", () => {
  it("el panel arranca en el tono del canto y escribe los acordes como se leen", () => {
    expect(tonoDeLista("A#")).toBe("Bb");
    expect(tonoDeLista("G")).toBe("G");
    expect(acordesParaPanel("F")[0].acordes.map((a) => a.chord)).toEqual(["F", "Gm", "Am", "Bb", "C", "Dm", "Edim"]);
    expect(acordesParaPanel("E")[0].acordes.map((a) => a.chord)).toEqual(["E", "F#m", "G#m", "A", "B", "C#m", "D#dim"]);
  });
  it("otro acorde se entiende en letras y en solfeo", () => {
    expect(leerAcordeEscrito("F#m/C#")).toBe("F#m/C#");
    expect(leerAcordeEscrito("Sol7")).toBe("G7");
    expect(leerAcordeEscrito("Re/Fa#")).toBe("D/F#");
    expect(leerAcordeEscrito("Fadd9")).toBe("Fadd9");
    expect(leerAcordeEscrito("hola")).toBeNull();
  });
  it("cada músico lo ve para su instrumento", () => {
    expect(acordeParaMi("G", 0, "G")).toBe("G");
    expect(acordeParaMi("F", 2, "G")).toBe("G"); // trompeta en Si bemol
    expect(acordeParaMi("Bb", 0, "F")).toBe("Bb");
  });
  it("solo se ve lo de quien dirige y se esconde si deja de llegar", () => {
    const p = mensajeAcorde({ lider: "a", ahora: "G" });
    expect(acordeVisible(p, { liderId: "a", deviceId: "b", recibidoEn: Date.now() })).toBe(true);
    expect(acordeVisible(p, { liderId: "c", deviceId: "b", recibidoEn: Date.now() })).toBe(false);
    expect(acordeVisible(p, { liderId: "a", deviceId: "a", recibidoEn: Date.now() })).toBe(false);
    expect(acordeVisible(p, { liderId: "a", deviceId: "b", recibidoEn: Date.now() - ACORDE_CADUCA_MS - 1 })).toBe(false);
  });
});

function espejoFalso() {
  const oyentes = new Set();
  const enviados = [];
  return {
    enviados,
    enviarAcorde: (p) => enviados.push(p),
    escucharAcorde: (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); },
    ultimoAcorde: () => null,
    llega: (p) => oyentes.forEach((fn) => fn(p)),
  };
}

describe("Acordes en vivo: quien dirige y los músicos", () => {
  it("quien dirige toca un acorde y lo manda; con Avisar el siguiente sale como Sigue", () => {
    const espejo = espejoFalso();
    const { result } = renderHook(() => useAcordesEnVivo({ espejo, soyLider: true, liderId: "a", deviceId: "a", miNombre: "Eldin", tonoCancion: "G" }));
    expect(result.current.lider.tono).toBe("G");
    act(() => result.current.lider.tocar("C"));
    expect(espejo.enviados.at(-1)).toMatchObject({ lider: "a", nombre: "Eldin", ahora: "C", sigue: null });
    act(() => result.current.lider.setAvisarSiguiente(true));
    act(() => result.current.lider.tocar("D"));
    expect(espejo.enviados.at(-1)).toMatchObject({ ahora: "C", sigue: "D" });
    act(() => result.current.lider.cambiarYa());
    expect(espejo.enviados.at(-1)).toMatchObject({ ahora: "D", sigue: null });
    act(() => result.current.lider.quitar());
    expect(espejo.enviados.at(-1)).toMatchObject({ ahora: null, sigue: null });
  });
  it("el músico lo recibe y lo ve en grande", () => {
    const espejo = espejoFalso();
    const { result } = renderHook(() => useAcordesEnVivo({ espejo, soyLider: false, liderId: "a", deviceId: "b", tonoCancion: "G" }));
    act(() => espejo.llega(mensajeAcorde({ lider: "a", nombre: "Eldin", ahora: "Em", sigue: "C", seq: 1 })));
    expect(result.current.musico.visible).toBe(true);
    render(<AcordeParaMusicos acorde={result.current.musico.acorde} />);
    expect(screen.getByText("Eldin toca")).toBeTruthy();
    expect(screen.getByText("Em")).toBeTruthy();
    expect(screen.getByText("Sigue")).toBeTruthy();
  });
  it("sale en toda la pantalla; el músico puede pasarlo a franja o a pequeño y se recuerda", () => {
    localStorage.clear();
    const acorde = mensajeAcorde({ lider: "a", nombre: "Eldin", ahora: "D", seq: 1 });
    const { unmount } = render(<AcordeParaMusicos acorde={acorde} />);
    expect(screen.getByText("Ver la letra")).toBeTruthy();
    fireEvent.click(screen.getByText("Ver la letra"));
    expect(screen.getByLabelText("Toda la pantalla")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Hacer más pequeño"));
    expect(screen.getByLabelText(/Ver en grande/)).toBeTruthy();
    unmount();
    render(<AcordeParaMusicos acorde={acorde} />);
    expect(screen.getByLabelText(/Ver en grande/)).toBeTruthy();
    localStorage.clear();
  });
  it("el panel manda el acorde tocado y uno escrito a mano", () => {
    const onTocar = vi.fn();
    render(<PanelAcordesEnVivo tono="G" onTono={() => {}} enviado={{ ahora: null, sigue: null, seq: 0 }} avisarSiguiente={false} onAvisarSiguiente={() => {}} onTocar={onTocar} onCambiarYa={() => {}} onQuitar={() => {}} onCerrar={() => {}} />);
    fireEvent.click(screen.getByLabelText("Am"));
    expect(onTocar).toHaveBeenCalledWith("Am");
    fireEvent.change(screen.getByLabelText("Escribir otro acorde"), { target: { value: "Sib7" } });
    fireEvent.click(screen.getByText("Mandar"));
    expect(onTocar).toHaveBeenCalledWith("Bb7");
  });
});
