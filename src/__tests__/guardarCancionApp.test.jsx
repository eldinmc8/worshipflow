// @vitest-environment jsdom
// Guardar canciones en la app completa (2026-12-30): los acordes que otra persona puso mientras tanto no se borran, y sin
// internet la canción queda en el equipo y se sube sola, aunque se cierre la app.
import React from "react"; // eslint-disable-line no-unused-vars
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { crearSupabaseFalso } from "./apoyo/supabasePantallas.js";

configure({ getElementError: (mensaje) => new Error(String(mensaje).split("\n")[0]), asyncUtilTimeout: 5000 });

const IG = "ig-1";
const IGLESIA = { id: IG, nombre: "Iglesia de Prueba", slug: "prueba", activa: true };
const USUARIO = { id: "u-admin", nombre: "Ana Admin", rol: "admin", rol_id: null, iglesia_id: IG, email: "ana@iglesia.org" };
// Cada prueba con otra canción: unos segundos después de guardar, la app la revisa una segunda vez.
let numero = 0;
const datos = (id = `s${++numero}`) => ({
  iglesias: [IGLESIA], usuarios: [USUARIO], roles_app: [], eventos: [], ministerios: [],
  canciones: [{ id, titulo: "Grande es tu fidelidad", artista: "Tradicional", tonalidad: "D", tempo: 72, categoria: "himno", iglesia_id: IG }],
  secciones_cancion: [
    { id: "sc1", cancion_id: id, clave: "V1", etiqueta: "Estrofa 1", distintivo: "V1", contenido: "Oh Dios eterno\ntu misericordia", compases: 8, orden: 0 },
    { id: "sc2", cancion_id: id, clave: "C", etiqueta: "Coro", distintivo: "C", contenido: "[G]Oh tu fidelidad\ncada [D]momento la veo en mí", compases: 8, orden: 1 },
  ],
  estructura_cancion: [{ id: "e1", cancion_id: id, seccion_clave: "V1", multiplicador: 1, orden: 0 }, { id: "e2", cancion_id: id, seccion_clave: "C", multiplicador: 1, orden: 1 }],
  diapositivas_letra: [
    { id: "d1", cancion_id: id, seccion_clave: "V1", texto: "Oh Dios eterno\ntu misericordia", orden: 0 },
    { id: "d2", cancion_id: id, seccion_clave: "C", texto: "Oh tu fidelidad\ncada momento la veo en mí", orden: 1 },
  ],
});
const mundo = { falso: null, sinInternet: false };
vi.mock("../lib/supabaseClient.js", () => ({ get supabase() { return mundo.falso; }, callUsersFunction: async () => ({}) }));

window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
window.scrollTo = () => {};
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || function () {};
Element.prototype.scrollTo = Element.prototype.scrollTo || function () {};
globalThis.ResizeObserver = globalThis.ResizeObserver || class { observe() {} unobserve() {} disconnect() {} };
globalThis.IntersectionObserver = globalThis.IntersectionObserver || class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
HTMLCanvasElement.prototype.getContext = () => null;
vi.spyOn(navigator, "onLine", "get").mockImplementation(() => !mundo.sinInternet);
mundo.falso = crearSupabaseFalso(datos());
const { default: App } = await import("../PrototipoWorshipFlow.jsx");
const { CLAVES_TUTORIAL } = await import("../lib/tutoriales.js");
const { subscribeToast } = await import("../lib/toast.js");

const avisos = [];
subscribeToast((t) => avisos.push(t.message));
beforeEach(() => {
  avisos.length = 0;
  mundo.sinInternet = false;
  mundo.falso = crearSupabaseFalso(datos(), { guarda: true, falla: () => mundo.sinInternet });
});
afterEach(() => {
  cleanup();
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* nada */ }
  window.history.replaceState(null, "", "/");
});

const parte = (clave) => mundo.falso.db.secciones_cancion.find((f) => f.clave === clave).contenido;
const ponerParte = (clave, contenido) => { mundo.falso.db.secciones_cancion.find((f) => f.clave === clave).contenido = contenido; };
async function abrirCancion() {
  const perfil = { ...USUARIO, tutoriales_vistos: Object.values(CLAVES_TUTORIAL), iglesias: IGLESIA };
  const myIglesia = { slug: "prueba", nombre: IGLESIA.nombre, logoUrl: null, colorPrimario: null, colorAcento: null, categoriasCanciones: null, formatoLetra: "dos_lineas", dividirVersiculos: false };
  render(<App userId={USUARIO.id} perfil={perfil} myIglesia={myIglesia} onIglesiaActualizada={() => {}} onGoToUsuarios={() => {}} onGoToRoles={() => {}} onGoToPlataforma={null} />);
  await waitFor(() => irA("Canciones"));
  fireEvent.click((await screen.findAllByText(/Grande es tu fidelidad/))[0]);
  return screen.findByText(/Auto-avance/);
}
const seVe = () => document.body.textContent.replace(/\s+/g, " ");
const irA = (nombre) => fireEvent.click(screen.getAllByRole("button").find((b) => b.textContent.trim() === nombre));
async function escribirCoro(texto) {
  fireEvent.click(await screen.findByRole("button", { name: /^Editar$/ }));
  fireEvent.click(await screen.findByRole("tab", { name: /Letra/ }));
  fireEvent.change(screen.getByLabelText("Letra de Coro"), { target: { value: texto } });
}

describe("guardar una canción en la app", () => {
  it("\"Guardar y salir\" corrige la letra sin quitar acordes: ni los del coro ni los que otra persona puso en la estrofa", async () => {
    await abrirCancion();
    await escribirCoro("Oh tu gran fidelidad\ncada momento la veo en mí");
    // Desde otro celular, mientras este seguía en el editor:
    ponerParte("V1", "[D]Oh Dios e[G]terno\ntu [A]misericordia");
    mundo.falso.db.canciones[0].tempo = 80;
    irA("Inicio");
    fireEvent.click(await screen.findByRole("button", { name: "Guardar y salir" }));
    await waitFor(() => expect(parte("C")).toBe("[G]Oh tu gran fidelidad\ncada [D]momento la veo en mí"));
    expect([parte("V1"), mundo.falso.db.canciones[0].tempo]).toEqual(["[D]Oh Dios e[G]terno\ntu [A]misericordia", 80]);
    expect(await screen.findByText(/Miembros del equipo/)).toBeTruthy(); // y llega a donde iba
    // Lo que se ve en la canción ya trae lo de las dos personas.
    irA("Canciones");
    fireEvent.click((await screen.findAllByText(/Grande es tu fidelidad/))[0]);
    await screen.findByText(/Auto-avance/);
    expect(seVe()).toMatch(/D ?Oh Dios .*A ?misericordia.*G ?Oh tu gran fidelidad/);
  });

  it("un renglón que se corta del coro y se pega en una parte nueva se lleva sus acordes", async () => {
    await abrirCancion();
    await escribirCoro("Oh tu fidelidad");
    fireEvent.click(screen.getByRole("tab", { name: /Estructura/ }));
    fireEvent.click(screen.getByRole("button", { name: "Puente" }));
    fireEvent.click(screen.getByRole("tab", { name: /Letra/ }));
    fireEvent.change(screen.getByLabelText("Letra de Puente"), { target: { value: "cada momento la veo en mí" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mundo.falso.db.secciones_cancion.map((f) => f.contenido)).toEqual(["Oh Dios eterno\ntu misericordia", "[G]Oh tu fidelidad", "cada [D]momento la veo en mí"]));
  });

  it("sin internet: queda en el equipo, se sigue viendo y se sube sola al abrir la app otra vez", async () => {
    await abrirCancion();
    await escribirCoro("Oh tu gran fidelidad\ncada momento la veo en mí");
    mundo.sinInternet = true;
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(avisos.join(" ")).toMatch(/quedó guardada en este equipo/));
    await screen.findByText(/Auto-avance/);
    expect(seVe()).toMatch(/G ?Oh tu gran fidelidad/);
    expect(parte("C")).toMatch(/Oh tu fidelidad/);
    cleanup(); // se cierra la app
    window.history.replaceState(null, "", "/");
    mundo.sinInternet = false;
    await abrirCancion();
    await waitFor(() => expect(parte("C")).toBe("[G]Oh tu gran fidelidad\ncada [D]momento la veo en mí"));
    await waitFor(() => expect(avisos.join(" ")).toMatch(/Ya se subió "Grande es tu fidelidad"/));
  });

  it("al volver el internet con la app abierta también se sube", async () => {
    await abrirCancion();
    await escribirCoro("Oh tu gran fidelidad\ncada momento la veo en mí");
    mundo.sinInternet = true;
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(avisos.join(" ")).toMatch(/quedó guardada en este equipo/));
    mundo.sinInternet = false;
    act(() => { window.dispatchEvent(new Event("online")); });
    await waitFor(() => expect(parte("C")).toBe("[G]Oh tu gran fidelidad\ncada [D]momento la veo en mí"));
  });

  it("cambiar el tono sube también los acordes que otra persona acaba de poner", async () => {
    await abrirCancion();
    ponerParte("V1", "[D]Oh Dios eterno\ntu [A]misericordia");
    fireEvent.click(screen.getByTitle("Cambiar tonalidad"));
    const ventana = within((await screen.findByText(/Original/)).parentElement);
    fireEvent.click(ventana.getAllByRole("button").find((b) => b.textContent.trim() === "E"));
    fireEvent.click(screen.getAllByRole("button").find((b) => /^Guardar/.test(b.textContent.trim())));
    await waitFor(() => expect(mundo.falso.db.canciones[0].tonalidad).toBe("E"));
    await waitFor(() => expect([parte("V1"), parte("C")]).toEqual(["[E]Oh Dios eterno\ntu [B]misericordia", "[A]Oh tu fidelidad\ncada [E]momento la veo en mí"]));
  });
});
