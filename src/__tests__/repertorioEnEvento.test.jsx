// @vitest-environment jsdom
// Nuevo evento con un repertorio, en la app completa y con una iglesia de mentira que sí guarda: lo que llega a la
// base trae el orden, el tono y las partes del repertorio, también por medio de una plantilla.
import React from "react"; // eslint-disable-line no-unused-vars
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { crearSupabaseFalso } from "./apoyo/supabasePantallas.js";
import { comoFilas } from "./apoyo/iglesiaAyudante.js";
import { ponerAspectoNuevo } from "../lib/aspecto.js";

const IG = "ig-1";
const mundo = { falso: null };
vi.mock("../lib/supabaseClient.js", () => ({ get supabase() { return mundo.falso; }, callUsersFunction: async () => ({}) }));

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

let canciones;
let repertorio;
beforeEach(() => {
  ponerAspectoNuevo(true);
  const filas = comoFilas(IG, { iglesias: [{ id: IG, nombre: "Iglesia de Prueba", slug: "prueba", activa: true }] });
  canciones = filas.canciones.slice(0, 3);
  repertorio = { id: "rep1", iglesia_id: IG, nombre: "Lista de la noche", descripcion: "", canciones: [canciones[2].id, { id: canciones[0].id, tono: "A", orden: ["coro", "v1", "coro"] }] };
  mundo.falso = crearSupabaseFalso({ ...filas, repertorios: [repertorio] }, { guarda: true });
});
afterEach(() => {
  cleanup();
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* nada */ }
  window.history.replaceState(null, "", "/");
});

const boton = (name) => fireEvent.click(screen.getByRole("button", { name }));
const guardado = (eventoId) => mundo.falso.db.items_servicio.filter((i) => i.evento_id === eventoId && i.tipo === "cancion").sort((a, b) => a.orden - b.orden)
  .map((i) => ({ id: i.cancion_id, tono: i.tonalidad_override || null, orden: i.estructura?.ordenEvento || null }));
const eventoDe = (titulo, plantilla) => mundo.falso.db.eventos.find((e) => e.titulo === titulo && !!e.es_plantilla === plantilla);

async function abrirPlantillas() {
  const perfil = { id: "eldin", nombre: "Eldin Prueba", rol: "admin", iglesia_id: IG, email: "eldin@iglesia.org", tutoriales_vistos: Object.values(CLAVES_TUTORIAL), iglesias: { id: IG, nombre: "Iglesia de Prueba", slug: "prueba" } };
  const myIglesia = { slug: "prueba", nombre: "Iglesia de Prueba", logoUrl: null, colorPrimario: null, colorAcento: null, categoriasCanciones: null, formatoLetra: "dos_lineas", dividirVersiculos: false };
  render(<App userId="eldin" perfil={perfil} myIglesia={myIglesia} onIglesiaActualizada={() => {}} onGoToUsuarios={() => {}} onGoToRoles={() => {}} onGoToPlataforma={null} />);
  await screen.findByText(/Eldin/, {}, { timeout: 5000 });
  fireEvent.click(screen.getAllByRole("button").find((b) => b.textContent.trim() === "Eventos"));
  // La segunda vez, Eventos se acuerda de que estaba en Plantillas.
  await waitFor(() => expect(document.querySelector('[data-tour="eventos-plantillas"]') || screen.queryByRole("button", { name: "Nueva plantilla" })).toBeTruthy());
  const entrar = document.querySelector('[data-tour="eventos-plantillas"]');
  if (entrar) fireEvent.click(entrar);
}

it("una plantilla con repertorio lo pasa completo a los eventos que salen de ella", async () => {
  const antes = JSON.stringify(repertorio);
  await abrirPlantillas();
  boton("Nueva plantilla");
  fireEvent.change(screen.getByPlaceholderText(/Culto de oración/), { target: { value: "Noche de alabanza" } });
  boton(/Siguiente/);
  boton(/Alabanza/);
  boton(/Siguiente/);
  fireEvent.click(await screen.findByRole("button", { name: "Repertorio" }));
  fireEvent.click(screen.getByText("Lista de la noche"));
  boton(/Agregar 2 canciones a esta plantilla/);
  boton(/Siguiente/);
  boton(/Siguiente/);
  boton(/Guardar plantilla/);
  const esperado = [{ id: canciones[2].id, tono: null, orden: null }, { id: canciones[0].id, tono: "A", orden: ["coro", "v1", "coro"] }];
  await waitFor(() => expect(guardado(eventoDe("Noche de alabanza", true)?.id)).toEqual(esperado));

  // De la plantilla a un evento, abriendo la app de nuevo (se lee de la base).
  cleanup();
  window.history.replaceState(null, "", "/");
  sessionStorage.clear(); localStorage.clear(); // sin recordar la pantalla en que se quedó
  await abrirPlantillas();
  const fila = await waitFor(() => {
    const b = screen.getAllByTitle("Crear un evento con esta base").find((x) => /Noche de alabanza/.test(x.textContent));
    expect(b).toBeTruthy();
    return b;
  });
  fireEvent.click(fila);
  await waitFor(() => expect(guardado(eventoDe("Noche de alabanza", false)?.id)).toEqual(esperado));
  expect(JSON.stringify(mundo.falso.db.repertorios[0])).toBe(antes);
}, 20000);
