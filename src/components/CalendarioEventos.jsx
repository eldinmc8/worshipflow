// Vista Calendario de Eventos (pedido de Eldin, 2026-12-10): un mes completo, flechas para pasar de
// mes (o deslizar el dedo), "Hoy" para regresar, puntitos del color del grupo en los días con eventos
// y, abajo, las tarjetas de los eventos del día tocado. Lógica en src/lib/calendarioEventos.js.
import { useAspectoNuevo } from "../lib/aspecto.js";
import { useState, useMemo, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { todayLocal, MONTH_NAMES_FULL } from "../lib/dates.js";
import { DIAS_SEMANA_LUNES, semanasDelMes, eventosDelMesPorDia, diaInicialDelMes, mesMovido } from "../lib/calendarioEventos.js";

const DIAS_LARGOS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const CLAVE_MES = "wf_eventos_mes"; // el mes que se veía, para volver a él al regresar de un evento

function leerMes(hoy) {
  try {
    const g = JSON.parse(sessionStorage.getItem(CLAVE_MES) || "null");
    if (g && Number.isInteger(g.year) && Number.isInteger(g.month)) return g;
  } catch { /* nada */ }
  return { year: hoy.getFullYear(), month: hoy.getMonth() };
}

// Deja el calendario listo para abrirse en el mes y el día de esa fecha (después de importar un calendario).
export function abrirCalendarioEn(iso) {
  const [y, m, d] = String(iso || "").split("-").map(Number);
  if (!y || !m || !d) return;
  try {
    sessionStorage.setItem(CLAVE_MES, JSON.stringify({ year: y, month: m - 1 }));
    sessionStorage.setItem(CLAVE_MES + "_dia", String(d));
  } catch { /* nada */ }
}

export default function CalendarioEventos({ events, ministries = [], renderEvento }) {
  const nuevo = useAspectoNuevo();
  const diaEscrito = (t) => (nuevo ? t : t.toUpperCase());
  const hoy = todayLocal();
  const [mes, setMesState] = useState(() => leerMes(hoy));
  const porDia = useMemo(() => eventosDelMesPorDia(events, mes.year, mes.month), [events, mes]);
  const [diaElegido, setDiaElegido] = useState(() => {
    try { const d = Number(sessionStorage.getItem(CLAVE_MES + "_dia")); if (d) return d; } catch { /* nada */ }
    return diaInicialDelMes(eventosDelMesPorDia(events, mes.year, mes.month), mes.year, mes.month, hoy);
  });
  const semanas = useMemo(() => semanasDelMes(mes.year, mes.month), [mes]);
  const esMesDeHoy = mes.year === hoy.getFullYear() && mes.month === hoy.getMonth();
  const totalMes = Object.values(porDia).reduce((n, l) => n + l.length, 0);

  const elegirDia = (d) => {
    setDiaElegido(d);
    try { sessionStorage.setItem(CLAVE_MES + "_dia", String(d || "")); } catch { /* nada */ }
  };
  const irAMes = (nuevo) => {
    setMesState(nuevo);
    try { sessionStorage.setItem(CLAVE_MES, JSON.stringify(nuevo)); } catch { /* nada */ }
    elegirDia(diaInicialDelMes(eventosDelMesPorDia(events, nuevo.year, nuevo.month), nuevo.year, nuevo.month, hoy));
  };
  const mover = (delta) => irAMes(mesMovido(mes, delta));

  // Deslizar a los lados sobre el calendario cambia de mes.
  const toque = useRef(null);
  const alTocar = (e) => { const t = e.touches[0]; toque.current = { x: t.clientX, y: t.clientY }; };
  const alSoltar = (e) => {
    const ini = toque.current; toque.current = null;
    if (!ini) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - ini.x, dy = t.clientY - ini.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) mover(dx < 0 ? 1 : -1);
  };

  const colorDe = (ev) => (ev.ministryId && ministries.find((m) => m.id === ev.ministryId)?.color) || "var(--wf-brand-accent)";
  const delDia = diaElegido ? porDia[diaElegido] || [] : [];
  const fechaElegida = diaElegido ? new Date(mes.year, mes.month, diaElegido) : null;
  const flecha = { width: 40, height: 40, borderRadius: 14, border: "none", background: "var(--wf-hover)", color: "var(--wf-heading)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 };

  return (
    <div data-tour="eventos-calendario">
      <div data-sin-deslizar-pestana onTouchStart={alTocar} onTouchEnd={alSoltar}
        style={{ background: "var(--wf-card)", borderRadius: 20, boxShadow: "var(--wf-sombra)", padding: "14px 10px 10px", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 4px 10px" }}>
          <button onClick={() => mover(-1)} aria-label="Mes anterior" style={flecha}><ChevronLeft size={20} /></button>
          <div style={{ flex: 1, textAlign: "center", minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: "var(--wf-heading)" }}>{MONTH_NAMES_FULL[mes.month]} {mes.year}</div>
            <div style={{ fontSize: 11.5, color: "var(--wf-muted)" }}>{totalMes === 0 ? "Sin eventos" : `${totalMes} ${totalMes === 1 ? "evento" : "eventos"}`}</div>
          </div>
          <button onClick={() => mover(1)} aria-label="Mes siguiente" style={flecha}><ChevronRight size={20} /></button>
        </div>
        {!esMesDeHoy && (
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
            <button onClick={() => irAMes({ year: hoy.getFullYear(), month: hoy.getMonth() })}
              style={{ fontSize: 12, fontWeight: 700, padding: "5px 14px", borderRadius: 12, border: "1px solid var(--wf-brand-accent)", background: "transparent", color: "var(--wf-brand-accent)", cursor: "pointer", fontFamily: "inherit" }}>
              Hoy
            </button>
          </div>
        )}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2 }}>
          {DIAS_SEMANA_LUNES.map((d) => (
            <div key={d} style={{ textAlign: "center", fontSize: 11, fontWeight: 700, color: "var(--wf-faint)", padding: "2px 0 6px" }}>{d}</div>
          ))}
          {semanas.flat().map((d, i) => {
            if (!d) return <div key={`v${i}`} />;
            const evs = porDia[d] || [];
            const elegido = d === diaElegido;
            const esHoy = esMesDeHoy && d === hoy.getDate();
            return (
              <button key={d} onClick={() => elegirDia(d)} aria-label={`${d} de ${MONTH_NAMES_FULL[mes.month].toLowerCase()}${evs.length ? `, ${evs.length} ${evs.length === 1 ? "evento" : "eventos"}` : ""}`}
                aria-pressed={elegido}
                style={{ height: 48, border: "none", background: "transparent", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-start", gap: 3, padding: "3px 0", fontFamily: "inherit" }}>
                <span style={{ width: 32, height: 32, borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14,
                  fontWeight: evs.length || esHoy ? 800 : 500,
                  background: elegido ? "var(--wf-brand-accent)" : "transparent",
                  color: elegido ? "#fff" : esHoy ? "var(--wf-brand-accent)" : evs.length ? "var(--wf-heading)" : "var(--wf-muted)",
                  boxShadow: esHoy && !elegido ? "inset 0 0 0 2px var(--wf-brand-accent)" : "none" }}>
                  {d}
                </span>
                <span style={{ display: "flex", gap: 3, height: 6 }}>
                  {evs.slice(0, 3).map((ev) => <span key={ev.id} style={{ width: 6, height: 6, borderRadius: 3, background: colorDe(ev) }} />)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {fechaElegida ? (
        <>
          <div style={nuevo ? { fontSize: 19, fontWeight: 800, letterSpacing: "-0.024em", color: "var(--wf-heading)", margin: "22px 4px 10px" } : { fontSize: 13, fontWeight: 700, color: "var(--wf-muted)", marginBottom: 10 }}>
            {diaEscrito(`${DIAS_LARGOS[fechaElegida.getDay()]} ${diaElegido} de ${MONTH_NAMES_FULL[mes.month].toLowerCase()}`)}
          </div>
          {delDia.length === 0
            ? <div style={{ textAlign: "center", color: "var(--wf-faint)", fontSize: 13, padding: "20px 0 40px" }}>No hay eventos este día.</div>
            : delDia.map((ev) => renderEvento(ev))}
        </>
      ) : (
        <div style={{ textAlign: "center", color: "var(--wf-faint)", fontSize: 13, padding: "20px 0 40px" }}>No hay eventos en este mes.</div>
      )}
    </div>
  );
}
