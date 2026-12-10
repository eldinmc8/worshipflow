// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
afterEach(cleanup);

vi.mock("../lib/supabaseClient.js", () => ({ supabase: {} }));
vi.mock("../lib/planes.js", () => ({ usePlan: () => ({}), permite: () => true }));
import { puntoDeLectura, desplazamientoPara } from "../lib/espejoMusicos.js";
import { liderFresco, liderAusente, sinLider } from "../lib/liderMusicos.js";
import { estadoParaEnviar, estadoRecibido } from "../lib/ensayoDirigido.js";
import { insertarDespues } from "../lib/agregarRapido.js";
import AvisoDirigir from "../components/AvisoDirigir.jsx";

const hace = (ms) => new Date(Date.now() - ms).toISOString();

describe("Modo espejo", () => {
  // Pantalla grande del líder y pequeña del músico: mismas partes, distinto alto.
  const lider = [{ top: -300, height: 400 }, { top: 100, height: 300 }, { top: 400, height: 500 }];
  const musico = [{ top: 50, height: 700 }, { top: 750, height: 520 }, { top: 1270, height: 900 }];
  it("lleva al músico al mismo renglón aunque su pantalla sea de otro tamaño", () => {
    const punto = puntoDeLectura(lider, 175); // a un cuarto de la segunda parte
    expect(punto).toEqual({ idx: 1, frac: 0.25 });
    expect(desplazamientoPara(musico, punto, 0)).toBe(750 + 0.25 * 520);
  });
  it("arriba de todo y pasado el final no se sale de la canción", () => {
    expect(puntoDeLectura(lider, -900)).toEqual({ idx: 0, frac: 0 });
    expect(puntoDeLectura(lider, 5000)).toEqual({ idx: 2, frac: 1 });
    expect(puntoDeLectura([], 0)).toBeNull();
  });
});

describe("Salir un momento sin perder el mando", () => {
  it("menos de 25 s: dirigiendo; hasta 3 min: salió un momento; después: ya no hay líder", () => {
    expect(liderFresco({ liderId: "a", heartbeat: hace(10000) })).toBe(true);
    expect(liderAusente({ liderId: "a", heartbeat: hace(90000) })).toBe(true);
    expect(sinLider({ liderId: "a", heartbeat: hace(90000) })).toBe(false);
    expect(sinLider({ liderId: "a", heartbeat: hace(200000) })).toBe(true);
    expect(sinLider(null)).toBe(true);
  });
  it("quien repite lo que sabe no hace ver fresco a un líder que se fue", () => {
    const ahora = Date.now();
    const enviado = estadoParaEnviar({ liderId: "a", liderNombre: "Ana", heartbeat: new Date(ahora - 60000).toISOString() }, ahora);
    const recibido = estadoRecibido(enviado, new Date(ahora));
    expect(liderAusente(recibido, ahora)).toBe(true);
  });
});

describe("+ Canción", () => {
  it("después de la que suena o al final", () => {
    const o = [{ id: 1 }, { id: 2 }, { id: 3 }];
    expect(insertarDespues(o, { id: 9 }, 2).map((x) => x.id)).toEqual([1, 2, 9, 3]);
    expect(insertarDespues(o, { id: 9 }, null).map((x) => x.id)).toEqual([1, 2, 3, 9]);
    expect(insertarDespues(["a", "b"], "z", "a", (x) => x)).toEqual(["a", "z", "b"]);
  });
});

describe("Aviso abajo para unirse", () => {
  it("sale cuando alguien empieza a dirigir y se une con un toque", () => {
    const onUnirme = vi.fn();
    render(<AvisoDirigir estado={{ liderId: "a", liderNombre: "Ana", heartbeat: hace(1000) }} deviceId="b" unido={false} onUnirme={onUnirme} onMiRitmo={() => {}} />);
    expect(screen.getByText("Ana está dirigiendo")).toBeTruthy();
    fireEvent.click(screen.getByText("Unirme"));
    expect(onUnirme).toHaveBeenCalled();
  });
  it("la X lo cierra; unido muestra Siguiendo a…; a quien dirige no le sale", () => {
    const { rerender } = render(<AvisoDirigir estado={{ liderId: "a", liderNombre: "Ana", heartbeat: hace(1000) }} deviceId="b" unido={false} onUnirme={() => {}} onMiRitmo={() => {}} />);
    fireEvent.click(screen.getByLabelText("Ahora no"));
    expect(screen.queryByText("Ana está dirigiendo")).toBeNull();
    rerender(<AvisoDirigir estado={{ liderId: "a", liderNombre: "Ana", heartbeat: hace(1000) }} deviceId="b" unido onUnirme={() => {}} onMiRitmo={() => {}} />);
    expect(screen.getByText("Siguiendo a Ana")).toBeTruthy();
    rerender(<AvisoDirigir estado={{ liderId: "a", liderNombre: "Ana", heartbeat: hace(60000) }} deviceId="b" unido onUnirme={() => {}} onMiRitmo={() => {}} />);
    expect(screen.getByText("Ana salió un momento")).toBeTruthy();
    rerender(<AvisoDirigir estado={{ liderId: "a", liderNombre: "Ana", heartbeat: hace(1000) }} deviceId="a" unido={false} onUnirme={() => {}} onMiRitmo={() => {}} />);
    expect(screen.queryByText(/dirigiendo|Siguiendo/)).toBeNull();
  });
});
