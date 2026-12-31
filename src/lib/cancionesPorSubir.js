// Red de seguridad al guardar canciones (Eldin, 2026-12-30: "que los acordes queden fijos"). Antes de mandar una canción
// se anota en este equipo, y la nota se borra cuando la canción ya está en la base. Si el internet se corta, o se cierra
// la app a medio guardar, la nota se queda y se manda sola al volver la señal o al abrir la app otra vez.
// Cada nota: { borrador, alAbrir, iglesiaId, marca, fallo? }. alAbrir = con qué se compara (se va poniendo al día con cada
// pedazo que la base confirma); fallo = la base la rechazó (ej. sin permiso) y no se insiste.
import { guardarCancion } from "./canciones.js";
import { esPasajero } from "./conexion.js";
import { unirCancion, sinCambios } from "./unirCancion.js";

const clave = (userId) => `worshipflow_canciones_por_subir_${userId}`;
const leer = (userId) => { try { return (userId && JSON.parse(localStorage.getItem(clave(userId)))) || {}; } catch { return {}; } };
function escribir(userId, notas) {
  if (!userId) return false;
  try {
    if (Object.keys(notas).length) localStorage.setItem(clave(userId), JSON.stringify(notas)); else localStorage.removeItem(clave(userId));
    return true;
  } catch { return false; } // sin espacio en el equipo
}
// Cambia (o quita, con null) la nota de una canción. marca: solo si sigue siendo la misma nota, porque mientras se subía
// pudo guardarse otra vez.
function cambiarNota(userId, id, marca, cambio) {
  const { [id]: actual, ...resto } = leer(userId);
  if (!actual || (marca && actual.marca !== marca)) return;
  const nueva = cambio(actual);
  escribir(userId, nueva ? { ...resto, [id]: nueva } : resto);
}

const enCamino = new Set(); // marcas de las que se están subiendo en este momento
// Le falta algo por subir. Si no, es que todo llegó y la app se cerró antes de borrar la nota.
const falta = (nota) => enCamino.has(nota.marca) || !nota.alAbrir || !sinCambios(nota.alAbrir, nota.borrador);
const suyas = (userId, iglesiaId) => Object.values(leer(userId)).filter((n) => !n.iglesiaId || !iglesiaId || n.iglesiaId === iglesiaId);

// Devuelve cómo quedó en la base, o null si mientras subía se volvió a guardar (vale la más nueva, que viene detrás).
async function subir(nota, userId, esNueva = false) {
  const { id } = nota.borrador;
  enCamino.add(nota.marca);
  try {
    const cancion = await guardarCancion(nota.borrador, {
      userId, alAbrir: nota.alAbrir, esNueva,
      alConfirmar: (base) => cambiarNota(userId, id, null, (n) => ({ ...n, alAbrir: { ...base, desde: n.alAbrir?.desde ?? 0 } })),
    });
    cambiarNota(userId, id, nota.marca, () => null);
    return leer(userId)[id] ? null : cancion;
  } finally { enCamino.delete(nota.marca); }
}

// Con muy mala señal no se deja a la persona esperando: ya está anotada y se sigue subiendo sola.
export const ESPERA_MAXIMA_MS = 12000;

// Guarda una canción. Devuelve { cancion, pendiente }. cancion: cómo quedó (null = ya viene detrás otro guardado más
// nuevo). pendiente: quedó en este equipo y se sube después. Si la base la rechaza (sin permiso, tope del plan) o no se
// pudo anotar en el equipo, falla como cualquier guardado.
// alSubir(cancion): terminó de subir una que se había contestado como pendiente; alFallar(nota, error): la rechazaron.
export function guardarSinPerder(cancion, { userId = null, iglesiaId = null, alAbrir = null, esNueva = false, alSubir, alFallar } = {}) {
  const { id } = cancion;
  // Si ya había algo sin subir de esta canción, se junta con eso; se sigue comparando con la base de aquella vez.
  const previa = leer(userId)[id];
  const borrador = previa && alAbrir ? unirCancion(alAbrir, cancion, previa.borrador) : cancion;
  const base = previa ? previa.alAbrir : alAbrir && { ...alAbrir, desde: alAbrir.desde ?? Date.now() };
  const nota = { borrador, alAbrir: base, iglesiaId, marca: `${Date.now()}-${Math.random()}` };
  const anotada = escribir(userId, { ...leer(userId), [id]: nota });
  let respondido = false, reloj;
  const subida = subir(nota, userId, esNueva && !previa).then(
    (final) => { if (respondido && final) alSubir?.(final); return { cancion: final, pendiente: false }; },
    (e) => {
      if (anotada && esPasajero(e)) return { cancion: borrador, pendiente: true };
      if (respondido) { cambiarNota(userId, id, nota.marca, (n) => ({ ...n, fallo: true })); alFallar?.(nota, e); return null; }
      cambiarNota(userId, id, nota.marca, () => previa || null);
      throw e;
    });
  if (!anotada) return subida;
  const espera = new Promise((listo) => { reloj = setTimeout(() => { respondido = true; listo({ cancion: borrador, pendiente: true }); }, ESPERA_MAXIMA_MS); });
  return Promise.race([subida, espera]).finally(() => clearTimeout(reloj));
}

// Manda todo lo que quedó anotado. conFallo: también lo que la base rechazó antes (al abrir la app se prueba otra vez).
let subiendo = false;
export async function subirPendientes({ userId, iglesiaId, conFallo = false, alSubir, alFallar }) {
  if (subiendo || (typeof navigator !== "undefined" && navigator.onLine === false)) return;
  subiendo = true;
  try {
    for (const nota of suyas(userId, iglesiaId)) {
      const { id } = nota.borrador;
      if (enCamino.has(nota.marca) || (nota.fallo && !conFallo)) continue;
      if (!falta(nota)) { cambiarNota(userId, id, nota.marca, () => null); continue; }
      try {
        const final = await subir(nota, userId);
        if (final) alSubir?.(final);
      } catch (e) {
        if (esPasajero(e)) return; // todavía no hay señal: se prueba al rato
        cambiarNota(userId, id, nota.marca, (n) => ({ ...n, fallo: true }));
        alFallar?.(nota, e);
      }
    }
  } finally { subiendo = false; }
}

// La biblioteca con lo que este equipo todavía no sube encima. alDia: viene de la base ahora mismo (y no de la copia para
// cuando no hay internet, que puede ser más vieja que lo anotado).
export function conLoPorSubir(biblioteca, { userId, iglesiaId, alDia = true }) {
  const notas = suyas(userId, iglesiaId).filter(falta);
  if (!notas.length) return biblioteca;
  const canciones = new Map(biblioteca.map((c) => [c.id, c]));
  const todas = leer(userId);
  notas.forEach((nota) => {
    const { id } = nota.borrador, actual = canciones.get(id);
    let { borrador } = nota;
    if (alDia && actual && nota.alAbrir) {
      // Lo que se ve (y lo que se abre para editar) ya trae lo de las demás personas: la nota se pone al día igual.
      borrador = { ...unirCancion(nota.alAbrir, borrador, actual), hasAttachment: actual.hasAttachment };
      todas[id] = { ...nota, borrador, alAbrir: { ...actual, desde: Date.now() } };
    }
    canciones.set(id, borrador);
  });
  if (alDia) escribir(userId, todas);
  return [...canciones.values()];
}

// Se borró la canción, o la persona descartó lo que no se pudo subir.
export function olvidarPendientes(userId, ids) {
  ids.forEach((id) => cambiarNota(userId, id, null, () => null));
}
