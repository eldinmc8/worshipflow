// Días en vivo del plan Gratis (planes nuevos, Eldin 2026-12-28). La base cuenta y decide (migración
// 20261228000100_planes_2027.sql, wf_dias_en_vivo / mis_dias_en_vivo): un día cuenta cuando la transmisión de
// verdad suma 15 minutos o más, varios cultos el mismo día cuentan como uno y explorar la consola no cuenta. Sin
// días libres, la base pone sola la transmisión en práctica (marca de agua). Aquí solo se pregunta antes de empezar.
import { supabase } from "./supabaseClient.js";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// ¿Esta iglesia tiene límite de días en vivo? (solo Gratis en los planes nuevos; las iglesias de antes, nunca)
export const tieneLimiteDias = (plan) => plan?.limites?.dias_en_vivo != null;
// ¿La base ya sabe de la práctica? (la columna existe desde la migración; antes no se manda para no romper nada)
export const baseConPractica = (plan) => !!plan?.limites && Object.prototype.hasOwnProperty.call(plan.limites, "dias_en_vivo");

// Qué hacer al tocar "Iniciar": "culto" sin preguntar, o "preguntar" (quedan días o ya no quedan).
export function decidirInicio(dias) {
  if (!dias || dias.limite == null || dias.hoy_cuenta) return "culto";
  return "preguntar";
}

export async function consultarDiasEnVivo() {
  try {
    const { data, error } = await supabase.rpc("mis_dias_en_vivo");
    return error ? null : data;
  } catch {
    return null;
  }
}

// Transmisiones de prueba de una iglesia sin plan (Eldin, 2027-01-01; migración 20270101000000_practicas_sin_plan.sql):
// { limite: 2, usadas, quedan } o null si no se pudo saber (entonces se deja ensayar, como antes).
export async function consultarPracticas() {
  try {
    const { data, error } = await supabase.rpc("mis_practicas");
    return error || !data || typeof data.quedan !== "number" ? null : data;
  } catch {
    return null;
  }
}

export function textoPracticas(p) {
  const q = p?.quedan ?? 0;
  const lim = p?.limite ?? 2;
  if (q <= 0) return `Ya usaste tus ${lim} transmisiones de prueba.`;
  return q === lim ? `Tienes ${lim} transmisiones de prueba en modo práctica.` : q === 1 ? `Te queda 1 de tus ${lim} transmisiones de prueba.` : `Te quedan ${q} de tus ${lim} transmisiones de prueba.`;
}

export function textoQuedan(dias) {
  const q = dias?.quedan ?? 0;
  const lim = dias?.limite ?? 2;
  return q === 1 ? `Te queda 1 de tus ${lim} días en vivo de este mes.` : `Te quedan ${q} de tus ${lim} días en vivo de este mes.`;
}

// "el 1 de enero": cuándo vuelven los días (primer día del mes siguiente).
export function cuandoVuelven(hoy = new Date()) {
  const siguiente = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);
  return `el 1 de ${MESES[siguiente.getMonth()]}`;
}
