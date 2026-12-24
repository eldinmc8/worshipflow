// El asistente "¿Qué hago por ti?": de lo que entendió la IA (pasos) a lo que se va a hacer, preguntando solo lo que falta.
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { agrupar, apodosNuevos, resolver } from "../ayudante.js";
import { armarDatos, culto, HOY, rol } from "../../__tests__/apoyo/iglesiaAyudante.js";

beforeAll(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${HOY}T09:00:00`)); });
afterAll(() => vi.useRealTimers());

const poner = (p) => ({ accion: "poner_persona", ...p });
const pregunta = (p) => ({ accion: "preguntar", ...p });
const D1 = ["2026-12-27"], D2 = ["2027-01-03"], ENERO = ["2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31"];
const plan = (pasos, elecciones = {}, extra = {}, quitados = []) => resolver([].concat(pasos), armarDatos(extra), elecciones, quitados);
// Contesta las preguntas en orden, por el texto del botón (o el valor directo).
function responder(pasos, ...respuestas) {
  const elecciones = {};
  let r = plan(pasos);
  for (const dicho of respuestas) {
    const o = [...r.pregunta.opciones, ...(r.pregunta.lista?.opciones || [])].find((x) => x.texto === dicho);
    elecciones[r.pregunta.clave] = o ? o.valor : dicho;
    r = plan(pasos, elecciones);
  }
  return r;
}
const botones = (r) => r.pregunta.opciones.map((o) => o.texto);
const renglones = (r) => r.tarjetas.flatMap((t) => t.filas.map((f) => [f.porCulto ? t.titulo : f.titulo, f.puesto, f.evento?.cuando, f.detalle].filter(Boolean).join(" | ")));

describe("poner a alguien", () => {
  it("con todo dicho, no pregunta nada", () => {
    const r = plan(poner({ personas: ["Marta"], puesto: "bienvenida", fechas: D1, momento: "am" }));
    expect(r.pregunta).toBeNull();
    expect(r.listo).toBe(true);
    expect(renglones(r)).toEqual(["Marta Ruiz | Bienvenida | Domingo 27 de diciembre · 10:00 am"]);
    expect(r.cambios).toMatchObject([{ tipo: "poner", evento: "d1am", puesto: { tipo: "bloque", nombre: "Bienvenida" }, persona: { id: "marta" }, salen: [] }]);
    expect(r.avisar).toEqual(["Marta Ruiz"]);
  });
  it("dos cultos el mismo domingo: pregunta la hora y ofrece los dos", () => {
    const p = poner({ personas: ["Marta"], puesto: "bienvenida", fechas: D1 });
    expect(botones(plan(p))).toEqual(["10:00 am", "5:00 pm", "En los dos"]);
    expect(responder(p, "En los dos").cambios.map((c) => c.evento)).toEqual(["d1am", "d1pm"]);
    expect(responder(p, "5:00 pm").cambios.map((c) => c.evento)).toEqual(["d1pm"]);
  });
  it("con muchas fechas pregunta una sola vez", () => {
    const r = responder(poner({ personas: ["Marta"], puesto: "bienvenida", fechas: ENERO }), "10:00 am");
    expect(r.cambios.map((c) => c.evento)).toEqual(["d2am", "d3am", "d4am", "d5am", "d6am"]);
    expect(r.tarjetas).toHaveLength(1);
    expect(r.tarjetas[0]).toMatchObject({ titulo: "Marta Ruiz", detalle: "Bienvenida" });
  });
  it("dos personas con el mismo nombre: siempre pregunta cuál", () => {
    const p = poner({ personas: ["Luis"], puesto: "bajo", fechas: D1, momento: "tarde" });
    expect(botones(plan(p))).toEqual(["Luis Gómez", "Luis Hernández"]);
    expect(responder(p, "Luis Hernández").cambios[0]).toMatchObject({ evento: "d1pm", puesto: { nombre: "Bajo eléctrico" }, persona: { id: "luish" } });
  });
  it("un apodo que no conoce: pregunta quién es y lo recuerda para la próxima", () => {
    const p = poner({ personas: ["Chepe"], puesto: "bienvenida", fechas: D1, momento: "am" });
    const r = plan(p);
    expect(r.pregunta.titulo).toBe('No encontré a "Chepe". ¿Quién es?');
    expect(r.pregunta.lista.opciones.map((o) => o.texto)[0]).toBe("Alberto Morales");
    const apodos = apodosNuevos([r.pregunta], { [r.pregunta.clave]: "jose" });
    expect(apodos).toEqual({ personas: { chepe: "jose" }, puestos: {} });
    const otra = plan(p, {}, { apodos });
    expect(otra.cambios[0].persona.nombre).toBe("José González");
    expect(otra.filas[0].apodo).toEqual({ dicho: "Chepe", clave: "persona:chepe" });
    expect(plan(p, { "persona:chepe": "?" }, { apodos }).pregunta.clave).toBe("persona:chepe"); // tocó "Cambiar"
  });
  it("el puesto de una sola persona ya está ocupado: pregunta si la cambia", () => {
    const p = poner({ personas: ["José"], puesto: "predicación", fechas: D1, momento: "am" });
    expect(botones(plan(p))).toEqual(["Cambiar a Mario Castillo por José González", "Dejar a los dos"]);
    const r = responder(p, "Cambiar a Mario Castillo por José González");
    expect(r.cambios[0].salen).toHaveLength(1);
    expect(renglones(r)).toEqual(["José González | Prédica | Domingo 27 de diciembre · 10:00 am | En lugar de Mario Castillo"]);
    expect(responder(p, "Dejar a los dos").cambios[0].salen).toEqual([]);
  });
  it("en un puesto de varios (bienvenida, multimedia) solo la suma, y releva a quien dijo que no puede", () => {
    const r = plan(poner({ personas: ["Marta"], puesto: "multimedia", fechas: D1, momento: "am" }));
    expect(renglones(r)).toEqual(["Marta Ruiz | Multimedia | Domingo 27 de diciembre · 10:00 am | En lugar de Juan Carlos López"]);
  });
  it('"cambia a Rosa por Marta" va al puesto y al culto donde está Rosa', () => {
    const r = plan(poner({ personas: ["Marta"], en_lugar_de: "Rosa", fechas: D1 }));
    expect(renglones(r)).toEqual(["Marta Ruiz | Dirección de cantos y alabanzas | Domingo 27 de diciembre · 10:00 am | En lugar de Rosa Aguilar"]);
  });
  it("un puesto que ese culto no tiene: ofrece el parecido o agregarlo", () => {
    const p = poner({ personas: ["Marta"], puesto: "voz", fechas: D1, momento: "am" });
    expect(botones(plan(p))).toEqual(["Es Dirección de cantos y alabanzas", 'Agregar "Voz"']);
    expect(responder(p, 'Agregar "Voz"').cambios[0].puesto).toMatchObject({ tipo: "rol", nombre: "Voz", nuevo: true });
  });
  it('"guitarra" y hay dos: usa la de siempre de esa persona, o pregunta', () => {
    expect(plan(poner({ personas: ["Pedro"], puesto: "guitarra", fechas: D1, momento: "am" })).cambios[0].puesto.nombre).toBe("Guitarra eléctrica");
    expect(botones(plan(poner({ personas: ["Marta"], puesto: "guitarra", fechas: D1, momento: "am" })))).toEqual(["Guitarra acústica", "Guitarra eléctrica"]);
  });
  it("dice a quién le llegará un aviso: al que entra y al que sale, menos quien ya dijo que no puede", () => {
    const am = { fechas: D1, momento: "am" };
    expect(responder(poner({ personas: ["Marta"], puesto: "bajo", ...am }), "Cambiar a Luis Gómez por Marta Ruiz").avisar.sort()).toEqual(["Luis Gómez", "Marta Ruiz"]);
    expect(plan(poner({ personas: ["Marta"], puesto: "multimedia", ...am })).avisar).toEqual(["Marta Ruiz"]); // Juan ya había dicho que no
    expect(plan(poner({ personas: ["yo"], puesto: "multimedia", ...am })).avisar).toEqual([]);
  });
  it("sin decir el puesto lo pregunta, con lo que suele hacer primero", () => {
    const r = plan(poner({ personas: ["Juan"], fechas: D2, momento: "am" }));
    expect(r.pregunta.titulo).toBe("¿En qué pongo a Juan Carlos López?");
    expect(r.pregunta.opciones[0]).toMatchObject({ texto: "Multimedia", detalle: "Suele estar aquí" });
  });
  it("sin decir a quién lo pregunta, con quienes suelen estar ahí primero", () => {
    const r = plan(poner({ puesto: "bajo", fechas: D2, momento: "am" }));
    expect(r.pregunta.titulo).toBe("¿A quién pongo en bajo?");
    expect(botones(r)).toContain("Luis Gómez");
    expect(responder(poner({ puesto: "bajo", fechas: D2, momento: "am" }), "Luis Gómez").cambios[0].persona.id).toBe("luisg");
  });
  it("si ya está ahí no hay nada que hacer", () => {
    const r = plan(poner({ personas: ["Ana"], puesto: "piano", fechas: D1, momento: "am" }));
    expect(r.listo).toBe(false);
    expect(r.filas[0]).toMatchObject({ igual: true, avisos: ["Ya está ahí"] });
  });
  it("dos lugares iguales (Voz y Voz): cada quien en el suyo", () => {
    const r = plan(poner({ personas: ["Ana", "Marta"], puesto: "voz", evento: "culto de jóvenes" }));
    expect(new Set(r.cambios.map((c) => c.puesto.id)).size).toBe(2);
  });
  it("ese día no hay culto: ofrece crearlo o los más cercanos", () => {
    const p = poner({ personas: ["Ana"], puesto: "piano", fechas: ["2026-12-26"] });
    expect(botones(plan(p))).toEqual(["Crear uno ese día", "Mejor el viernes 25 de diciembre · 7:00 pm", "Mejor el domingo 27 de diciembre · 10:00 am"]);
    const r = responder(p, "Crear uno ese día", "Servicio General Domingo AM");
    expect(r.cambios.map((c) => c.tipo)).toEqual(["crear", "poner"]);
    expect(r.cambios[1].evento).toBe(r.cambios[0].clave);
  });
  it("una lista completa de un solo mensaje sale en una tarjeta", () => {
    const en = { fechas: D2, momento: "am" };
    const r = plan([poner({ personas: ["Luis Gómez"], puesto: "bajo", ...en }), poner({ personas: ["Ana"], puesto: "piano", ...en }), poner({ personas: ["Rosa"], puesto: "dirige la alabanza", ...en }), { accion: "poner_cancion", canciones: ["Cuán grande es Él", "alabare"], ...en }]);
    expect(r.pregunta).toBeNull();
    expect(r.tarjetas).toHaveLength(1);
    expect(r.tarjetas[0].filas).toHaveLength(5);
  });
  it("avisa si el culto ya pasó y si la persona está en otro puesto ese día", () => {
    expect(plan(poner({ personas: ["Marta"], puesto: "bienvenida", fechas: ["2026-12-20"] })).filas[0].avisos).toEqual(["Ese culto ya pasó"]);
    expect(plan(poner({ personas: ["Rosa"], puesto: "bienvenida", fechas: D1, momento: "am" })).filas[0].avisos).toEqual(["También está en Dirección de cantos y alabanzas"]);
  });
});

describe("la X y lo que se saca", () => {
  it("saca una fecha y deja las demás", () => {
    const p = poner({ personas: ["Marta"], puesto: "bienvenida", fechas: ENERO, momento: "am" });
    const r = plan(p);
    const otra = plan(p, {}, {}, r.filas[1].quita);
    expect(otra.cambios.map((c) => c.evento)).toEqual(["d2am", "d4am", "d5am", "d6am"]);
  });
  it("sacar a la única persona dudosa quita también su pregunta", () => {
    const pasos = [poner({ personas: ["Marta"], puesto: "bienvenida", fechas: D1, momento: "am" }), poner({ personas: ["Luis"], puesto: "bajo", fechas: D1, momento: "tarde" })];
    const r = plan(pasos);
    expect(r.pregunta.titulo).toBe("¿Cuál Luis?");
    const sin = plan(pasos, {}, {}, r.filas.find((f) => f.titulo === "Luis").quita);
    expect(sin.pregunta).toBeNull();
    expect(sin.cambios).toHaveLength(1);
  });
  it("sacar un culto nuevo quita también lo que iba en él, sin preguntar más", () => {
    const pasos = [{ accion: "crear_evento", titulo: "Vigilia", fechas: ["2026-12-31"], hora: "22:00", plantilla: "domingo am" }, poner({ personas: ["Marta"], puesto: "bienvenida", fechas: ["2026-12-31"], evento: "vigilia" })];
    const r = plan(pasos);
    expect(r.cambios.map((c) => c.tipo)).toEqual(["crear", "poner"]);
    const sin = plan(pasos, {}, {}, r.filas.find((f) => f.tipo === "crear").quita);
    expect(sin.cambios).toEqual([]);
    expect(sin.pregunta).toBeNull();
  });
  it("también mientras se está armando", () => {
    const pasos = [{ accion: "crear_evento", titulo: "Vigilia", fechas: ["2026-12-31"], hora: "22:00" }, poner({ personas: ["Marta"], puesto: "bienvenida", fechas: ["2026-12-31"] })];
    const r = plan(pasos);
    expect(r.pregunta.titulo).toMatch(/plantilla/);
    const sin = plan(pasos, {}, {}, r.filas.find((f) => f.tipo === "crear").quita);
    expect(sin.pregunta).toBeNull();
    expect(sin.cambios).toEqual([]);
  });
});

describe("quitar a alguien", () => {
  it("lo busca donde está, aunque ese día haya dos cultos", () => {
    const r = plan({ accion: "quitar_persona", personas: ["Ana"], fechas: D1 });
    expect(r.cambios).toMatchObject([{ tipo: "quitar", evento: "d1am", persona: { id: "ana" }, de: [{ tipo: "rol", miembros: [expect.any(String)] }] }]);
  });
  it("si no está, lo dice sin preguntar", () => {
    const r = plan({ accion: "quitar_persona", personas: ["Marta"], fechas: D1 });
    expect(r.pregunta).toBeNull();
    expect(r.filas[0].avisos).toEqual(["No está en ninguno de esos cultos"]);
    expect(plan({ accion: "quitar_persona", personas: ["Pedro"] }).filas[0].avisos).toEqual(["No está en ningún culto que viene"]);
  });
  it('"quita al del bajo": quien esté ahí', () => {
    expect(plan({ accion: "quitar_persona", puesto: "bajo", fechas: D1, momento: "am" }).cambios[0].persona).toEqual({ id: "luisg", nombre: "Luis Gómez" });
  });
});

describe("crear, mover y borrar cultos", () => {
  it("los domingos en la mañana salen con su plantilla y su hora, sin preguntar", () => {
    const r = plan({ accion: "crear_evento", fechas: ["2027-02-07", "2027-02-14"], momento: "am" });
    expect(r.pregunta).toBeNull();
    expect(r.cambios).toMatchObject([
      { tipo: "crear", plantillaId: "t-am", titulo: "Domingo 7 de febrero · 10:00 am", fecha: "2027-02-07", hora: "10:00", lugar: "Templo" },
      { tipo: "crear", plantillaId: "t-am", titulo: "Domingo 14 de febrero · 10:00 am", fecha: "2027-02-14", hora: "10:00" },
    ]);
    expect(r.tarjetas[0].titulo).toBe("2 cultos nuevos");
  });
  it("la plantilla del viernes no trae hora: pone la de todos los viernes", () => {
    expect(plan({ accion: "crear_evento", fechas: ["2027-02-05"] }).cambios[0]).toMatchObject({ plantillaId: "t-vi", hora: "19:00" });
  });
  it("uno especial: pregunta la plantilla y deja hacerlo en blanco", () => {
    const p = { accion: "crear_evento", titulo: "culto de oración", fechas: ["2027-01-07"], hora: "19:00" };
    expect(botones(plan(p))).toContain("En blanco");
    expect(responder(p, "En blanco").cambios[0]).toMatchObject({ plantillaId: null, titulo: "Culto de oración", hora: "19:00" });
  });
  it("sin día, lo pregunta", () => {
    const r = plan({ accion: "crear_evento", titulo: "Vigilia" });
    expect(r.pregunta).toMatchObject({ titulo: '¿Qué día es "Vigilia"?', fecha: { etiqueta: "Elige el día" } });
  });
  it("no repite un culto que ya existe a esa hora", () => {
    const p = { accion: "crear_evento", fechas: D1, hora: "10:00" };
    expect(botones(plan(p))).toEqual(["Usar el que ya está", "Crear otro"]);
    expect(responder(p, "Usar el que ya está").cambios).toEqual([]);
    const varios = plan({ accion: "crear_evento", fechas: ["2027-01-31", "2027-02-07"], momento: "am" });
    expect(varios.cambios.map((c) => c.fecha)).toEqual(["2027-02-07"]);
  });
  it("crear y llenar en el mismo mensaje", () => {
    const f = ["2027-02-03", "2027-02-10"];
    const r = plan([{ accion: "crear_evento", fechas: f }, poner({ personas: ["Marta"], puesto: "bienvenida", fechas: f })]);
    expect(r.pregunta).toBeNull();
    expect(r.cambios.map((c) => c.tipo)).toEqual(["crear", "crear", "poner", "poner"]);
  });
  it("en uno en blanco agrega el puesto que se dijo, sin preguntar; si no se sabe de qué es, pregunta", () => {
    const ensayo = { accion: "crear_evento", titulo: "Ensayo", fechas: ["2026-12-26"], hora: "17:00" };
    const con = (puesto) => plan([ensayo, poner({ personas: ["Marta"], puesto, fechas: ["2026-12-26"] })]);
    expect([con("bienvenida"), con("piano")].map((r) => [r.pregunta, r.cambios[1].puesto])).toEqual([
      [null, { tipo: "bloque", id: null, nombre: "Bienvenida", nuevo: true, predica: false }],
      [null, { tipo: "rol", id: null, nombre: "Piano", nuevo: true, predica: false }],
    ]);
    expect(con("refrigerio").pregunta.opciones.map((o) => o.valor)).toEqual(["nuevo:rol", "nuevo:bloque"]);
  });
  it("mover de día u hora corrige también el título", () => {
    const [f] = plan({ accion: "cambiar_evento", fechas: ["2027-01-01"], fecha_nueva: "2027-01-02" }).filas;
    expect(f.lineas).toEqual([{ que: "Día", antes: "Viernes 1 de enero", despues: "Sábado 2 de enero" }]);
    expect(f.cambio.datos).toMatchObject({ title: "Servicio General Viernes – 2 ene · 7:00 pm", date: "2027-01-02", hora: "19:00" });
    expect(f.avisos).toContain('Su nombre sigue diciendo "viernes"');
    expect(plan({ accion: "cambiar_evento", fechas: ["2027-01-01"], hora: "20:00" }).cambios[0].datos.title).toBe("Servicio General Viernes – 1 ene · 8:00 pm");
  });
  it("borrar no lo hace: manda a abrir el culto", () => {
    const r = plan({ accion: "borrar_evento", fechas: ["2027-01-01"] });
    expect(r.cambios).toEqual([]);
    expect(r.filas[0].abrir).toBe("v1");
  });
});

describe("canciones", () => {
  it("las encuentra sin acentos y no repite las que ya están", () => {
    const r = plan({ accion: "poner_cancion", canciones: ["cuan grande es el", "renuevame"], fechas: D1, momento: "am" });
    expect(r.filas.map((f) => [f.titulo, !!f.cambio])).toEqual([["Cuán grande es Él", false], ["Renuévame", true]]);
  });
  it("si hay varias que se llaman así, pregunta", () => {
    expect(botones(plan({ accion: "poner_cancion", canciones: ["Cuán grande"], fechas: D2, momento: "am" }))).toEqual(["Cuán grande es Dios", "Cuán grande es Él"]);
  });
  it("con tono: el de la canción no se guarda aparte", () => {
    const con = (tono) => plan({ accion: "poner_cancion", canciones: ["Renuévame"], tono, fechas: D2, momento: "am" }).cambios[0].tono;
    expect([con("La"), con("Re")]).toEqual(["A", null]);
    expect(plan({ accion: "poner_cancion", canciones: ["Cuán grande es Él"], tono: "La", fechas: D1, momento: "am" }).cambios[0]).toMatchObject({ tipo: "tono", tono: "A" });
  });
  it("quitar: la busca donde está", () => {
    expect(plan({ accion: "quitar_cancion", canciones: ["Cuán grande es Él"], fechas: D1 }).cambios).toMatchObject([{ tipo: "quitarCancion", evento: "d1am" }]);
    expect(plan({ accion: "quitar_cancion", canciones: ["Digno"], fechas: D1 }).filas[0].avisos).toEqual(["No está en ninguno de esos cultos"]);
  });
});

describe("preguntas: se contestan en la app, sin gastar", () => {
  const de = (p, extra) => plan(pregunta(p), {}, extra).respuestas;
  it("quién sirve, los dos cultos del domingo", () => {
    const [am, pm] = de({ pregunta: "quien_sirve", fechas: D1 });
    expect(am.lineas.find((l) => l.texto === "Piano").gente).toEqual([{ nombre: "Ana Lucía Pérez", estado: "pendiente" }]);
    expect(am.lineas[am.lineas.length - 1].texto).toBe("Falta quien esté en: batería, guitarra acústica y guitarra eléctrica");
    expect(pm).toMatchObject({ lineas: [], vacio: "Todavía no hay nadie asignado." });
  });
  it("cuándo le toca, quién no ha confirmado y qué falta", () => {
    expect(de({ pregunta: "cuando_sirve", personas: ["Mario"] })[0].lineas.map((l) => l.eventoId)).toEqual(["v0", "d1am", "d2am"]);
    expect(de({ pregunta: "cuando_sirve", personas: ["yo"] })[0].vacio).toMatch(/No tienes nada asignado/);
    expect(de({ pregunta: "sin_confirmar" })[0].lineas.map((l) => `${l.texto} ${l.estado}`)).toEqual(["Ana Lucía Pérez pendiente", "Juan Carlos López rechazado"]);
    expect(de({ pregunta: "que_falta", fechas: D1 })[0].lineas[0].texto).toBe("No puede Juan Carlos López (Multimedia)");
  });
  it("cuándo se cantó una canción", () => {
    expect(de({ pregunta: "ultima_vez", canciones: ["Digno"] })[0].lineas).toMatchObject([{ eventoId: "p1" }]);
    expect(de({ pregunta: "ultima_vez", canciones: ["Cuán grande es Él"] })[0].lineas.map((l) => l.eventoId)).toEqual(["p2", "d1am"]);
  });
  it("si hay dos Luis también pregunta cuál", () => {
    expect(plan(pregunta({ pregunta: "cuando_sirve", personas: ["Luis"] })).pregunta.titulo).toBe("¿Cuál Luis?");
  });
});

describe("lo demás", () => {
  it("lo que no sabe hacer lo dice", () => {
    expect(plan({ accion: "otra" })).toMatchObject({ noEntendi: true, listo: false, cambios: [] });
  });
  it("si el día y la fecha no coinciden, avisa", () => {
    const r = plan(poner({ personas: ["Marta"], puesto: "bienvenida", fechas: D1, momento: "am" }), {}, { frase: "pon a Marta en la bienvenida el viernes 27 en la mañana" });
    expect(r.avisos).toEqual(["Dijiste viernes 27, pero el 27 de diciembre es domingo. Revisa la fecha."]);
  });
  it("una iglesia sin plantillas ni cultos no se rompe", () => {
    const vacia = { eventos: [], plantillas: [], grupos: [], canciones: [] };
    expect(plan(poner({ personas: ["Marta"], puesto: "piano" }), {}, vacia).pregunta).toMatchObject({ titulo: "¿En cuál culto?", opciones: [] });
    const r = plan([{ accion: "crear_evento", fechas: ["2027-02-07"], hora: "10:00" }, poner({ personas: ["Marta"], puesto: "piano", fechas: ["2027-02-07"] })], {}, vacia);
    expect(r.cambios).toMatchObject([{ tipo: "crear", plantillaId: null }, { tipo: "poner", puesto: { tipo: "rol", nombre: "Piano", nuevo: true } }]);
    expect(r.pregunta).toBeNull();
  });
  it("lo mismo en más cultos que personas sale por persona; si no, por culto", () => {
    const uno = [culto("a", "2027-01-03", "10:00", { roles: [rol("Piano")] })];
    const r = plan(poner({ personas: ["Ana"], puesto: "piano", fechas: D2 }), {}, { eventos: uno });
    expect(agrupar(r.filas).map((t) => t.tipo)).toEqual(["culto"]);
  });
});
