// Asistente por pasos para armar una canción (pedido de Eldin, 2026-11-20): Datos → Estructura →
// Letra → Acordes. Aquí vive la lógica pura (sin pantalla) para poder probarla:
// - Estructura: crear partes y armar el orden en que se canta (con repeticiones).
// - Letra: se escribe dentro de cada parte ya creada. De ahí salen las diapositivas (letra) y, si la
//   parte no tenía acordes escritos aparte, también el texto que ven los músicos (blocks[k].lines).
// - Acordes: se ponen tocando una palabra; la letra NO se puede cambiar desde ahí.
import { diapositivasDeLineas, limpiarParaProyectar, quitarAcordes, distintivoDe, esAcorde, aAmericano, esLineaDeAcordes, unirAcordesEncima, acordesSueltos } from "./textoCancion.js";
import { esCambioTono, semitonosCambio, distintivoCambio } from "./cambioTono.js";

export const TIPOS_PARTE = [
  { id: "intro", label: "Intro", prefix: "IN" },
  { id: "estrofa", label: "Estrofa", prefix: "V", numerar: true },
  { id: "precoro", label: "Pre-coro", prefix: "PC" },
  { id: "coro", label: "Coro", prefix: "C" },
  { id: "puente", label: "Puente", prefix: "P" },
  { id: "instrumental", label: "Instrumental", prefix: "INS" },
  // Pedido de un músico (2026-11-24): partes que ayudan a la banda aunque no lleven letra.
  { id: "interludio", label: "Interludio", prefix: "INT" },
  { id: "melodia", label: "Melodía", prefix: "M" },
  { id: "vientos", label: "Vientos", prefix: "VI" },
  { id: "final", label: "Final", prefix: "F" },
];

// Orden en que se canta.
export function ordenDe(cancion) {
  const blocks = cancion?.blocks || {};
  return (cancion?.defaultStructure || []).filter((k) => blocks[k]);
}
// Canciones viejas sin orden guardado se cantan en el orden de sus partes: al abrir el editor se
// escribe ese orden, para que quitar la última parte del orden no la haga "volver" sola.
export function normalizarOrden(cancion) {
  if (!cancion || (cancion.defaultStructure || []).some((k) => cancion.blocks?.[k])) return cancion;
  return { ...cancion, defaultStructure: Object.keys(cancion.blocks || {}) };
}

// Cada parte una sola vez: primero en el orden en que se canta, luego las que no están en el orden.
export function partesUnicas(cancion) {
  const blocks = cancion?.blocks || {};
  return [...new Set([...ordenDe(cancion), ...Object.keys(blocks)])].filter((k) => blocks[k]);
}

export const partesSinUsar = (cancion) => {
  const orden = new Set(ordenDe(cancion));
  return Object.keys(cancion?.blocks || {}).filter((k) => !orden.has(k));
};

const tieneTexto = (cancion, k) => (cancion.blocks[k]?.lines || []).some((l) => String(l).trim()) || (cancion.letra?.[k] || []).some((s) => (s || []).some((l) => String(l).trim()));

let contador = 0;
const nuevaClave = () => `b${Date.now()}_${contador++}`;

// Partes que ya existen de un tipo (ej. todas las de Coro: "Coro", "Coro 2"...), en el orden en que
// se crearon.
export function partesDelTipo(cancion, tipoId) {
  const tipo = TIPOS_PARTE.find((t) => t.id === tipoId);
  if (!tipo) return [];
  const re = new RegExp(`^${tipo.prefix}(\\d*)$`);
  const blocks = cancion?.blocks || {};
  return Object.keys(blocks).filter((x) => !esCambioTono(blocks[x]) && re.test(String(blocks[x].badge || "").toUpperCase()));
}

// Toca "+ Coro": si ya hay coro, se repite el mismo; "+ Estrofa" siempre crea la siguiente (Estrofa 2,
// Estrofa 3...). Con { nuevo: true } el coro (o puente, pre-coro...) también se crea nuevo: "Coro 2"
// (pedido de Eldin, 2026-11-27: a veces la canción tiene un coro distinto). Con { nombre } se crea
// una parte con ese nombre (ej. "Tag").
export function agregarParte(cancion, tipoId, { nombre, nuevo } = {}) {
  const blocks = { ...cancion.blocks };
  const letra = { ...(cancion.letra || {}) };
  const orden = [...ordenDe(cancion)];
  const crear = (badge, label) => {
    const k = nuevaClave();
    blocks[k] = { badge, label, bars: 8, lines: [""] };
    letra[k] = [];
    return k;
  };
  let k;
  if (nombre) {
    k = crear(distintivoDe(nombre), nombre.trim());
  } else {
    const tipo = TIPOS_PARTE.find((t) => t.id === tipoId);
    if (!tipo) return cancion;
    const re = new RegExp(`^${tipo.prefix}(\\d*)$`);
    const delTipo = partesDelTipo(cancion, tipoId);
    if (tipo.numerar || (nuevo && delTipo.length)) {
      const max = delTipo.reduce((m, x) => Math.max(m, parseInt(String(blocks[x].badge).toUpperCase().match(re)[1] || "1", 10)), 0);
      k = crear(`${tipo.prefix}${max + 1}`, `${tipo.label} ${max + 1}`);
    } else if (delTipo.length) {
      k = delTipo[delTipo.length - 1];
    } else {
      k = crear(tipo.prefix, tipo.label);
    }
  }
  return { ...cancion, blocks, letra, defaultStructure: [...orden, k] };
}

export const repetirParte = (cancion, k) => (cancion.blocks[k] ? { ...cancion, defaultStructure: [...ordenDe(cancion), k] } : cancion);

export function moverEnOrden(cancion, desde, destino) {
  const orden = [...ordenDe(cancion)];
  if (destino < 0 || destino >= orden.length || desde === destino) return cancion;
  const [k] = orden.splice(desde, 1);
  orden.splice(destino, 0, k);
  return { ...cancion, defaultStructure: orden };
}

// Quita una vez del orden. Si la parte ya no queda en el orden y está vacía, se borra; si tiene letra,
// se guarda aparte ("Partes sin usar") para no perder lo escrito.
export function quitarDelOrden(cancion, idx) {
  const orden = [...ordenDe(cancion)];
  const [k] = orden.splice(idx, 1);
  const out = { ...cancion, defaultStructure: orden };
  if (k && !orden.includes(k) && !tieneTexto(cancion, k)) return borrarParte(out, k);
  return out;
}

export function borrarParte(cancion, k) {
  const blocks = { ...cancion.blocks }; delete blocks[k];
  const letra = { ...(cancion.letra || {}) }; delete letra[k];
  return { ...cancion, blocks, letra, defaultStructure: (cancion.defaultStructure || []).filter((x) => x !== k) };
}

export function renombrarParte(cancion, k, nombre) {
  const label = String(nombre || "").trim();
  if (!label || !cancion.blocks[k]) return cancion;
  // Un cambio de tono guarda en su distintivo cuánto sube: al renombrarlo no se pierde.
  const badge = esCambioTono(cancion.blocks[k]) ? cancion.blocks[k].badge : distintivoDe(label);
  return { ...cancion, blocks: { ...cancion.blocks, [k]: { ...cancion.blocks[k], label, badge } } };
}

// ---- Cambio de tono (ver lib/cambioTono.js) ----
// Agrega al final del orden una parte "Sube de tono" que sube n medios tonos. Si ya hay una que sube
// lo mismo, se repite esa (como el coro), para no llenar la canción de partes iguales.
export function agregarCambioTono(cancion, n) {
  const badge = distintivoCambio(n);
  if (!semitonosCambio({ badge })) return cancion;
  const orden = [...ordenDe(cancion)];
  const existente = Object.keys(cancion.blocks || {}).find((k) => cancion.blocks[k].badge === badge);
  if (existente) return { ...cancion, defaultStructure: [...orden, existente] };
  const k = nuevaClave();
  return {
    ...cancion,
    blocks: { ...cancion.blocks, [k]: { badge, label: "Sube de tono", bars: 4, lines: [""] } },
    letra: { ...(cancion.letra || {}), [k]: [] },
    defaultStructure: [...orden, k],
  };
}

// Cambia cuánto sube una parte "Sube de tono" (en todas las veces que esté en el orden).
export function cambiarCambioTono(cancion, k, n) {
  const b = cancion.blocks?.[k];
  const badge = distintivoCambio(n);
  if (!b || !esCambioTono(b) || !semitonosCambio({ badge })) return cancion;
  return { ...cancion, blocks: { ...cancion.blocks, [k]: { ...b, badge } } };
}

// ---- Letra ----
// La parte "va de la mano": lo que ven los músicos (sin acordes) es la misma letra de las diapositivas.
// Solo entonces escribir la letra actualiza también el texto de los músicos. Si alguien escribió
// los acordes con otra letra (canciones viejas), eso no se toca.
export function contenidoVaConLetra(cancion, k) {
  const lines = cancion.blocks[k]?.lines || [];
  if (!lines.some((l) => String(l).trim())) return true;
  // Palabra por palabra: los músicos pueden tener los renglones unidos distinto que las diapositivas.
  return JSON.stringify(clavesDe(lines)) === JSON.stringify(clavesDe((cancion.letra?.[k] || []).flat()));
}

// Texto para el cuadro de la parte: la letra de las diapositivas, con un renglón vacío entre una y otra.
// (Lo que ven los músicos puede traer alargamientos o "//": eso no le toca a quien escribe la letra.)
export function textoDeParte(cancion, k) {
  return (cancion.letra?.[k] || []).map((s) => (s || []).join("\n")).filter((s) => s.trim()).join("\n\n");
}

// ---- Palabras con su "clave" (la palabra como se proyecta) para comparar sin acordes ni alargamientos ----
const claveDe = (palabra) => limpiarParaProyectar(palabra);
// Para emparejar, sin mayúsculas ni signos: "Sientas," y "sientas" son la misma palabra.
const claveSuelta = (palabra) => { const c = claveDe(palabra); return c.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") || c; };
function clavesDe(lineas) {
  const out = [];
  (lineas || []).forEach((l) => String(l).split(/\s+/).forEach((t) => { const c = claveDe(t); if (c) out.push(c); }));
  return out;
}
// Lo que ven los músicos, palabra por palabra: cada palabra con sus acordes/alargamiento, si termina
// renglón, y lo que no es palabra (acordes sueltos, "//") pegado a la palabra de antes.
export function palabrasDeContenido(lineas) {
  const palabras = [];
  const soloAcordes = []; // renglones de solo acordes: { antes: índice de la palabra que sigue, linea }
  (lineas || []).forEach((l) => {
    const linea = String(l);
    if (!linea.trim()) return;
    if (!clavesDe([linea]).length) { soloAcordes.push({ antes: palabras.length, linea: linea.replace(/\s+$/, "") }); return; }
    let prefijo = [];
    let ultima = null;
    linea.trim().split(/\s+/).forEach((t) => {
      const c = claveDe(t);
      if (!c) { if (ultima) ultima.sufijos.push(t); else prefijo.push(t); return; }
      ultima = { clave: c, suelta: claveSuelta(t), token: t, prefijo, sufijos: [], fin: false };
      prefijo = [];
      palabras.push(ultima);
    });
    if (ultima) ultima.fin = true;
  });
  return { palabras, soloAcordes };
}
// Pares (vieja, nueva) de palabras iguales en el mismo orden (la subsecuencia común más larga). Si hay varias formas,
// la que corta menos renglones por la mitad (Eldin, 2026-12-30): así un renglón nuevo que se parece al de abajo
// ("Aleluya, gloria a ti" encima de "Aleluya, gloria a Dios") no se queda con sus acordes.
// empieza(i, j): si las dos están al inicio de su renglón (saltarse un renglón entero no es cortarlo).
export function emparejar(a, b, empieza = (i, j) => i === 0 && j === 0) {
  const n = a.length, m = b.length, ancho = m + 1;
  const PAR = 4096; // un par más vale siempre más que cualquier cantidad de cortes
  // Lo mejor que se logra desde (i, j): si el par anterior fue justo el de antes, o si no.
  const seguido = new Int32Array((n + 1) * ancho), cortado = new Int32Array((n + 1) * ancho);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    const x = i * ancho + j;
    const saltar = Math.max(cortado[x + ancho], cortado[x + 1]);
    const pareja = a[i] === b[j] ? PAR + seguido[x + ancho + 1] : 0;
    seguido[x] = Math.max(pareja, saltar);
    cortado[x] = Math.max(pareja && !empieza(i, j) ? pareja - 1 : pareja, saltar);
  }
  const par = new Map(); // nueva → vieja
  let i = 0, j = 0, vaSeguido = false;
  while (i < n && j < m) {
    const x = i * ancho + j, valor = (vaSeguido ? seguido : cortado)[x];
    vaSeguido = a[i] === b[j] && PAR + seguido[x + ancho + 1] - (vaSeguido || empieza(i, j) ? 0 : 1) === valor;
    if (vaSeguido) { par.set(j, i); i++; j++; } else if (cortado[x + ancho] === valor) i++; else j++;
  }
  return par;
}

// Cuánto se parecen dos palabras (0 a 1): letras iguales al principio y al final.
function parecido(a, b) {
  const { ini, fin } = extremosIguales(a, b);
  return (ini + fin) / Math.max(a.length, b.length, 1);
}
function extremosIguales(a, b) {
  const x = a.toLowerCase(), y = b.toLowerCase();
  const tope = Math.min(x.length, y.length);
  let ini = 0, fin = 0;
  while (ini < tope && x[ini] === y[ini]) ini++;
  while (fin < tope - ini && x[x.length - 1 - fin] === y[y.length - 1 - fin]) fin++;
  return { ini, fin };
}
// Palabras corregidas ("Crist" → "Cristo", "mi" → "tu"): en cada hueco entre palabras iguales se busca
// a cuál vieja corresponde cada nueva, para que el acorde no se vaya con la corrección (2026-12-27).
// Un cambio grande (otra letra) solo empareja las que se parecen.
function emparejarCorregidas(viejas, nuevas, par) {
  const corregidas = new Map(); // nueva → vieja
  const anclas = [...par.entries()].sort((x, y) => x[0] - y[0]);
  let j0 = 0, i0 = 0;
  [...anclas, [nuevas.length, viejas.length]].forEach(([j1, i1]) => {
    const n = i1 - i0, m = j1 - j0;
    if (n > 0 && m > 0) {
      const chico = n <= 3 && m <= 3;
      const puntos = (x, y) => { const v = parecido(viejas[i0 + x].suelta, nuevas[j0 + y].suelta); return v >= 0.4 ? 1 + v : chico ? 0.5 + v : 0; };
      const t = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
      for (let x = n - 1; x >= 0; x--) for (let y = m - 1; y >= 0; y--) t[x][y] = Math.max(t[x + 1][y], t[x][y + 1], puntos(x, y) + t[x + 1][y + 1]);
      for (let x = 0, y = 0; x < n && y < m;) {
        const v = puntos(x, y);
        if (v > 0 && t[x][y] === v + t[x + 1][y + 1]) { corregidas.set(j0 + y, i0 + x); x++; y++; } else if (t[x][y] === t[x + 1][y]) x++; else y++;
      }
    }
    j0 = j1 + 1; i0 = i1 + 1;
  });
  return corregidas;
}
// nueva → vieja: primero las iguales y luego las corregidas.
export function parear(viejas, nuevas) {
  const inicia = (ps, x) => x === 0 || ps[x - 1].fin;
  const par = emparejar(viejas.map((p) => p.suelta), nuevas.map((p) => p.suelta), (i, j) => inicia(viejas, i) && inicia(nuevas, j));
  emparejarCorregidas(viejas, nuevas, par).forEach((i, j) => par.set(j, i));
  return par;
}
// La palabra corregida con los acordes de la vieja, cada uno sobre la misma letra; en lo que cambió, a la
// misma altura de la palabra.
export function conAcordesDe(token, texto) {
  const { plano, acordes } = partirPalabra(token);
  const { ini, fin } = extremosIguales(plano, texto);
  const altura = (texto.length - ini - fin) / Math.max(plano.length - ini - fin, 1);
  return armarPalabra(texto, acordes.map((a) => ({
    ...a, pos: a.pos <= ini ? a.pos : a.pos >= plano.length - fin ? texto.length - (plano.length - a.pos) : ini + Math.round((a.pos - ini) * altura),
  })));
}

const traeAcordes = (linea) => /\[[^\]]+\]/.test(String(linea));
const acordesDePalabra = (v) => [...v.prefijo, v.token, ...v.sufijos].flatMap((t) => partirPalabra(t).acordes.map((a) => a.acorde));
const entreCorchetes = (acordes) => (acordes || []).map((a) => `[${a}]`);
// Renglones como tramos [inicio, final] de la lista de palabras.
function tramosDe(palabras) {
  const out = [];
  let ini = 0;
  palabras.forEach((p, i) => { if (p.fin || i === palabras.length - 1) { out.push([ini, i]); ini = i + 1; } });
  return out;
}

// Acordes de palabras que se quitaron o se cambiaron por otra letra (Eldin, 2026-12-30: "al editar las
// letras, que los acordes se queden ahí"). Mientras quede algo de ese renglón, el acorde se queda en él: en
// la letra nueva que ocupó su lugar o, si solo se quitó una palabra o dos, en la palabra de al lado. Un
// renglón cambiado entero por otro le deja sus acordes al nuevo. Solo se van los de un renglón (o un
// pedazo largo) que se borró sin poner nada en su lugar; con todos: true no se va ninguno.
function acordesHuerfanos(viejas, nuevas, par, { mandaLoNuevo, todos = false }) {
  const antes = new Map(); // nueva → acordes que caen al inicio de esa palabra
  const despues = new Map(); // nueva → acordes sueltos después de ella
  const renglones = []; // { antes: índice de la nueva que sigue, linea }: se quedan como renglón de solo acordes
  const nuevaDe = new Map([...par].map(([j, i]) => [i, j]));
  const sumar = (mapa, j, acordes) => { if (acordes.length) mapa.set(j, [...(mapa.get(j) || []), ...acordes]); };
  const repartir = (a, b, lugares) => {
    // Letra que se pegó con sus propios acordes: quedan esos.
    if (mandaLoNuevo && lugares.some((j) => nuevas[j].conAcordes)) return;
    for (let i = a; i <= b; i++) sumar(antes, lugares[Math.floor(((i - a) * lugares.length) / (b - a + 1))], acordesDePalabra(viejas[i]));
  };
  const conPareja = (tramo, mapa) => { for (let x = tramo[0]; x <= tramo[1]; x++) if (mapa.has(x)) return true; return false; };
  const libres = tramosDe(nuevas).filter((t) => !conPareja(t, par)); // renglones nuevos con pura letra nueva
  tramosDe(viejas).forEach(([ini, fin]) => {
    if (!conPareja([ini, fin], nuevaDe)) {
      // Cambió el renglón entero: sus acordes pasan al renglón nuevo que quedó en ese mismo lugar.
      let desde = -1, hasta = nuevas.length;
      for (let i = ini - 1; i >= 0 && desde < 0; i--) if (nuevaDe.has(i)) desde = nuevaDe.get(i);
      for (let i = fin + 1; i < viejas.length && hasta === nuevas.length; i++) if (nuevaDe.has(i)) hasta = nuevaDe.get(i);
      const n = libres.findIndex((t) => t[0] > desde && t[1] < hasta);
      if (n >= 0) { const [t] = libres.splice(n, 1); repartir(ini, fin, Array.from({ length: t[1] - t[0] + 1 }, (_, x) => t[0] + x)); return; }
      const acordes = viejas.slice(ini, fin + 1).flatMap(acordesDePalabra);
      if (todos && acordes.length) renglones.push({ antes: desde + 1, linea: entreCorchetes(acordes).join(" ") });
      return;
    }
    for (let a = ini; a <= fin; a++) {
      if (nuevaDe.has(a)) continue;
      let b = a;
      while (b < fin && !nuevaDe.has(b + 1)) b++;
      const previa = a > ini ? nuevaDe.get(a - 1) : undefined;
      const sigue = b < fin ? nuevaDe.get(b + 1) : undefined;
      // Letra nueva que quedó en ese hueco, en el mismo renglón.
      const hueco = [];
      if (previa !== undefined) for (let j = previa + 1; j < nuevas.length && !par.has(j) && !nuevas[j - 1].fin; j++) hueco.push(j);
      else for (let j = sigue - 1; j >= 0 && !par.has(j) && !nuevas[j].fin; j--) hueco.unshift(j);
      if (hueco.length) repartir(a, b, hueco);
      else if (todos || b - a < 2) sumar(sigue !== undefined ? antes : despues, sigue ?? previa, viejas.slice(a, b + 1).flatMap(acordesDePalabra));
      a = b;
    }
  });
  return { antes, despues, renglones };
}

// Un renglón que se cortó de otro lugar de la canción y se pegó aquí se lleva sus acordes (Eldin, 2026-12-30: "que al
// momento de editar las letras los acordes no se quiten"): pasar el coro de la estrofa a su propia parte, o subir un renglón.
// vistos: los renglones con acordes de todas las partes cada vez que se abrió el paso Letra, de lo más nuevo a lo más viejo.
function traerAcordes(viejas, nuevas, [ini, fin], par, vistos) {
  const renglon = nuevas.slice(ini, fin + 1), n = renglon.length;
  if (renglon.some((p) => p.conAcordes)) return;
  // Si comparte más de la mitad de sus palabras con un renglón que ya estaba aquí, es ese mismo renglón corregido: se queda con
  // sus acordes.
  const deRenglon = new Map(); // renglón viejo → cuántas
  renglon.forEach((p, x) => { const v = viejas[par.get(ini + x)]; if (v?.suelta === p.suelta) deRenglon.set(v.renglon, (deRenglon.get(v.renglon) || 0) + 1); });
  if ([...deRenglon].some(([r, cuantas]) => cuantas * 2 > Math.max(n, r[1] - r[0] + 1))) return;
  const buscar = (lineas) => {
    const { palabras } = palabrasDeContenido(lineas), out = [];
    for (let i = 0; i + n <= palabras.length; i++) {
      // Una o dos palabras ("Aleluya") están en muchos lados: tiene que ser el renglón completo.
      if (n < 3 && !((i === 0 || palabras[i - 1].fin) && palabras[i + n - 1].fin)) continue;
      if (renglon.every((p, x) => p.suelta === palabras[i + x].suelta)) out.push(palabras.slice(i, i + n));
    }
    return out;
  };
  for (const partes of vistos) {
    const iguales = partes.flatMap(buscar);
    if (!iguales.length) continue;
    renglon.forEach((_, x) => par.delete(ini + x)); // las palabras sueltas que se parecían a otras de aquí no cuentan
    // (Si en lo más nuevo está sin acordes, es que se los quitaron a propósito.)
    iguales.find((ps) => ps.some((v) => acordesDePalabra(v).length))?.forEach((v, x) => {
      const p = nuevas[ini + x];
      nuevas[ini + x] = { ...p, token: v.clave === p.clave ? v.token : conAcordesDe(v.token, p.texto), prefijo: v.prefijo, sufijos: v.sufijos, conAcordes: true };
    });
    return;
  }
}

// Une dos versiones de una parte: la letra es la de lineasNuevas y los acordes, los de lineasViejas, palabra
// por palabra. Cada palabra que sigue igual conserva sus acordes y su alargamiento, y los renglones quedan
// como los acomodó el líder (unidos o partidos); solo lo nuevo toma los renglones de la letra. Los renglones
// de solo acordes (una entrada) se quedan antes de la palabra que les seguía.
// Una palabra nueva que ya trae acordes escritos: con mandaLoNuevo se queda con los suyos; si no, solo
// cuando esa palabra no está en lineasViejas.
function unirVersiones(lineasViejas, lineasNuevas, { mandaLoNuevo, vistos = [], ...opciones }) {
  const { palabras: viejas, soloAcordes } = palabrasDeContenido(lineasViejas);
  const nuevas = [];
  let entradas = []; // renglones nuevos de solo acordes: { antes: índice de la palabra nueva que sigue, linea }
  (lineasNuevas || []).forEach((l) => {
    if (traeAcordes(l)) {
      const r = palabrasDeContenido([l]);
      r.soloAcordes.forEach((x) => entradas.push({ antes: nuevas.length, linea: x.linea.trim() }));
      r.palabras.forEach((p) => nuevas.push({ ...p, texto: quitarAcordes(p.token), conAcordes: acordesDePalabra(p).length > 0 }));
      return;
    }
    const toks = String(l).trim().split(/\s+/).filter(Boolean);
    toks.forEach((t, x) => nuevas.push({ texto: t, token: t, prefijo: [], sufijos: [], clave: claveDe(t) || t, suelta: claveSuelta(t) || t, fin: x === toks.length - 1 }));
  });
  const par = parear(viejas, nuevas);
  if (vistos.length) {
    tramosDe(viejas).forEach((t) => { for (let i = t[0]; i <= t[1]; i++) viejas[i].renglon = t; });
    tramosDe(nuevas).forEach((t) => traerAcordes(viejas, nuevas, t, par, vistos));
  }
  const { antes, despues, renglones } = acordesHuerfanos(viejas, nuevas, par, { mandaLoNuevo, ...opciones });
  // Si manda lo viejo (lo que se está escribiendo), una entrada que ya no está ahí se quitó a propósito,
  // salvo que tampoco esté la letra que la seguía.
  if (!mandaLoNuevo) entradas = entradas.filter((e) => nuevas.length > 0 && !par.has(Math.min(e.antes, nuevas.length - 1)));
  const pendientes = [
    ...soloAcordes.filter((x) => !entradas.some((e) => e.linea === x.linea.trim())).map((x) => ({ linea: x.linea, toca: (j, i) => i !== undefined && x.antes <= i })),
    ...entradas.map((e) => ({ linea: e.linea, toca: (j) => e.antes <= j })),
    ...renglones.map((e) => ({ linea: e.linea, toca: (j) => e.antes <= j })),
  ];
  const out = [];
  let actual = [];
  const cerrar = () => { if (actual.length) out.push(actual.join(" ")); actual = []; };
  nuevas.forEach((p, j) => {
    const i = par.get(j);
    // Renglones de solo acordes que iban antes de esta palabra (o de una que se borró antes que ella).
    for (let x = 0; x < pendientes.length;) {
      if (pendientes[x].toca(j, i)) { cerrar(); out.push(pendientes.splice(x, 1)[0].linea); } else x++;
    }
    const v = i === undefined ? null : viejas[i];
    const huerfanos = entreCorchetes(antes.get(j)).join("");
    const siguen = entreCorchetes(despues.get(j));
    if (p.conAcordes && (mandaLoNuevo || (!v && !huerfanos))) actual.push(...p.prefijo, huerfanos + p.token, ...p.sufijos, ...siguen);
    // Igual: tal cual (con acordes y alargamiento). Si se corrigió: la palabra nueva con los mismos acordes encima.
    else if (v) actual.push(...v.prefijo, huerfanos + (v.clave === p.clave ? v.token : conAcordesDe(v.token, p.texto)), ...v.sufijos, ...siguen);
    else actual.push(...p.prefijo.filter((x) => !traeAcordes(x)), huerfanos + p.texto, ...p.sufijos.filter((x) => !traeAcordes(x)));
    // Termina renglón donde lo terminaba el líder, salvo que siga letra nueva en el mismo renglón.
    if (v ? v.fin && (p.fin || j === nuevas.length - 1 || par.has(j + 1)) : p.fin) cerrar();
  });
  cerrar();
  pendientes.forEach((x) => out.push(x.linea));
  return out.length ? out : [""];
}

// Pasa los acordes ya puestos a la letra nueva (paso Letra). Los acordes que se escriban o se peguen ahí
// ([G]Santo) también se quedan (2026-12-30: antes desaparecían sin decir nada).
export const pasarAcordes = (lineasViejas, lineasNuevas, vistos) => unirVersiones(lineasViejas, lineasNuevas, { mandaLoNuevo: true, vistos });

// Escribir la letra de una parte. vaConLetra se decide al abrir el paso (no a cada tecla).
// Los renglones vacíos solo cortan diapositivas: los músicos ven la estrofa corrida (2026-11-20).
// lineasBase: los acordes como estaban al abrir el paso. Siempre se parte de ellos y no de la tecla
// anterior: así, borrar y volver a escribir (o cortar y pegar) no se lleva los acordes (2026-12-27).
// vistos: ver traerAcordes.
export function escribirLetraParte(cancion, k, texto, vaConLetra = true, lineasBase = null, vistos = []) {
  const b = cancion.blocks[k];
  if (!b) return cancion;
  const lineas = String(texto || "").replace(/\r\n?/g, "\n").split("\n");
  const letra = { ...(cancion.letra || {}), [k]: diapositivasDeLineas(lineas) };
  const corridas = lineas.filter((l) => l.trim());
  const blocks = vaConLetra ? { ...cancion.blocks, [k]: { ...b, lines: pasarAcordes(lineasBase || b.lines, corridas, vistos) } } : cancion.blocks;
  return { ...cancion, blocks, letra };
}

// ---- Acordes ----
// Lo que se muestra en el paso Acordes: el texto de los músicos; si está vacío, la letra escrita.
export function lineasParaAcordes(cancion, k) {
  const lines = cancion.blocks[k]?.lines || [];
  if (lines.some((l) => String(l).trim())) return lines;
  return (cancion.letra?.[k] || []).flat();
}

// Palabras de un renglón, cada una con su texto (con acordes) y su posición en el renglón.
export function palabrasDe(linea) {
  const out = [];
  const re = /\S+/g;
  let m;
  while ((m = re.exec(String(linea)))) out.push({ texto: m[0], inicio: m.index });
  return out;
}

// ---- Una palabra por dentro: letra sin acordes + acordes con su posición (antes de qué letra) ----
export function partirPalabra(texto) {
  let plano = "";
  const acordes = [];
  const re = /\[([^\]]*)\]/g;
  let ultimo = 0, m;
  while ((m = re.exec(texto))) {
    plano += texto.slice(ultimo, m.index);
    acordes.push({ pos: plano.length, acorde: m[1] });
    ultimo = re.lastIndex;
  }
  plano += texto.slice(ultimo);
  return { plano, acordes };
}
export function armarPalabra(plano, acordes) {
  const orden = [...acordes].sort((a, b) => a.pos - b.pos);
  let out = "", ultimo = 0;
  orden.forEach(({ pos, acorde }) => { const p = Math.min(Math.max(pos, 0), plano.length); out += plano.slice(ultimo, p) + `[${acorde}]`; ultimo = p; });
  return out + plano.slice(ultimo);
}
const cambiarPalabra = (linea, n, fn) => {
  const p = palabrasDe(linea)[n];
  if (!p) return linea;
  const nueva = fn(p.texto);
  if (!nueva) return (linea.slice(0, p.inicio) + linea.slice(p.inicio + p.texto.length)).replace(/\s{2,}/g, " ").trim();
  return linea.slice(0, p.inicio) + nueva + linea.slice(p.inicio + p.texto.length);
};

// Pone (o cambia) el acorde antes de la letra número pos de la palabra n. La letra no cambia.
// Una "palabra" que es solo un acorde se cambia entera.
export function ponerAcorde(linea, n, acorde, pos = 0) {
  return cambiarPalabra(linea, n, (texto) => {
    const { plano, acordes } = partirPalabra(texto);
    if (!plano) return `[${acorde}]`;
    return armarPalabra(plano, [...acordes.filter((a) => a.pos !== pos), { pos, acorde }]);
  });
}
// Quita el acorde de esa letra (sin pos: todos los de la palabra). Un acorde suelto se va entero.
export function quitarAcorde(linea, n, pos = null) {
  return cambiarPalabra(linea, n, (texto) => {
    const { plano, acordes } = partirPalabra(texto);
    if (!plano) return "";
    return armarPalabra(plano, pos === null ? [] : acordes.filter((a) => a.pos !== pos));
  });
}

// ---- Alargar una letra (solo para los músicos: "Dios" → "Diooos") ----
// En las diapositivas los alargamientos se limpian solos cuando la letra se repite 3 veces o más
// (o una vocal se repite después de su vocal con tilde: "Dióoos"). Por eso el primer toque pone
// tres de una vez, y una letra que ya viene doble en la palabra ("creer", "llamar") no se alarga:
// la proyección la confundiría con un alargamiento y la cortaría.
const TILDES = { á: "a", é: "e", í: "i", ó: "o", ú: "u", Á: "A", É: "E", Í: "I", Ó: "O", Ú: "U" };
const esLetra = (c) => /\p{L}/u.test(c || "");
function tramo(plano, pos) {
  const c = plano[pos];
  if (!esLetra(c)) return null;
  const base = TILDES[c] ? null : c.toLowerCase();
  // Con tilde: la "ó" y las "o" sin tilde que le siguen.
  if (TILDES[c]) {
    let fin = pos + 1;
    while (fin < plano.length && plano[fin].toLowerCase() === TILDES[c].toLowerCase()) fin++;
    return { ini: pos, fin, letra: TILDES[c].toLowerCase(), tilde: true };
  }
  let ini = pos, fin = pos + 1;
  while (ini > 0 && plano[ini - 1].toLowerCase() === base) ini--;
  while (fin < plano.length && plano[fin].toLowerCase() === base) fin++;
  // Si antes viene la misma vocal con tilde, el tramo empieza en ella.
  if (ini > 0 && TILDES[plano[ini - 1]] && TILDES[plano[ini - 1]].toLowerCase() === base) return { ini: ini - 1, fin, letra: base, tilde: true };
  return { ini, fin, letra: base, tilde: false };
}
const largo = (t) => t.fin - t.ini - (t.tilde ? 1 : 0); // cuántas letras iguales hay (sin contar la de tilde)
export function puedeAlargar(texto, pos) {
  const { plano } = partirPalabra(texto);
  const t = tramo(plano, pos);
  return !!t && (t.tilde || largo(t) !== 2);
}
export function puedeAcortar(texto, pos) {
  const { plano } = partirPalabra(texto);
  const t = tramo(plano, pos);
  return !!t && (t.tilde ? largo(t) >= 1 : largo(t) >= 3);
}
function moverLetras(texto, pos, cuantas) {
  const { plano, acordes } = partirPalabra(texto);
  const t = tramo(plano, pos);
  if (!t || !cuantas) return texto;
  if (cuantas > 0) {
    const nuevo = plano.slice(0, t.fin) + t.letra.repeat(cuantas) + plano.slice(t.fin);
    return armarPalabra(nuevo, acordes.map((a) => (a.pos >= t.fin ? { ...a, pos: a.pos + cuantas } : a)));
  }
  const quitar = -cuantas;
  const desde = t.fin - quitar;
  const nuevo = plano.slice(0, desde) + plano.slice(t.fin);
  return armarPalabra(nuevo, acordes.map((a) => (a.pos >= t.fin ? { ...a, pos: a.pos - quitar } : a.pos > desde ? { ...a, pos: desde } : a)));
}
export function alargarLetra(linea, n, pos) {
  return cambiarPalabra(linea, n, (texto) => {
    if (!puedeAlargar(texto, pos)) return texto;
    const t = tramo(partirPalabra(texto).plano, pos);
    return moverLetras(texto, pos, t.tilde ? (largo(t) === 0 ? 2 : 1) : largo(t) === 1 ? 2 : 1);
  });
}
export function acortarLetra(linea, n, pos) {
  return cambiarPalabra(linea, n, (texto) => {
    if (!puedeAcortar(texto, pos)) return texto;
    const t = tramo(partirPalabra(texto).plano, pos);
    const l = largo(t);
    return moverLetras(texto, pos, t.tilde ? (l <= 2 ? -l : -1) : l === 3 ? -2 : -1);
  });
}

// ---- Escribir los acordes como texto (para quien escribe rápido en la computadora) ----
// Se puede escribir [G] donde sea y alargar palabras, pero la letra tiene que seguir siendo la misma:
// si cambió, se dice en qué renglón (qué se guarda entonces: acordesDesdeTexto).
export function revisarTextoAcordes(original, texto) {
  const nuevas = String(texto || "").replace(/\r\n?/g, "\n").split("\n");
  const antes = clavesDe(original || []);
  const despues = clavesDe(nuevas);
  const n = Math.max(antes.length, despues.length);
  for (let i = 0; i < n; i++) {
    if (antes[i] !== despues[i]) {
      // En qué renglón del texto quedó esa palabra.
      let cuenta = 0, renglon = nuevas.length;
      for (let r = 0; r < nuevas.length; r++) { cuenta += clavesDe([nuevas[r]]).length; if (cuenta > i) { renglon = r + 1; break; } }
      return { ok: false, renglon, esperado: antes[i] || "", escrito: despues[i] || "" };
    }
  }
  return { ok: true, lineas: nuevas.filter((l) => l.trim()).map((l) => l.replace(/\s+$/, "")) };
}

// Arreglos a lo que se escribe a mano, para que ningún acorde se pierda por un corchete:
// "[ G ]" o "[G D]" → "[G]", "[G][D]".
const juntarCorchetes = (linea) => linea.replace(/\[([^[\]]*)\]/g, (todo, dentro) => {
  const partes = dentro.trim().split(/\s+/).filter(Boolean);
  return partes.length > 1 && !partes.every(esAcorde) ? todo : partes.map((x) => `[${x}]`).join("");
});
// Dónde está el primer corchete sin su pareja (-1 si todos la tienen).
function corcheteSuelto(t) {
  let abre = -1;
  for (let x = 0; x < t.length; x++) {
    if (t[x] === "[") { if (abre >= 0) return abre; abre = x; } else if (t[x] === "]") { if (abre < 0) return x; abre = -1; }
  }
  return abre;
}
// Un acorde sin cerrar ("Tribulac[Dión") o sin abrir ("D]ión"): el acorde es lo que le sobra a la palabra
// de la letra. Si la palabra tampoco es de la letra, el acorde más largo que se alcance a leer ahí.
function cerrarCorchete(token, letra) {
  if (corcheteSuelto(token) < 0 || letra.has(claveDe(token))) return token;
  const opciones = (t, vueltas) => {
    const p = corcheteSuelto(t);
    if (p < 0) return [t];
    if (!vueltas) return [t.replace(/[[\]]/g, "")];
    const out = [];
    if (t[p] === "[") {
      const tramo = t.slice(p + 1).split(/[[\]]/)[0], cola = t.slice(p + 1 + tramo.length);
      for (let n = 0; n <= Math.min(tramo.length, 12); n++) out.push(`${t.slice(0, p)}${n ? `[${tramo.slice(0, n)}]` : ""}${tramo.slice(n)}${cola}`);
    } else {
      const tramo = t.slice(0, p).split(/[[\]]/).pop();
      for (let n = 0; n <= Math.min(tramo.length, 12); n++) out.push(`${t.slice(0, p - n)}${n ? `[${tramo.slice(tramo.length - n)}]` : ""}${t.slice(p + 1)}`);
    }
    return out.flatMap((x) => opciones(x, vueltas - 1));
  };
  const todas = opciones(token, 3);
  return todas.find((t) => { const c = claveDe(t); return !c || letra.has(c); })
    ?? todas.filter((t) => partirPalabra(t).acordes.every((a) => esAcorde(a.acorde))).pop() ?? token.replace(/[[\]]/g, "");
}
// Una palabra que quedó partida al poner el acorde ("Tribulac [D] ión", "Tribulac[D] ión"): se vuelve a juntar.
function juntarPartidas(linea, letra) {
  const t = linea.trim().split(/\s+/);
  let cambio = false;
  for (let i = 0; i < t.length; i++) {
    let junto = t[i], sobra = !letra.has(claveDe(t[i]));
    if (!claveDe(t[i])) continue;
    for (let x = i + 1; x < t.length && x <= i + 4; x++) {
      const c = claveDe(t[x]);
      junto += t[x];
      if (c && !letra.has(c)) sobra = true;
      if (c && sobra && letra.has(claveDe(junto))) { t.splice(i, x - i + 1, junto); cambio = true; break; }
    }
  }
  return cambio ? t.join(" ") : linea;
}
// Un acorde escrito sin corchetes. "A", "La", "Si"… también son palabras: esos solos no se tocan.
const esAcordeSuelto = (t) => esAcorde(t) && !/^\(?(?:A|E|La|Si|Mi|Sol)\)?$/.test(t);
function ponerCorchetes(lineas, original) {
  const oficiales = palabrasDeContenido(original).palabras;
  const letra = new Set(oficiales.map((p) => p.clave));
  const seguida = ` ${oficiales.map((p) => p.clave).join(" ")} `;
  const deAcordes = (l) => l !== undefined && esLineaDeAcordes(l) && l.trim().split(/\s+/).some(esAcordeSuelto) && !seguida.includes(` ${clavesDe([l]).join(" ")} `);
  // Cuántas palabras de la letra no están. "D" puede ser un acorde sin corchetes o lo que quedó de "Donde":
  // solo se toma como acorde si con eso no falta más letra.
  const faltan = (ls) => oficiales.length - parear(palabrasDeContenido(ls).palabras, oficiales).size;
  let out = lineas.map((l) => juntarPartidas(juntarCorchetes(l).replace(/\S+/g, (t) => cerrarCorchete(t, letra)), letra));
  for (let i = 0; i < out.length; i++) {
    const l = out[i], sig = out[i + 1];
    // Un renglón de acordes encima de la letra (como se copia de internet) baja a su palabra.
    const encima = deAcordes(l) && sig !== undefined && sig.trim() && !deAcordes(sig);
    const con = encima ? unirAcordesEncima(l, sig) : deAcordes(l) ? acordesSueltos(l)
      : juntarPartidas(l.replace(/\S+/g, (t) => (esAcordeSuelto(t) && !letra.has(claveDe(t)) ? `[${aAmericano(t)}]` : t)), letra);
    if (con === l) continue;
    const prueba = [...out.slice(0, i), con, ...out.slice(i + (encima ? 2 : 1))];
    if (faltan(prueba) <= faltan(out)) out = prueba;
  }
  return out;
}

// Lo que se escribe en el cuadro de texto → los renglones que se guardan, SIEMPRE (Eldin, 2026-12-30: con una
// letra o un corchete de más la app dejaba de guardar lo que seguía, y los acordes escritos después se
// perdían). La letra sigue siendo la de siempre; los acordes, los renglones y los alargamientos, los que se
// escribieron. original: la parte como estaba la última vez que el texto traía la letra completa (de ahí
// salen los acordes de una palabra que se borró sin querer).
// aviso: null | { tipo: "corchete", renglon } | { tipo: "letra", renglon, esperado, escrito }
export function acordesDesdeTexto(original, texto) {
  const igual = revisarTextoAcordes(original, texto);
  const limpiar = (lineas) => { const l = lineas.map((x) => x.replace(/\[\s*\]/g, "").replace(/\s+$/, "")).filter((x) => x.trim()); return l.length ? l : [""]; };
  if (igual.ok) return { lineas: limpiar(igual.lineas), aviso: null };
  const escritas = ponerCorchetes(String(texto || "").replace(/\r\n?/g, "\n").split("\n"), original);
  const { ok, renglon, esperado, escrito } = revisarTextoAcordes(original, escritas.join("\n"));
  if (ok) return { lineas: limpiar(escritas), aviso: { tipo: "corchete", renglon: igual.renglon } };
  return { lineas: limpiar(unirVersiones(escritas, original, { mandaLoNuevo: false, todos: true })), aviso: { tipo: "letra", renglon, esperado, escrito } };
}

// Un toque en la barra de acordes: lo pone donde está el cursor y nunca borra letra. Con el cursor dentro
// de un acorde (o de uno a medio escribir) lo cambia; con una palabra marcada, va antes de ella.
export function insertarAcorde(texto, desde, acorde) {
  const t = String(texto || "");
  const antes = t.slice(0, desde), despues = t.slice(desde);
  const abre = antes.search(/\[[^[\]\s]*$/);
  const cierra = (despues.match(/^[^[\]\s]*\]/) || [""])[0];
  const aMedias = abre >= 0 && (cierra || abre === desde - 1 || esAcorde(antes.slice(abre + 1)));
  const ini = aMedias ? abre : desde;
  return { texto: `${t.slice(0, ini)}[${acorde}]${aMedias ? despues.slice(cierra.length) : despues}`, cursor: ini + acorde.length + 2 };
}

// Renglón de solo acordes (entradas, instrumentales): agrega uno al final.
export const agregarAcordeAlFinal = (linea, acorde) => `${String(linea || "").replace(/\s+$/, "")}${String(linea || "").trim() ? " " : ""}[${acorde}]`;
export const esLineaSoloAcordes = (linea) => /\[[^\]]*\]/.test(linea) && !quitarAcordes(linea).trim();
export const tieneAcordes = (cancion) => Object.values(cancion?.blocks || {}).some((b) => (b.lines || []).some((l) => /\[[^\]]*\]/.test(l)));

// ---- Renglones del músico: unir y partir (la letra y las diapositivas no cambian) ----
export function unirRenglones(lineas, i) {
  if (i < 0 || i >= lineas.length - 1) return lineas;
  const out = [...lineas];
  out.splice(i, 2, `${String(lineas[i]).replace(/\s+$/, "")} ${String(lineas[i + 1]).trim()}`);
  return out;
}
export function partirRenglon(lineas, i, n) {
  const linea = String(lineas[i] || "");
  const p = palabrasDe(linea)[n];
  if (!p || n === 0) return lineas;
  const out = [...lineas];
  out.splice(i, 1, linea.slice(0, p.inicio).replace(/\s+$/, ""), linea.slice(p.inicio));
  return out;
}
