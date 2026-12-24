// @vitest-environment jsdom
// Lo que el asistente "¿Qué hago por ti?" recuerda en el equipo, los ejemplos con la gente de la iglesia y el dictado.
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { armarDatos } from "../../__tests__/apoyo/iglesiaAyudante.js";

const llamar = vi.fn();
vi.mock("../supabaseClient.js", () => ({ callUsersFunction: (...a) => llamar(...a) }));
const { entenderFrase, leerApodos, recordarApodos, tieneAyudante, yaTieneAyudante } = await import("../ayudanteServidor.js");
const { ejemplosPara } = await import("../ayudanteEjemplos.js");
const { useDictado } = await import("../dictado.js");

const DIA = 24 * 60 * 60 * 1000;
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T09:00:00Z") }); localStorage.clear(); llamar.mockReset(); });
afterEach(() => { vi.useRealTimers(); delete window.webkitSpeechRecognition; });

describe("¿la iglesia ya lo tiene?", () => {
  it("un sí se recuerda un día y un no, una semana; cada iglesia aparte", async () => {
    llamar.mockResolvedValue({ activo: true });
    expect([yaTieneAyudante("a"), await tieneAyudante("a"), yaTieneAyudante("a"), yaTieneAyudante("b")]).toEqual([false, true, true, false]);
    await tieneAyudante("a");
    expect(llamar.mock.calls).toEqual([["ayudante", { modo: "estado" }]]);
    vi.setSystemTime(Date.now() + DIA + 1);
    llamar.mockResolvedValue({ activo: false });
    expect([yaTieneAyudante("a"), await tieneAyudante("a")]).toEqual([false, false]);
    vi.setSystemTime(Date.now() + 6 * DIA);
    expect([await tieneAyudante("a"), llamar.mock.calls.length]).toEqual([false, 2]);
    vi.setSystemTime(Date.now() + 2 * DIA);
    await tieneAyudante("a");
    expect(llamar).toHaveBeenCalledTimes(3);
  });
  it("sin internet no guarda nada: se vuelve a preguntar la próxima vez", async () => {
    llamar.mockRejectedValue(new Error("sin internet"));
    await expect(tieneAyudante("a")).rejects.toThrow("sin internet");
    expect(localStorage.length).toBe(0);
  });
  it("si se apagó, la barra deja de salir", async () => {
    llamar.mockResolvedValueOnce({ activo: true }).mockRejectedValueOnce(Object.assign(new Error("No está activo"), { datos: { activo: false } }));
    await tieneAyudante("a");
    await expect(entenderFrase("hola", "2026-12-24", "a")).rejects.toThrow("No está activo");
    expect([yaTieneAyudante("a"), llamar.mock.calls[1]]).toEqual([false, ["ayudante", { frase: "hola", hoy: "2026-12-24" }]]);
  });
});

it("recuerda cómo le dicen a cada quien, y uno nuevo no borra los demás", () => {
  expect(leerApodos("a")).toEqual({ personas: {}, puestos: {} });
  recordarApodos("a", { personas: { chepe: "jose" }, puestos: { voz: "*dirige" } });
  recordarApodos("a", { personas: { beto: "beto" }, puestos: {} });
  recordarApodos("a", { personas: {}, puestos: {} });
  expect(leerApodos("a")).toEqual({ personas: { chepe: "jose", beto: "beto" }, puestos: { voz: "*dirige" } });
  localStorage.setItem("wf_ayudante_apodos_a", "{roto");
  expect(leerApodos("a")).toEqual({ personas: {}, puestos: {} });
});

describe("los ejemplos", () => {
  const esAlabanza = (it) => /alabanza/i.test(it.title || "");
  it("usan la gente, los puestos y los cantos de esa iglesia", () => {
    const e = ejemplosPara(armarDatos({ esAlabanza }));
    expect(e).toHaveLength(4);
    expect(e[0]).toMatch(/^Pon a .+ en bajo eléctrico mañana$/); // el viernes 25 está vacío
    expect(e[1]).toBe("En enero pon en piano a los mismos de diciembre"); // enero está vacío y diciembre no
    expect(e[2]).toBe("Agrega Cuán grande es Él al próximo culto");
    expect(e[3]).toBe("Crea un ensayo el sábado a las 5 de la tarde");
  });
  it("si no hay un mes de dónde copiar, enseñan a cambiar a alguien", () => {
    const deAntes = { "2026-12-13": "2026-11-15", "2026-12-20": "2026-11-22" };
    const eventos = armarDatos().eventos.filter((ev) => deAntes[ev.date] || ev.date > "2026-12-31").map((ev) => ({ ...ev, date: deAntes[ev.date] || ev.date }));
    expect(ejemplosPara(armarDatos({ esAlabanza, eventos }))[1]).toBe("Cambia a José por Luis Gómez el 10 de enero");
  });
  it("ya entrado el mes, ofrece el mes de antes", () => {
    expect(ejemplosPara(armarDatos({ esAlabanza, hoy: "2027-01-05" }))[1]).toMatch(/^En enero pon en .+ a los mismos de diciembre$/);
  });
  it("una iglesia nueva ve unos generales", () => {
    const e = ejemplosPara(armarDatos({ eventos: [], plantillas: [], canciones: [], personas: [] }));
    expect(e).toEqual(["Pon a Ana en el piano el domingo", "Agrega una canción al próximo culto", "Crea un ensayo el sábado a las 5 de la tarde"]);
  });
});

describe("dictar", () => {
  const enchufar = () => {
    const hechos = [];
    window.webkitSpeechRecognition = class { constructor() { hechos.push(this); } start() {} stop() { this.onend(); } abort() { this.cortado = true; } };
    return hechos;
  };
  it("donde no hay dictado no sale el botón", () => {
    expect(renderHook(() => useDictado(() => {})).result.current.hay).toBe(false);
  });
  it("va dando lo que oye y se detiene al callarse", () => {
    const hechos = enchufar(), alOir = vi.fn();
    const { result } = renderHook(() => useDictado(alOir));
    act(() => result.current.empezar());
    expect([result.current.hay, result.current.oyendo]).toEqual([true, true]);
    act(() => hechos[0].onresult({ results: [[{ transcript: "pon a  Ana " }], [{ transcript: "en el piano" }]] }));
    expect(alOir).toHaveBeenCalledWith("pon a Ana en el piano");
    act(() => result.current.parar());
    expect(result.current.oyendo).toBe(false);
  });
  it("si no dejan usar el micrófono, quita el botón y dice qué hacer", () => {
    const hechos = enchufar();
    const { result } = renderHook(() => useDictado(() => {}));
    act(() => result.current.empezar());
    act(() => { hechos[0].onerror({ error: "not-allowed" }); hechos[0].onend(); });
    expect(result.current).toMatchObject({ hay: false, oyendo: false, aviso: "Aquí no puedo usar el micrófono. Usa el de tu teclado." });
  });
  it("al cerrar la ventana suelta el micrófono", () => {
    const hechos = enchufar();
    const { result, unmount } = renderHook(() => useDictado(() => {}));
    act(() => result.current.empezar());
    unmount();
    expect(hechos[0].cortado).toBe(true);
  });
});
