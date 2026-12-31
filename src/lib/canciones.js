import { letraADiapositivas } from "./letraEnVivo.js";
import { normalizarAnimCancion } from "./animacionCancion.js";
import { normalizarPista } from "./pistaCancion.js";
import { supabase } from "./supabaseClient.js";
import { traerTodas } from "./traerTodas.js";
import { cancionesConAdjuntos } from "./adjuntosCancion.js";
import { esPasajero } from "./conexion.js";
import { unirCancion, baseAlDia, sinCambios, igual, mismoDato } from "./unirCancion.js";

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

// El status de la respuesta viaja en el error para saber si vale la pena insistir (ver esPasajero).
const revisar = (r) => { if (r.error) throw Object.assign(r.error, r.status === undefined ? {} : { status: r.status }); return r.data; };

export async function createCancion(datos, creadoPor) {
  return revisar(await conColumnasNuevas(datos, (d) => supabase.from("canciones").insert({ ...d, creado_por: creadoPor }).select().single()));
}

export async function updateCancion(id, datos) {
  revisar(await conColumnasNuevas(datos, (d) => supabase.from("canciones").update({ ...d, updated_at: new Date().toISOString() }).eq("id", id)));
}

// Los guardados de una misma canción van uno detrás de otro, nunca encimados. Borrarla también espera su turno: si no,
// un guardado que venía en camino la volvería a crear.
const turnos = new Map();
function enFila(id, tarea) {
  const turno = (turnos.get(id) || Promise.resolve()).catch(() => {}).then(tarea);
  turnos.set(id, turno);
  const soltar = () => { if (turnos.get(id) === turno) turnos.delete(id); };
  turno.then(soltar, soltar);
  return turno;
}

export function deleteCancion(id) {
  yaNoMirar(id);
  return enFila(id, async () => { revisar(await supabase.from("canciones").delete().eq("id", id)); });
}

// Borrar varias a la vez (2026-11-22, "Seleccionar" en la biblioteca). En tandas de 100 para que la
// dirección de la consulta no quede demasiado larga.
export async function deleteCanciones(ids) {
  ids.forEach(yaNoMirar);
  await Promise.all(ids.map((id) => turnos.get(id)?.catch(() => {})));
  for (let i = 0; i < ids.length; i += 100) revisar(await supabase.from("canciones").delete().in("id", ids.slice(i, i + 100)));
}

// ---- Conversión entre el formato normalizado de Supabase (4 tablas) y el formato en memoria que
// usa el editor de canciones del prototipo (bloques por clave + estructura plana + letra agrupada
// por sección) — así el prototipo completo (editor de acordes, estructura, letra, Setlist, En vivo,
// Modo Músico...) puede seguir funcionando exactamente igual, solo que ahora sobre datos reales. ----
function stripChordsLocal(line) {
  return line.replace(/\[[^\]]+\]/g, "");
}

export function cancionCompletaAFormatoEditor({ cancion, secciones, estructura, diapositivas: todas }) {
  const diapositivas = todas.filter((d) => d.seccion_clave); // sin parte = sobrante de un guardado (ver escribirLista)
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
    // No tiene ninguna diapositiva guardada: las de "letra" se armaron aquí (ver unirCancion.js).
    ...(diapositivas.length ? {} : { sinDiapositivas: true }),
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

// ---- Guardar una canción (Eldin, 2026-12-30: "que al momento de que la gente guarde sus canciones, que los
// acordes queden fijos") ----
// 1. Antes de escribir se lee cómo está la canción AHORA en la base y se junta con lo que se guarda (unirCancion.js):
//    lo que otra persona cambió mientras tanto no se pierde.
// 2. Solo se escribe lo que cambió, encima de lo que había; lo que sobra se borra al final. Antes se borraba todo el
//    orden y toda la letra y se volvían a insertar: si el internet se cortaba en medio, la canción quedaba sin ellos.
// 3. Al terminar se vuelve a leer para comprobar que quedó; si alguien guardó en ese mismo instante, se junta otra vez.
// Repetir un guardado que se cortó no duplica nada: la canción y cada fila ya traen su id.
const VUELTAS = 4;
const idNuevo = () => crypto.randomUUID();
// Se espera a que terminen todas aunque una falle, para que un nuevo intento no se cruce con lo que iba en camino.
async function todas(tareas) {
  let falla = null;
  await Promise.all(tareas.map((t) => Promise.resolve(t).catch((e) => { falla ||= e; })));
  if (falla) throw falla;
}
const porOrden = (filas) => [...(filas || [])].sort((a, b) => (a.orden ?? 1e9) - (b.orden ?? 1e9) || String(a.id).localeCompare(String(b.id)));

async function leerCancion(id) {
  const hija = (tabla) => supabase.from(tabla).select("*").eq("cancion_id", id);
  const [fila, secciones, estructura, diapositivas] = (await Promise.all([
    supabase.from("canciones").select("*").eq("id", id).maybeSingle(),
    hija("secciones_cancion"), hija("estructura_cancion"), hija("diapositivas_letra"),
  ])).map(revisar);
  if (!fila) return null;
  const filas = { secciones: porOrden(secciones), estructura: porOrden(estructura), diapositivas: porOrden(diapositivas) };
  return { ...filas, cancion: cancionCompletaAFormatoEditor({ cancion: fila, ...filas }) };
}

function datosDe(cancion) {
  const tempo = Math.round(parseFloat(String(cancion.tempo ?? "").replace(",", ".")));
  return {
    titulo: cancion.title, artista: cancion.artist || null, tonalidad: cancion.key,
    tempo: tempo > 0 && tempo < 10000 ? tempo : null, compas: cancion.compas || null, temas: cancion.themes || null,
    categoria: cancion.category, favorito: !!cancion.favorite,
    // Animación por canción (pestaña "Animación", 2026-11-06): solo si se tocó (así no se manda una
    // columna que la base todavía no tenga).
    ...(cancion.animacion !== undefined ? { animacion: normalizarAnimCancion(cancion.animacion) } : {}),
    ...(cancion.pista !== undefined ? { pista: normalizarPista(cancion.pista) } : {}),
  };
}

// Otra persona cambió lo mismo justo entre que se leyó y se escribió: no se pisa, se vuelve a leer y se junta.
const choque = () => Object.assign(new Error("Alguien más la cambió en este momento"), { code: "choque", status: 425 });

// Las partes (letra con acordes): primero se escriben las que cambiaron y al final se borran las que ya no están. Una que ya
// existía solo se escribe si en la base sigue lo mismo que se leyó: así un guardado nunca borra acordes que no vio.
// soloOrden: las que nada más cambiaron de lugar no mandan su letra.
async function escribirPartes(cancionId, { cambiadas, soloOrden, sobran }, enBase, confirmar) {
  const tabla = () => supabase.from("secciones_cancion");
  const nuevas = cambiadas.filter((p) => !enBase.has(p.clave)).map((p) => ({ ...p, cancion_id: cancionId }));
  const cambiar = async (p) => {
    const { id, contenido } = enBase.get(p.clave);
    const q = tabla().update(p).eq("id", id);
    // La comparación viaja en la dirección de la consulta: una parte larguísima no cabe y se escribe sin comparar.
    const comparar = encodeURIComponent(contenido || "").length < 4000;
    const filas = revisar(await (!comparar ? q : contenido == null ? q.is("contenido", null) : q.eq("contenido", contenido)).select("id"));
    if (!filas.length) throw choque();
    confirmar({ partes: [p.clave] });
  };
  const agregar = async () => {
    const r = await tabla().insert(nuevas);
    if (r.error?.code === "23505") throw choque(); // la agregó alguien más
    revisar(r);
    confirmar({ partes: nuevas.map((p) => p.clave) });
  };
  await todas([nuevas.length && agregar(), ...cambiadas.filter((p) => enBase.has(p.clave)).map(cambiar)]);
  await todas(soloOrden.map(async ({ id, orden }) => revisar(await tabla().update({ orden }).eq("id", id))));
  if (sobran.length) { revisar(await tabla().delete().in("id", sobran)); confirmar({ borradas: true }); }
}

// Id de una fila nueva: siempre el mismo para la misma canción, parte y lugar. Si la misma canción se manda dos veces a la
// vez (dos pestañas, o un reintento cuando la primera sí había llegado), se escriben las mismas filas y nada sale doble.
function idDeFila(cancionId, parte, n) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (const letra of `${cancionId}|${parte}|${n}`) {
    a = Math.imul(a ^ letra.codePointAt(0), 2654435761);
    b = Math.imul(b ^ letra.codePointAt(0), 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  const h = [a, b].map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
  return `${cancionId.slice(0, 19)}${h.slice(0, 4)}-${h.slice(4)}`;
}

// El orden en que se canta y las diapositivas. Todo va en una sola escritura, encima de las filas que ya había; las que
// sobran quedan ahí mismo de una forma que ninguna versión de la app muestra (vacia) y luego se borran. Así la base nunca se
// queda con una mitad vieja y otra nueva, se corte donde se corte.
// hay: todas las filas de la canción; listas: { parte: [filas nuevas, filas que había] }.
async function escribirLista(tabla, cancionId, hay, listas, vacia) {
  const filas = [], sobran = [], usados = new Set(hay.map((f) => f.id));
  Object.entries(listas).forEach(([parte, [nuevas, viejas]]) => {
    let n = 0;
    const idLibre = () => { let id; do id = idDeFila(cancionId, parte, n++); while (usados.has(id)); return id; };
    nuevas.forEach((f, i) => filas.push({ id: viejas[i]?.id || idLibre(), cancion_id: cancionId, ...f }));
    viejas.slice(nuevas.length).forEach((f) => { const { iglesia_id: _i, ...resto } = f; sobran.push({ ...resto, ...vacia }); });
  });
  if (filas.length + sobran.length) revisar(await supabase.from(tabla).upsert([...filas, ...sobran]));
  // Si esto falla no importa: ya no se ven, y el próximo guardado las aprovecha.
  const borrar = () => { const [[campo, valor]] = Object.entries(vacia); return supabase.from(tabla).delete().in("id", sobran.map((f) => f.id)).eq(campo, valor); };
  return sobran.length ? borrar : null;
}

// Deja la base igual a "cancion"; hay = lo que se acaba de leer. Devuelve false si no había nada que cambiar.
// confirmar({ datos, partes: [claves], borradas, orden, letra }): la base ya tiene eso (ver baseAlDia en unirCancion.js).
async function escribirCancion(id, cancion, hay, confirmar) {
  const enBase = new Map(hay.secciones.map((f) => [f.clave, f])), clavesEnBase = Object.keys(hay.cancion.blocks || {});
  const partes = Object.entries(cancion.blocks || {}).map(([clave, b], i) => ({
    clave, etiqueta: b.label, distintivo: b.badge, compases: b.bars || 8, contenido: (b.lines || []).join("\n"), orden: i,
  }));
  const mismoContenido = (p, f) => !!f && mismoDato(f.etiqueta, p.etiqueta) && mismoDato(f.distintivo, p.distintivo) && mismoDato(f.compases || 8, p.compases) && (f.contenido || "") === p.contenido;
  const cambiadas = partes.filter((p) => !mismoContenido(p, enBase.get(p.clave)));
  const soloOrden = igual(partes.map((p) => p.clave), clavesEnBase) ? [] : partes.filter((p) => !cambiadas.includes(p) && enBase.get(p.clave).orden !== p.orden).map((p) => ({ id: enBase.get(p.clave).id, orden: p.orden }));
  const sobran = hay.secciones.filter((f) => !cancion.blocks?.[f.clave]).map((f) => f.id);
  const cambioOrden = !igual(cancion.defaultStructure || [], hay.cancion.defaultStructure || []);
  // De la letra, solo las partes cuyas diapositivas cambiaron.
  const letra = cancion.letra || {}, letraEnBase = hay.cancion.sinDiapositivas ? {} : hay.cancion.letra || {};
  const conLetraNueva = [...new Set([...Object.keys(letra), ...Object.keys(letraEnBase)])].filter((k) => !igual(letra[k] || [], letraEnBase[k] || []));
  // Solo los datos que cambiaron: el título o el tono que otra persona corrigió no se regresan, y Multimedia puede corregir
  // la letra en vivo sin permiso para cambiar los datos de la canción.
  const antes = datosDe(hay.cancion);
  const datos = Object.fromEntries(Object.entries(datosDe(cancion)).filter(([c, v]) => !mismoDato(antes[c], v)));
  const cambioDatos = Object.keys(datos).length > 0;
  // Lo que no cambió ya está en la base.
  confirmar({ datos: !cambioDatos, partes: partes.filter((p) => !cambiadas.includes(p)).map((p) => p.clave), borradas: !sobran.length, orden: !cambioOrden, letra: !conLetraNueva.length });
  if (!cambiadas.length && !soloOrden.length && !sobran.length && !cambioOrden && !conLetraNueva.length && !cambioDatos) return false;
  const guardarOrden = async () => {
    const nuevas = agruparEstructura(cancion.defaultStructure || []).map((f, i) => ({ ...f, orden: i }));
    // -1 veces: no se canta (y las versiones anteriores de la app lo entienden igual).
    const limpiar = await escribirLista("estructura_cancion", id, hay.estructura, { orden: [nuevas, hay.estructura] }, { multiplicador: -1 });
    confirmar({ orden: true });
    await limpiar?.();
  };
  const guardarLetra = async () => {
    const nuevas = letraADiapositivas(letra).map((f, i) => ({ ...f, orden: i })), de = (filas, k) => filas.filter((f) => f.seccion_clave === k);
    const listas = Object.fromEntries([...conLetraNueva, ""].map((k) => [k, [k ? de(nuevas, k) : [], de(hay.diapositivas, k)]]));
    const limpiar = await escribirLista("diapositivas_letra", id, hay.diapositivas, listas, { seccion_clave: "", texto: "" });
    confirmar({ letra: true });
    await limpiar?.();
  };
  await todas([
    escribirPartes(id, { cambiadas, soloOrden, sobran }, enBase, confirmar),
    cambioOrden && guardarOrden(),
    conLetraNueva.length && guardarLetra(),
    cambioDatos && updateCancion(id, datos).then(() => confirmar({ datos: true })),
  ]);
  return true;
}

// Lo que este equipo ya mandó de cada canción: { cuando, borrador, escrita, hecho } (ver baseAlDia en unirCancion.js).
const intentos = new Map();

// Devuelve cómo quedó. comprobando: ya se había guardado y es solo la segunda mirada (ver guardarCancion).
// alEscribir({ antes, despues }): lo que había en la base y lo que se le va a poner encima.
async function escribirYComprobar(id, draft, { alAbrir, desde = 0, userId, esNueva, alConfirmar, alEscribir, comprobando = false }) {
  const previos = comprobando ? [] : (intentos.get(id) || []).filter((x) => x.cuando >= desde);
  let base = null, cancion = draft, guardada = false;
  for (let vuelta = 1; ; vuelta++) {
    let hay;
    try { hay = esNueva && vuelta === 1 ? null : await leerCancion(id); } catch (e) {
      if (guardada) return cancion; // ya se escribió todo: lo que falló fue volver a leer
      throw e;
    }
    const nueva = !hay;
    if (nueva && (guardada || comprobando)) return cancion; // ya había quedado y alguien la borró en este momento
    if (nueva) {
      // Es nueva, o alguien la borró mientras se editaba: se crea (lo escrito no se pierde).
      try { await createCancion({ id, ...datosDe(cancion) }, userId); } catch (e) {
        if (e?.code !== "23505" || vuelta >= VUELTAS) throw e; // 23505: un intento anterior ya la había creado
        continue;
      }
      hay = { cancion: { ...cancion, blocks: {}, letra: {}, defaultStructure: [] }, secciones: [], estructura: [], diapositivas: [] };
    } else {
      // Sin alAbrir (era nueva) y ya está en la base: la creó un intento anterior; lo que no venía de ahí es de otra persona.
      base ||= baseAlDia(alAbrir || {}, previos, hay.cancion);
      cancion = unirCancion(base, cancion, hay.cancion);
    }
    base = hay.cancion;
    const intento = { cuando: Date.now(), borrador: draft, escrita: cancion, hecho: { partes: [] } };
    if (!comprobando) intentos.set(id, [...previos, intento].slice(-5));
    const confirmar = ({ partes = [], ...que }) => {
      intento.hecho = { ...intento.hecho, ...que, partes: [...intento.hecho.partes, ...partes] };
      alConfirmar?.(baseAlDia(alAbrir || {}, [...previos, intento]));
    };
    alEscribir?.({ antes: hay.cancion, despues: cancion });
    try {
      if (!(await escribirCancion(id, cancion, hay, confirmar))) return cancion;
    } catch (e) {
      if (!["choque", "23503"].includes(e?.code) || vuelta >= VUELTAS) throw e; // 23503: la borraron justo ahora; se vuelve a crear
      continue;
    }
    guardada = true;
    if (nueva) base = cancion;
    if (vuelta >= VUELTAS) return cancion;
  }
}

// Un corte de señal de un momento no llega a molestar: se intenta otra vez.
const ESPERAS = [800, 2500];
async function insistir(tarea) {
  for (let intento = 0; ; intento++) {
    try { return await tarea(intento); } catch (e) {
      if (intento >= ESPERAS.length || !esPasajero(e) || (typeof navigator !== "undefined" && navigator.onLine === false)) throw e;
      await new Promise((listo) => setTimeout(listo, ESPERAS[intento]));
    }
  }
}
// Segunda mirada, unos segundos después (también si el guardado se cortó a la mitad): si otra persona guardó en ese mismo
// instante sin alcanzar a ver esto y tapó algo (el orden o una diapositiva), se junta otra vez. Tan poco después no puede ser
// que alguien lo quitara a propósito. No todos los equipos miran al mismo tiempo, para no volver a encimarse.
export const SEGUNDA_MIRADA_MS = [3000, 6000];
const porMirar = new Map(); // canción → { reloj, mirar }
const yaNoMirar = (id) => { const pendiente = porMirar.get(id); clearTimeout(pendiente?.reloj); porMirar.delete(id); return pendiente?.mirar; };
function mirarLuego(id, { antes, despues }) {
  const mirar = () => enFila(id, () => insistir(() => escribirYComprobar(id, despues, { alAbrir: antes, comprobando: true }))).catch(() => {});
  yaNoMirar(id);
  const [desde, hasta] = SEGUNDA_MIRADA_MS;
  porMirar.set(id, { mirar, reloj: setTimeout(() => yaNoMirar(id)?.(), desde + Math.random() * (hasta - desde)) });
}

// Guarda la canción y devuelve cómo quedó en la base (con lo que otras personas hayan cambiado mientras tanto).
// alAbrir: la canción como estaba al abrir el editor (null = es nueva); alAbrir.desde: cuándo se abrió.
// esNueva: seguro que todavía no está en la base (no hace falta ir a ver).
// alConfirmar(base): cada vez que la base confirma un pedazo; base = alAbrir con ese pedazo ya puesto. Si la app se cierra
// ahí, basta con seguir desde esa base (ver cancionesPorSubir.js).
export function guardarCancion(draft, { userId = null, alAbrir = null, esNueva = false, alConfirmar } = {}) {
  const { id } = draft;
  const desde = alAbrir ? alAbrir.desde ?? Date.now() : 0;
  // Lo que cambia esta persona: la diferencia entre lo primero que se leyó y lo primero que se mandó.
  let mio = null;
  const alEscribir = (x) => { mio ||= x; };
  yaNoMirar(id)?.(); // la que faltaba del guardado anterior se hace antes de este
  return enFila(id, async () => {
    try {
      const cancion = await insistir((intento) => escribirYComprobar(id, draft, { alAbrir, desde, userId, esNueva: esNueva && intento === 0, alConfirmar, alEscribir }));
      return { ...cancion, id, hasAttachment: !!draft.hasAttachment };
    } finally {
      if (alAbrir && mio && !sinCambios(mio.antes, mio.despues)) mirarLuego(id, mio);
    }
  });
}

// Para importar y buscar en internet: canciones nuevas, sin id todavía. Devuelve el id. Si la canción se creó pero sus
// partes no entraron, se quita: así, al repetir, no queda una copia vacía.
export async function guardarCancionImportada(draft, userId) {
  const id = idNuevo();
  try { await guardarCancion({ ...draft, id }, { userId, esNueva: true }); } catch (e) {
    await deleteCancion(id).catch(() => {});
    throw e;
  }
  return id;
}
