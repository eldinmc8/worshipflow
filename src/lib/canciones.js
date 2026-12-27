import { letraADiapositivas } from "./letraEnVivo.js";
import { normalizarAnimCancion } from "./animacionCancion.js";
import { normalizarPista } from "./pistaCancion.js";
import { supabase } from "./supabaseClient.js";
import { traerTodas } from "./traerTodas.js";
import { cancionesConAdjuntos } from "./adjuntosCancion.js";

export const CATEGORIAS = [
  { value: "himno", label: "Himno" },
  { value: "corito", label: "Corito" },
  { value: "especial", label: "Canto especial" },
  { value: "adoracion", label: "Adoración" },
];

export async function listCanciones() {
  const { data, error } = await traerTodas(() => supabase.from("canciones").select("*").order("titulo", { ascending: true }).order("id"));
  if (error) throw error;
  return data;
}

// La base todavía no tiene una columna nueva (falta correr su SQL): se reintenta sin ella.
export function faltaColumna(error, columna) {
  return !!error && (error.code === "PGRST204" || error.code === "42703") && new RegExp(columna).test(error.message || "");
}
// Columnas que se agregaron después (animación 2026-11-06, pista 2026-12-03): si la base no las tiene,
// se guarda lo demás igual.
const COLUMNAS_NUEVAS = ["animacion", "pista"];
async function conColumnasNuevas(datos, intentar) {
  let d = { ...datos };
  let r = await intentar(d);
  for (let i = 0; i < COLUMNAS_NUEVAS.length && r.error; i++) {
    const col = COLUMNAS_NUEVAS.find((c) => c in d && faltaColumna(r.error, c));
    if (!col) break;
    const { [col]: _q, ...resto } = d;
    d = resto;
    r = await intentar(d);
  }
  return r;
}

export async function createCancion(datos, creadoPor) {
  const { data, error } = await conColumnasNuevas(datos, (d) => supabase.from("canciones").insert({ ...d, creado_por: creadoPor }).select().single());
  if (error) throw error;
  return data;
}

export async function updateCancion(id, datos) {
  const { error } = await conColumnasNuevas(datos, (d) => supabase.from("canciones").update({ ...d, updated_at: new Date().toISOString() }).eq("id", id));
  if (error) throw error;
}

export async function deleteCancion(id) {
  const { error } = await supabase.from("canciones").delete().eq("id", id);
  if (error) throw error;
}

// Borrar varias a la vez (2026-11-22, "Seleccionar" en la biblioteca). En tandas de 100 para que la
// dirección de la consulta no quede demasiado larga.
export async function deleteCanciones(ids) {
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await supabase.from("canciones").delete().in("id", ids.slice(i, i + 100));
    if (error) throw error;
  }
}

// Guarda las partes de una canción (letra con acordes). Primero escribe y DESPUÉS borra las que ya no
// están (2026-12-27): antes borraba todo y volvía a insertar, y si el internet se cortaba en medio la
// canción se quedaba sin acordes. contenidoAlAbrir ({ clave: texto }) = cómo estaba cada parte al abrir
// el editor: una parte que esta persona no tocó conserva lo que haya en la base, para no pisar los
// acordes que alguien más puso mientras tanto.
export async function guardarSecciones(cancionId, secciones, contenidoAlAbrir = null) {
  const { data: actuales, error: leerErr } = await supabase.from("secciones_cancion").select("id, clave, contenido").eq("cancion_id", cancionId);
  if (leerErr) throw leerErr;
  const enBase = new Map((actuales || []).map((s) => [s.clave, s]));
  // "orden" (2026-11-05): el orden de las partes que se elige en Contenido. Si la base todavía no tiene la
  // columna (falta el SQL), se guarda como antes, sin ella.
  const filas = secciones.map((s, i) => {
    const sinTocar = contenidoAlAbrir && enBase.has(s.clave) && contenidoAlAbrir[s.clave] === s.contenido;
    return { ...s, ...(sinTocar ? { contenido: enBase.get(s.clave).contenido } : {}), cancion_id: cancionId, orden: i };
  });
  if (filas.length) {
    const escribir = (f) => supabase.from("secciones_cancion").upsert(f, { onConflict: "cancion_id,clave" });
    let { error } = await escribir(filas);
    if (error && /orden/.test(error.message || "") && (error.code === "PGRST204" || error.code === "42703")) {
      ({ error } = await escribir(filas.map(({ orden: _o, ...resto }) => resto)));
    }
    if (error) throw error;
  }
  const quedan = new Set(secciones.map((s) => s.clave));
  const sobran = (actuales || []).filter((s) => !quedan.has(s.clave)).map((s) => s.id);
  if (sobran.length) {
    const { error } = await supabase.from("secciones_cancion").delete().in("id", sobran);
    if (error) throw error;
  }
}

export async function guardarEstructura(cancionId, estructura) {
  const { error: delErr } = await supabase.from("estructura_cancion").delete().eq("cancion_id", cancionId);
  if (delErr) throw delErr;
  if (estructura.length === 0) return;
  const { error } = await supabase.from("estructura_cancion").insert(
    estructura.map((e, i) => ({ cancion_id: cancionId, orden: i, seccion_clave: e.seccion_clave, multiplicador: e.multiplicador }))
  );
  if (error) throw error;
}

export async function guardarDiapositivas(cancionId, diapositivas) {
  const { error: delErr } = await supabase.from("diapositivas_letra").delete().eq("cancion_id", cancionId);
  if (delErr) throw delErr;
  if (diapositivas.length === 0) return;
  const { error } = await supabase.from("diapositivas_letra").insert(
    diapositivas.map((d, i) => ({ cancion_id: cancionId, seccion_clave: d.seccion_clave, orden_en_seccion: d.orden_en_seccion, texto: d.texto, orden: i }))
  );
  if (error) throw error;
}

// Guarda la letra COMPLETA de una canción (todas sus diapositivas) — la usan las correcciones y
// diapositivas nuevas hechas desde la pantalla en vivo (ver letraEnVivo.js para el porqué de guardar
// todo y no una fila suelta).
export async function guardarLetraCancion(cancionId, letra) {
  await guardarDiapositivas(cancionId, letraADiapositivas(letra));
}

// ---- Conversión entre el formato normalizado de Supabase (4 tablas) y el formato en memoria que
// usa el editor de canciones del prototipo (bloques por clave + estructura plana + letra agrupada
// por sección) — así el prototipo completo (editor de acordes, estructura, letra, Setlist, En vivo,
// Modo Músico...) puede seguir funcionando exactamente igual, solo que ahora sobre datos reales. ----
function stripChordsLocal(line) {
  return line.replace(/\[[^\]]+\]/g, "");
}

export function cancionCompletaAFormatoEditor({ cancion, secciones, estructura, diapositivas }) {
  const blocks = {};
  secciones.forEach((s) => {
    blocks[s.clave] = { badge: s.distintivo || "", label: s.etiqueta, bars: s.compases || 8, lines: (s.contenido || "").split("\n") };
  });
  const defaultStructure = [];
  estructura.forEach((e) => { for (let i = 0; i < (e.multiplicador || 1); i++) defaultStructure.push(e.seccion_clave); });
  // Las partes en el MISMO orden en que se canta (pedido de Eldin, 2026-10-17: en el editor salían
  // desordenadas, ej. el Outro primero, y costaba encontrarlas). Primero las que están en la Estructura,
  // en su orden y sin repetir; después las que no se usan en el orden.
  // Si las partes tienen orden guardado (se ordenaron a mano en Contenido, 2026-11-05), manda ese orden.
  const conOrden = secciones.length > 0 && secciones.every((s) => s.orden != null);
  const ordenPartes = conOrden
    ? [...secciones].sort((a, b) => a.orden - b.orden).map((s) => s.clave).filter((k, i, arr) => arr.indexOf(k) === i)
    : [...new Set([...defaultStructure.filter((k) => blocks[k]), ...Object.keys(blocks)])];
  const blocksOrdenados = Object.fromEntries(ordenPartes.map((k) => [k, blocks[k]]));
  Object.keys(blocks).forEach((k) => delete blocks[k]);
  Object.assign(blocks, blocksOrdenados);
  const letra = {};
  diapositivas.forEach((d) => {
    if (!letra[d.seccion_clave]) letra[d.seccion_clave] = [];
    letra[d.seccion_clave].push((d.texto || "").split("\n"));
  });
  // El respaldo "derivar una diapositiva del Contenido" solo aplica si la canción JAMÁS ha pasado por
  // el editor de Letra (cero diapositivas guardadas en TODA la canción — típico de canciones de antes
  // de que existiera esta pestaña). Si ya se guardó aunque sea una vez, una sección sin diapositivas
  // significa que el usuario las borró todas a propósito (ej. una sección instrumental que no debe
  // proyectar nada) — no hay que resucitarlas solas en cada recarga.
  if (diapositivas.length === 0) {
    Object.keys(blocks).forEach((k) => { letra[k] = [blocks[k].lines.map(stripChordsLocal)]; });
  } else {
    Object.keys(blocks).forEach((k) => { if (!letra[k]) letra[k] = []; });
  }
  return {
    id: cancion.id, title: cancion.titulo, key: cancion.tonalidad, tempo: cancion.tempo || "", compas: cancion.compas || "",
    artist: cancion.artista || "", themes: cancion.temas || "", category: cancion.categoria,
    favorite: cancion.favorito, hasAttachment: false,
    // Sin la columna en la base (falta su SQL) queda undefined: así no se manda al guardar.
    ...(cancion.animacion !== undefined ? { animacion: cancion.animacion } : {}),
    // Pista para cantar con ella (2026-12-03, ver lib/pistaCancion.js). Mismo criterio que la animación.
    ...(cancion.pista !== undefined ? { pista: cancion.pista } : {}),
    defaultStructure, blocks, letra: Object.fromEntries([...Object.keys(blocks).filter((k) => k in letra), ...Object.keys(letra).filter((k) => !(k in blocks))].map((k) => [k, letra[k]])),
  };
}

function agruparPor(filas, campo) {
  const out = {};
  (filas || []).forEach((f) => { (out[f[campo]] ||= []).push(f); });
  return out;
}

// Antes pedía la lista y después UNA fila completa POR CANCIÓN (4 consultas cada una) -- con pocas
// canciones no se notaba, pero el número de viajes a Supabase crecía con la biblioteca, así que entre
// más contenido se agregaba más tardaba en abrir la app.
//
// OJO (lección real del 2026-10-04): la primera versión de este arreglo traía las tablas hijas con
// .in("cancion_id", [todos los ids]) -- mejor que antes, pero esa lista de ids sigue creciendo con el
// contenido, y con suficientes eventos la misma idea (aplicada a miembros_rol en listEventosCompletos)
// armó una URL de 27 mil caracteres que Supabase rechazó con error 400, tumbando la carga de toda la
// app ("Sin conexión" aunque sí había internet). Por eso acá NINGUNA consulta filtra por id -- RLS
// (iglesia_id = mi_iglesia_id()) ya limita cada tabla a lo de esta iglesia nada más, sin mandar
// ninguna lista por la URL. Son siempre 4 consultas en total, tenga la iglesia 10 canciones o 10 mil.
export async function listCancionesCompletas() {
  const filas = await listCanciones();
  if (filas.length === 0) return [];
  const [seccionesRes, estructuraRes, diapositivasRes, conAdjuntos] = await Promise.all([
    // Por páginas (ver traerTodas): diapositivas_letra pasa de 1000 filas muy rápido.
    // Con orden total (2026-12-27): sin él, en una iglesia con más de 1000 partes la base podía repetir
    // unas y saltarse otras entre página y página, y esas partes salían sin letra ni acordes.
    traerTodas(() => supabase.from("secciones_cancion").select("*").order("orden", { ascending: true }).order("id")),
    traerTodas(() => supabase.from("estructura_cancion").select("*").order("orden", { ascending: true }).order("id")),
    traerTodas(() => supabase.from("diapositivas_letra").select("*").order("orden", { ascending: true }).order("id")),
    cancionesConAdjuntos(), // nunca falla: si algo sale mal, simplemente no se marca el clip
  ]);
  if (seccionesRes.error) throw seccionesRes.error;
  if (estructuraRes.error) throw estructuraRes.error;
  if (diapositivasRes.error) throw diapositivasRes.error;
  const seccionesPorCancion = agruparPor(seccionesRes.data, "cancion_id");
  const estructuraPorCancion = agruparPor(estructuraRes.data, "cancion_id");
  const diapositivasPorCancion = agruparPor(diapositivasRes.data, "cancion_id");
  return filas.map((cancion) => ({
    ...cancionCompletaAFormatoEditor({
      cancion,
      secciones: seccionesPorCancion[cancion.id] || [],
      estructura: estructuraPorCancion[cancion.id] || [],
      diapositivas: diapositivasPorCancion[cancion.id] || [],
    }),
    hasAttachment: !!conAdjuntos?.has?.(cancion.id),
  }));
}

// Agrupa un array plano ['v1','c','v2','c'] en entradas {seccion_clave, multiplicador} consecutivas.
function agruparEstructura(flat) {
  const out = [];
  flat.forEach((clave) => {
    const last = out[out.length - 1];
    if (last && last.seccion_clave === clave) last.multiplicador += 1;
    else out.push({ seccion_clave: clave, multiplicador: 1 });
  });
  return out;
}

// Guarda una canción completa desde el formato en memoria del editor del prototipo — crea o
// actualiza según ya exista o no en la biblioteca cargada — y devuelve el id real en Supabase.
// alAbrir (opcional): la canción como estaba al abrir el editor (ver guardarSecciones).
export async function guardarCancionDesdeEditor(draft, existeEnDb, userId, alAbrir = null) {
  const datosBase = {
    titulo: draft.title, artista: draft.artist || null, tonalidad: draft.key,
    tempo: draft.tempo ? Number(draft.tempo) : null, compas: draft.compas || null, temas: draft.themes || null,
    categoria: draft.category, favorito: !!draft.favorite,
    // Animación por canción (pestaña "Animación", 2026-11-06): solo si se tocó (así no se manda una
    // columna que la base todavía no tenga).
    ...(draft.animacion !== undefined ? { animacion: normalizarAnimCancion(draft.animacion) } : {}),
    ...(draft.pista !== undefined ? { pista: normalizarPista(draft.pista) } : {}),
  };
  let id = draft.id;
  if (existeEnDb) {
    await updateCancion(id, datosBase);
  } else {
    const creada = await createCancion(datosBase, userId);
    id = creada.id;
  }
  const secciones = Object.entries(draft.blocks).map(([clave, b]) => ({
    clave, etiqueta: b.label, distintivo: b.badge, compases: b.bars || 8, contenido: (b.lines || []).join("\n"),
  }));
  const contenidoAlAbrir = alAbrir ? Object.fromEntries(Object.entries(alAbrir.blocks || {}).map(([clave, b]) => [clave, (b.lines || []).join("\n")])) : null;
  const estructura = agruparEstructura(draft.defaultStructure);
  const diapositivas = [];
  Object.entries(draft.letra || {}).forEach(([clave, slides]) => {
    (slides || []).forEach((lines) => diapositivas.push({ seccion_clave: clave, orden_en_seccion: 0, texto: (lines || []).join("\n") }));
  });
  await guardarSecciones(id, secciones, contenidoAlAbrir);
  await guardarEstructura(id, estructura);
  await guardarDiapositivas(id, diapositivas);
  return id;
}
