// Asistente "¿Qué hago por ti?": la conversación con la función `ayudante` (la IA que entiende la frase) y lo que se
// recuerda en este equipo: si la iglesia ya lo tiene y cómo le dicen aquí a la gente y a los puestos ("Chepe", "voz").
import { callUsersFunction } from "./supabaseClient.js";

const leer = (llave) => { try { return JSON.parse(localStorage.getItem(llave)); } catch { return null; } };
const anotar = (llave, valor) => { try { localStorage.setItem(llave, JSON.stringify(valor)); } catch { /* sin espacio: no se recuerda, nada más */ } };
const DIA = 24 * 60 * 60 * 1000;

// ---------------- ¿Esta iglesia ya lo tiene? ----------------
// Al abrirlo a todas las iglesias, subir el número: así nadie se queda una semana con el "no" guardado.
// 2027-01-02: abierto a todas (2).
const llaveTiene = (iglesia) => `wf_ayudante_2_${iglesia}`;
function recordado(iglesia) {
  const r = leer(llaveTiene(iglesia));
  return r && Date.now() - r.en < (r.si ? DIA : 7 * DIA) ? r.si : null;
}
const recordar = (iglesia, si) => anotar(llaveTiene(iglesia), { si, en: Date.now() });

// Lo que ya se sabe, sin esperar: para que la barra no aparezca de golpe cuando la pantalla ya está puesta.
export const yaTieneAyudante = (iglesia) => !!iglesia && recordado(iglesia) === true;
export async function tieneAyudante(iglesia) {
  const r = recordado(iglesia);
  if (r !== null) return r;
  const { activo } = await callUsersFunction("ayudante", { modo: "estado" });
  recordar(iglesia, activo === true);
  return activo === true;
}

// ---------------- Pedir ----------------
// { pasos, uso }. Si falla, el mensaje del error ya es para leerlo (y trae .datos.uso si se sabe cuántos quedan).
export async function entenderFrase(frase, hoy, iglesia) {
  try {
    return await callUsersFunction("ayudante", { frase, hoy });
  } catch (e) {
    if (e.datos?.activo === false) recordar(iglesia, false);
    throw e;
  }
}

// ---------------- Cómo le dicen aquí ----------------
const llaveApodos = (iglesia) => `wf_ayudante_apodos_${iglesia}`;
export function leerApodos(iglesia) {
  const a = leer(llaveApodos(iglesia));
  return { personas: { ...a?.personas }, puestos: { ...a?.puestos } };
}
export function recordarApodos(iglesia, nuevos) {
  if (!Object.keys(nuevos.personas).length && !Object.keys(nuevos.puestos).length) return;
  const a = leerApodos(iglesia);
  anotar(llaveApodos(iglesia), { personas: { ...a.personas, ...nuevos.personas }, puestos: { ...a.puestos, ...nuevos.puestos } });
}
