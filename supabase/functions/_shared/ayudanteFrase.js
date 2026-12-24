// Asistente "¿Qué hago por ti?" (Eldin, 2026-12-24): lo que se le pide a la IA. Solo ENTIENDE la frase y devuelve los
// pasos con las palabras tal como se dijeron. No se le mandan personas, canciones ni cultos: eso lo busca la app
// (src/lib/ayudante.js), que arma la tarjeta, hace el cambio y lo deshace. Por eso cada orden cuesta tan poco.
// Lo usan la función "ayudante" (Deno) y las pruebas (Node): solo JavaScript, sin dependencias.

export const MAX_FRASE = 1200; // alcanza para pegar la lista del domingo que mandaron por WhatsApp
export const MAX_PASOS = 25;

export const PREGUNTAS = ["quien_sirve", "que_canciones", "cuando_sirve", "sin_confirmar", "que_falta", "que_eventos", "ultima_vez"];
export const ACCIONES = ["poner_persona", "quitar_persona", "repetir_personas", "crear_evento", "cambiar_evento", "borrar_evento", "poner_cancion", "quitar_cancion", ...PREGUNTAS, "otra"];
export const MOMENTOS = ["am", "tarde", "noche"];
export const CAMPOS = ["en_lugar_de", "evento", "hora", "momento", "en_todos", "titulo", "lugar", "plantilla", "grupo", "fecha_nueva", "hora_nueva", "cancion", "tono", "desde", "hasta", "como_desde", "como_hasta"];

// El molde de la respuesta. NADA opcional: la IA rechaza un molde con muchos datos opcionales ("Schema is too complex", y eso
// no lo avisa el conteo gratis). Lo que no siempre se dice va en `detalles`, como { campo, valor }; limpiarPasos lo acomoda.
const texto = (description) => ({ type: "string", description });
const lista = (description, items = { type: "string" }) => ({ type: "array", description, items });
const objeto = (properties) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
export const ESQUEMA = objeto({
  pasos: lista("Una cosa pedida por paso, en el orden en que se dijo.", objeto({
    accion: { type: "string", enum: ACCIONES },
    personas: lista("Nombres como los dijo."),
    puesto: texto("Lo que hace en el culto."),
    fechas: lista("Días del evento.", { type: "string", format: "date" }),
    detalles: lista("Lo demás que dijo.", objeto({ campo: { type: "string", enum: CAMPOS }, valor: { type: "string" } })),
  })),
});

export const INSTRUCCIONES = `Conviertes en pasos lo que pide alguien que organiza los cultos de una iglesia. La frase viene hablada o escrita rápido, a veces es una lista copiada de un chat. Una app recibe tus pasos, busca a las personas, los eventos y las canciones, y le muestra a la persona lo que se va a hacer para que lo confirme.

Qué significa cada acción
- poner_persona: asignar a alguien en un evento. "Cambia a Ana por Luis" es poner a Luis con en_lugar_de Ana.
- quitar_persona: que alguien ya no sirva en un evento.
- repetir_personas: poner en unos días a las mismas personas que sirvieron en otros, sin decir quiénes son ("según lo de otro mes, pon a quien canta", "el mismo equipo del domingo pasado"). Un paso por cada puesto. Si habla de los músicos o de que toquen los mismos, puesto es alabanza.
- crear_evento: un evento nuevo. Con varias fechas es un solo paso con todas las fechas.
- cambiar_evento: mover de día u hora, renombrar o cambiar el lugar de un evento que ya existe.
- borrar_evento: eliminar o cancelar un evento.
- poner_cancion y quitar_cancion: en la lista de cantos de un evento. Un paso por cada tono distinto.
- Si pregunta algo: quien_sirve (quién toca, predica o está en un evento), que_canciones (cantos de un evento), cuando_sirve (cuándo le toca a una persona), sin_confirmar (quién no ha confirmado), que_falta (qué falta para un evento), que_eventos (qué hay en unos días), ultima_vez (cuándo se cantó una canción).
- otra: cualquier otra cosa, o si no se entiende. No inventes un paso parecido.

Qué va en cada paso
- personas: los nombres como los dijo, o "yo" si habla de sí misma.
- puesto: lo que hace en el culto, en una o dos palabras: voz, bajo, predicación, ofrenda, multimedia. Va como nombre, no como verbo: canta es voz, toca el bajo es bajo, predica es predicación, dirige la alabanza es dirige la alabanza, pasa las letras es multimedia.
- fechas: los días del evento.
- detalles: lo demás que dijo, cada dato con su campo:
  - en_lugar_de: quien deja ese puesto, cuando pide cambiar a una persona por otra.
  - evento: cómo le dice al evento (culto de jóvenes, ensayo, vigilia). Si solo dice el día, no va.
  - hora: hora del evento, HH:MM de 24 horas.
  - momento: am, tarde o noche, si dice la parte del día y no la hora. AM es am y PM es tarde.
  - en_todos: sí, cuando lo pide en todos los eventos de esos días (en los dos, en ambos servicios).
  - titulo: nombre del evento que se crea, o el nombre nuevo si lo cambia.
  - lugar: dónde es.
  - plantilla: la plantilla que pide usar.
  - grupo: el grupo dueño del evento, si dice que es de o para un grupo.
  - fecha_nueva y hora_nueva: el día y la hora a los que se mueve un evento que ya existe.
  - cancion: el título como lo dijo, uno por canción.
  - tono: el tono de esas canciones, como lo dijo.
  - desde y hasta: primer y último día, si habla de un tiempo completo (todo enero, esta semana) sin decir qué días de la semana. Entonces fechas va vacío. Un mes va del día 1 al último.
  - como_desde y como_hasta: solo en repetir_personas, primer y último día de donde se toman las personas.

Cómo llenarlos
- Copia los nombres de personas, canciones y eventos como los dijo, sin corregirlos ni completarlos. Quita tratos como hermano o pastora.
- Lo que no dijo queda vacío: la app lo pregunta. No supongas el puesto, el día, la hora ni el evento.
- Si dice el día una sola vez para varias cosas, ponlo en cada paso.
- Varias personas en el mismo puesto y el mismo evento van en un solo paso.
- Los días salen de la lista de fechas del mensaje. "El domingo", "este domingo" y "el próximo domingo" son el primer domingo de la lista; "el otro domingo" es el segundo. "Los domingos de enero" son todos los domingos de ese mes. Un número suelto, como "el 15", es el próximo día 15.
- Si dice una hora sin mañana, tarde ni noche: de 1 a 7 es de la tarde o la noche, de 8 a 11 es de la mañana, 12 es mediodía.

Ejemplos (D1 es el primer domingo de la lista, D2 el segundo, S1 el primer sábado)
"pon a Ana Lucía en el piano el domingo" → {"pasos":[{"accion":"poner_persona","personas":["Ana Lucía"],"puesto":"piano","fechas":["D1"],"detalles":[]}]}
"el otro domingo predica el pastor Mario y Rosa y Beto cantan" → {"pasos":[{"accion":"poner_persona","personas":["Mario"],"puesto":"predicación","fechas":["D2"],"detalles":[]},{"accion":"poner_persona","personas":["Rosa","Beto"],"puesto":"voz","fechas":["D2"],"detalles":[]}]}
"crea un culto de jóvenes el sábado a las 6 y ponme a mí en la bienvenida" → {"pasos":[{"accion":"crear_evento","personas":[],"puesto":"","fechas":["S1"],"detalles":[{"campo":"titulo","valor":"Culto de jóvenes"},{"campo":"hora","valor":"18:00"}]},{"accion":"poner_persona","personas":["yo"],"puesto":"bienvenida","fechas":["S1"],"detalles":[]}]}
"el domingo en la mañana Luis toca el bajo y Marta canta en los dos servicios" → {"pasos":[{"accion":"poner_persona","personas":["Luis"],"puesto":"bajo","fechas":["D1"],"detalles":[{"campo":"momento","valor":"am"}]},{"accion":"poner_persona","personas":["Marta"],"puesto":"voz","fechas":["D1"],"detalles":[{"campo":"en_todos","valor":"sí"}]}]}
"pasa el ensayo del sábado a las 4 y media" → {"pasos":[{"accion":"cambiar_evento","personas":[],"puesto":"","fechas":["S1"],"detalles":[{"campo":"evento","valor":"ensayo"},{"campo":"hora_nueva","valor":"16:30"}]}]}
"agrega Cuán grande es Él en Sol y Digno para el domingo" → {"pasos":[{"accion":"poner_cancion","personas":[],"puesto":"","fechas":["D1"],"detalles":[{"campo":"cancion","valor":"Cuán grande es Él"},{"campo":"tono","valor":"Sol"}]},{"accion":"poner_cancion","personas":[],"puesto":"","fechas":["D1"],"detalles":[{"campo":"cancion","valor":"Digno"}]}]}
"en marzo pon en el bajo a los mismos de febrero" → {"pasos":[{"accion":"repetir_personas","personas":[],"puesto":"bajo","fechas":[],"detalles":[{"campo":"desde","valor":"AÑO-03-01"},{"campo":"hasta","valor":"AÑO-03-31"},{"campo":"como_desde","valor":"AÑO-02-01"},{"campo":"como_hasta","valor":"AÑO-02-28"}]}]}
"quién toca este domingo" → {"pasos":[{"accion":"quien_sirve","personas":[],"puesto":"","fechas":["D1"],"detalles":[]}]}
"cuándo me toca" → {"pasos":[{"accion":"cuando_sirve","personas":["yo"],"puesto":"","fechas":[],"detalles":[]}]}
"mándale un correo a todos" → {"pasos":[{"accion":"otra","personas":[],"puesto":"","fechas":[],"detalles":[]}]}`;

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

const MOMENTO_DE = { am: "am", manana: "am", pm: "tarde", tarde: "tarde", noche: "noche" };
const sinAcentos = (v) => corto(v).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// Deja solo lo que la app sabe leer, cada dato en su campo: { accion, personas, puesto, fechas, hora, canciones… } (ver
// src/lib/ayudante.js). Un paso con una acción desconocida cuenta como "otra"; una pregunta queda como { accion: "preguntar" }.
export function limpiarPasos(crudos) {
  return (Array.isArray(crudos) ? crudos : []).slice(0, MAX_PASOS).filter((p) => p && typeof p === "object").map((p) => {
    const dichos = {};
    (Array.isArray(p.detalles) ? p.detalles : []).forEach((d) => { if (CAMPOS.includes(d?.campo)) (dichos[d.campo] ||= []).push(d.valor); });
    const uno = (campo) => dichos[campo]?.[0];
    const paso = PREGUNTAS.includes(p.accion) ? { accion: "preguntar", pregunta: p.accion } : { accion: ACCIONES.includes(p.accion) ? p.accion : "otra" };
    const poner = (campo, valor) => { if (Array.isArray(valor) ? valor.length : valor) paso[campo] = valor; };
    poner("personas", textos(p.personas));
    poner("canciones", textos(dichos.cancion));
    poner("puesto", corto(p.puesto));
    for (const campo of ["en_lugar_de", "evento", "titulo", "lugar", "plantilla", "grupo", "tono"]) poner(campo, corto(uno(campo)));
    poner("fechas", [...new Set((Array.isArray(p.fechas) ? p.fechas : []).filter(fechaValida))].sort().slice(0, 60));
    for (const campo of ["fecha_nueva", "desde", "hasta", "como_desde", "como_hasta"]) poner(campo, fechaValida(uno(campo)) ? uno(campo) : "");
    for (const [de, a] of [["desde", "hasta"], ["como_desde", "como_hasta"]]) if (paso[de] > paso[a]) [paso[de], paso[a]] = [paso[a], paso[de]];
    for (const campo of ["hora", "hora_nueva"]) poner(campo, horaValida(uno(campo)));
    if (!paso.hora) poner("momento", MOMENTO_DE[sinAcentos(uno("momento"))]);
    if (dichos.en_todos && !/^(no|false)$/.test(sinAcentos(uno("en_todos")))) paso.en_todos = true;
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
