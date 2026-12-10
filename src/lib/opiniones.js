// Opiniones con estrellas (Eldin, 2026-12-10, migración 20261210000000_opiniones.sql). La burbuja de Inicio pide
// 1-5 estrellas y una opinión. Las de 4-5 con permiso quedan pendientes hasta que el super admin las aprueba en la
// Consola; solo las aprobadas salen en la página web (opiniones_publicas, sin sesión). Las de 1-3 nunca salen.
import { supabase } from "./supabaseClient.js";

export const MAX_TEXTO = 600;
export const DIAS_APLAZAR = 30;
export const WHATSAPP_SOPORTE = "https://wa.me/50240544813";
const CLAVE_APLAZADA = "wf-opinion-aplazada-hasta";

export const esPositiva = (estrellas) => estrellas >= 4;

// "Ahora no": no vuelve a salir en este equipo por DIAS_APLAZAR días.
export function aplazadaHasta() {
  try { return Number(localStorage.getItem(CLAVE_APLAZADA)) || 0; } catch { return 0; }
}
export function estaAplazada(ahora = Date.now()) { return aplazadaHasta() > ahora; }
export function aplazar(ahora = Date.now()) {
  try { localStorage.setItem(CLAVE_APLAZADA, String(ahora + DIAS_APLAZAR * 86400000)); } catch { /* sin almacenamiento */ }
}

// Fila que se guarda. Solo se publica si son 4-5 estrellas y la persona dio permiso.
export function armarOpinion({ estrellas, texto, publicar, nombre, iglesia }) {
  const e = Math.round(Number(estrellas));
  if (!(e >= 1 && e <= 5)) throw new Error("Elige de 1 a 5 estrellas");
  const permite = esPositiva(e) && !!publicar;
  return {
    estrellas: e,
    texto: String(texto || "").trim().slice(0, MAX_TEXTO),
    permite_publicar: permite,
    nombre_publico: permite ? String(nombre || "").trim().slice(0, 80) || null : null,
    iglesia_publica: permite ? String(iglesia || "").trim().slice(0, 120) || null : null,
  };
}

export async function puedoOpinar() {
  if (estaAplazada()) return false;
  try {
    const { data, error } = await supabase.rpc("puedo_opinar");
    return !error && data === true;
  } catch { return false; }
}

export async function enviarOpinion(datos) {
  const { error } = await supabase.from("opiniones").insert(armarOpinion(datos));
  if (error && error.code !== "23505") throw error; // 23505 = ya había opinado: lo damos por hecho
}

// Página web: solo las aprobadas. Si falla (o no hay), la sección sigue con los comentarios de TikTok.
export async function opinionesPublicas() {
  try {
    const { data, error } = await supabase.rpc("opiniones_publicas");
    return error || !Array.isArray(data) ? [] : data;
  } catch { return []; }
}

// Consola (super admin): todas, más nuevas primero, con el nombre de la iglesia y del usuario.
export async function listarOpiniones() {
  const { data, error } = await supabase.from("opiniones")
    .select("id, estrellas, texto, permite_publicar, nombre_publico, iglesia_publica, estado, creada_en, iglesia_id, usuario_id")
    .order("creada_en", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function revisarOpinion(id, estado) {
  const { error } = await supabase.from("opiniones").update({ estado, revisada_en: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

// Para la web: "diciembre de 2026".
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const mesDe = (fecha) => { const d = new Date(fecha); return isNaN(d) ? "" : `${MESES[d.getMonth()]} de ${d.getFullYear()}`; };
