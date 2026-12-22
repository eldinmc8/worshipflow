import { describe, expect, it } from "vitest";
import { esteEquipoLleva, soloMiraLaConsola, ubicarAlAire } from "../equipo.js";

// Qué equipo lleva la transmisión (2026-11-13): el administrador transmitía desde la computadora y en su
// celular (misma cuenta) no le salía el control remoto, porque la app creía que el celular también la llevaba.
describe("qué equipo lleva la transmisión", () => {
  const base = { userId: "eldin", liveOwnerId: "eldin", miEquipo: "celular" };
  it("la computadora que transmite (su equipo está en la sesión) la lleva; el celular de la misma persona no", () => {
    expect(esteEquipoLleva({ ...base, equipoEnVivo: "pc", miEquipo: "pc", isCompact: false })).toBe(true);
    expect(esteEquipoLleva({ ...base, equipoEnVivo: "pc", miEquipo: "celular", isCompact: true })).toBe(false);
  });
  it("otra computadora de la misma persona tampoco (queda como control, hasta que tome la transmisión)", () => {
    expect(esteEquipoLleva({ ...base, equipoEnVivo: "pc", miEquipo: "otra-pc", isCompact: false })).toBe(false);
  });
  it("sesión de antes del cambio (sin equipo): la llevan sus computadoras, nunca un celular", () => {
    expect(esteEquipoLleva({ ...base, equipoEnVivo: null, isCompact: false })).toBe(true);
    expect(esteEquipoLleva({ ...base, equipoEnVivo: null, isCompact: true })).toBe(false);
  });
  it("otra persona nunca la lleva", () => {
    expect(esteEquipoLleva({ userId: "ana", liveOwnerId: "eldin", equipoEnVivo: null, isCompact: false })).toBe(false);
    expect(esteEquipoLleva({ userId: null, liveOwnerId: null, equipoEnVivo: null, isCompact: false })).toBe(false);
  });
});

// Otro equipo transmite (2026-12-22): la consola de una segunda computadora decía "AL AIRE" con su propia
// diapositiva y nada de lo que se tocaba ahí salía en la pantalla.
describe("la consola que solo mira", () => {
  it("mira cuando hay un culto al aire y lo lleva otro equipo; en práctica o sin culto, no", () => {
    expect(soloMiraLaConsola({ practica: null, hayEnVivo: true, esteEquipo: false })).toBe(true);
    expect(soloMiraLaConsola({ practica: null, hayEnVivo: true, esteEquipo: true })).toBe(false);
    expect(soloMiraLaConsola({ practica: null, hayEnVivo: false, esteEquipo: false })).toBe(false);
    expect(soloMiraLaConsola({ practica: { eventId: "e" }, hayEnVivo: true, esteEquipo: false })).toBe(false);
  });
  it("encuentra en su orden lo que está al aire, sin lo que solo viaja (equipo, escenario, control del video)", () => {
    const slides = [{ slideId: "a" }, { slideId: "b-0-1" }];
    const fila = { slideId: "b-0-1", type: "cancion", lines: ["x"], paso: 2, equipo: "pc", escenario: { mensaje: "hola" }, video: { n: 1 } };
    expect(ubicarAlAire(slides, fila)).toEqual({ indice: 1, diapositiva: { slideId: "b-0-1", type: "cancion", lines: ["x"], paso: 2 } });
    expect(fila.equipo).toBe("pc"); // no toca la original
  });
  it("lo que no está en el orden (versículo suelto, transmisión libre) sale con índice -1; sin nada al aire, nada", () => {
    expect(ubicarAlAire([{ slideId: "a" }], { slideId: "adhoc-biblia", equipo: "pc" })).toEqual({ indice: -1, diapositiva: { slideId: "adhoc-biblia" } });
    expect(ubicarAlAire([{ slideId: "a" }], null)).toEqual({ indice: -1, diapositiva: null });
    expect(ubicarAlAire(null, { equipo: "pc" })).toEqual({ indice: -1, diapositiva: null });
  });
});
