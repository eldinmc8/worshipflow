// El asistente "¿Qué hago por ti?": "Hacerlo" y "Deshacer" sobre una iglesia en memoria.
import { describe, expect, it } from "vitest";
import { resolver } from "../ayudante.js";
import { avisosDe, deshacer, hacer, juntarRegistros } from "../ayudanteHacer.js";
import { insertarCancion } from "../ordenCulto.js";
import { armarDatos, armarIglesia, canciones, HOY } from "../../__tests__/apoyo/iglesiaAyudante.js";

// Las mismas funciones que da PrototipoWorshipFlow.jsx, sobre una lista en memoria. falla: ids que "la base" no guarda.
function iglesia({ falla = [] } = {}) {
  const { eventos, plantillas } = armarIglesia();
  let lista = [...eventos, ...plantillas], n = 0;
  const avisos = [], guardados = [];
  const idNuevo = () => `n${++n}`;
  const con = (gente) => (gente || []).map((m) => ({ ...m, id: idNuevo(), status: "pendiente" }));
  return {
    avisos, guardados,
    ev: (id) => lista.find((e) => e.id === id),
    todos: () => lista.filter((e) => !e.esPlantilla),
    cambiar: (id, fn) => { lista = lista.map((e) => (e.id === id ? { ...e, ...fn(e) } : e)); },
    plan: (pasos, elecciones) => resolver([].concat(pasos), armarDatos({ eventos: lista.filter((e) => !e.esPlantilla), plantillas: lista.filter((e) => e.esPlantilla) }), elecciones).cambios,
    manos: {
      hoy: HOY, idNuevo, eventos: () => lista,
      crear: async (p, { fechas, hora, location }) => {
        const nuevos = fechas.map(({ date, title }) => ({ id: idNuevo(), title, date, hora, location, ministryId: p.ministryId, esPlantilla: false, serviceOrder: p.serviceOrder.map((it) => ({ ...it, id: idNuevo(), encargados: con(it.encargados) })), worshipRoles: p.worshipRoles.map((r) => ({ ...r, id: idNuevo(), members: con(r.members) })) }));
        const buenos = nuevos.filter((e) => !falla.includes(e.date));
        lista = [...lista, ...buenos];
        return { eventos: buenos };
      },
      guardar: async (id, { datos, ...resto }) => {
        if (falla.includes(id)) return false;
        guardados.push([id, Object.keys({ ...resto, ...(datos && { datos }) }).join("+")]);
        lista = lista.map((e) => (e.id === id ? { ...e, ...resto, ...datos } : e));
        return true;
      },
      borrar: async (id) => { lista = lista.filter((e) => e.id !== id); return true; },
      conCancion: (orden, songId, tono) => insertarCancion(orden, { id: idNuevo(), type: "cancion", songId, ...(tono ? { keyOverride: tono } : {}) }, "Alabanza", { crearBloque: (b) => ({ id: idNuevo(), type: "seccion", title: `Bloque de ${b}` }) }),
      avisar: (usuarioId, a) => avisos.push({ usuarioId, ...a }),
    },
  };
}
const poner = (p) => ({ accion: "poner_persona", ...p });
const enRol = (ev, nombre) => ev.worshipRoles.filter((r) => r.name === nombre).flatMap((r) => r.members.map((m) => m.n));
const enBloque = (ev, nombre) => ev.serviceOrder.filter((it) => it.title === nombre).flatMap((it) => it.encargados.map((m) => m.n));
const cantos = (ev) => ev.serviceOrder.filter((it) => it.type === "cancion").map((it) => canciones.find((c) => c.id === it.songId).title);
const D1 = { fechas: ["2026-12-27"], momento: "am" }, D2 = { fechas: ["2027-01-03"], momento: "am" };

describe("hacerlo", () => {
  it("una lista completa: un guardado por culto y un aviso por persona", async () => {
    const ig = iglesia();
    const r = await hacer(ig.plan([poner({ personas: ["Ana"], puesto: "piano", ...D2 }), poner({ personas: ["Marta"], puesto: "bienvenida", ...D2 }), poner({ personas: ["Marta"], puesto: "bajo", ...D2 }), { accion: "poner_cancion", canciones: ["Digno", "Renuévame"], ...D2 }]), ig.manos);
    const ev = ig.ev("d2am");
    expect([enRol(ev, "Piano"), enRol(ev, "Bajo eléctrico"), enBloque(ev, "Bienvenida"), cantos(ev)]).toEqual([["Ana Lucía Pérez"], ["Marta Ruiz"], ["Marta Ruiz"], ["Digno", "Renuévame"]]);
    // Los cantos quedan dentro del Bloque de Alabanza, antes del que sigue.
    const i = ev.serviceOrder.findIndex((it) => it.title === "Bloque de Alabanza");
    expect(ev.serviceOrder.slice(i, i + 4).map((it) => it.title || it.type)).toEqual(["Bloque de Alabanza", "cancion", "cancion", "Escuelita dominical Infantil"]);
    expect(ig.guardados).toEqual([["d2am", "worshipRoles+serviceOrder"]]);
    expect(r).toMatchObject({ hechos: 1, fallas: [] });
    expect(ig.avisos).toEqual([
      { usuarioId: "ana", eventoId: "d2am", titulo: "Se te ha asignado", cuerpo: 'Para "Piano" en "Domingo 3 de enero · 10:00 am".' },
      { usuarioId: "marta", eventoId: "d2am", titulo: "Se te ha asignado", cuerpo: 'Para "Bienvenida" y "Bajo eléctrico" en "Domingo 3 de enero · 10:00 am".' },
    ]);
  });
  it("en muchas fechas, un solo aviso con todas", async () => {
    const ig = iglesia();
    await hacer(ig.plan(poner({ personas: ["Marta"], puesto: "bienvenida", fechas: ["2027-01-03", "2027-01-10", "2027-01-17"], momento: "am" })), ig.manos);
    expect(ig.avisos).toEqual([{ usuarioId: "marta", eventoId: "d2am", titulo: "Se te ha asignado", cuerpo: 'Para "Bienvenida" en 3 servicios, del 3 ene al 17 ene. Entra a Eventos para confirmar.' }]);
    expect(ig.guardados.map(([, q]) => q)).toEqual(["serviceOrder", "serviceOrder", "serviceOrder"]);
  });
  it("cambiar a una persona por otra: queda en su lugar y se le avisa a las dos", async () => {
    const ig = iglesia();
    await hacer(ig.plan(poner({ personas: ["José"], puesto: "predicación", ...D1 }), { "ocupado:0:jose:*predica": "cambiar" }), ig.manos);
    expect(enBloque(ig.ev("d1am"), "Prédica")).toEqual(["José González"]);
    expect(ig.avisos.map((a) => [a.usuarioId, a.titulo])).toEqual([["mario", "Te quitaron un encargo"], ["jose", "Se te ha asignado"]]);
    expect(ig.avisos[1].cuerpo).toMatch(/Agregar bosquejo/);
  });
  it("a quien ya había dicho que no puede no se le avisa que salió, ni se avisa de cultos pasados", async () => {
    const ig = iglesia();
    await hacer(ig.plan(poner({ personas: ["Marta"], puesto: "multimedia", ...D1 })), ig.manos);
    expect(ig.avisos.map((a) => a.usuarioId)).toEqual(["marta"]);
    await hacer(ig.plan(poner({ personas: ["Pedro"], puesto: "bienvenida", fechas: ["2026-12-20"] })), ig.manos);
    expect(ig.avisos).toHaveLength(1);
  });
  it("cultos nuevos: se guardan ya con su gente y se le avisa también a la de la plantilla", async () => {
    const ig = iglesia();
    const f = ["2027-02-07", "2027-02-14"];
    const r = await hacer(ig.plan([{ accion: "crear_evento", fechas: f, momento: "am" }, poner({ personas: ["Marta"], puesto: "bienvenida", fechas: f }), { accion: "poner_cancion", canciones: ["Digno"], fechas: ["2027-02-14"] }]), ig.manos);
    const nuevos = ig.todos().filter((e) => e.date >= "2027-02-01");
    expect(r.hechos).toBe(2);
    expect(nuevos.map((e) => [e.title, enBloque(e, "Bienvenida"), enRol(e, "Dirección de cantos y alabanzas"), cantos(e)])).toEqual([
      ["Domingo 7 de febrero · 10:00 am", ["Marta Ruiz"], ["Rosa Aguilar"], []],
      ["Domingo 14 de febrero · 10:00 am", ["Marta Ruiz"], ["Rosa Aguilar"], ["Digno"]],
    ]);
    expect(ig.guardados).toEqual([]); // nada se guarda dos veces
    expect(ig.avisos.map((a) => a.usuarioId).sort()).toEqual(["juan", "marta", "rosa"]);
    expect(ig.avisos.find((a) => a.usuarioId === "marta").cuerpo).toBe('Para "Bienvenida" en 2 servicios, del 7 feb al 14 feb. Entra a Eventos para confirmar.');
    expect(ig.ev("t-am").serviceOrder.find((it) => it.title === "Bienvenida").encargados).toEqual([]); // la plantilla no cambia
  });
  it("un puesto que no existía se agrega una sola vez para todos", async () => {
    const ig = iglesia();
    await hacer(ig.plan(poner({ personas: ["Marta", "Ana"], puesto: "voz", ...D2 }), { "puesto:voz": "nuevo:rol" }), ig.manos);
    expect(ig.ev("d2am").worshipRoles.filter((r) => r.name === "Voz").map((r) => r.members.map((m) => m.n))).toEqual([["Marta Ruiz", "Ana Lucía Pérez"]]);
  });
  it("si un culto no se pudo guardar lo dice, y lo demás sí queda", async () => {
    const ig = iglesia({ falla: ["d3am", "2027-02-14"] });
    const r = await hacer(ig.plan([poner({ personas: ["Marta"], puesto: "bienvenida", fechas: ["2027-01-03", "2027-01-10"], momento: "am" }), { accion: "crear_evento", fechas: ["2027-02-07", "2027-02-14"], momento: "am" }]), ig.manos);
    expect(r.hechos).toBe(2);
    expect(r.fallas.sort()).toEqual(["Domingo 10 de enero · 10:00 am", "Domingo 14 de febrero · 10:00 am"]);
    expect(ig.avisos.find((a) => a.usuarioId === "marta").cuerpo).toBe('Para "Bienvenida" en "Domingo 3 de enero · 10:00 am".'); // solo de lo que sí quedó
  });
});

describe("deshacer", () => {
  const foto = (ig) => JSON.stringify(ig.todos());
  const pasos = [
    poner({ personas: ["José"], puesto: "predicación", ...D1 }), poner({ personas: ["Marta"], puesto: "voz", ...D1 }), poner({ personas: ["Pedro"], puesto: "multimedia", ...D1 }),
    { accion: "quitar_persona", personas: ["Ana"], ...D1 }, { accion: "quitar_cancion", canciones: ["Cuán grande es Él"], ...D1 }, { accion: "poner_cancion", canciones: ["Digno"], ...D1 },
    { accion: "cambiar_evento", ...D2, hora_nueva: "09:00" }, { accion: "crear_evento", fechas: ["2027-02-07"], momento: "am" },
  ];
  const elecciones = { "ocupado:0:jose:*predica": "cambiar", "puesto:voz": "nuevo:rol" };

  it("regresa todo exactamente como estaba", async () => {
    const ig = iglesia();
    const antes = foto(ig);
    const { registro, fallas } = await hacer(ig.plan(pasos, elecciones), ig.manos);
    expect(fallas).toEqual([]);
    expect(foto(ig)).not.toBe(antes);
    expect(await deshacer(registro, ig.manos)).toEqual({ fallas: [] });
    expect(foto(ig)).toBe(antes);
  });
  it("avisa al revés: a quien había puesto le dice que ya no, y al que salió que sí", async () => {
    const ig = iglesia();
    const { registro } = await hacer(ig.plan(pasos.slice(0, 1), elecciones), ig.manos);
    ig.avisos.length = 0;
    await deshacer(registro, ig.manos);
    expect(ig.avisos.map((a) => [a.usuarioId, a.titulo])).toEqual([["jose", "Te quitaron un encargo"], ["mario", "Se te ha asignado"]]);
  });
  it("respeta lo que otra persona cambió mientras tanto", async () => {
    const ig = iglesia();
    const { registro } = await hacer(ig.plan([pasos[1], pasos[6], pasos[7]], elecciones), ig.manos);
    const nuevo = ig.todos().find((e) => e.date === "2027-02-07");
    ig.cambiar("d1am", (e) => ({ worshipRoles: e.worshipRoles.map((r) => (r.name === "Voz" ? { ...r, members: [...r.members, { id: "otra", n: "Rosa Aguilar", usuarioId: "rosa", status: "pendiente" }] } : r)) }));
    ig.cambiar("d2am", () => ({ hora: "08:30" }));
    ig.cambiar(nuevo.id, (e) => ({ serviceOrder: [...e.serviceOrder, { id: "extra", type: "cancion", songId: "c1" }] }));
    const { fallas } = await deshacer(registro, ig.manos);
    expect(enRol(ig.ev("d1am"), "Voz")).toEqual(["Rosa Aguilar"]); // sale Marta, el puesto se queda porque ya tiene a alguien
    expect(ig.ev("d2am").hora).toBe("08:30");
    expect(ig.ev(nuevo.id)).toBeTruthy();
    expect(fallas).toEqual(["Domingo 7 de febrero · 10:00 am (ya le hicieron cambios: ábrelo si quieres borrarlo)"]);
  });
  it("si algo falló y se intentó otra vez, un solo Deshacer regresa los dos intentos", async () => {
    const falla = ["d3am"], ig = iglesia({ falla }), antes = foto(ig);
    const orden = poner({ personas: ["Marta"], puesto: "bienvenida", fechas: ["2027-01-03", "2027-01-10"], momento: "am" });
    const uno = await hacer(ig.plan(orden), ig.manos);
    expect(uno.fallas).toEqual(["Domingo 10 de enero · 10:00 am"]);
    falla.length = 0;
    const loQueFalto = ig.plan([orden, poner({ personas: ["Ana"], puesto: "piano", ...D2 })]);
    expect(loQueFalto.map((c) => c.evento)).toEqual(["d3am", "d2am"]); // la bienvenida del 3 ya estaba
    const dos = await hacer(loQueFalto, ig.manos);
    const juntos = juntarRegistros(uno.registro, dos.registro);
    expect(juntos.cambiados.map((c) => [c.id, c.pasos.length])).toEqual([["d2am", 2], ["d3am", 1]]);
    expect(await deshacer(juntos, ig.manos)).toEqual({ fallas: [] });
    expect(foto(ig)).toBe(antes);
  });
  it("una confirmación nueva no impide deshacer un culto recién creado", async () => {
    const ig = iglesia();
    const { registro } = await hacer(ig.plan(pasos[7]), ig.manos);
    const nuevo = ig.todos().find((e) => e.date === "2027-02-07");
    ig.cambiar(nuevo.id, (e) => ({ worshipRoles: e.worshipRoles.map((r) => ({ ...r, members: r.members.map((m) => ({ ...m, status: "confirmado" })) })) }));
    expect(await deshacer(registro, ig.manos)).toEqual({ fallas: [] });
    expect(ig.ev(nuevo.id)).toBeUndefined();
  });
});

describe("los avisos", () => {
  const ev = (id, date) => ({ id, date, title: `Culto ${id}` });
  const mov = (evento, puesto, extra = {}) => ({ quien: { usuarioId: "u1", status: "pendiente" }, evento, puesto, tipo: "bloque", entra: true, ...extra });
  it("con puestos distintos en cada culto no los enlista", () => {
    expect(avisosDe([mov(ev("b", "2027-01-10"), "Piano"), mov(ev("a", "2027-01-03"), "Bajo")], HOY)[0]).toMatchObject({ eventoId: "a", cuerpo: "En 2 servicios, del 3 ene al 10 ene. Entra a Eventos para confirmar." });
  });
  it("sin cuenta en la app (solo el nombre) no hay a quién avisar", () => {
    expect(avisosDe([mov(ev("a", "2027-01-03"), "Bajo", { quien: { usuarioId: null } })], HOY)).toEqual([]);
  });
});
