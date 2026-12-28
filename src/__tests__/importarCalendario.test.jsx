// @vitest-environment jsdom
// "Importar calendario" en la app completa: subir, revisar, crear, verlos en el calendario y deshacer.
import React from "react"; // eslint-disable-line no-unused-vars
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { crearSupabaseFalso } from "./apoyo/supabasePantallas.js";
import { comoFilas } from "./apoyo/iglesiaAyudante.js";
import { ponerAspectoNuevo } from "../lib/aspecto.js";

configure({ getElementError: (mensaje) => new Error(String(mensaje).split("\n")[0]) });
const IG = "ig-1";
const mundo = { falso: null, avisos: [], falla: () => false };
vi.mock("../lib/supabaseClient.js", () => ({
  get supabase() { return mundo.falso; },
  callUsersFunction: async (nombre, cuerpo) => { if (nombre === "notificar-asignacion") mundo.avisos.push(cuerpo); return {}; },
}));
vi.mock("../lib/confirm.js", async (original) => ({ ...(await original()), confirmDialog: async () => true }));

window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
window.scrollTo = () => {};
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || function () {};
Element.prototype.scrollTo = Element.prototype.scrollTo || function () {};
globalThis.ResizeObserver = globalThis.ResizeObserver || class { observe() {} unobserve() {} disconnect() {} };
globalThis.IntersectionObserver = globalThis.IntersectionObserver || class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
HTMLCanvasElement.prototype.getContext = () => null;
Element.prototype.animate = Element.prototype.animate || (() => ({ finished: Promise.resolve(), cancel() {}, finish() {}, addEventListener() {} }));
mundo.falso = crearSupabaseFalso(comoFilas(IG));
const { default: App } = await import("../PrototipoWorshipFlow.jsx");
const { CLAVES_TUTORIAL } = await import("../lib/tutoriales.js");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T09:00:00") });
  mundo.avisos = []; mundo.falla = () => false;
  ponerAspectoNuevo(true);
  mundo.falso = crearSupabaseFalso(comoFilas(IG, { iglesias: [{ id: IG, nombre: "Iglesia de Prueba", slug: "prueba", activa: true }] }), { guarda: true, falla: (t, op) => mundo.falla(t, op) });
});
afterEach(() => {
  cleanup(); vi.useRealTimers();
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* nada */ }
  window.history.replaceState(null, "", "/");
});

function abrir(rol = "admin") {
  const perfil = { id: "eldin", nombre: "Eldin Prueba", rol, iglesia_id: IG, email: "eldin@iglesia.org", tutoriales_vistos: Object.values(CLAVES_TUTORIAL), iglesias: { id: IG, nombre: "Iglesia de Prueba", slug: "prueba" } };
  const myIglesia = { slug: "prueba", nombre: "Iglesia de Prueba", logoUrl: null, colorPrimario: null, colorAcento: null, categoriasCanciones: null, formatoLetra: "dos_lineas", dividirVersiculos: false };
  return render(<App userId="eldin" perfil={perfil} myIglesia={myIglesia} onIglesiaActualizada={() => {}} onGoToUsuarios={() => {}} onGoToRoles={() => {}} onGoToPlataforma={null} />);
}
async function irAEventos() {
  fireEvent.click((await screen.findAllByRole("button", { name: /^Eventos/ }, { timeout: 5000 }))[0]);
}
const enBase = async () => (await mundo.falso.from("eventos").select("*")).data.filter((e) => String(e.fecha).startsWith("2027-03"));
const TEXTO = "Fecha,Actividad,Hora,Lugar,Tipo\n5 mar,Vigilia de marzo,9:00 pm,Templo,Vigilia\n6 mar,Ayuno de marzo,,,Ayuno\n1–7 mar,Turno de Luis,,,Turnos\nTodo el mes,Visitas,,,Visitas";
async function subir(texto = TEXTO) {
  fireEvent.click(await screen.findByRole("button", { name: "Importar calendario" }));
  const archivo = new File([texto], "calendario 2027.csv", { type: "text/csv" });
  if (!archivo.arrayBuffer) archivo.arrayBuffer = async () => new TextEncoder().encode(texto).buffer;
  fireEvent.change(screen.getByLabelText("Archivo del calendario"), { target: { files: [archivo] } });
  await screen.findByText("¿Lo leímos bien?");
}

it("sube, revisa, crea con su hora y lugar, y deshace solo lo importado", async () => {
  abrir(); await irAEventos(); await subir();
  expect(screen.getByText("Columna “Actividad”")).toBeTruthy();
  expect(screen.getByRole("button", { name: "2027" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: /Siguiente/ }));
  expect(screen.getByText("1 no tiene día")).toBeTruthy();
  expect(screen.getByRole("button", { name: /Crear 2 eventos/ })).toBeTruthy();
  // Ponerle fecha a la que no tenía, corregir un nombre y quitar una categoría.
  fireEvent.click(screen.getByText("Ver"));
  fireEvent.click(screen.getByText("Visitas", { selector: "span" }));
  fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2027-03-20" } });
  fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Visitas a hogares" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Categoría Ayuno" }));
  const antes = (await mundo.falso.from("eventos").select("*")).data.length;
  fireEvent.click(screen.getByRole("button", { name: /Crear 2 eventos/ }));
  await screen.findByText(/Se crearon 2 eventos/);
  expect((await enBase()).map((e) => [e.titulo, e.fecha, e.hora, e.ubicacion])).toEqual([["Vigilia de marzo", "2027-03-05", "21:00", "Templo"], ["Visitas a hogares", "2027-03-20", null, "Por definir"]]);
  expect(screen.getByText("Marzo 2027")).toBeTruthy(); // el calendario abre en el mes del primero
  expect(screen.getByText("Vigilia de marzo")).toBeTruthy();
  expect(mundo.avisos).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
  await waitFor(async () => expect(await enBase()).toEqual([]));
  expect((await mundo.falso.from("eventos").select("*")).data.length).toBe(antes);
  await waitFor(() => expect(screen.queryByText(/Se crearon/)).toBeNull());
});

it("si no se puede guardar, lo dice y no se pierde lo revisado", async () => {
  abrir(); await irAEventos(); await subir();
  fireEvent.click(screen.getByRole("button", { name: /Siguiente/ }));
  mundo.falla = (t, op) => t === "eventos" && op === "insert";
  fireEvent.click(screen.getByRole("button", { name: /Crear 2 eventos/ }));
  await screen.findByText(/No se pudo guardar/);
  mundo.falla = () => false;
  fireEvent.click(screen.getByRole("button", { name: /Crear 2 eventos/ }));
  await screen.findByText(/Se crearon 2 eventos/);
});

it("una columna que no se reconoce se elige a mano", async () => {
  abrir(); await irAEventos(); await subir("Cosa,Fecha,Hora\nVigilia,5 mar,7 pm\nAyuno,6 mar,");
  const dialogo = within(screen.getByRole("dialog", { name: "Importar calendario" }));
  fireEvent.change(dialogo.getByLabelText("Columna de Nombre"), { target: { value: "2" } });
  fireEvent.change(dialogo.getByLabelText("Columna de Nombre"), { target: { value: "0" } });
  fireEvent.click(screen.getByRole("button", { name: /Siguiente/ }));
  expect(screen.getByRole("button", { name: /Crear 2 eventos/ })).toBeTruthy();
});

it("quien no organiza eventos no ve el botón", async () => {
  abrir("musico"); await irAEventos();
  await screen.findByText("Calendario");
  expect(screen.queryByRole("button", { name: "Importar calendario" })).toBeNull();
});
