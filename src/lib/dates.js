// Utilidades de fecha compartidas entre el prototipo principal y las pantallas de administración
// (ej. el horario de un usuario en Usuarios). Todo se calcula desde fechas reales "YYYY-MM-DD" —
// nunca desde texto libre — y siempre en horario LOCAL: `new Date("YYYY-MM-DD")` la interpreta como
// medianoche UTC, lo que en husos horarios negativos (Guatemala, UTC-6) puede mostrar el día anterior.
export function parseIsoDateLocal(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}
export function todayLocal() {
  const t = new Date();
  return new Date(t.getFullYear(), t.getMonth(), t.getDate());
}
// No basta con comparar el día: si el evento es hoy y ya tiene hora definida, deja de ser "próximo"
// en cuanto esa hora pasa (ej. domingo con dos servicios — el de las 10am no debe seguir apareciendo
// como "el siguiente" hasta medianoche, tiene que ceder el lugar al de la tarde apenas empieza).
export function isUpcoming(ev) {
  const d = parseIsoDateLocal(ev.date);
  if (!d) return true; // sin fecha asignada todavía: se muestra en "Próximos" para que no se pierda de vista
  const today = todayLocal();
  if (d.getTime() !== today.getTime()) return d > today;
  if (!ev.hora) return true; // hoy, sin hora definida: no hay forma de saber si ya pasó, se deja mostrar
  const [hh, mm] = ev.hora.split(":").map(Number);
  const startsAt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh || 0, mm || 0);
  return new Date() < startsAt;
}
export function compareByDay(a, b) {
  const da = parseIsoDateLocal(a.date);
  const db = parseIsoDateLocal(b.date);
  if (!da && !db) return 0;
  if (!da) return 1; // sin fecha: al final
  if (!db) return -1;
  if (da.getTime() !== db.getTime()) return da - db;
  return (a.hora || "").localeCompare(b.hora || ""); // mismo día, ej. dos servicios el domingo: el de más temprano primero
}
export const MONTH_NAMES_FULL = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const MONTH_ABBR = ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"];
export const DOW_LABELS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
export const monthKey = (year, month) => `${year}-${String(month + 1).padStart(2, "0")}`; // month: 0-indexado
export const monthLabelFromKey = (key) => { const [y, m] = key.split("-").map(Number); return `${MONTH_NAMES_FULL[m - 1]} ${y}`; };
export function formatFullDate(iso) {
  const d = parseIsoDateLocal(iso);
  if (!d) return null;
  return `${d.getDate()} de ${MONTH_NAMES_FULL[d.getMonth()].toLowerCase()} de ${d.getFullYear()}`;
}
// Cuadrícula de semanas de un mes cualquiera: domingo primero, celdas vacías (null) antes del día 1
// y después del último día del mes.
export function buildMonthWeeks(year, month) {
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weeks = [];
  let week = new Array(firstDow).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    week.push(d);
    if (week.length === 7) { weeks.push(week); week = []; }
  }
  if (week.length) { while (week.length < 7) week.push(null); weeks.push(week); }
  return weeks;
}

// "19:00" → "7:00 pm" (la hora del evento se elige una sola vez, con el selector de hora).
export function formatHora(hora) {
  if (!hora) return "";
  const [h, m] = String(hora).split(":").map(Number);
  if (Number.isNaN(h)) return "";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
const DIAS_LARGOS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
// Nombre predeterminado de un servicio (pedido de Eldin, 2026-11-20): "Viernes 20 de noviembre · 7:00 pm".
export function tituloAutomatico(iso, hora) {
  const d = parseIsoDateLocal(iso);
  if (!d) return "";
  const h = formatHora(hora);
  return `${DIAS_LARGOS[d.getDay()]} ${d.getDate()} de ${MONTH_NAMES_FULL[d.getMonth()].toLowerCase()}${h ? ` · ${h}` : ""}`;
}
// "Domingo 27 de diciembre" (con el año solo si no es el actual): lo que una persona necesita saber de un culto.
export function fechaConDia(iso, hoy = todayLocal()) {
  const d = parseIsoDateLocal(iso);
  if (!d) return null;
  return `${DIAS_LARGOS[d.getDay()]} ${d.getDate()} de ${MONTH_NAMES_FULL[d.getMonth()].toLowerCase()}${d.getFullYear() === hoy.getFullYear() ? "" : ` de ${d.getFullYear()}`}`;
}
// Lo que se muestra como hora de un evento: la hora elegida; los eventos viejos que solo tenían la
// nota de texto ("Hora o nota", ya quitada) siguen mostrando esa nota.
export function horaDeEvento(ev) {
  return formatHora(ev?.hora) || (ev?.dateLabel || "");
}
