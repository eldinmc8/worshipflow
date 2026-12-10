// Calendario por mes de la pantalla Eventos (pedido de Eldin, 2026-12-10). Lógica sin pantalla:
// semanas que empiezan en lunes, eventos de cada día y qué día queda marcado al abrir un mes.
import { parseIsoDateLocal } from "./dates.js";

export const DIAS_SEMANA_LUNES = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];

// Cuadrícula del mes: lunes primero; null = casilla vacía antes del 1 o después del último día.
export function semanasDelMes(year, month) {
  const primero = (new Date(year, month, 1).getDay() + 6) % 7; // lunes = 0
  const dias = new Date(year, month + 1, 0).getDate();
  const semanas = [];
  let semana = new Array(primero).fill(null);
  for (let d = 1; d <= dias; d++) {
    semana.push(d);
    if (semana.length === 7) { semanas.push(semana); semana = []; }
  }
  if (semana.length) { while (semana.length < 7) semana.push(null); semanas.push(semana); }
  return semanas;
}

// { día: [eventos ordenados por hora] } solo del mes pedido. Los eventos sin fecha no salen.
export function eventosDelMesPorDia(events, year, month) {
  const map = {};
  (events || []).forEach((ev) => {
    const d = parseIsoDateLocal(ev.date);
    if (!d || d.getFullYear() !== year || d.getMonth() !== month) return;
    (map[d.getDate()] = map[d.getDate()] || []).push(ev);
  });
  Object.values(map).forEach((l) => l.sort((a, b) => (a.hora || "").localeCompare(b.hora || "")));
  return map;
}

// Día que queda marcado al llegar a un mes: hoy si es el mes de hoy; si no, el primer día con eventos;
// si el mes no tiene eventos, ninguno (null).
export function diaInicialDelMes(porDia, year, month, hoy) {
  if (hoy.getFullYear() === year && hoy.getMonth() === month) return hoy.getDate();
  const dias = Object.keys(porDia).map(Number).sort((a, b) => a - b);
  return dias.length ? dias[0] : null;
}

export function mesMovido({ year, month }, delta) {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

const CLAVE_VISTA = "wf_eventos_vista";
export function leerVistaEventos() {
  try { return localStorage.getItem(CLAVE_VISTA) === "calendario" ? "calendario" : "lista"; } catch { return "lista"; }
}
export function guardarVistaEventos(v) {
  try { localStorage.setItem(CLAVE_VISTA, v); } catch { /* sin almacenamiento: no pasa nada */ }
}
