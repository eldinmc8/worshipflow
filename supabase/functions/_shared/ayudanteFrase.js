// Asistente "¿Qué hago por ti?" (Eldin, 2026-12-24): lo que se le pide a la IA. Solo ENTIENDE la frase y devuelve los
// pasos con las palabras tal como se dijeron. No se le mandan personas, canciones ni cultos: eso lo busca la app
// (src/lib/ayudante.js), que arma la tarjeta, hace el cambio y lo deshace. Por eso cada orden cuesta tan poco.
// Lo usan la función "ayudante" (Deno) y las pruebas (Node): solo JavaScript, sin dependencias.

export const MAX_FRASE = 1200; // alcanza para pegar la lista del domingo que mandaron por WhatsApp
export const MAX_PASOS = 25;

export const ACCIONES = ["poner_persona", "quitar_persona", "crear_evento", "cambiar_evento", "borrar_evento", "poner_cancion", "quitar_cancion", "preguntar", "otra"];
export const MOMENTOS = ["am", "tarde", "noche"];
export const PREGUNTAS = ["quien_sirve", "que_canciones", "cuando_sirve", "sin_confirmar", "que_falta", "que_eventos", "ultima_vez"];

const texto = (description) => ({ type: "string", description });
const lista = (description, items = { type: "string" }) => ({ type: "array", description, items });

// Todo es opcional menos la acción: lo que no se dijo, se deja fuera (y así la respuesta también es corta).
export const ESQUEMA = {
  type: "object",
  additionalProperties: false,
  required: ["pasos"],
  properties: {
    pasos: {
      type: "array",
      description: "Una cosa pedida por paso, en el orden en que se dijo.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["accion"],
        properties: {
          accion: { type: "string", enum: ACCIONES },
          personas: lista("Nombres como los dijo, o \"yo\" si habla de sí misma."),
          puesto: texto("Lo que hace en el culto, en una o dos palabras: voz, bajo, predicación, ofrenda, multimedia."),
          en_lugar_de: texto("Nombre de quien deja ese puesto, cuando pide cambiar a una persona por otra."),
          evento: texto("Cómo le dice al evento: culto de jóvenes, ensayo, vigilia. Se omite si solo dice el día."),
          fechas: lista("Días del evento.", { type: "string", format: "date" }),
          hora: texto("Hora del evento, HH:MM de 24 horas."),
          momento: { type: "string", enum: MOMENTOS, description: "Parte del día cuando no dice la hora: en la mañana o AM es am; en la tarde o PM es tarde; en la noche es noche." },
          en_todos: { type: "boolean", description: "true si lo pide en todos los eventos de esos días: en los dos, en ambos servicios." },
          titulo: texto("Nombre del evento que se crea, o el nombre nuevo si lo cambia."),
          lugar: texto("Dónde es."),
          plantilla: texto("Plantilla que pide usar."),
          grupo: texto("Grupo dueño del evento, si dice que es de o para un grupo."),
          fecha_nueva: { type: "string", format: "date", description: "Día al que se mueve un evento que ya existe." },
          hora_nueva: texto("Hora a la que se cambia un evento que ya existe, HH:MM de 24 horas."),
          canciones: lista("Títulos como los dijo."),
          tono: texto("Tono de esas canciones, como lo dijo."),
          pregunta: { type: "string", enum: PREGUNTAS },
          desde: { type: "string", format: "date", description: "Primer día, si pregunta por varios días." },
          hasta: { type: "string", format: "date", description: "Último día, si pregunta por varios días." },
        },
      },
    },
  },
};

export const INSTRUCCIONES = `Conviertes en pasos lo que pide alguien que organiza los cultos de una iglesia. La frase viene hablada o escrita rápido, a veces es una lista copiada de un chat. Una app recibe tus pasos, busca a las personas, los eventos y las canciones, y le muestra a la persona lo que se va a hacer para que lo confirme.

Qué significa cada acción
- poner_persona: asignar a alguien en un evento. "Cambia a Ana por Luis" es poner a Luis con en_lugar_de Ana.
- quitar_persona: que alguien ya no sirva en un evento.
- crear_evento: un evento nuevo. Con varias fechas es un solo paso con todas las fechas.
- cambiar_evento: mover de día u hora, renombrar o cambiar el lugar de un evento que ya existe.
- borrar_evento: eliminar o cancelar un evento.
- poner_cancion y quitar_cancion: en la lista de cantos de un evento. Un paso por cada tono distinto.
- preguntar: quiere saber algo. quien_sirve (quién toca, predica o está en un evento), que_canciones (cantos de un evento), cuando_sirve (cuándo le toca a una persona), sin_confirmar (quién no ha confirmado), que_falta (qué falta para un evento), que_eventos (qué hay en unos días), ultima_vez (cuándo se cantó una canción).
- otra: cualquier otra cosa, o si no se entiende. No inventes un paso parecido.

Cómo llenarlos
- Copia los nombres de personas, canciones y eventos como los dijo, sin corregirlos ni completarlos. Quita tratos como hermano o pastora.
- Lo que no dijo se deja fuera: la app lo pregunta. No supongas el puesto, el día, la hora ni el evento.
- Si dice el día una sola vez para varias cosas, ponlo en cada paso.
- El puesto va como nombre, no como verbo: canta es voz, toca el bajo es bajo, predica es predicación, dirige la alabanza es dirige la alabanza, pasa las letras es multimedia.
- Varias personas en el mismo puesto y el mismo evento van en un solo paso.
- Los días salen de la lista de fechas del mensaje. "El domingo", "este domingo" y "el próximo domingo" son el primer domingo de la lista; "el otro domingo" es el segundo. "Los domingos de enero" son todos los domingos de ese mes. Un número suelto, como "el 15", es el próximo día 15.
- Si dice una hora sin mañana, tarde ni noche: de 1 a 7 es de la tarde o la noche, de 8 a 11 es de la mañana, 12 es mediodía.

Ejemplos (D1 es el primer domingo de la lista, D2 el segundo, S1 el primer sábado)
"pon a Ana Lucía en el piano el domingo" → {"pasos":[{"accion":"poner_persona","personas":["Ana Lucía"],"puesto":"piano","fechas":["D1"]}]}
"el otro domingo predica el pastor Mario y Rosa y Beto cantan" → {"pasos":[{"accion":"poner_persona","personas":["Mario"],"puesto":"predicación","fechas":["D2"]},{"accion":"poner_persona","personas":["Rosa","Beto"],"puesto":"voz","fechas":["D2"]}]}
"crea un culto de jóvenes el sábado a las 6 y ponme a mí en la bienvenida" → {"pasos":[{"accion":"crear_evento","titulo":"Culto de jóvenes","fechas":["S1"],"hora":"18:00"},{"accion":"poner_persona","personas":["yo"],"puesto":"bienvenida","fechas":["S1"]}]}
"el domingo en la mañana Luis toca el bajo y Marta canta en los dos servicios" → {"pasos":[{"accion":"poner_persona","personas":["Luis"],"puesto":"bajo","fechas":["D1"],"momento":"am"},{"accion":"poner_persona","personas":["Marta"],"puesto":"voz","fechas":["D1"],"en_todos":true}]}
"pasa el ensayo del sábado a las 4 y media" → {"pasos":[{"accion":"cambiar_evento","evento":"ensayo","fechas":["S1"],"hora_nueva":"16:30"}]}
"agrega Cuán grande es Él en Sol y Digno para el domingo" → {"pasos":[{"accion":"poner_cancion","canciones":["Cuán grande es Él"],"tono":"Sol","fechas":["D1"]},{"accion":"poner_cancion","canciones":["Digno"],"fechas":["D1"]}]}
"quién toca este domingo" → {"pasos":[{"accion":"preguntar","pregunta":"quien_sirve","fechas":["D1"]}]}
"cuándo me toca" → {"pasos":[{"accion":"preguntar","pregunta":"cuando_sirve","personas":["yo"]}]}
"mándale un correo a todos" → {"pasos":[{"accion":"otra"}]}`;

// ---------------- Fechas (siempre "YYYY-MM-DD", sin horas: no depende de la zona del servidor) ----------------
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const PLURAL = ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"];
const RE_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

export function fechaValida(iso) {
  const m = RE_FECHA.exec(String(iso || ""));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}
const sumarDias = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const diaSemana = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay();

// El "hoy" que manda la app es el del teléfono de la persona (el mismo que usa para "Próximos"). Solo vale si está a
// un día o menos del reloj del servidor: con cualquier zona del mundo alcanza.
export function hoyConfiable(iso, ahora = new Date()) {
  const servidor = ahora.toISOString().slice(0, 10);
  if (!fechaValida(iso)) return servidor;
  return Math.abs(Date.parse(iso) - Date.parse(servidor)) <= 86400000 ? iso : servidor;
}

// Las fechas de cada día de la semana por unos cuatro meses, para que la IA las copie y no tenga que hacer cuentas
// ("todos los domingos de marzo"). Si una sale mal, la app también la revisa (avisosDeFecha en ayudanteEventos.js).
const SEMANAS = 18;
export function mensajeParaLaIA({ frase, hoy }) {
  const renglones = Array.from({ length: 7 }, (_, i) => {
    const primero = sumarDias(hoy, i + 1);
    return `${PLURAL[diaSemana(primero)]}: ${Array.from({ length: SEMANAS }, (_v, k) => sumarDias(primero, k * 7)).join(", ")}`;
  });
  const pasadas = Array.from({ length: 7 }, (_, i) => sumarDias(hoy, -1 - i)).map((f) => `${DIAS[diaSemana(f)]} ${f}`);
  const manana = sumarDias(hoy, 1);
  return [
    `Hoy es ${DIAS[diaSemana(hoy)]} ${hoy}. Mañana es ${DIAS[diaSemana(manana)]} ${manana}.`,
    "Próximas fechas:",
    ...renglones,
    `Los días que acaban de pasar: ${pasadas.join(", ")}`,
    "",
    `Lo que pide: ${frase}`,
  ].join("\n");
}

// ---------------- La respuesta ----------------
const corto = (v, max = 120) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const textos = (v, max = 30) => (Array.isArray(v) ? v : []).map((x) => corto(x)).filter(Boolean).slice(0, max);
export function horaValida(v) {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(v || "").trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return "";
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

// Deja solo lo que la app sabe leer. Un paso con una acción desconocida cuenta como "otra".
export function limpiarPasos(crudos) {
  return (Array.isArray(crudos) ? crudos : []).slice(0, MAX_PASOS).filter((p) => p && typeof p === "object").map((p) => {
    const paso = { accion: ACCIONES.includes(p.accion) ? p.accion : "otra" };
    const poner = (campo, valor) => { if (Array.isArray(valor) ? valor.length : valor) paso[campo] = valor; };
    poner("personas", textos(p.personas));
    poner("canciones", textos(p.canciones));
    for (const campo of ["puesto", "en_lugar_de", "evento", "titulo", "lugar", "plantilla", "grupo", "tono"]) poner(campo, corto(p[campo]));
    poner("fechas", [...new Set((Array.isArray(p.fechas) ? p.fechas : []).filter(fechaValida))].sort().slice(0, 60));
    for (const campo of ["fecha_nueva", "desde", "hasta"]) poner(campo, fechaValida(p[campo]) ? p[campo] : "");
    for (const campo of ["hora", "hora_nueva"]) poner(campo, horaValida(p[campo]));
    if (!paso.hora && MOMENTOS.includes(p.momento)) paso.momento = p.momento;
    if (p.en_todos === true) paso.en_todos = true;
    if (paso.accion === "preguntar") {
      if (!PREGUNTAS.includes(p.pregunta)) return { accion: "otra" };
      paso.pregunta = p.pregunta;
    }
    return paso;
  });
}

// message: la respuesta del SDK. Devuelve { pasos } o { problema: "rechazo" | "larga" | "ilegible" }.
export function leerRespuesta(message) {
  if (message?.stop_reason === "refusal") return { problema: "rechazo" };
  if (message?.stop_reason === "max_tokens") return { problema: "larga" };
  const escrito = (message?.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
  try {
    const pasos = limpiarPasos(JSON.parse(escrito).pasos);
    return pasos.length ? { pasos } : { pasos: [{ accion: "otra" }] };
  } catch {
    return { problema: "ilegible" };
  }
}
