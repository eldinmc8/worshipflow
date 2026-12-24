// Asistente "¿Qué hago por ti?": reconoce el puesto aunque se diga distinto de como está escrito en el culto. "teclado" es
// el Piano, "el mensaje" es la Prédica, "dirige la alabanza" es "Dirección de cantos y alabanzas". Las palabras salen de
// cómo nombran de verdad las iglesias sus roles y bloques.
import { distancia, normalizar, puntuar } from "./busqueda.js";

// Comienzos de palabra que quieren decir lo mismo.
const FAMILIAS = {
  dirige: ["dirig", "direccion", "director", "lider"],
  preside: ["presid", "coordin", "ceremonia", "conduc", "anfitri"],
  voz: ["voz", "voces", "vocal", "cant", "coro", "solista", "soprano", "contralto", "tenor"],
  piano: ["pian", "teclad", "organista"],
  bateria: ["bateri", "drum"],
  percusion: ["percusi", "conga", "cajon", "pander", "timbal", "bongo"],
  bajo: ["bajo", "bajista"],
  guitarra: ["guitar"],
  alabanza: ["alabanza", "adoracion", "music", "banda"],
  predica: ["predic", "mensaje", "sermon", "ensenanza", "expone", "exposi", "palabra"],
  lectura: ["lectura", "leer", "lee", "lector"],
  oracion: ["oracion", "orar", "ora", "interce", "clamor"],
  ofrenda: ["ofrend", "diezmo"],
  anuncios: ["anunci", "aviso"],
  bienvenida: ["bienvenid", "recibimiento", "recepcion"],
  despedida: ["despedid"],
  inicial: ["inici", "apertura", "introduc", "abre"],
  final: ["final", "cierr"],
  cena: ["cena", "comunion"],
  multimedia: ["multimedi", "proyec", "letra", "diapositiv", "pantalla", "medios", "computador"],
  sonido: ["sonid", "audio", "consola", "mixer"],
  transmision: ["transmi", "camar", "stream", "grabacion"],
  limpieza: ["limpi", "aseo"],
  orden: ["orden", "ujier", "diacon", "protocolo", "seguridad"],
  escuelita: ["escuelita", "escuela", "clase"],
  ninos: ["nino", "nina", "infantil", "parvul"],
  adolescentes: ["adolescent"],
  ventas: ["venta", "cafeteria"],
};
const INSTRUMENTOS = /^(sax|trompet|trombon|flaut|clarinet|violin|viola|chelo|acorde|ukulel|marimba|arpa|tuba|armonic)/;
const SOBRAN = new Set(["de", "la", "el", "los", "las", "y", "e", "del", "en", "con", "para", "a", "al", "un", "una", "por", "bloque", "tiempo", "momento", "parte", "encargado", "encargada", "equipo", "culto", "servicio"]);
// Puestos que casi siempre son de una sola persona: si ya hay alguien, se pregunta si se cambia.
const DE_UNO = ["predica", "dirige", "bateria", "bajo", "piano", "guitarra"];

const singular = (p) => (p.length > 4 && p.endsWith("es") && !/[aeiou]es$/.test(p) ? p.slice(0, -2) : p.length > 3 && p.endsWith("s") ? p.slice(0, -1) : p);

// "Guitarra eléctrica" → { *guitarra, electrica }. Lo que tiene familia se compara por familia; lo demás, por la palabra.
export function marcas(texto) {
  const out = new Set();
  // Sin números: "Voz 1" y "Voz 2" son el mismo puesto con dos lugares.
  normalizar(texto).split(" ").filter((p) => p && !SOBRAN.has(p) && !/^\d+$/.test(p)).forEach((p) => {
    const familia = Object.keys(FAMILIAS).find((f) => FAMILIAS[f].some((c) => p.startsWith(c)));
    out.add(familia ? `*${familia}` : singular(p));
  });
  if (out.has("*dirige")) out.delete("*voz"); // "Dirección de cantos" es quien dirige, no una voz más
  if (out.has("*lectura")) out.delete("*predica"); // "Lectura de la palabra" no es la prédica
  return out;
}

// Dos nombres del mismo puesto ("Dirección de cantos y alabanza" / "…alabanzas") tienen la misma clave.
export const clavePuesto = (nombre) => [...marcas(nombre)].sort().join("+") || normalizar(nombre);

// Los puestos sin repetir, cada uno con su clave: Map clave → puesto.
export const porClave = (puestos) => {
  const m = new Map();
  puestos.forEach((p) => { const clave = clavePuesto(p.nombre); if (!m.has(clave)) m.set(clave, { ...p, clave }); });
  return m;
};

export const esDeUno = (nombre) => DE_UNO.some((f) => marcas(nombre).has(`*${f}`));

// ¿Es del equipo de alabanza? "musica" → sí; "ofrenda" → no; null si no se sabe (ej. "ujieres" o "dirige").
export function esMusical(dicho) {
  const m = marcas(dicho);
  if (["voz", "piano", "bateria", "percusion", "bajo", "guitarra", "alabanza"].some((f) => m.has(`*${f}`)) || [...m].some((p) => INSTRUMENTOS.test(p))) return true;
  return [...m].some((p) => p.startsWith("*") && p !== "*dirige") ? false : null;
}

// "en la alabanza", "con los músicos": es del equipo de alabanza, pero no dice en qué.
export const soloDiceAlabanza = (dicho) => { const m = marcas(dicho); return m.size === 1 && m.has("*alabanza"); };

const enComun = (a, b) => [...a].filter((x) => b.has(x)).length;

// puestos: [{ nombre, … }]. Devuelve los que calzan con lo dicho: uno = es ese; varios = hay que preguntar; ninguno = no está.
export function puestosQueCalzan(dicho, puestos) {
  const texto = normalizar(dicho);
  const exactos = puestos.filter((p) => normalizar(p.nombre) === texto);
  if (exactos.length) return exactos;
  const d = marcas(dicho);
  if (!d.size) return [];
  const conMarcas = puestos.map((p) => ({ p, m: marcas(p.nombre) }));
  const mejores = (lista, puntos) => {
    const tope = Math.max(...lista.map(puntos));
    return lista.filter((x) => puntos(x) === tope).map((x) => x.p);
  };
  // Tienen todo lo dicho. Si uno dice justo eso, es ese ("oración" → "Oración" antes que "Ofrenda y oración final").
  const completos = conMarcas.filter(({ m }) => enComun(d, m) === d.size);
  const justos = completos.filter(({ m }) => m.size === d.size);
  if (completos.length) return (justos.length ? justos : completos).map((x) => x.p);
  // Comparten la familia ("batería electrónica" → "Batería").
  const aMedias = conMarcas.filter(({ m }) => [...d].some((x) => x.startsWith("*") && m.has(x)));
  if (aMedias.length) return mejores(aMedias, ({ m }) => enComun(d, m));
  // "los niños" cuando el puesto se llama "Escuela dominical".
  const escuelita = d.has("*ninos") ? conMarcas.filter(({ m }) => m.has("*escuelita")) : [];
  if (escuelita.length) return escuelita.map((x) => x.p);
  // Mal escrito ("bateira").
  const parecidos = puestos.filter((p) => puntuar(dicho, p.nombre) !== null || (texto.length > 4 && normalizar(p.nombre).split(" ").some((w) => distancia(texto, w, 2) <= 2)));
  return parecidos.length <= 3 ? parecidos : [];
}

// Para ofrecer primero lo más cercano cuando el puesto no existe ("canta" → "Dirección de cantos y alabanzas").
export function puestosCercanos(dicho, puestos) {
  const musical = esMusical(dicho);
  const quiereVoz = marcas(dicho).has("*voz");
  return puestos.filter((p) => (quiereVoz ? marcas(p.nombre).has("*dirige") : musical === true ? p.tipo === "rol" : musical === false ? p.tipo === "bloque" : false));
}

// Con mayúscula inicial, para crear uno nuevo: "saxofón" → "Saxofón".
export const conMayuscula = (t) => { const s = String(t || "").trim(); return s ? s[0].toUpperCase() + s.slice(1) : ""; };
