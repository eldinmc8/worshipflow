// El asistente "¿Qué hago por ti?": lo que se le manda a la IA, cómo se limpia su respuesta y cómo la app reconoce puestos,
// personas, canciones, tonos y fechas aunque se digan distinto.
import { describe, expect, it } from "vitest";
import { ACCIONES, CAMPOS, ESQUEMA, INSTRUCCIONES, hoyConfiable, leerRespuesta, limpiarPasos, mensajeParaLaIA } from "../../../supabase/functions/_shared/ayudanteFrase.js";
import { clavePuesto, esDeUno, esMusical, puestosQueCalzan } from "../ayudantePuestos.js";
import { cancionesQueCalzan, leerTono, personasQueCalzan, tonoPara } from "../ayudanteGente.js";
import { avisosDeFecha, fechasEnPalabras, nombrePropio, tituloAlMover } from "../ayudanteEventos.js";
import { insertarCancion } from "../ordenCulto.js";
import { canciones, personas } from "../../__tests__/apoyo/iglesiaAyudante.js";

describe("lo que se le manda a la IA", () => {
  const m = mensajeParaLaIA({ frase: "pon a Ana en el piano el domingo", hoy: "2026-12-24" });
  it("lleva la frase y las fechas; nada de personas, canciones ni cultos de la iglesia", () => {
    expect(m).toContain("Hoy es jueves 2026-12-24. Mañana es viernes 2026-12-25.");
    expect(m).toContain("domingos: 2026-12-27, 2027-01-03, 2027-01-10");
    expect(m).toContain("2027-04-25"); // unos cuatro meses
    expect(m.endsWith("Lo que pide: pon a Ana en el piano el domingo")).toBe(true);
    expect(m.length).toBeLessThan(2200);
  });
  it("el molde no usa nada que la API rechace", () => {
    const t = JSON.stringify(ESQUEMA);
    for (const malo of ["maxItems", "minItems", "maximum", "minimum", "maxLength", "oneOf", "nullable"]) expect(t).not.toContain(malo);
    // Con datos opcionales la API contesta "Schema is too complex" (pasó el 2026-12-24): todo va en `required`.
    const revisar = (m) => {
      if (m.type === "array") return revisar(m.items);
      if (m.type !== "object") return undefined;
      expect(m.additionalProperties).toBe(false);
      expect(m.required).toEqual(Object.keys(m.properties));
      return Object.values(m.properties).forEach(revisar);
    };
    revisar(ESQUEMA);
  });
  it("cada acción y cada campo del molde se explica en las instrucciones, y los ejemplos lo cumplen", () => {
    for (const x of [...ACCIONES, ...CAMPOS]) expect(INSTRUCCIONES).toContain(x);
    const ejemplos = INSTRUCCIONES.split("\n").filter((l) => l.includes(" → {")).map((l) => JSON.parse(l.slice(l.indexOf(" → ") + 3)));
    expect(ejemplos.length).toBeGreaterThan(7);
    const claves = ESQUEMA.properties.pasos.items.required;
    ejemplos.flatMap((e) => e.pasos).forEach((p) => {
      expect(Object.keys(p)).toEqual(claves);
      expect(ACCIONES).toContain(p.accion);
      p.detalles.forEach((d) => { expect(Object.keys(d)).toEqual(["campo", "valor"]); expect(CAMPOS).toContain(d.campo); });
    });
  });
  it("el día del teléfono solo vale si está cerca del reloj del servidor", () => {
    const ahora = new Date("2026-12-24T03:00:00Z");
    expect(hoyConfiable("2026-12-23", ahora)).toBe("2026-12-23");
    expect(hoyConfiable("2025-01-01", ahora)).toBe("2026-12-24");
    expect(hoyConfiable("hola", ahora)).toBe("2026-12-24");
  });
});

describe("la respuesta de la IA", () => {
  const de = (texto, stop_reason = "end_turn") => leerRespuesta({ stop_reason, content: [{ type: "text", text: texto }] });
  it("deja solo lo que la app sabe leer", () => {
    const d = (campo, valor) => ({ campo, valor });
    expect(limpiarPasos([{ accion: "poner_persona", personas: [" Ana  Lucía ", "", 5], puesto: "piano", fechas: ["2027-01-10", "2027-01-03", "2027-02-30", "2027-01-10"], detalles: [d("hora", "9:05"), d("momento", "am"), d("inventado", "x"), null] }]))
      .toEqual([{ accion: "poner_persona", personas: ["Ana Lucía"], puesto: "piano", fechas: ["2027-01-03", "2027-01-10"], hora: "09:05" }]);
    expect(limpiarPasos([{ accion: "poner_cancion", personas: [], puesto: "", fechas: [], detalles: [d("cancion", "Digno"), d("cancion", "Alabaré"), d("tono", "Sol"), d("momento", "Mañana"), d("en_todos", "sí")] }]))
      .toEqual([{ accion: "poner_cancion", canciones: ["Digno", "Alabaré"], tono: "Sol", momento: "am", en_todos: true }]);
    expect(limpiarPasos([{ accion: "poner_persona", detalles: [d("en_todos", "no"), d("momento", "PM"), d("hora", "25:00"), d("desde", "enero")] }])).toEqual([{ accion: "poner_persona", momento: "tarde" }]);
    expect(limpiarPasos([{ accion: "que_eventos", detalles: [d("desde", "2027-01-01"), d("hasta", "2027-01-31")] }])).toEqual([{ accion: "preguntar", pregunta: "que_eventos", desde: "2027-01-01", hasta: "2027-01-31" }]);
    expect(limpiarPasos([{ accion: "repetir_personas", personas: [], puesto: "piano", fechas: [], detalles: [d("desde", "2027-01-31"), d("hasta", "2027-01-01"), d("como_desde", "2026-12-01"), d("como_hasta", "2026-12-31")] }])) // al revés: se acomoda
      .toEqual([{ accion: "repetir_personas", puesto: "piano", desde: "2027-01-01", hasta: "2027-01-31", como_desde: "2026-12-01", como_hasta: "2026-12-31" }]);
    expect(limpiarPasos([{ accion: "borrar_todo" }, { accion: "preguntar", pregunta: "clima" }])).toEqual([{ accion: "otra" }, { accion: "otra" }]);
    expect(ACCIONES).toContain("otra");
  });
  it("si no se puede leer, lo dice", () => {
    expect(de('{"pasos":[{"accion":"poner_persona"')).toEqual({ problema: "ilegible" });
    expect(de("{}", "refusal")).toEqual({ problema: "rechazo" });
    expect(de("{}", "max_tokens")).toEqual({ problema: "larga" });
    expect(de('{"pasos":[]}')).toEqual({ pasos: [{ accion: "otra" }] });
  });
});

describe("puestos", () => {
  const p = (...n) => n.map((nombre) => ({ nombre }));
  const iglesia = p("Batería", "Bajo eléctrico", "Piano", "Guitarra acústica", "Guitarra eléctrica", "Dirección de cantos y alabanzas", "Bienvenida", "Orden y limpieza", "Multimedia", "Lectura y oración inicial", "Escuelita dominical Infantil", "Escuelita Dominical Adolescentes", "Prédica", "Ofrenda y oración final", "Ventas ");
  const cual = (dicho) => puestosQueCalzan(dicho, iglesia).map((x) => x.nombre);
  it.each([
    ["bajo", ["Bajo eléctrico"]], ["teclado", ["Piano"]], ["bateira", ["Batería"]], ["guitarra", ["Guitarra acústica", "Guitarra eléctrica"]],
    ["dirige la alabanza", ["Dirección de cantos y alabanzas"]], ["mensaje", ["Prédica"]], ["predicación", ["Prédica"]], ["ofrenda", ["Ofrenda y oración final"]],
    ["limpieza", ["Orden y limpieza"]], ["letras", ["Multimedia"]], ["niños", ["Escuelita dominical Infantil"]], ["ventas", ["Ventas "]], ["voz", []], ["sonido", []],
  ])("%s", (dicho, esperado) => expect(cual(dicho)).toEqual(esperado));
  it("el mismo puesto escrito distinto cuenta como uno", () => {
    expect(clavePuesto("Dirección de cantos y alabanza")).toBe(clavePuesto("Dirección de cantos y alabanzas"));
    expect(clavePuesto("Voz 2")).toBe(clavePuesto("Voz"));
    expect(clavePuesto("Lectura de la palabra")).not.toBe(clavePuesto("Prédica"));
  });
  it("sabe cuáles son de música y cuáles de una sola persona", () => {
    expect([esMusical("saxofón"), esMusical("ofrenda"), esMusical("ujieres")]).toEqual([true, false, false]);
    expect([esDeUno("Prédica"), esDeUno("Bajo eléctrico"), esDeUno("Voz"), esDeUno("Bienvenida")]).toEqual([true, true, false, false]);
  });
});

describe("personas y canciones", () => {
  const seguras = (d) => personasQueCalzan(d, personas).seguras.map((x) => x.nombre);
  it("personas: por una parte del nombre, con trato o por como suena", () => {
    expect(seguras("Ana")).toEqual(["Ana Lucía Pérez"]);
    expect(seguras("el hermano Mario")).toEqual(["Mario Castillo"]);
    expect(seguras("Jose Gonzales")).toEqual(["José González"]);
    expect(seguras("Luis")).toEqual(["Luis Gómez", "Luis Hernández"]);
    expect(seguras("Chepe")).toEqual([]);
    expect(personasQueCalzan("Martita", personas).parecidas[0].nombre).toBe("Marta Ruiz");
  });
  it("canciones: sin acentos, a medias o mal escritas", () => {
    const t = (d) => cancionesQueCalzan(d, canciones).seguras.map((x) => x.title);
    expect([t("cuan grande es el"), t("alavare"), t("renuevame marcos witt")]).toEqual([["Cuán grande es Él"], ["Alabaré"], ["Renuévame"]]);
    expect(t("cuán grande").sort()).toEqual(["Cuán grande es Dios", "Cuán grande es Él"]);
  });
  it("tonos en español o con letras", () => {
    expect([leerTono("Sol"), leerTono("La menor"), leerTono("F#m"), leerTono("como en el disco")]).toEqual([{ raiz: "G", menor: null }, { raiz: "A", menor: true }, { raiz: "F#", menor: true }, null]);
    expect([tonoPara({ key: "Am" }, leerTono("Re")), tonoPara({ key: "C" }, leerTono("La menor"))]).toEqual(["Dm", "C"]);
  });
});

describe("fechas y nombres de los cultos", () => {
  const paso = (...fechas) => [{ accion: "poner_persona", fechas }];
  it("avisa si una fecha no cae en el día que dijo", () => {
    expect(avisosDeFecha("los domingos de abril", paso("2027-04-04", "2027-04-12"))).toEqual(["Revisa las fechas: el lunes 12 de abril no cae en domingo."]);
    expect(avisosDeFecha("el viernes 27", paso("2026-12-27"))[0]).toMatch(/^Dijiste viernes 27/);
  });
  it("y no molesta cuando están bien", () => {
    expect(avisosDeFecha("el domingo en la mañana y el 15 de enero", paso("2026-12-27", "2027-01-15"))).toEqual([]);
    expect(avisosDeFecha("mañana y el domingo", paso("2026-12-25", "2026-12-27"))).toEqual([]);
    expect(avisosDeFecha("el domingo 27 a las 10", paso("2026-12-27"))).toEqual([]);
    expect(avisosDeFecha("el 28", paso("2026-12-28"))).toEqual([]);
  });
  it("el nombre propio sin la fecha, y la fecha nueva en el título al moverlo", () => {
    expect(nombrePropio({ title: "Servicio General Viernes – 26 mar · 7:00 pm", date: "2027-03-26" })).toBe("Servicio General Viernes");
    expect(nombrePropio({ title: "Domingo 27 de diciembre · 10:00 am", date: "2026-12-27" })).toBe("");
    expect(tituloAlMover({ title: "Domingo 27 de diciembre · 10:00 am", date: "2026-12-27", hora: "10:00" }, "2026-12-28", "19:00")).toBe("Lunes 28 de diciembre · 7:00 pm");
    expect(tituloAlMover({ title: "Vigilia", date: "2026-12-27", hora: "10:00" }, "2026-12-28", "19:00")).toBe("Vigilia");
    expect(fechasEnPalabras(["2026-12-27", "2027-01-03", "2027-01-10"], "2026-12-24")).toBe("27 de diciembre y 3 y 10 de enero");
  });
});

describe("el canto en su bloque (el mismo que usa Agregar canciones)", () => {
  const orden = [{ id: "a", type: "seccion", title: "Bloque de Alabanza" }, { id: "c1", type: "cancion" }, { id: "p", type: "seccion", title: "Prédica" }];
  const nueva = { id: "n", type: "cancion" };
  const crearBloque = (b) => ({ id: "nb", type: "seccion", title: `Bloque de ${b}` });
  const ids = (o) => o.map((x) => x.id).join(" ");
  it("al final del bloque de su clasificación; si no hay, en el otro que se diga o en uno nuevo", () => {
    expect(ids(insertarCancion(orden, nueva, "alabanza", { crearBloque }))).toBe("a c1 n p");
    expect(ids(insertarCancion(orden, nueva, "Adoración", { crearBloque }))).toBe("a c1 p nb n");
    expect(ids(insertarCancion(orden, nueva, "Adoración", { crearBloque, otroBloque: "a" }))).toBe("a c1 n p");
    expect(ids(insertarCancion(orden, nueva, undefined, { crearBloque }))).toBe("a c1 p n");
  });
});
