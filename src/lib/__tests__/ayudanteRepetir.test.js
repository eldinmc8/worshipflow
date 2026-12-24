// Asistente "¿Qué hago por ti?": órdenes que se basan en lo que ya se hizo ("según lo hecho en diciembre, agrega a quien
// toca el piano para todo enero") y las que son para un tiempo completo ("todo enero", "crea los cultos de febrero").
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { resolver } from "../ayudante.js";
import { armarDatos, armarIglesia, bloque, culto, HOY, rol } from "../../__tests__/apoyo/iglesiaAyudante.js";

beforeAll(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${HOY}T09:00:00`)); });
afterAll(() => vi.useRealTimers());

const DIC = { como_desde: "2026-12-01", como_hasta: "2026-12-31" }, ENE = { desde: "2027-01-01", hasta: "2027-01-31" }, FEB = { desde: "2027-02-01", hasta: "2027-02-28" };
const DOMINGOS = ["d2am", "d3am", "d4am", "d5am", "d6am"]; // los domingos de enero a las 10:00
const repetir = (p) => ({ accion: "repetir_personas", ...p }), poner = (p) => ({ accion: "poner_persona", ...p });
const plan = (pasos, elecciones = {}, extra = {}) => resolver([].concat(pasos), armarDatos(extra), elecciones);
// La misma iglesia con cambios: cambia(eventos) devuelve los eventos que quedan.
const con = (cambia) => { const { eventos } = armarIglesia(); return { eventos: cambia(eventos) || eventos }; };
const enRol = (eventos, id, nombre, ...quienes) => { const r = eventos.find((e) => e.id === id).worshipRoles.find((x) => x.name === nombre); r.members = rol(nombre, ...quienes).members; };
const quienDonde = (r) => r.cambios.map((c) => `${c.evento} ${c.puesto?.nombre}: ${c.persona?.id}`);
const notas = (r) => r.tarjetas.filter((t) => t.tipo === "nota").flatMap((t) => t.notas);
const botones = (r) => r.pregunta.opciones.map((o) => o.texto);
const elegir = (pasos, texto, extra) => { const { pregunta: p } = plan(pasos, {}, extra); return plan(pasos, { [p.clave]: p.opciones.find((o) => o.texto === texto).valor }, extra); };

describe("como en otro mes", () => {
  it("la frase de Eldin: el piano de diciembre, a todo enero, sin preguntar nada", () => {
    const r = plan(repetir({ puesto: "piano", ...DIC, ...ENE }));
    expect(r.pregunta).toBeNull();
    expect(quienDonde(r)).toEqual(DOMINGOS.map((d) => `${d} Piano: ana`));
    expect(r.tarjetas[0]).toMatchObject({ tipo: "poner", titulo: "Ana Lucía Pérez", detalle: "Piano" });
    expect(r.tarjetas[0].filas.map((f) => f.evento.cuando)).toContain("Domingo 31 de enero · 10:00 am");
    expect(r.avisos).toEqual(["Me basé en los cultos de diciembre. Donde ya hay alguien no cambio nada."]);
    expect(notas(r)).toEqual(["En diciembre no encontré a quién copiar en Piano para los domingos a las 5:00 pm, el viernes 1 de enero a las 7:00 pm y el sábado 9 de enero a las 6:00 pm: ahí no cambio nada."]);
    expect(r.avisar).toEqual(["Ana Lucía Pérez"]); // un aviso, aunque sean cinco cultos
  });
  it("también si no dice para cuándo (el mes que sigue) o de cuándo (los de siempre)", () => {
    const igual = DOMINGOS.map((d) => `${d} Piano: ana`);
    expect(quienDonde(plan(repetir({ puesto: "piano", ...DIC })))).toEqual(igual);
    expect(quienDonde(plan(repetir({ puesto: "piano", ...ENE })))).toEqual(igual);
  });
  it("si se turnaban, sigue el turno y se ve quién va cada día", () => {
    const dato = con((ev) => { ev.push(culto("p0", "2026-12-06", "10:00", { roles: [rol("Piano", "marta")] })); enRol(ev, "p1", "Piano", "ana"); enRol(ev, "p2", "Piano", "marta"); enRol(ev, "d1am", "Piano", "ana"); });
    const r = plan(repetir({ puesto: "piano", ...DIC, ...ENE }), {}, dato);
    expect(r.cambios.map((c) => c.persona.id)).toEqual(["marta", "ana", "marta", "ana", "marta"]);
    expect(r.tarjetas[0]).toMatchObject({ tipo: "rol", titulo: "Piano", detalle: "5 cultos" });
    expect(r.tarjetas[0].filas.map((f) => f.titulo).slice(0, 2)).toEqual(["Marta Ruiz", "Ana Lucía Pérez"]);
  });
  it("sin un turno claro, el primero del mes va como el primero", () => {
    const dato = con((ev) => { enRol(ev, "p1", "Piano", "rosa"); enRol(ev, "p2", "Piano", "marta"); enRol(ev, "d1am", "Piano", "ana"); });
    expect(plan(repetir({ puesto: "piano", ...DIC, ...ENE }), {}, dato).cambios.map((c) => c.persona.id)).toEqual(["rosa", "marta", "ana", "rosa", "marta"]);
  });
  it("a quien ya está no lo cambia, y a quien dijo que no puede no lo pone", () => {
    const r = plan(repetir({ puesto: "bajo", momento: "am", ...DIC, ...ENE }));
    expect(quienDonde(r)).toEqual(["d2am", "d4am", "d5am", "d6am"].map((d) => `${d} Bajo eléctrico: luisg`));
    expect(r.filas.find((f) => f.titulo === "José González")).toMatchObject({ igual: true, avisos: ["Ya está ahí: no cambio nada"] });
    const no = plan(repetir({ puesto: "piano", ...DIC, ...ENE }), {}, con((ev) => enRol(ev, "d3am", "Piano", "ana:rechazado")));
    expect(quienDonde(no)).not.toContain("d3am Piano: ana");
    expect(no.filas.find((f) => f.evento?.id === "d3am")).toMatchObject({ igual: true, avisos: ["Dijo que ese día no puede: queda vacío"] });
  });
  it("si otro dijo que no puede, lo releva", () => {
    const r = plan(repetir({ puesto: "piano", ...DIC, ...ENE }), {}, con((ev) => enRol(ev, "d3am", "Piano", "marta:rechazado")));
    expect(r.filas.find((f) => f.evento?.id === "d3am").detalle).toBe("En lugar de Marta Ruiz");
    expect(r.cambios.find((c) => c.evento === "d3am").salen).toHaveLength(1);
  });
  it("todo el equipo: se copia el día completo, culto por culto", () => {
    const r = plan(repetir({ puesto: "alabanza", ...DIC, ...ENE }));
    expect(r.tarjetas.slice(0, 3).map((t) => [t.titulo, t.detalle])).toEqual([["Domingo 3 de enero · 10:00 am", "Como el 13 de diciembre"], ["Domingo 10 de enero · 10:00 am", "Como el 20 de diciembre"], ["Domingo 17 de enero · 10:00 am", "Como el 27 de diciembre"]]);
    expect(quienDonde(r).slice(0, 4)).toEqual(["d2am Bajo eléctrico: luisg", "d2am Piano: ana", "d2am Guitarra eléctrica: pedro", "d2am Dirección de cantos y alabanzas: rosa"]);
    expect(quienDonde(r).join()).not.toMatch(/Prédica|Multimedia/); // solo la alabanza
    expect(quienDonde(plan(repetir({ ...DIC, ...ENE }))).join()).toMatch(/d2am Multimedia: juan/); // "los mismos": todos
  });
  it("solo una persona: donde estuvo ella", () => {
    expect(quienDonde(plan(repetir({ personas: ["Rosa"], ...DIC, ...ENE })))).toEqual(DOMINGOS.map((d) => `${d} Dirección de cantos y alabanzas: rosa`));
    expect(notas(plan(repetir({ personas: ["Marta"], ...DIC, ...ENE })))).toEqual(["No encontré a Marta Ruiz en diciembre en cultos como esos."]);
  });
  it("varios puestos en la misma frase: cada aviso sale una sola vez", () => {
    const r = plan(["piano", "bajo", "batería"].map((puesto) => repetir({ puesto, ...DIC, ...ENE })));
    expect(r.avisos).toHaveLength(1);
    expect(notas(r)).toEqual([
      expect.stringMatching(/^En diciembre no encontré a quién copiar en Piano y Bajo eléctrico para los domingos a las 5:00 pm/),
      "No encontré a nadie en Batería en diciembre en cultos como esos.",
    ]);
  });
  it("dos puestos parecidos (guitarras): no dice que falta si en uno sí había alguien", () => {
    const r = plan(repetir({ puesto: "guitarra", momento: "am", ...DIC, ...ENE }));
    expect(quienDonde(r)).toEqual(DOMINGOS.map((d) => `${d} Guitarra eléctrica: pedro`));
    expect(notas(r)).toEqual([]);
  });
  it("un puesto que no existe con ese nombre: pregunta cuál es", () => {
    const p = repetir({ puesto: "voz", ...DIC, ...ENE });
    expect(plan(p).pregunta.titulo).toBe('Esos cultos no tienen "Voz". ¿Cuál es?');
    expect(quienDonde(elegir(p, "Dirección de cantos y alabanzas"))).toEqual(DOMINGOS.map((d) => `${d} Dirección de cantos y alabanzas: rosa`));
  });
  it("con otra orden al lado, manda la que dice quién", () => {
    const r = plan([repetir({ puesto: "piano", ...DIC, ...ENE }), poner({ personas: ["Rosa"], puesto: "piano", fechas: ["2027-01-10"], momento: "am" })]);
    expect(r.cambios.filter((c) => c.evento === "d3am").map((c) => c.persona.id)).toEqual(["rosa"]);
    expect(r.cambios).toHaveLength(5);
  });
  it("si de ese mes no hay nada, o ya pasó, lo dice", () => {
    expect(notas(plan(repetir({ puesto: "piano", como_desde: "2026-10-01", como_hasta: "2026-10-31", ...ENE })))).toEqual(["No encontré cultos en octubre para ver quién sirvió."]);
    expect(notas(plan(repetir({ puesto: "piano", ...DIC, desde: "2026-12-01", hasta: "2026-12-22" })))).toEqual(["Esos cultos ya pasaron."]);
  });
});

describe("como otro día", () => {
  const D20 = { como_desde: "2026-12-20", como_hasta: "2026-12-20" };
  it("el mismo equipo del domingo pasado: llena solo lo que falta", () => {
    const r = plan(repetir({ fechas: ["2026-12-27"], ...D20 }));
    expect(quienDonde(r)).toEqual(["d1am Guitarra eléctrica: pedro"]); // Juan dijo que ese día no puede
    expect(r.avisos).toEqual(["Me basé en los cultos del domingo 20 de diciembre. Donde ya hay alguien no cambio nada."]);
  });
  it("para otro día de la semana, donde ninguno se le parece", () => {
    const r = plan(repetir({ puesto: "alabanza", fechas: ["2027-01-01"], ...D20 }));
    expect(quienDonde(r)).toEqual(["v1 Bajo eléctrico: luisg", "v1 Piano: ana", "v1 Guitarra eléctrica: pedro", "v1 Dirección de cantos y alabanzas: rosa"]);
  });
  it("si a ese culto le falta el puesto, uno de la alabanza se agrega y otro se dice", () => {
    const dato = con((ev) => { const v1 = ev.find((e) => e.id === "v1"); v1.worshipRoles = v1.worshipRoles.filter((x) => x.name !== "Piano"); v1.serviceOrder = [bloque("Bienvenida")]; });
    expect(plan(repetir({ puesto: "piano", fechas: ["2027-01-01"], ...D20 }), {}, dato).cambios[0].puesto).toMatchObject({ tipo: "rol", nombre: "Piano", nuevo: true });
    expect(plan(repetir({ puesto: "multimedia", fechas: ["2027-01-01"], ...D20 }), {}, dato).filas[0]).toMatchObject({ igual: true, avisos: ["Ese culto no tiene ese puesto"] });
  });
});

describe("todo un mes", () => {
  it("con varios tipos de culto pregunta en cuáles, una sola vez", () => {
    const p = poner({ personas: ["Ana"], puesto: "piano", ...ENE });
    expect(botones(plan(p))).toEqual(["En los 12", "Domingos · 10:00 am", "Domingos · 5:00 pm", "Viernes 1 de enero · 7:00 pm", "Sábado 9 de enero · 6:00 pm"]);
    expect(quienDonde(elegir(p, "Domingos · 10:00 am"))).toEqual(DOMINGOS.map((d) => `${d} Piano: ana`));
    expect(elegir(p, "En los 12").cambios).toHaveLength(12);
  });
  it("quitar a alguien no pregunta: va a donde está, sin tocar lo que ya pasó", () => {
    expect(plan({ accion: "quitar_persona", personas: ["Rosa"], desde: "2026-12-01", hasta: "2026-12-31" }).cambios.map((c) => c.evento)).toEqual(["d1am"]);
    expect(plan({ accion: "quitar_persona", personas: ["Rosa"], ...ENE }).filas[0].avisos).toEqual(["No está en ninguno de esos cultos"]);
  });
  it("crea los cultos de un mes con los de siempre", () => {
    const p = { accion: "crear_evento", ...FEB };
    expect(plan(p).pregunta.titulo).toBe("¿Cuáles cultos creo en febrero?");
    expect(elegir(p, "Domingos · 10:00 am").tarjetas[0].filas.map((f) => f.evento.cuando)).toEqual([7, 14, 21, 28].map((d) => `Domingo ${d} de febrero · 10:00 am`));
    expect(elegir(p, "Todos los de siempre").cambios).toHaveLength(8);
  });
  it("si ese mes no tiene cultos, ofrece crearlos y ahí pone a los de antes", () => {
    const p = repetir({ puesto: "piano", ...DIC, ...FEB });
    expect(plan(p).pregunta).toMatchObject({ titulo: "Todavía no hay cultos en febrero. ¿Cuáles creo?" });
    const r = elegir(p, "Domingos · 10:00 am");
    expect(r.cambios.map((c) => c.tipo)).toEqual([...Array(4).fill("crear"), ...Array(4).fill("poner")]);
    expect(new Set(r.cambios.filter((c) => c.tipo === "poner").map((c) => c.persona.id))).toEqual(new Set(["ana"]));
  });
});
