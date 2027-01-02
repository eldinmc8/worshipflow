// Inicio: lo que le toca a cada quien esta semana, estadísticas y accesos rápidos. Separada de PrototipoWorshipFlow.jsx el 2026-11-02 sin cambiar el código.
import PrepararCulto, { useRecordadoPreparar } from "../components/PrepararCulto.jsx";
import PrimerCulto from "../components/PrimerCulto.jsx";
import { pasosPrepararCulto } from "../lib/prepararCulto.js";
import { fechaConDia, parseIsoDateLocal, isUpcoming, compareByDay, todayLocal, buildMonthWeeks, MONTH_NAMES_FULL, DOW_LABELS } from "../lib/dates.js";
import { useState, useMemo } from "react";
import { Bell, ChevronUp, ChevronDown, ChevronRight, Music, Users, Calendar, X, ChevronLeft, Heart, Radio, Smartphone, ClipboardCheck } from "lucide-react";
import { misProximosServicios, cancionesParaEnsayar, companeros, indicaciones, necesitaAtencion, atencionParaInicio, estaSemana, cuandoEs } from "../lib/inicio.js";
import { acordeEn } from "../lib/preferencias.js";
import { useAspectoNuevo } from "../lib/aspecto.js";
import { AvisoPrueba, ProbarProyeccion } from "../components/PruebaPlan.jsx";
import BurbujaOpinion from "../components/BurbujaOpinion.jsx";
import CultoInicio, { EnVivoInicio } from "../components/CultoInicio.jsx";
import { esApple } from "../lib/pantallaTelefono.js";
import { EVENTO_LIBRE, textoEnsayo, quienDirigeAlabanza, iconGhost, ghostToggleBtn, DEFAULT_COVERS, ModalShell, EncabezadoPestana } from "./compartido.jsx";

// ---------------- INICIO ----------------
function greetingWord() {
  const h = new Date().getHours();
  if (h < 12) return "Buenos días";
  if (h < 19) return "Buenas tardes";
  return "Buenas noches";
}

function StatCard({ icon: Icon, label, value, onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={onClick ? "hoverable" : undefined} style={{ flex: 1, background: "var(--wf-card)", border: "none", borderRadius: 20, boxShadow: "var(--wf-sombra)", padding: "14px 16px", display: "flex", alignItems: "center", gap: 10, minWidth: 0, textAlign: "left", cursor: onClick ? "pointer" : "default" }}>
      <div style={{ width: 34, height: 34, borderRadius: 14, background: "var(--wf-hover)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <Icon size={16} color="#2F5FA8" />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 17, fontWeight: 800, color: "var(--wf-text)", lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 11.5, color: "var(--wf-faint)", marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</div>
      </div>
    </Tag>
  );
}

// Agrupa eventos por día del mes REAL que se está viendo (year/month reales, no todo el historial junto
// — dos eventos en el mismo día-del-mes pero meses distintos ya no chocan en la misma celda).
function eventsByDay(events, year, month) {
  const map = {};
  events.forEach((ev) => {
    const d = parseIsoDateLocal(ev.date);
    if (!d || d.getFullYear() !== year || d.getMonth() !== month) return;
    (map[d.getDate()] = map[d.getDate()] || []).push(ev);
  });
  // Con dos servicios el mismo día (ej. domingo AM/PM), que el más temprano salga primero en el
  // selector — no en el orden en que hayan llegado de la base de datos.
  Object.values(map).forEach((list) => list.sort((a, b) => (a.hora || "").localeCompare(b.hora || "")));
  return map;
}

function nextUpcomingEvent(events, liveEventId) {
  if (liveEventId) return events.find((e) => e.id === liveEventId);
  return events
    .filter((ev) => isUpcoming(ev))
    .slice()
    .sort(compareByDay)[0];
}

// Tarjeta NO bloqueante (a diferencia del aviso de "cargos sin confirmar") — se puede cerrar y no
// insiste hasta dentro de unos días (ver el efecto que decide mostrar avisoPush, más arriba). Dos
// variantes: con permiso bloqueado por el navegador se explica cómo desbloquearlo en vez de ofrecer
// un botón que ya no serviría de nada (volver a pedir permiso mientras está "denied" no hace nada).
function AvisoActivarPush({ estado, onActivar, onCerrar }) {
  const [activando, setActivando] = useState(false);
  const nuevo = useAspectoNuevo();
  const bloqueado = estado.permiso === "denied";
  const activar = async () => {
    setActivando(true);
    try { await onActivar(); } finally { setActivando(false); }
  };
  if (nuevo) {
    // Solo los pasos de este equipo: en un iPhone no hacen falta los de Android.
    const pasos = esApple() ? <>En tu teléfono: <b>Ajustes → WorshipFlow → Notificaciones</b> y actívalas.</>
      : window.innerWidth < 768 ? <>Toca el candado junto a la dirección → <b>Permisos → Notificaciones → Permitir</b>.</>
      : <>Haz clic en el ícono junto a la dirección → <b>Notificaciones → Permitir</b>, y recarga la página.</>;
    return (
      <div className="wf-tarjeta wf-aviso-inicio">
        <span aria-hidden="true" className="wf-icono" style={{ "--c": "var(--wf-brand-accent)" }}><Bell size={20} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{bloqueado ? "Tus notificaciones están bloqueadas" : "Entérate a tiempo"}</b>
          <div>{bloqueado ? pasos : "Te avisamos cuando te asignen algo o se acerque un culto."}</div>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            {!bloqueado && <button type="button" className="wf-pastilla" onClick={activar} disabled={activando} style={{ background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", opacity: activando ? 0.6 : 1 }}>{activando ? "Activando…" : "Activar"}</button>}
            <button type="button" className="wf-pastilla" onClick={onCerrar}>{bloqueado ? "Entendido" : "Ahora no"}</button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="screen-enter" style={{ display: "flex", gap: 12, alignItems: "flex-start", background: "var(--wf-active-bg)", border: "1px solid var(--wf-brand-accent)", borderRadius: 18, padding: "14px 16px", marginBottom: 16, flexShrink: 0 }}>
      <div style={{ width: 34, height: 34, borderRadius: 14, background: "var(--wf-card)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <Bell size={16} color="var(--wf-brand-accent)" />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--wf-text)" }}>{bloqueado ? "Tus notificaciones están bloqueadas" : "Actívalas y no te pierdas nada"}</div>
        {bloqueado ? (
          <div style={{ fontSize: 12, color: "var(--wf-text-2)", marginTop: 3, lineHeight: 1.5 }}>
            Tu navegador no deja mandarte avisos todavía.
            <br />• <b>Android (Chrome):</b> toca el candado junto a la dirección → Permisos → Notificaciones → Permitir.
            <br />• <b>iPhone con la app instalada:</b> Ajustes del iPhone → WorshipFlow → Notificaciones → Activar.
            <br />• <b>Computadora (Chrome o Edge):</b> clic en el ícono junto a la dirección → Notificaciones → Permitir, y recarga la página.
          </div>
        ) : (
          <div style={{ fontSize: 12, color: "var(--wf-text-2)", marginTop: 3, lineHeight: 1.5 }}>No tienes las notificaciones activadas en este dispositivo. Te avisamos cuando te asignen algo o se acerque un evento.</div>
        )}
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          {!bloqueado && (
            <button onClick={activar} disabled={activando} style={{ background: "var(--wf-brand-accent)", border: "none", borderRadius: 12, padding: "8px 14px", fontSize: 12.5, fontWeight: 700, color: "var(--wf-brand-primary)", cursor: "pointer", opacity: activando ? 0.6 : 1 }}>
              {activando ? "Activando…" : "Activar notificaciones"}
            </button>
          )}
          <button onClick={onCerrar} style={{ background: "none", border: "none", fontSize: 12.5, fontWeight: 600, color: "var(--wf-faint)", cursor: "pointer", padding: "8px 4px" }}>
            {bloqueado ? "Entendido" : "Ahora no"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------- INICIO ----------------
// Pantalla de inicio personal (pedido de Eldin, 2026-10-09): "lo que me toca a mí" en vez de un
// calendario de la iglesia. Cada sección aparece solo si aplica a esta persona — un músico ve qué
// ensayar, alguien de limpieza ve sus indicaciones, un administrador ve lo que falta. Toda la lógica
// vive en src/lib/inicio.js (con pruebas). Pensada también para adultos mayores: letra más grande,
// textos oscuros, nada que se deslice de lado y botones con palabras, no solo íconos.

function TituloSeccion({ children, derecha }) {
  if (useAspectoNuevo()) return <div className="wf-seccion"><h2>{children}</h2>{derecha}</div>;
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, margin: "16px 4px 6px" }}>
      <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.02em", color: "var(--wf-heading)" }}>{children}</span>
      {derecha}
    </div>
  );
}

function BotonVerMas({ abierto, restantes, onClick }) {
  const nuevo = useAspectoNuevo();
  return (
    <button onClick={onClick} className={nuevo ? "wf-renglon-mas" : undefined} style={nuevo ? undefined : { display: "flex", alignItems: "center", justifyContent: "center", gap: 4, width: "100%", padding: "8px 12px", border: "none", borderTop: "1px solid var(--wf-divider)", background: "transparent", fontSize: 13, fontWeight: 700, color: "#2F5FA8", cursor: "pointer" }}>
      {abierto ? <>Ver menos <ChevronUp size={15} /></> : <>Ver {restantes} más <ChevronDown size={15} /></>}
    </button>
  );
}

function TarjetaInicio({ children, style }) {
  const nuevo = useAspectoNuevo();
  return <div style={{ background: "var(--wf-card)", borderRadius: nuevo ? 22 : 18, boxShadow: "var(--wf-sombra)", overflow: "hidden", ...style }}>{children}</div>;
}

function Iniciales({ nombre, fondo = "var(--wf-hover)", color = "var(--wf-text)" }) {
  const ini = (nombre || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  return <span style={{ width: 36, height: 36, borderRadius: 18, background: fondo, color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{ini}</span>;
}

export function InicioView({ events, library, ministries = [], myUserId, myName, favoritesCount, memberCount, liveEventId, liveLibre, onSelectEvent, onGoLive, onGoToTeam, onOpenSong, isCompact, canSeeCanciones, teamName, avisoPush, onActivarPush, onOcultarPush, puedeVerPendientes, onControlRemoto = null, llevoDesdeAqui = false, onProbarProyeccion = null, onProyectar = null, eligiendoDonde = false, slidesDeCulto = null, liveStyle = null, preparar = null, ayudante = null, porRevisar = null }) {
  const nuevo = useAspectoNuevo();
  const liveEvent = liveLibre ? EVENTO_LIBRE : events.find((e) => e.id === liveEventId);
  // "Prepara tu próximo culto" (Eldin, 2026-12-20): solo para el administrador de una iglesia nueva (en prueba).
  // Mientras se ve, Inicio esconde lo que estorba al empezar: el aviso de notificaciones, "Necesita tu atención"
  // (los "falta" del culto de ejemplo) y "Esta semana no tienes servicio asignado".
  const [recordadoPreparar, marcarPreparar] = useRecordadoPreparar(preparar?.iglesiaId, !!liveEvent);
  const datosPreparar = useMemo(() => (preparar ? pasosPrepararCulto({ library, events, esComputadora: !isCompact, telefonoProyecta: isCompact, recordado: recordadoPreparar, enVivo: !!liveEvent }) : null), [preparar, library, events, isCompact, recordadoPreparar, liveEvent]);
  const preparando = !!datosPreparar && !recordadoPreparar.oculta && datosPreparar.pasos.some((p) => !p.hecho);
  // En el teléfono, lo primero es ver su culto en la pantalla (PrimerCulto.jsx). Sin nada que mostrar, la lista de pasos.
  const eventoPreparar = preparando && isCompact ? datosPreparar.evento : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const slidesPreparar = useMemo(() => (eventoPreparar && slidesDeCulto ? slidesDeCulto(eventoPreparar) : []), [eventoPreparar, library]);
  const [showFavorites, setShowFavorites] = useState(false);
  const [verMes, setVerMes] = useState(false);
  const [verEquipo, setVerEquipo] = useState(false);
  // Listas largas de Inicio: solo 3 a la vista y "Ver más" para desplegar el resto (pedido de Eldin).
  const [verTodaAtencion, setVerTodaAtencion] = useState(false);
  const [verTodasFechas, setVerTodasFechas] = useState(false);
  const [verTodasCanciones, setVerTodasCanciones] = useState(false);
  const favoriteSongs = library.filter((s) => s.favorite);
  const [dayEventsPicker, setDayEventsPicker] = useState(null);
  const today = todayLocal();
  const [viewedMonth, setViewedMonth] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const isViewingCurrentMonth = viewedMonth.year === today.getFullYear() && viewedMonth.month === today.getMonth();
  const changeMonth = (delta) => setViewedMonth(({ year, month }) => {
    const d = new Date(year, month + delta, 1);
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const weeks = useMemo(() => buildMonthWeeks(viewedMonth.year, viewedMonth.month), [viewedMonth]);
  const byDay = useMemo(() => eventsByDay(events, viewedMonth.year, viewedMonth.month), [events, viewedMonth]);
  const eventsThisMonth = Object.values(byDay).reduce((acc, list) => acc + list.length, 0);
  const nextEvent = useMemo(() => nextUpcomingEvent(events, liveEventId), [events, liveEventId]);
  const nextDate = nextEvent ? parseIsoDateLocal(nextEvent.date) : null;

  const misServicios = useMemo(() => misProximosServicios(events, myUserId, library), [events, myUserId, library]);
  const proximo = misServicios[0] || null;
  const ev = proximo?.event || null;
  const cargos = proximo?.cargos || [];
  const canciones = useMemo(() => (ev ? cancionesParaEnsayar(ev, myUserId, library) : []), [ev, myUserId, library]);
  const equipo = useMemo(() => (ev ? companeros(ev, myUserId, library) : []), [ev, myUserId, library]);
  const notas = useMemo(() => (ev ? indicaciones(ev, myUserId, ministries, library) : []), [ev, myUserId, ministries, library]);
  const atencion = useMemo(() => (puedeVerPendientes ? atencionParaInicio(necesitaAtencion(events, library)) : []), [puedeVerPendientes, events, library]);
  const semana = useMemo(() => estaSemana(events, myUserId, library), [events, myUserId, library]);
  const esAlabanza = cargos.some((c) => c.tipo === "rol");
  const fechaEv = ev ? parseIsoDateLocal(ev.date) : null;
  const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const DIAS_CORTOS = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"];
  const fechaLarga = (d, hora) => d ? `${DIAS[d.getDay()][0].toUpperCase()}${DIAS[d.getDay()].slice(1)} ${d.getDate()} de ${MONTH_NAMES_FULL[d.getMonth()].toLowerCase()}${hora ? ` · ${hora.slice(0, 5)}` : ""}` : "Sin fecha";
  const fechaCorta = (d) => d ? `${DIAS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTH_NAMES_FULL[d.getMonth()].slice(0, 3).toLowerCase()}` : "Sin fecha";
  const abrirDia = (dia) => {
    if (dia.eventos.length === 1) onSelectEvent(dia.eventos[0].id);
    else if (dia.eventos.length > 1) setDayEventsPicker(dia.eventos);
  };

  const tarjetaEquipo = equipo.length > 0 && (
    <TarjetaInicio style={{ padding: 16, marginTop: 12 }}>
      <div style={nuevo ? { fontSize: 15, fontWeight: 700, letterSpacing: "-0.01em", color: "var(--wf-heading)", marginBottom: 10 } : { fontSize: 12, fontWeight: 800, letterSpacing: 0.4, color: "var(--wf-muted)", marginBottom: 8 }}>{nuevo ? (esAlabanza ? "Tu equipo" : "Con quién te toca") : esAlabanza ? "TU EQUIPO" : "CON QUIÉN TE TOCA"}</div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ display: "flex", flexShrink: 0 }}>
          {equipo.slice(0, 3).map((p, i) => (
            <span key={`${p.nombre}-${i}`} style={{ marginLeft: i ? -8 : 0, borderRadius: 18, border: "2px solid var(--wf-card)", display: "flex" }}>
              <Iniciales nombre={p.nombre} fondo={p.lead ? "var(--wf-brand-primary)" : "var(--wf-hover)"} color={p.lead ? "var(--wf-on-brand-primary)" : "var(--wf-text)"} />
            </span>
          ))}
        </span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 14, color: "var(--wf-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {equipo[0].nombre.split(" ")[0]}{equipo.length > 1 ? ` y ${equipo.length - 1} más` : ""}
        </span>
        <button onClick={() => setVerEquipo(true)} style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 6, background: "var(--wf-hover)", color: "var(--wf-text)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "8px 12px", fontSize: 13.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
          <Users size={15} /> Ver equipo
        </button>
      </div>
    </TarjetaInicio>
  );

  const tarjetaServicio = ev ? (
    <>
    {/* Toda la tarjeta lleva al culto (pedido de Eldin, 2026-10-11); el equipo va en su propia
        tarjeta aparte, abajo, con su botón "Ver equipo". */}
    <div role="button" tabIndex={0} onClick={() => onSelectEvent(ev.id)} onKeyDown={(e) => { if (e.key === "Enter") onSelectEvent(ev.id); }} aria-label={`Ver el culto: ${ev.title}`} style={{ cursor: "pointer" }}>
    <TarjetaInicio style={{ padding: 20, borderRadius: 20, background: "var(--wf-brand-primary)", color: "var(--wf-on-brand-primary)", boxShadow: "none" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", color: esAlabanza ? "#F0B86E" : "#7FD3BF" }}>{esAlabanza ? "TU PRÓXIMO SERVICIO" : "TU PRÓXIMO TURNO"}</span>
        {cuandoEs(ev.date) && <span style={{ fontSize: 12.5, fontWeight: 700, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", padding: "4px 10px", borderRadius: 10 }}>{cuandoEs(ev.date)}</span>}
      </div>
      <div style={{ marginTop: 10, color: "var(--wf-on-brand-primary)", display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 21, fontWeight: 700, lineHeight: 1.25, letterSpacing: "-0.025em" }}>{fechaLarga(fechaEv, ev.hora)}</div>
          <div style={{ fontSize: 14, color: "color-mix(in srgb, var(--wf-on-brand-primary) 72%, transparent)", marginTop: 2 }}>{ev.title}</div>
        </div>
        <ChevronRight size={22} color="color-mix(in srgb, var(--wf-on-brand-primary) 72%, transparent)" style={{ flexShrink: 0 }} />
      </div>
      <div style={{ fontSize: 16, color: "var(--wf-on-brand-primary)", marginTop: 12, paddingTop: 12, borderTop: "1px solid color-mix(in srgb, var(--wf-on-brand-primary) 14%, transparent)" }}>Te toca: <b>{cargos.map((c) => c.nombre).join(", ")}</b></div>
      {esAlabanza && textoEnsayo(ev) && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 15, color: "var(--wf-on-brand-primary)" }}>
          <Music size={17} color="#7FD3BF" style={{ flexShrink: 0 }} />
          <span>Ensayo: <b>{textoEnsayo(ev)}</b></span>
        </div>
      )}
      {esAlabanza && (ev.notaAlabanza || "").trim() && (
        <div style={{ marginTop: 12, background: "color-mix(in srgb, var(--wf-on-brand-primary) 10%, transparent)", borderRadius: 14, padding: "12px 14px" }}>
          <div style={{ fontSize: 15, color: "var(--wf-on-brand-primary)", whiteSpace: "pre-line", lineHeight: 1.5 }}>{ev.notaAlabanza}</div>
          {quienDirigeAlabanza(ev) && <div style={{ fontSize: 13, color: "color-mix(in srgb, var(--wf-on-brand-primary) 72%, transparent)", marginTop: 6 }}>— {quienDirigeAlabanza(ev).n}, dirige la alabanza</div>}
        </div>
      )}
    </TarjetaInicio>
    </div>
      {tarjetaEquipo}
    </>
  ) : preparando ? null : (
    <TarjetaInicio style={{ padding: 18 }}>
      <div style={{ fontSize: 17, fontWeight: 700, color: "var(--wf-text)" }}>Esta semana no tienes servicio asignado</div>
      {nextEvent ? (
        <button onClick={() => onSelectEvent(nextEvent.id)} style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", background: "var(--wf-hover)", border: "none", borderRadius: 14, padding: "12px 14px", cursor: "pointer" }}>
          <Calendar size={18} color="var(--wf-brand-accent)" />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 13, color: "var(--wf-muted)" }}>Próximo servicio de la iglesia</span>
            <span style={{ display: "block", fontSize: 15, fontWeight: 700, color: "var(--wf-text)" }}>{fechaLarga(nextDate, nextEvent.hora)}</span>
          </span>
          <ChevronRight size={18} color="var(--wf-faint)" />
        </button>
      ) : <div style={{ fontSize: 14, color: "var(--wf-muted)", marginTop: 6 }}>No hay servicios próximos en el calendario.</div>}
    </TarjetaInicio>
  );

  // "Canciones de hoy / de mañana / del domingo": el título dice para cuándo son.
  const tituloCanciones = (() => {
    const cuando = ev ? cuandoEs(ev.date) : null;
    if (cuando === "hoy") return "Canciones de hoy";
    if (cuando === "mañana") return "Canciones de mañana";
    return fechaEv ? `Canciones del ${DIAS[fechaEv.getDay()]}` : "Canciones para ensayar";
  })();
  const seccionCanciones = canciones.length > 0 && (
    <>
      <TituloSeccion derecha={<span style={{ fontSize: 13, color: "var(--wf-muted)" }}>{canciones.length} {canciones.length === 1 ? "canción" : "canciones"}</span>}>{tituloCanciones}</TituloSeccion>
      <TarjetaInicio>
        {(verTodasCanciones ? canciones : canciones.slice(0, 3)).map((c, i) => (
          <button key={c.itemId} onClick={() => onOpenSong(c.songId)} data-pieza={nuevo ? `cancion-${c.songId}` : undefined} className={nuevo ? "wf-renglon" : undefined} style={nuevo ? { background: c.cambiado ? "var(--wf-active-bg)" : undefined } : { display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", padding: "8px 12px", border: "none", borderTop: i ? "1px solid var(--wf-divider)" : "none", background: c.cambiado ? "var(--wf-active-bg)" : "transparent", cursor: "pointer" }}>
            <span style={{ minWidth: nuevo ? 40 : 34, textAlign: "center", fontFamily: "'JetBrains Mono', monospace", fontSize: nuevo ? 17 : 15, fontWeight: 700, color: c.cambiado ? "#C2620F" : "#1F8A73" }}>{acordeEn(c.tono)}</span>
            <span style={{ flex: 1, minWidth: 0, fontSize: nuevo ? 16 : 15, fontWeight: 600, color: "var(--wf-text)", lineHeight: 1.3 }}>{c.titulo}</span>
            {c.cambiado && <span title="Tono cambiado para este servicio" style={{ fontSize: 11.5, fontWeight: 700, color: "var(--wf-active-text)", background: "var(--wf-card)", borderRadius: 8, padding: "2px 6px", flexShrink: 0 }}>antes {acordeEn(c.tonoOriginal)}</span>}
            {c.tempo ? <span style={{ fontSize: nuevo ? 14 : 12.5, color: "var(--wf-muted)" }}>{c.tempo} bpm</span> : null}
            <ChevronRight size={16} color="var(--wf-faint)" />
          </button>
        ))}
        {canciones.length > 3 && <BotonVerMas abierto={verTodasCanciones} restantes={canciones.length - 3} onClick={() => setVerTodasCanciones((v) => !v)} />}
      </TarjetaInicio>
    </>
  );

  const seccionIndicaciones = notas.length > 0 && (
    <>
      <TituloSeccion>Indicaciones</TituloSeccion>
      {notas.map((n, i) => (
        <TarjetaInicio key={i} style={{ padding: 14, marginBottom: 8 }}>
          {notas.length > 1 && <div style={{ fontSize: 13, fontWeight: 700, color: "var(--wf-muted)", marginBottom: 4 }}>{n.bloque}</div>}
          <div style={{ fontSize: 15, color: "var(--wf-text)", lineHeight: 1.55, whiteSpace: "pre-line" }}>{n.texto}</div>
          {n.autor && <div style={{ fontSize: 13, color: "var(--wf-muted)", marginTop: 6 }}>— {n.autor}</div>}
        </TarjetaInicio>
      ))}
    </>
  );

  // Bosquejos por revisar (Eldin, 2026-12-25; ver lib/revisionBosquejo.js): al pastor le llegan los bosquejos que le
  // mandan los que predican. porRevisar = { lista: [{ bloqueId, titulo, quien, cuando }], onAbrir }.
  const seccionPorRevisar = porRevisar?.lista?.length > 0 && (
    <>
      <TituloSeccion derecha={<span style={{ fontSize: 13, color: "var(--wf-muted)" }}>{porRevisar.lista.length}</span>}>Bosquejos por revisar</TituloSeccion>
      <TarjetaInicio>
        {porRevisar.lista.map((r, i) => (
          <button key={r.bloqueId} onClick={() => porRevisar.onAbrir(r.bloqueId)} aria-label={`Revisar el bosquejo: ${r.titulo}`} className={nuevo ? "wf-renglon" : undefined} style={nuevo ? undefined : { display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", padding: "8px 12px", border: "none", borderTop: i ? "1px solid var(--wf-divider)" : "none", background: "transparent", cursor: "pointer" }}>
            <ClipboardCheck size={18} color="#1F8A73" style={{ flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: nuevo ? 15.5 : 14, color: "var(--wf-text)", lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.titulo}</span>
              <span style={{ display: "block", fontSize: 12.5, color: "var(--wf-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.quien}{r.cuando ? ` · ${r.cuando}` : ""}</span>
            </span>
            <ChevronRight size={16} color="var(--wf-faint)" />
          </button>
        ))}
      </TarjetaInicio>
    </>
  );

  const seccionAtencion = atencion.length > 0 && !preparando && (
    <>
      <TituloSeccion derecha={<span style={{ fontSize: 13, color: "var(--wf-muted)" }}>próximos 14 días</span>}>Necesita tu atención</TituloSeccion>
      <TarjetaInicio>
        {(verTodaAtencion ? atencion : atencion.slice(0, 3)).map((a, i) => (
          <button key={i} onClick={() => onSelectEvent(a.eventId)} className={nuevo ? "wf-renglon" : undefined} style={nuevo ? undefined : { display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", padding: "8px 12px", border: "none", borderTop: i ? "1px solid var(--wf-divider)" : "none", background: "transparent", cursor: "pointer" }}>
            {a.tipo === "setlist" ? <Music size={18} color="#B15EA0" /> : a.tipo === "rechazo" ? <X size={18} color="#C23B32" /> : <Users size={18} color="#5661B3" />}
            <span style={{ flex: 1, minWidth: 0, fontSize: nuevo ? 15.5 : 14, color: "var(--wf-text)", lineHeight: 1.35 }}>{a.texto}</span>
            <ChevronRight size={16} color="var(--wf-faint)" />
          </button>
        ))}
        {atencion.length > 3 && <BotonVerMas abierto={verTodaAtencion} restantes={atencion.length - 3} onClick={() => setVerTodaAtencion((v) => !v)} />}
      </TarjetaInicio>
    </>
  );

  const otrasFechas = misServicios.slice(1, 13);
  const seccionFechas = otrasFechas.length > 0 && (
    <>
      <TituloSeccion>Tus próximas fechas</TituloSeccion>
      <TarjetaInicio>
        {(verTodasFechas ? otrasFechas : otrasFechas.slice(0, 3)).map(({ event: e, cargos: cs }, i) => {
          return (
            <button key={e.id} onClick={() => onSelectEvent(e.id)} className={nuevo ? "wf-renglon" : undefined} style={nuevo ? undefined : { display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", padding: "8px 12px", border: "none", borderTop: i ? "1px solid var(--wf-divider)" : "none", background: "transparent", cursor: "pointer" }}>
              <span style={{ flex: 1, minWidth: 0, fontSize: nuevo ? 15.5 : 14, color: "var(--wf-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                <b>{fechaCorta(parseIsoDateLocal(e.date))}</b> · {cs.map((c) => c.nombre).join(", ")}
              </span>
              <ChevronRight size={16} color="var(--wf-faint)" />
            </button>
          );
        })}
        {otrasFechas.length > 3 && <BotonVerMas abierto={verTodasFechas} restantes={otrasFechas.length - 3} onClick={() => setVerTodasFechas((v) => !v)} />}
      </TarjetaInicio>
    </>
  );

  const calendarioMes = (
    <>
        {/* Calendario del mes en curso */}
        <div style={{ flex: isCompact ? "none" : 1.3, minHeight: 0, background: "var(--wf-card)", borderRadius: 20, boxShadow: "0 6px 20px rgba(22,50,79,0.08)", padding: 18, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12, flexShrink: 0, gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <button onClick={() => changeMonth(-1)} style={iconGhost}><ChevronLeft size={16} /></button>
              <span style={{ fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: 16, fontWeight: 600, color: "var(--wf-heading)" }}>{MONTH_NAMES_FULL[viewedMonth.month]} {viewedMonth.year}</span>
              <button onClick={() => changeMonth(1)} style={iconGhost}><ChevronRight size={16} /></button>
              {!isViewingCurrentMonth && (
                <button onClick={() => setViewedMonth({ year: today.getFullYear(), month: today.getMonth() })} style={{ ...ghostToggleBtn, padding: "4px 8px", fontSize: 11.5 }}>Hoy</button>
              )}
            </div>
            <span style={{ fontSize: 12, color: "var(--wf-faint)", flexShrink: 0 }}>{eventsThisMonth} {eventsThisMonth === 1 ? "evento" : "eventos"} este mes</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginBottom: 6, flexShrink: 0 }}>
            {DOW_LABELS.map((d) => (
              <div key={d} style={{ textAlign: "center", fontSize: 11.5, fontWeight: 700, color: "var(--wf-faint)" }}>{d}</div>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: isCompact ? "none" : 1, minHeight: 0 }}>
            {weeks.map((week, wi) => (
              <div key={wi} style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, flex: isCompact ? "none" : 1, minHeight: isCompact ? 40 : 0 }}>
                {week.map((day, di) => {
                  if (day === null) return <div key={di} />;
                  const dayEvents = byDay[day] || [];
                  const isNext = !!(nextDate && nextDate.getFullYear() === viewedMonth.year && nextDate.getMonth() === viewedMonth.month && day === nextDate.getDate());
                  const isToday = isViewingCurrentMonth && day === today.getDate();
                  return (
                    <button
                      key={di}
                      disabled={dayEvents.length === 0}
                      onClick={() => { if (dayEvents.length === 1) onSelectEvent(dayEvents[0].id); else if (dayEvents.length > 1) setDayEventsPicker(dayEvents); }}
                      className={dayEvents.length && !isNext ? "hoverable" : undefined}
                      style={{
                        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3,
                        borderRadius: 14, border: isToday && !isNext ? "1.5px solid #2F5FA8" : "1.5px solid transparent",
                        background: isNext ? "var(--wf-brand-accent)" : dayEvents.length ? "var(--wf-hover)" : "transparent",
                        cursor: dayEvents.length ? "pointer" : "default", padding: 0,
                      }}
                    >
                      <span style={{ fontSize: 12, fontWeight: isNext ? 800 : 600, color: isNext ? "#fff" : "var(--wf-text-2)" }}>{day}</span>
                      {dayEvents.length > 0 && (
                        <span style={{ width: 4, height: 4, borderRadius: "50%", background: isNext ? "#fff" : "var(--wf-brand-accent)" }} />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

    </>
  );

  const seccionSemana = (
    <>
      <TituloSeccion derecha={<button onClick={() => setVerMes((v) => !v)} style={{ background: "none", border: "none", fontSize: nuevo ? 15 : 13.5, fontWeight: 700, color: "#2F5FA8", cursor: "pointer", ...(nuevo ? { fontFamily: "inherit", padding: "8px 2px" } : {}) }}>{verMes ? "Ocultar mes" : "Ver mes completo"}</button>}>Esta semana</TituloSeccion>
      <div className={nuevo ? "wf-tarjeta" : undefined} style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: nuevo ? 2 : 6, ...(nuevo ? { padding: 8 } : {}) }}>
        {semana.map((d, i) => {
          const conEventos = d.eventos.length > 0;
          return (
            <button
              key={d.iso} onClick={() => abrirDia(d)} disabled={!conEventos}
              aria-label={`${DIAS_CORTOS[i]} ${d.fecha.getDate()}${conEventos ? `, ${d.eventos.length} servicio${d.eventos.length > 1 ? "s" : ""}` : ""}${d.meToca ? ", te toca" : ""}`}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, padding: "5px 0", borderRadius: 12, cursor: conEventos ? "pointer" : "default",
                background: d.esHoy ? "var(--wf-brand-primary)" : nuevo ? "transparent" : "var(--wf-card)", color: d.esHoy ? "var(--wf-on-brand-primary)" : "var(--wf-text)",
                border: d.meToca && !d.esHoy ? "2px solid var(--wf-brand-accent)" : "2px solid transparent", boxShadow: nuevo ? "none" : "0 2px 8px rgba(22,50,79,0.06)", ...(nuevo ? { padding: "8px 0 7px", gap: 3, borderRadius: 16, fontFamily: "inherit" } : {}) }}
            >
              <span style={{ fontSize: nuevo ? 12 : 10, fontWeight: nuevo ? 600 : 700, opacity: 0.75 }}>{nuevo ? DIAS_CORTOS[i][0] + DIAS_CORTOS[i].slice(1).toLowerCase() : DIAS_CORTOS[i]}</span>
              <span style={{ fontSize: nuevo ? 17 : 15, fontWeight: 700 }}>{d.fecha.getDate()}</span>
              <span style={{ width: 6, height: 6, borderRadius: 3, background: d.meToca ? "var(--wf-brand-accent)" : conEventos ? "var(--wf-faint)" : "transparent" }} />
            </button>
          );
        })}
      </div>
      <div style={{ display: isCompact && !verMes ? "none" : "flex", gap: 14, fontSize: 12.5, color: "var(--wf-muted)", margin: "8px 4px 0" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: "var(--wf-brand-accent)" }} /> Te toca</span>
        <span style={{ display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 4, background: "var(--wf-faint)" }} /> Hay servicio</span>
      </div>
      {verMes && <div style={{ marginTop: 12, display: "flex", flexDirection: "column", minHeight: 320 }}>{calendarioMes}</div>}
    </>
  );

  const atajos = (
    <div style={{ display: "flex", gap: 12, marginTop: 20 }}>
      {canSeeCanciones && <StatCard icon={Heart} label="Canciones favoritas" value={favoritesCount} onClick={() => setShowFavorites(true)} />}
      <StatCard icon={Users} label="Miembros del equipo" value={memberCount} onClick={onGoToTeam} />
    </div>
  );

  const ventanas = (
    <>
      {showFavorites && (
        <ModalShell title="Canciones favoritas" icon={Heart} color="#C23B32" onClose={() => setShowFavorites(false)}>
          {favoriteSongs.length === 0 ? (
            <div style={{ fontSize: 13, color: "var(--wf-faint)" }}>Todavía no has marcado ninguna canción como favorita — busca el corazón en Canciones.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: "60vh", overflowY: "auto" }}>
              {favoriteSongs.map((s) => (
                <button key={s.id} onClick={() => { setShowFavorites(false); onOpenSong(s.id); }} className="hoverable" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", textAlign: "left", background: "var(--wf-hover)", border: "none", borderRadius: 12, padding: "10px 12px", cursor: "pointer" }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{s.title}</div>
                    <div style={{ fontSize: 12, color: "#1F8A73", fontFamily: "'JetBrains Mono', monospace" }}>{acordeEn(s.key)} · {s.tempo} bpm</div>
                  </div>
                  <ChevronRight size={14} color="var(--wf-faint)" />
                </button>
              ))}
            </div>
          )}
        </ModalShell>
      )}

      {verEquipo && (
        <ModalShell title={esAlabanza ? "Tu equipo" : "Con quién te toca"} icon={Users} color="#6E63C7" onClose={() => setVerEquipo(false)}>
          <div style={{ display: "flex", flexDirection: "column", maxHeight: "60vh", overflowY: "auto" }}>
            {equipo.map((p, i) => (
              <div key={`${p.nombre}-${i}`} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 2px", borderTop: i ? "1px solid var(--wf-divider)" : "none" }}>
                <Iniciales nombre={p.nombre} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontSize: 15, fontWeight: 600, color: "var(--wf-text)" }}>{p.nombre}</span>
                  <span style={{ display: "block", fontSize: 13, color: "var(--wf-muted)" }}>{p.cargos.join(", ")}</span>
                </span>
                {p.lead && <span style={{ fontSize: 12, fontWeight: 700, background: "var(--wf-brand-primary)", color: "var(--wf-on-brand-primary)", padding: "3px 9px", borderRadius: 10 }}>{esAlabanza ? "Dirige" : "A cargo"}</span>}
              </div>
            ))}
          </div>
        </ModalShell>
      )}

      {dayEventsPicker && (
        <ModalShell title="Servicios de ese día" icon={Calendar} color="#2F5FA8" onClose={() => setDayEventsPicker(null)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {dayEventsPicker.map((e) => (
              <button key={e.id} onClick={() => { setDayEventsPicker(null); onSelectEvent(e.id); }} className="hoverable" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", textAlign: "left", background: "var(--wf-hover)", border: "none", borderRadius: 12, padding: "12px 14px", cursor: "pointer" }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{e.title}</div>
                  <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>{e.hora ? `${e.hora.slice(0, 5)} · ` : ""}{e.location}</div>
                </div>
                <ChevronRight size={14} color="var(--wf-faint)" />
              </button>
            ))}
          </div>
        </ModalShell>
      )}
    </>
  );

  // ---------- Aspecto nuevo (2026-12-22): el próximo culto primero, y todo lo demás en su orden de siempre ----------
  const culto = ev || nextEvent;
  const puedeProyectarCulto = !!onProyectar && !liveEvent;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const slidesCulto = useMemo(() => (nuevo && puedeProyectarCulto && !preparando && culto && slidesDeCulto ? slidesDeCulto(culto) : []), [nuevo, puedeProyectarCulto, preparando, culto, library]);
  if (nuevo) {
    const vivo = liveEvent && (
      <EnVivoInicio evento={liveLibre ? { title: liveEvent.title } : liveEvent} onVer={() => (liveLibre ? onGoLive() : onSelectEvent(liveEvent.id))} onControl={onControlRemoto} volver={llevoDesdeAqui} />
    );
    const guia = preparando && (isCompact ? (!liveEvent && (slidesPreparar.length > 0
      ? <PrimerCulto key={eventoPreparar.id} evento={eventoPreparar} slides={slidesPreparar} liveStyle={liveStyle} pasos={datosPreparar.pasos} yaProyecto={recordadoPreparar.proyecto}
          equipoInvitado={memberCount > 1} quieta={eligiendoDonde} iglesiaNombre={teamName} onProyectar={onProyectar} onAbrirEvento={onSelectEvent} onIrAEventos={preparar.onIrAEventos}
          onBuscarInternet={preparar.onBuscarInternet} onImportar={preparar.onImportar} onNuevaCancion={preparar.onNuevaCancion} onInvitar={onGoToTeam} onOcultar={() => marcarPreparar("oculta")} />
      : <PrepararCulto pasos={datosPreparar.pasos} evento={datosPreparar.evento} onMarcar={marcarPreparar} iglesiaNombre={teamName} miCorreo={preparar.miCorreo} esComputadora={false}
          onBuscarInternet={preparar.onBuscarInternet} onImportar={preparar.onImportar} onNuevaCancion={preparar.onNuevaCancion} onAbrirEvento={onSelectEvent} onIrAEventos={preparar.onIrAEventos} onProbarProyeccion={onProbarProyeccion} onProyectar={onProyectar} />))
      : <PrepararCulto pasos={datosPreparar.pasos} evento={datosPreparar.evento} onMarcar={marcarPreparar} iglesiaNombre={teamName} miCorreo={preparar.miCorreo} esComputadora
          onBuscarInternet={preparar.onBuscarInternet} onImportar={preparar.onImportar} onNuevaCancion={preparar.onNuevaCancion} onAbrirEvento={onSelectEvent} onIrAEventos={preparar.onIrAEventos} onProbarProyeccion={onProbarProyeccion} onProyectar={onProyectar} />);
    // Con un culto en vivo, ese mismo no se repite abajo como "el próximo".
    const proximoCulto = culto && !(preparando && !ev) && culto.id !== liveEventId ? (
      <CultoInicio key={culto.id} evento={culto} cargos={ev ? cargos : []} slides={slidesCulto} liveStyle={liveStyle} quieta={eligiendoDonde} onProyectar={puedeProyectarCulto && !preparando ? onProyectar : null} onAbrir={onSelectEvent} />
    ) : !culto && !preparando ? (
      <div className="wf-culto"><div className="wf-culto-cuerpo" style={{ cursor: "default" }}><span className="wf-dia" aria-hidden="true"><Calendar size={24} /></span><span className="wf-culto-textos"><span className="wf-culto-titulo">Todavía no hay cultos en el calendario</span><span className="wf-culto-toca">Cuando se programe uno, aquí lo vas a ver.</span></span></div></div>
    ) : null;
    const avisos = (
      <>
        {!liveEvent && <BurbujaOpinion miNombre={myName} miIglesia={teamName} />}
        {avisoPush && (!preparar || (recordadoPreparar.proyecto && !liveEvent)) && <AvisoActivarPush estado={avisoPush} onActivar={onActivarPush} onCerrar={onOcultarPush} />}
      </>
    );
    return (
      <div>
        <div className="wf-pantalla wf-inicio" style={{ maxWidth: isCompact ? "none" : 1080, margin: "0 auto", padding: isCompact ? "20px 20px 110px" : "24px 28px 40px" }}>
          <EncabezadoPestana titulo={`${greetingWord()}${myName ? `, ${myName.split(" ")[0]}` : ""}`} subtitulo={isCompact ? teamName : `${fechaLarga(today)} · ${teamName}`} />
          {isCompact ? (
            <>
              {vivo}
              {ayudante}
              {seccionPorRevisar}
              <AvisoPrueba />
              {guia}
              {proximoCulto}
              {tarjetaEquipo}
              {seccionCanciones}
              {seccionIndicaciones}
              {avisos}
              {seccionAtencion}
              {seccionFechas}
              {seccionSemana}
            </>
          ) : (
            <div style={{ display: "flex", gap: 24, alignItems: "flex-start" }}>
              <div style={{ flex: 1.2, minWidth: 0 }}>
                {vivo}
                {ayudante}
                {seccionPorRevisar}
                <AvisoPrueba />
                {!liveEvent && <ProbarProyeccion onProbar={onProbarProyeccion} />}
                {guia}
                {proximoCulto}
                {tarjetaEquipo}
                {seccionCanciones}
                {seccionIndicaciones}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="wf-tarjeta wf-semana-pc" style={{ padding: "6px 18px 18px" }}>{seccionSemana}</div>
                {avisos}
                {seccionAtencion}
                {seccionFechas}
                {atajos}
              </div>
            </div>
          )}
        </div>
        {ventanas}
      </div>
    );
  }

  return (
    <div className="screen-enter" style={{ height: "100%", boxSizing: "border-box", overflowY: "auto", overflowX: "hidden" }}>
      <div style={{ maxWidth: isCompact ? "none" : 1080, margin: "0 auto", padding: isCompact ? "20px 20px 110px" : "24px 28px 40px" }}>
        <EncabezadoPestana titulo={`${greetingWord()}${myName ? `, ${myName.split(" ")[0]}` : ""}`} subtitulo={`${fechaLarga(today)}${isCompact ? "" : ` · ${teamName}`}`} />

        {/* Evento en vivo (pedido de Eldin, 2026-10-21: "antes… se resaltaba con una luz sombreada y
            resaltaba antes que cualquier otro evento"): tarjeta grande con brillo naranja que late,
            arriba de todo lo demás. */}
        {liveEvent && (
          <button onClick={() => (liveLibre ? onGoLive() : onSelectEvent(liveEvent.id))} className="tarjeta-en-vivo" aria-label={`En vivo ahora: ${liveEvent.title}`}
            style={{ position: "relative", display: "flex", alignItems: "center", gap: 14, width: "100%", textAlign: "left", border: "none", cursor: "pointer", borderRadius: 20, padding: isCompact ? "16px 16px" : "18px 22px", marginBottom: 16, overflow: "hidden", color: "#fff", background: liveEvent.cover || DEFAULT_COVERS[0] }}>
            <span aria-hidden="true" style={{ position: "absolute", inset: 0, background: "radial-gradient(circle at 12% 30%, rgba(232,130,30,.45), transparent 60%)", pointerEvents: "none" }} />
            <span style={{ position: "relative", width: 46, height: 46, borderRadius: 16, background: "rgba(255,255,255,.18)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Radio size={22} color="#fff" />
            </span>
            <span style={{ position: "relative", flex: 1, minWidth: 0 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 800, letterSpacing: 0.6 }}>
                <span className="live-dot" style={{ width: 8, height: 8, borderRadius: "50%", background: "#FF5A4E", boxShadow: "0 0 8px #FF5A4E" }} /> EN VIVO AHORA
              </span>
              <span style={{ display: "block", fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: isCompact ? 18 : 21, fontWeight: 600, lineHeight: 1.25, marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{liveEvent.title}</span>
              {liveEvent.location && <span style={{ display: "block", fontSize: 12, opacity: 0.85, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{liveEvent.location}</span>}
            </span>
            <span style={{ position: "relative", display: "flex", alignItems: "center", gap: 4, background: "#fff", color: "var(--wf-brand-primary, #16324F)", borderRadius: 14, padding: "8px 12px", fontSize: 12.5, fontWeight: 700, flexShrink: 0 }}>
              {isCompact ? "Ver" : "Ver evento"} <ChevronRight size={14} />
            </span>
          </button>
        )}
        {ayudante}
        {seccionPorRevisar}
        {/* Prueba de 14 días (2026-12-07): días que quedan, y en computadora probar la proyección con un ejemplo. */}
        <AvisoPrueba />
        {/* Arriba de la guía del primer culto (2026-12-22): antes se escondía mientras la guía estuviera, o sea, justo
            en las iglesias nuevas, que son las que necesitan ver cómo se proyecta. */}
        {!liveEvent && !isCompact && <ProbarProyeccion onProbar={onProbarProyeccion} />}
        {preparando && isCompact && !liveEvent && slidesPreparar.length > 0 && (
          <PrimerCulto key={eventoPreparar.id} evento={eventoPreparar} slides={slidesPreparar} liveStyle={liveStyle} pasos={datosPreparar.pasos} yaProyecto={recordadoPreparar.proyecto}
            equipoInvitado={memberCount > 1} quieta={eligiendoDonde} iglesiaNombre={teamName} onProyectar={onProyectar} onAbrirEvento={onSelectEvent} onIrAEventos={preparar.onIrAEventos}
            onBuscarInternet={preparar.onBuscarInternet} onImportar={preparar.onImportar} onNuevaCancion={preparar.onNuevaCancion} onInvitar={onGoToTeam} onOcultar={() => marcarPreparar("oculta")} />
        )}
        {preparando && (!isCompact || (!liveEvent && !slidesPreparar.length)) && (
          <PrepararCulto pasos={datosPreparar.pasos} evento={datosPreparar.evento} onMarcar={marcarPreparar} iglesiaNombre={teamName} miCorreo={preparar.miCorreo}
            esComputadora={!isCompact} onBuscarInternet={preparar.onBuscarInternet} onImportar={preparar.onImportar} onNuevaCancion={preparar.onNuevaCancion}
            onAbrirEvento={onSelectEvent} onIrAEventos={preparar.onIrAEventos} onProbarProyeccion={onProbarProyeccion} onProyectar={onProyectar} />
        )}
        {/* Control remoto (2026-11-13): quien controla el en vivo mueve las diapositivas desde su celular. */}
        {liveEvent && onControlRemoto && (
          <button onClick={onControlRemoto} aria-label={llevoDesdeAqui ? "Volver al control del culto" : "Controlar las diapositivas desde este teléfono"}
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", border: "none", cursor: "pointer", borderRadius: 16, padding: "12px 14px", marginTop: -6, marginBottom: 16, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", fontSize: 14, fontWeight: 700, fontFamily: "inherit" }}>
            <Smartphone size={17} /> {llevoDesdeAqui ? "Volver al control" : "Controlar diapositivas desde aquí"}
          </button>
        )}

        {/* Califica WorshipFlow (Eldin, 2026-12-10): solo si ya lleva 7 días y su iglesia proyectó; nunca con un culto en vivo. */}
        {!liveEvent && <BurbujaOpinion miNombre={myName} miIglesia={teamName} />}

        {/* A una iglesia nueva no se le piden las notificaciones hasta que ya vio su culto en la pantalla (2026-12-22). */}
        {avisoPush && (!preparar || (recordadoPreparar.proyecto && !liveEvent)) && <AvisoActivarPush estado={avisoPush} onActivar={onActivarPush} onCerrar={onOcultarPush} />}

        {isCompact ? (
          <>
            {/* Compacto (pedido de Eldin, 2026-10-09: "hay que hacer mucho scrolling"): el equipo va
                dentro de la tarjeta del servicio, y los atajos de favoritos/miembros ya tienen su pestaña. */}
            {tarjetaServicio}
            {seccionCanciones}
            {seccionIndicaciones}
            {seccionAtencion}
            {seccionFechas}
            {seccionSemana}
          </>
        ) : (
          <div style={{ display: "flex", gap: 24, alignItems: "flex-start" }}>
            <div style={{ flex: 1.2, minWidth: 0 }}>
              {tarjetaServicio}
              {seccionCanciones}
              {seccionIndicaciones}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ marginTop: -20 }}>{seccionSemana}</div>
              {seccionAtencion}
              {seccionFechas}
              {atajos}
            </div>
          </div>
        )}
      </div>
      {ventanas}
    </div>
  );
}
