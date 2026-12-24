// @vitest-environment jsdom
// El asistente "¿Qué hago por ti?" en la app completa: la barra, la ventana, "Hacerlo" y "Deshacer", con una iglesia de
// mentira que sí guarda. La IA se simula: contesta los pasos que daría para cada frase.
import React from "react"; // eslint-disable-line no-unused-vars
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { crearSupabaseFalso } from "./apoyo/supabasePantallas.js";
import { comoFilas } from "./apoyo/iglesiaAyudante.js";
import { ponerAspectoNuevo } from "../lib/aspecto.js";

configure({ getElementError: (mensaje) => new Error(String(mensaje).split("\n")[0]) }); // sin volcar la app completa en cada fallo

const IG = "ig-1";
const D1 = "2026-12-27"; // el domingo que viene: dos cultos, 10:00 am y 5:00 pm
const DICE = {
  "Pon a Luis en el bajo el domingo en la noche": [{ accion: "poner_persona", personas: ["Luis"], puesto: "bajo", fechas: [D1], momento: "tarde" }],
  "Crea un ensayo el sábado a las 5 y pon a Marta en la bienvenida": [{ accion: "crear_evento", titulo: "Ensayo", fechas: ["2026-12-26"], hora: "17:00" }, { accion: "poner_persona", personas: ["Marta"], puesto: "bienvenida", fechas: ["2026-12-26"] }],
  "Agrega Digno el domingo en la mañana": [{ accion: "poner_cancion", canciones: ["Digno"], fechas: [D1], momento: "am" }],
  "Según lo hecho en diciembre, agrega a quien toca el piano para todo el les de enero": [{ accion: "repetir_personas", puesto: "piano", desde: "2027-01-01", hasta: "2027-01-31", como_desde: "2026-12-01", como_hasta: "2026-12-31" }],
  "En enero en la mañana pon en el bajo a los mismos de diciembre": [{ accion: "repetir_personas", puesto: "bajo", momento: "am", desde: "2027-01-01", hasta: "2027-01-31", como_desde: "2026-12-01", como_hasta: "2026-12-31" }],
  "Pásame el recibo de la luz": [{ accion: "otra" }],
};

const ia = { activo: true, pedidos: [], avisos: [], falla: null, antes: null };
const mundo = { falso: null, falla: () => false };
vi.mock("../lib/supabaseClient.js", () => ({
  get supabase() { return mundo.falso; },
  callUsersFunction: async (nombre, cuerpo) => {
    if (nombre === "notificar-asignacion") { ia.avisos.push(cuerpo); return {}; }
    if (nombre !== "ayudante") return {};
    ia.pedidos.push(cuerpo);
    if (cuerpo.modo === "estado") return { activo: ia.activo };
    if (ia.antes) await ia.antes;
    if (ia.falla) throw ia.falla;
    return { pasos: DICE[cuerpo.frase], uso: { usados: ia.pedidos.filter((p) => p.frase).length, limite: 30 } };
  },
}));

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
await import("../components/Ayudante.jsx");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T09:00:00") });
  Object.assign(ia, { activo: true, pedidos: [], avisos: [], falla: null, antes: null });
  mundo.falla = () => false;
  ponerAspectoNuevo(true);
  mundo.falso = crearSupabaseFalso(comoFilas(IG, { iglesias: [{ id: IG, nombre: "Iglesia de Prueba", slug: "prueba", activa: true }] }), { guarda: true, falla: (tabla, op) => mundo.falla(tabla, op) });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  try { localStorage.clear(); sessionStorage.clear(); } catch { /* nada */ }
  window.history.replaceState(null, "", "/");
});

function abrirApp(rol = "admin") {
  const perfil = { id: "eldin", nombre: "Eldin Prueba", rol, iglesia_id: IG, email: "eldin@iglesia.org", tutoriales_vistos: Object.values(CLAVES_TUTORIAL), iglesias: { id: IG, nombre: "Iglesia de Prueba", slug: "prueba" } };
  const myIglesia = { slug: "prueba", nombre: "Iglesia de Prueba", logoUrl: null, colorPrimario: null, colorAcento: null, categoriasCanciones: null, formatoLetra: "dos_lineas", dividirVersiculos: false };
  return render(<App userId="eldin" perfil={perfil} myIglesia={myIglesia} onIglesiaActualizada={() => {}} onGoToUsuarios={() => {}} onGoToRoles={() => {}} onGoToPlataforma={null} />);
}
const barra = () => screen.findByRole("button", { name: /¿Qué hago por ti\?/ }, { timeout: 5000 });
const ventana = () => screen.findByRole("dialog", { name: "¿Qué hago por ti?" });
async function pedir(frase) {
  fireEvent.click(await barra());
  const v = within(await ventana());
  fireEvent.change(await v.findByLabelText("Escribe lo que necesitas"), { target: { value: frase } });
  fireEvent.click(v.getByRole("button", { name: "Enviar" }));
  return v;
}
const enPuesto = (evento, puesto) => {
  const db = mundo.falso.db;
  const roles = db.roles_evento.filter((r) => r.evento_id === evento && r.nombre === puesto).map((r) => r.id);
  return db.miembros_rol.filter((m) => roles.includes(m.rol_id)).map((m) => m.nombre);
};
const enBajo = (evento) => enPuesto(evento, "Bajo eléctrico");

describe("la barra", () => {
  it("sale en Inicio y en Eventos, y solo se pregunta una vez al día si está activo", async () => {
    const app = abrirApp();
    await barra();
    fireEvent.click(screen.getAllByRole("button").find((b) => b.textContent.trim() === "Eventos"));
    await screen.findByRole("tablist", { name: "Cómo ver los eventos" });
    await barra();
    app.unmount();
    abrirApp();
    await barra();
    expect(ia.pedidos).toEqual([{ modo: "estado" }]);
  });

  it("no sale donde no está activo ni a quien no es administrador", async () => {
    ia.activo = false;
    const app = abrirApp();
    await screen.findByText(/Miembros del equipo/, {}, { timeout: 5000 });
    await waitFor(() => expect(ia.pedidos).toHaveLength(1));
    expect(screen.queryByText("¿Qué hago por ti?")).toBeNull();
    app.unmount();
    Object.assign(ia, { activo: true, pedidos: [] });
    localStorage.clear();
    abrirApp("miembro");
    await screen.findByText(/Buenos días, Eldin/, {}, { timeout: 5000 });
    expect(screen.queryByText("¿Qué hago por ti?")).toBeNull();
    expect(ia.pedidos).toEqual([]);
  });
});

describe("pedir, hacerlo y deshacerlo", () => {
  it("pone a una persona: pregunta cuál Luis, guarda en la base, avisa y se deshace", async () => {
    abrirApp();
    const v = await pedir("Pon a Luis en el bajo el domingo en la noche");
    expect(await v.findByText(/Cuál Luis/)).toBeTruthy();
    expect(v.queryByRole("button", { name: "Hacerlo" })).toBeNull(); // antes de contestar no se puede
    fireEvent.click(v.getByRole("button", { name: /Luis Hernández/ }));

    expect(await v.findByText("Esto es lo que haré")).toBeTruthy();
    expect(v.getByText("Le llegará un aviso a Luis Hernández.")).toBeTruthy();
    expect(enBajo("d1pm")).toEqual([]); // todavía nada
    fireEvent.click(v.getByRole("button", { name: "Hacerlo" }));

    expect(await v.findByText("Listo")).toBeTruthy();
    expect([enBajo("d1pm"), enBajo("d1am")]).toEqual([["Luis Hernández"], ["Luis Gómez"]]);
    expect(ia.avisos).toEqual([{ usuario_id: "luish", tipo: "asignacion", titulo: "Se te ha asignado", cuerpo: 'Para "Bajo eléctrico" en "Domingo 27 de diciembre · 5:00 pm".', evento_id: "d1pm" }]);

    fireEvent.click(v.getByRole("button", { name: "Deshacer" }));
    expect(await v.findByText("Listo, lo regresé como estaba")).toBeTruthy();
    expect(enBajo("d1pm")).toEqual([]);
    expect(ia.avisos.map((a) => a.titulo)).toEqual(["Se te ha asignado", "Te quitaron del equipo de alabanza"]);
    expect(ia.pedidos.filter((p) => p.frase)).toEqual([{ frase: "Pon a Luis en el bajo el domingo en la noche", hoy: "2026-12-24" }]); // la respuesta no gasta otro pedido
  });

  it("copia a un mes a quienes sirvieron el mes anterior, se puede sacar un día y avisa una sola vez", async () => {
    abrirApp();
    const enero = () => ["d2am", "d3am", "d4am", "d5am", "d6am"].map((d) => enPuesto(d, "Piano").join());
    const v = await pedir("Según lo hecho en diciembre, agrega a quien toca el piano para todo el les de enero");
    expect(await v.findByText("Ana Lucía Pérez")).toBeTruthy();
    expect(v.getByText("Me basé en los cultos de diciembre. Donde ya hay alguien no cambio nada.")).toBeTruthy();
    fireEvent.click(v.getByRole("button", { name: /^No hacer: Domingo 17 de enero/ }));
    fireEvent.click(v.getByRole("button", { name: "Hacerlo" }));
    await v.findByText("Listo");
    expect(enero()).toEqual(["Ana Lucía Pérez", "Ana Lucía Pérez", "", "Ana Lucía Pérez", "Ana Lucía Pérez"]);
    expect(ia.avisos).toHaveLength(1);
    expect(ia.avisos[0]).toMatchObject({ usuario_id: "ana", titulo: "Se te ha asignado" });
    fireEvent.click(v.getByRole("button", { name: "Deshacer" }));
    await v.findByText("Listo, lo regresé como estaba");
    expect(enero()).toEqual(["", "", "", "", ""]);
  });

  it("si en ese puesto va más de una persona, la tarjeta dice quién va cada día", async () => {
    abrirApp();
    const v = await pedir("En enero en la mañana pon en el bajo a los mismos de diciembre");
    expect(await v.findByText("5 cultos")).toBeTruthy();
    expect(v.getAllByText("Luis Gómez")).toHaveLength(4);
    expect(v.getByText("Ya está ahí: no cambio nada")).toBeTruthy(); // José, el 10
    expect(v.getAllByRole("button", { name: /^No hacer: Luis Gómez · Domingo/ })).toHaveLength(4);
    fireEvent.click(v.getByRole("button", { name: "Hacerlo" }));
    await v.findByText("Listo");
    expect(["d2am", "d3am", "d4am"].map((d) => enBajo(d))).toEqual([["Luis Gómez"], ["José González"], ["Luis Gómez"]]);
  });

  it("crea un evento con su gente y lo abre", async () => {
    abrirApp();
    const v = await pedir("Crea un ensayo el sábado a las 5 y pon a Marta en la bienvenida");
    fireEvent.click(await v.findByRole("button", { name: "Hacerlo" })); // culto en blanco: agrega "Bienvenida" sin preguntar
    fireEvent.click(await v.findByRole("button", { name: "Ver el culto" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "¿Qué hago por ti?" })).toBeNull());
    const nuevo = mundo.falso.db.eventos.find((e) => e.fecha === "2026-12-26");
    expect(nuevo).toMatchObject({ titulo: "Ensayo", hora: "17:00", es_plantilla: false });
    const bienvenida = mundo.falso.db.items_servicio.find((i) => i.evento_id === nuevo.id && i.titulo.toLowerCase() === "bienvenida");
    expect(mundo.falso.db.miembros_rol.filter((m) => m.item_servicio_id === bienvenida.id).map((m) => m.nombre)).toEqual(["Marta Ruiz"]);
    expect(await screen.findAllByText("Ensayo")).not.toHaveLength(0);

    // Lo último se puede deshacer también al volver a abrir la ventana.
    fireEvent.click(screen.getAllByRole("button").find((b) => b.textContent.trim() === "Inicio"));
    fireEvent.click(await barra());
    const otra = within(await ventana());
    fireEvent.click(await otra.findByRole("button", { name: "Deshacer" }));
    await otra.findByText("Listo, lo regresé como estaba");
    expect(mundo.falso.db.eventos.some((e) => e.id === nuevo.id)).toBe(false);
  });

  it("agrega un canto en su bloque y recorre lo de abajo", async () => {
    abrirApp();
    const orden = () => mundo.falso.db.items_servicio.filter((i) => i.evento_id === "d1am").sort((a, b) => a.orden - b.orden).map((i) => i.titulo || i.cancion_id);
    const antes = orden();
    const v = await pedir("Agrega Digno el domingo en la mañana");
    fireEvent.click(await v.findByRole("button", { name: "Hacerlo" }));
    await v.findByText("Listo");
    const i = antes.indexOf("c1") + 1;
    expect(orden()).toEqual([...antes.slice(0, i), "c3", ...antes.slice(i)]);
    fireEvent.click(v.getByRole("button", { name: "Deshacer" }));
    await v.findByText("Listo, lo regresé como estaba");
    expect(orden()).toEqual(antes);
  });

  it("si no se pudo guardar lo dice, la pantalla queda como estaba y se puede intentar otra vez", async () => {
    abrirApp();
    const v = await pedir("Pon a Luis en el bajo el domingo en la noche");
    fireEvent.click(await v.findByRole("button", { name: /Luis Hernández/ }));
    mundo.falla = (tabla, op) => tabla === "miembros_rol" && op === "upsert";
    fireEvent.click(await v.findByRole("button", { name: "Hacerlo" }));
    expect(await v.findByText("No se pudo guardar")).toBeTruthy();
    expect(v.queryByRole("button", { name: "Deshacer" })).toBeNull();
    expect(ia.avisos).toEqual([]);
    mundo.falla = () => false;
    fireEvent.click(v.getByRole("button", { name: "Intentar otra vez" }));
    fireEvent.click(await v.findByRole("button", { name: "Hacerlo" })); // sigue sin gastar otro pedido
    await v.findByText("Listo");
    expect(enBajo("d1pm")).toEqual(["Luis Hernández"]);
    expect(ia.pedidos.filter((p) => p.frase)).toHaveLength(1);
  });
});

describe("la ventana", () => {
  it("con el aspecto anterior hace lo mismo", async () => {
    ponerAspectoNuevo(false);
    abrirApp();
    fireEvent.click(await barra());
    fireEvent.change(await screen.findByLabelText("Escribe lo que necesitas"), { target: { value: "Agrega Digno el domingo en la mañana" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Hacerlo" }));
    await screen.findByText("Listo");
    expect(mundo.falso.db.items_servicio.some((i) => i.evento_id === "d1am" && i.cancion_id === "c3")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    await screen.findByText("Listo, lo regresé como estaba");
    expect(mundo.falso.db.items_servicio.some((i) => i.evento_id === "d1am" && i.cancion_id === "c3")).toBe(false);
  });

  it("sin internet o sin pedidos dice qué pasó y no borra lo escrito", async () => {
    abrirApp();
    ia.falla = Object.assign(new Error("Hoy ya usaron los 30 pedidos de tu iglesia. Mañana hay más."), { datos: { uso: { usados: 30, limite: 30 } } });
    const v = await pedir("Agrega Digno el domingo en la mañana");
    expect(await v.findByRole("alert")).toHaveProperty("textContent", ia.falla.message);
    expect(v.getByLabelText("Escribe lo que necesitas").value).toBe("Agrega Digno el domingo en la mañana");
    expect(v.getByText(/Hoy ya no quedan pedidos/)).toBeTruthy();
  });

  it("las preguntas de un toque contestan sin usar la IA", async () => {
    abrirApp();
    fireEvent.click(await barra());
    const v = within(await ventana());
    fireEvent.click(await v.findByRole("button", { name: "¿Quién sirve en el próximo culto?" }));
    expect(await v.findByText("Mario Castillo")).toBeTruthy(); // predica el viernes 25
    expect(ia.pedidos.filter((p) => p.frase)).toEqual([]);
  });

  it("lo que no sabe hacer lo dice", async () => {
    abrirApp();
    const v = await pedir("Pásame el recibo de la luz");
    expect(await v.findByText(/todavía no lo sé hacer/)).toBeTruthy();
    fireEvent.click(v.getByRole("button", { name: "Pedir otra cosa" }));
    expect((await v.findByLabelText("Escribe lo que necesitas")).value).toBe("");
  });

  it("si se cierra mientras entiende, avisa al terminar y sigue donde iba", async () => {
    abrirApp();
    let suelta;
    ia.antes = new Promise((r) => { suelta = r; });
    const v = await pedir("Agrega Digno el domingo en la mañana");
    await v.findByText("Entendiendo…");
    fireEvent.click(v.getByRole("button", { name: /cerrar/i }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "¿Qué hago por ti?" })).toBeNull());
    suelta();
    await screen.findByText("Sin terminar: Agrega Digno el domingo en la mañana");
    fireEvent.click(await barra());
    expect(await within(await ventana()).findByRole("button", { name: "Hacerlo" })).toBeTruthy();
  });
});
