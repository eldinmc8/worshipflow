// @vitest-environment jsdom
// "Atrás" después de crear o editar una canción (Eldin, 2026-12-31): regresa a la lista de una vez, no por los pasos del
// editor (Datos, Estructura, Letra, Acordes).
import React from "react"; // eslint-disable-line no-unused-vars
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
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

async function abrirCanciones() {
  const perfil = { ...USUARIO, tutoriales_vistos: Object.values(CLAVES_TUTORIAL), iglesias: IGLESIA };
  const myIglesia = { slug: "prueba", nombre: IGLESIA.nombre, logoUrl: null, colorPrimario: null, colorAcento: null, categoriasCanciones: null, formatoLetra: "dos_lineas", dividirVersiculos: false };
  render(<App userId={USUARIO.id} perfil={perfil} myIglesia={myIglesia} onIglesiaActualizada={() => {}} onGoToUsuarios={() => {}} onGoToRoles={() => {}} onGoToPlataforma={null} />);
  await waitFor(() => irA("Canciones"));
  await enLaLista();
}
const irA = (nombre) => fireEvent.click(screen.getAllByRole("button").find((b) => b.textContent.trim() === nombre));
const enEditor = () => screen.queryAllByRole("tab", { name: /Estructura/ }).length > 0;
const enLaLista = () => waitFor(() => { expect(enEditor()).toBe(false); expect(screen.queryByText(/Auto-avance/)).toBeNull(); expect(screen.getAllByText(/Grande es tu fidelidad/).length).toBeGreaterThan(0); expect(screen.getByLabelText(/Nueva canción/)).toBeTruthy(); });
const calma = () => act(() => new Promise((r) => setTimeout(r, 350)));
const atras = async () => { act(() => { window.history.back(); }); await calma(); };
async function nuevaHastaAcordes() {
  fireEvent.click(screen.getByLabelText(/Nueva canción/));
  fireEvent.change(await screen.findByPlaceholderText("Nombre de la canción"), { target: { value: "Canto nuevo" } });
  fireEvent.change(screen.getAllByRole("combobox").find((c) => c.textContent.includes("Selecciona tonalidad")), { target: { value: "G" } });
  for (let i = 0; i < 3; i++) { fireEvent.click(screen.getByRole("button", { name: /Siguiente/ })); await calma(); }
  expect(screen.getByRole("tab", { name: /Acordes/ }).getAttribute("aria-selected")).toBe("true");
}
const guardadas = () => mundo.falso.db.canciones.filter((c) => c.titulo === "Canto nuevo").length;

describe("atrás después de guardar una canción", () => {
  it("nueva con Guardar: un solo atrás regresa a la lista", async () => {
    await abrirCanciones();
    await nuevaHastaAcordes();
    fireEvent.click(screen.getAllByRole("button", { name: "Guardar" })[0]);
    await screen.findByText(/Auto-avance/);
    await calma();
    await atras();
    await enLaLista();
    expect(guardadas()).toBe(1);
  });

  it("nueva con la flecha y \"Guardar y salir\": sale a la lista, no al paso anterior", async () => {
    await abrirCanciones();
    await nuevaHastaAcordes();
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    fireEvent.click(await screen.findByRole("button", { name: "Guardar y salir" }));
    await waitFor(() => expect(guardadas()).toBe(1));
    await calma();
    await enLaLista();
  });

  it("nueva con la flecha y descartar: sale a la lista y no la guarda", async () => {
    await abrirCanciones();
    await nuevaHastaAcordes();
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    fireEvent.click(await screen.findByRole("button", { name: /[Dd]escartar|sin guardar/ }));
    await calma();
    await enLaLista();
    expect(guardadas()).toBe(0);
  });

  it("sin guardar todavía, el atrás del teléfono sigue regresando un paso", async () => {
    await abrirCanciones();
    await nuevaHastaAcordes();
    await atras();
    expect(screen.getByRole("tab", { name: /Letra/ }).getAttribute("aria-selected")).toBe("true");
  });

  it("nueva y luego a otra pestaña: atrás no abre el editor vacío", async () => {
    await abrirCanciones();
    await nuevaHastaAcordes();
    irA("Inicio");
    fireEvent.click(await screen.findByRole("button", { name: "Guardar y salir" }));
    await screen.findByText(/Miembros del equipo/);
    await calma();
    await atras();
    await enLaLista();
  });

  it("una que ya existía: guardar deja en la canción y el siguiente atrás va a la lista", async () => {
    await abrirCanciones();
    fireEvent.click(screen.getAllByText(/Grande es tu fidelidad/)[0]);
    await screen.findByText(/Auto-avance/);
    await calma();
    fireEvent.click(await screen.findByRole("button", { name: /^Editar$/ }));
    fireEvent.click(await screen.findByRole("tab", { name: /Letra/ }));
    fireEvent.change(screen.getByLabelText("Letra de Coro"), { target: { value: "Oh tu gran fidelidad" } });
    await calma();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await screen.findByText(/Auto-avance/);
    await calma();
    expect(document.body.textContent).toMatch(/gran/);
    await atras();
    await enLaLista();
  });
});
