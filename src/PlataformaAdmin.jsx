import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Shield, Copy, RefreshCw, KeyRound, Power, Radio, Search, Users, Music, CalendarDays, Tv, ChevronRight, AlertTriangle, CheckCircle2, Circle, Mail, Sparkles, Link2, Bot, LayoutGrid, Eye, Trash2, X, Star, MessageCircle } from "lucide-react";
import { createPortal } from "react-dom";
import { supabase, callUsersFunction } from "./lib/supabaseClient.js";
import { showToast } from "./lib/toast.js";
import { confirmDialog, promptDialog } from "./lib/confirm.js";
import { validarPassword } from "./lib/passwordSegura.js";
import { ordenarPor } from "./lib/orden.js";
import { estadoCodigo, codigoCoincide } from "./lib/codigosInvitacion.js";
import { ESTADOS_SALUD, estadoSalud, alertasIglesia, pasosArranque, ultimaActividad, haceCuanto, haceCuantoVivo, prioridadAtencion } from "./lib/saludIglesia.js";

import { useCerrarConAtras } from "./lib/atras.js";
import { listarOpiniones, revisarOpinion } from "./lib/opiniones.js";
import { Estrellas } from "./components/BurbujaOpinion.jsx";
import { enlaceWhatsApp, mensajeBienvenidaWhatsApp, mostrarTelefono } from "./lib/telefonoWhatsapp.js";
const cardStyle = { background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 1px 3px rgba(22,50,79,0.08)", padding: "14px 16px", marginBottom: 12 };
const ghostBtn = { background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "7px 11px", fontSize: 12, fontWeight: 600, color: "var(--wf-text)", cursor: "pointer", display: "flex", alignItems: "center", gap: 6, fontFamily: "inherit" };
const dangerBtn = { ...ghostBtn, color: "#C23B32" };
const inputStyle = { width: "100%", background: "var(--wf-card)", border: "1px solid var(--wf-border)", borderRadius: 10, padding: "9px 10px", fontSize: 13, color: "var(--wf-text)", outline: "none", boxSizing: "border-box" };
const tituloSeccion = { fontSize: 11, fontWeight: 700, color: "var(--wf-muted)", letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 10 };
const COLOR_ALERTA = { alta: "#C23B32", media: "#E8821E", baja: "#8996A6" };

// Código de invitación nuevo (12 caracteres hexadecimales) — se guarda como fila en codigos_invitacion.
function generarCodigo() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const fechaCorta = (f) => (f ? new Date(f).toLocaleDateString("es-GT", { day: "numeric", month: "short", year: "numeric" }) : "—");
const fechaEvento = (f) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString("es-GT", { weekday: "short", day: "numeric", month: "short" }) : "—");

function PildoraSalud({ estado }) {
  const e = ESTADOS_SALUD[estado];
  return <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 20, flexShrink: 0, background: e.fondo, color: e.color }}>{e.label}</span>;
}

function Inicial({ igl, size = 40 }) {
  if (igl.logo_url) return <img src={igl.logo_url} alt="" style={{ width: size, height: size, borderRadius: 12, objectFit: "contain", background: "#fff", flexShrink: 0 }} />;
  return <div style={{ width: size, height: size, borderRadius: 12, background: "#16324F", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: size * 0.42, flexShrink: 0 }}>{(igl.nombre || "?").trim().charAt(0).toUpperCase()}</div>;
}

function Dato({ icon: Icon, color, valor, label, extra }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
      <div style={{ width: 30, height: 30, borderRadius: 10, background: `${color}1F`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon size={15} color={color} /></div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.15 }}>{valor}{extra && <span style={{ fontSize: 11, fontWeight: 600, color: "#1F8A73", marginLeft: 5 }}>{extra}</span>}</div>
        <div style={{ fontSize: 11, color: "var(--wf-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</div>
      </div>
    </div>
  );
}

// Botón verde para escribirle por WhatsApp a quien creó la iglesia (Eldin, 2026-12-20), con el mensaje ya escrito.
function BotonWhatsapp({ telefono, nombre, iglesia }) {
  if (!telefono) return null;
  return (
    <a href={enlaceWhatsApp(telefono, mensajeBienvenidaWhatsApp(nombre, iglesia))} target="_blank" rel="noopener noreferrer"
      aria-label={`Escribirle por WhatsApp a ${nombre || "el administrador"}`}
      style={{ ...ghostBtn, textDecoration: "none", color: "#1F8A73", background: "rgba(31,138,115,0.10)", border: "1px solid rgba(31,138,115,0.30)", padding: "4px 9px" }}>
      <MessageCircle size={13} /> {mostrarTelefono(telefono)}
    </a>
  );
}

// Consola general de WorshipFlow (solo super admin). Un perfil por iglesia con su ACTIVIDAD (cuándo entraron,
// si agregan canciones, gente o eventos, cuándo transmitieron) para que ninguna iglesia fundadora se quede
// sin usar la app — nunca muestra el contenido (letras, setlists, mensajes). Más las acciones de soporte.
export default function PlataformaAdmin({ onExit }) {
  const [cargando, setCargando] = useState(true);
  const [resumen, setResumen] = useState([]);
  const [sinActividad, setSinActividad] = useState(false); // falta correr la migración de la consola
  const [usuariosBasicos, setUsuariosBasicos] = useState([]);
  const [telefonos, setTelefonos] = useState(() => new Map()); // usuario_id → WhatsApp (solo el super admin lo ve)
  const [abierta, setAbierta] = useState(null); // id de la iglesia cuyo perfil se está viendo
  useCerrarConAtras(!!abierta, () => setAbierta(null)); // atrás regresa a la lista (con el mismo filtro y búsqueda)
  const [filtro, setFiltro] = useState("atencion");
  const [busqueda, setBusqueda] = useState("");

  const cargar = () => {
    setCargando(true);
    Promise.all([
      supabase.rpc("resumen_plataforma"),
      supabase.from("iglesias").select("id, nombre, slug, activa, created_at, logo_url, ayuda_enviada_en").order("created_at"),
      supabase.from("usuarios").select("id, nombre, email, rol, iglesia_id"),
      supabase.rpc("planes_plataforma"),
      supabase.rpc("en_vivo_plataforma"), // quién transmite ahora (si la migración no corrió, la consola sigue sin el detalle)
      supabase.from("contactos_whatsapp").select("usuario_id, telefono"), // si la migración no corrió, sin teléfonos
    ]).then(([res, igl, usr, pla, vivo, tel]) => {
      setUsuariosBasicos(ordenarPor(usr.data, (u) => u.nombre));
      setTelefonos(new Map((tel.error ? [] : tel.data || []).map((t) => [t.usuario_id, t.telefono])));
      // Planes de suscripción (si la migración de planes ya corrió; si no, la consola sigue igual).
      const planes = new Map((pla.error ? [] : pla.data || []).map((p) => [p.iglesia_id, p]));
      const enVivo = new Map((vivo.error ? [] : vivo.data || []).map((v) => [v.iglesia_id, v]));
      const ayuda = new Map((igl.data || []).map((i) => [i.id, i.ayuda_enviada_en]));
      const conPlan = (fila) => {
        const p = planes.get(fila.id);
        const base = p ? { ...fila, plan: p.plan, plan_efectivo: p.plan_efectivo, plan_vence: p.plan_vence, plan_nota: p.plan_nota, en_prueba: p.en_prueba } : fila;
        return { ...base, en_vivo_detalle: enVivo.get(fila.id) || null, ayuda_enviada_en: ayuda.get(fila.id) || null };
      };
      if (!res.error && Array.isArray(res.data)) {
        setResumen(res.data.map(conPlan));
        setSinActividad(false);
      } else {
        // Sin la migración de la consola: lo básico de siempre (nombre, usuarios, estado).
        setSinActividad(true);
        setResumen((igl.data || []).map((i) => conPlan({ ...i, creada: i.created_at, usuarios: (usr.data || []).filter((u) => u.iglesia_id === i.id).length })));
      }
      setCargando(false);
    });
  };
  useEffect(cargar, []);

  const iglesia = abierta ? resumen.find((r) => r.id === abierta) : null;
  if (iglesia) {
    return <PerfilIglesia r={iglesia} sinActividad={sinActividad} usuariosBasicos={usuariosBasicos.filter((u) => u.iglesia_id === iglesia.id)} telefonos={telefonos} onVolver={() => setAbierta(null)} onCambio={cargar} onBorrada={() => { setAbierta(null); cargar(); }} />;
  }

  return (
    <div style={{ padding: 20, maxWidth: 960, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
        <button onClick={onExit} style={{ ...ghostBtn, padding: 8 }} aria-label="Salir de la consola"><ArrowLeft size={16} /></button>
        <Shield size={18} color="var(--wf-brand-accent)" />
        <span style={{ fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: 22, fontWeight: 600 }}>Consola de iglesias</span>
        <button onClick={cargar} style={{ ...ghostBtn, marginLeft: "auto" }} aria-label="Actualizar"><RefreshCw size={14} /></button>
      </div>
      <div style={{ fontSize: 12, color: "var(--wf-muted)", marginBottom: 16 }}>
        Cómo va cada iglesia: si entran, si agregan canciones, gente y eventos. Solo números y fechas, nunca el contenido.
      </div>

      {cargando ? <div style={{ fontSize: 13, color: "var(--wf-faint)" }}>Cargando…</div> : (
        <ListaIglesias resumen={resumen} sinActividad={sinActividad} usuariosBasicos={usuariosBasicos} telefonos={telefonos}
          filtro={filtro} setFiltro={setFiltro} busqueda={busqueda} setBusqueda={setBusqueda} onAbrir={setAbierta} />
      )}
    </div>
  );
}

// Opiniones con estrellas (Eldin, 2026-12-10): las de la burbuja de Inicio. Las de 4-5 con permiso se aprueban aquí
// para que salgan en la página web; "Esconder" las saca. Las de 1-3 solo se leen (son para mejorar).
const ESTADO_OPINION = { pendiente: { label: "Por revisar", color: "#E8821E" }, aprobada: { label: "En la web", color: "#1F8A73" }, oculta: { label: "Escondida", color: "#8996A6" } };
function OpinionesUsuarios({ resumen, usuariosBasicos }) {
  const [abierta, setAbierta] = useState(false);
  const [lista, setLista] = useState(null);
  const [error, setError] = useState(false);
  const cargar = () => listarOpiniones().then((d) => { setLista(d); setError(false); }).catch(() => { setLista([]); setError(true); });
  useEffect(() => { cargar(); }, []);
  const porRevisar = (lista || []).filter((o) => o.estado === "pendiente" && o.permite_publicar);
  const promedio = lista?.length ? (lista.reduce((a, o) => a + o.estrellas, 0) / lista.length).toFixed(1) : null;
  const nombreIglesia = (id) => resumen.find((r) => r.id === id)?.nombre || "—";
  const usuario = (id) => usuariosBasicos.find((u) => u.id === id);
  const cambiar = (o, estado) => revisarOpinion(o.id, estado)
    .then(() => { showToast(estado === "aprobada" ? "Aprobada: ya sale en la página web" : "Escondida de la página web"); cargar(); })
    .catch(() => showToast("No se pudo guardar", "error"));
  return (
    <div style={cardStyle}>
      <button onClick={() => setAbierta((v) => !v)} aria-expanded={abierta} style={{ display: "flex", alignItems: "center", gap: 8, background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", color: "var(--wf-text)" }}>
        <Star size={15} color="#E8A21E" fill="#F0B429" />
        <span style={{ ...tituloSeccion, marginBottom: 0 }}>Opiniones · {lista ? lista.length : "…"}{promedio ? ` · ${promedio} estrellas` : ""}{porRevisar.length ? ` · ${porRevisar.length} por aprobar` : ""}</span>
        <ChevronRight size={15} color="var(--wf-muted)" style={{ transform: abierta ? "rotate(90deg)" : "none", transition: "transform .15s" }} />
      </button>
      {abierta && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
          {error && <div style={{ fontSize: 12.5, color: "#C23B32" }}>No se pudieron cargar. ¿Ya se corrió el SQL de opiniones?</div>}
          {!error && lista?.length === 0 && <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>Todavía no hay opiniones.</div>}
          {(lista || []).map((o) => {
            const u = usuario(o.usuario_id);
            const est = ESTADO_OPINION[o.estado] || ESTADO_OPINION.pendiente;
            return (
              <div key={o.id} style={{ border: "1px solid var(--wf-border)", borderRadius: 12, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Estrellas valor={o.estrellas} tam={15} />
                  <span style={{ fontSize: 12, color: "var(--wf-muted)" }}>{fechaCorta(o.creada_en)}</span>
                  {o.permite_publicar
                    ? <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 9px", borderRadius: 20, background: `${est.color}1F`, color: est.color }}>{est.label}</span>
                    : <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 9px", borderRadius: 20, background: "var(--wf-hover)", color: "var(--wf-muted)" }}>{o.estrellas >= 4 ? "No quiso que se publique" : "Para mejorar"}</span>}
                </div>
                <div style={{ fontSize: 13.5, lineHeight: 1.45, whiteSpace: "pre-wrap" }}>{o.texto ? `“${o.texto}”` : <i style={{ color: "var(--wf-muted)" }}>Sin texto</i>}</div>
                <div style={{ fontSize: 12, color: "var(--wf-muted)" }}>
                  {u ? `${u.nombre}${u.email ? ` · ${u.email}` : ""}` : "Usuario borrado"} · {nombreIglesia(o.iglesia_id)}
                  {o.permite_publicar && <> · En la web saldría como <b>{[o.nombre_publico, o.iglesia_publica].filter(Boolean).join(", ") || "Anónimo"}</b></>}
                </div>
                {o.permite_publicar && (
                  <div style={{ display: "flex", gap: 6 }}>
                    {o.estado !== "aprobada" && <button onClick={() => cambiar(o, "aprobada")} disabled={!o.texto?.trim()} style={{ ...ghostBtn, color: "#1F8A73" }}><CheckCircle2 size={14} /> Aprobar</button>}
                    {o.estado !== "oculta" && <button onClick={() => cambiar(o, "oculta")} style={ghostBtn}><Eye size={14} /> Esconder</button>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Iglesias nuevas de la semana (Eldin, 2026-12-07): para escribirles a mano. Muestra el correo de sus administradores
// y si ya proyectaron alguna vez. El correo automático del día 3 (función ayuda-primer-culto) solo va a las que no.
const ASUNTO_AYUDA = "¿Te ayudo con tu primer culto en WorshipFlow?";
function NuevasDeLaSemana({ resumen, usuariosBasicos, telefonos, onAbrir }) {
  const hace7 = Date.now() - 7 * 86400000;
  const nuevas = ordenarPor(resumen.filter((r) => r.creada && new Date(r.creada).getTime() >= hace7), (r) => r.nombre);
  const adminsDe = (id) => ordenarPor(usuariosBasicos.filter((u) => u.iglesia_id === id && u.rol === "admin" && u.email), (u) => u.nombre);
  const copiar = (texto) => navigator.clipboard?.writeText(texto).then(() => showToast("Copiado")).catch(() => showToast("No se pudo copiar", "error"));
  const sinProyectar = nuevas.filter((r) => !r.ultima_transmision);
  const [abierta, setAbierta] = useState(false);
  return (
    <div style={cardStyle}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: abierta && nuevas.length ? 10 : 0 }}>
        <button onClick={() => setAbierta((v) => !v)} aria-expanded={abierta} style={{ display: "flex", alignItems: "center", gap: 8, background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", color: "var(--wf-text)" }}>
          <Sparkles size={15} color="#E8821E" />
          <span style={{ ...tituloSeccion, marginBottom: 0 }}>Nuevas esta semana · {nuevas.length}{nuevas.length ? ` · ${sinProyectar.length} sin proyectar` : ""}</span>
          <ChevronRight size={15} color="var(--wf-muted)" style={{ transform: abierta ? "rotate(90deg)" : "none", transition: "transform .15s" }} />
        </button>
        {abierta && sinProyectar.length > 0 && (
          <button onClick={() => copiar(sinProyectar.flatMap((r) => adminsDe(r.id).map((u) => u.email)).join(", "))} style={{ ...ghostBtn, marginLeft: "auto" }}>
            <Copy size={12} /> Copiar correos sin proyectar
          </button>
        )}
      </div>
      {!abierta ? null : nuevas.length === 0 ? (
        <div style={{ fontSize: 12.5, color: "var(--wf-muted)", marginTop: 8 }}>Ninguna iglesia nueva en los últimos 7 días.</div>
      ) : nuevas.map((r) => {
        const admins = adminsDe(r.id);
        return (
          <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: "1px solid var(--wf-border)", flexWrap: "wrap" }}>
            <button onClick={() => onAbrir(r.id)} aria-label={`Ver perfil de ${r.nombre}`} style={{ flex: "1 1 200px", minWidth: 0, display: "flex", alignItems: "center", gap: 10, background: "none", border: "none", cursor: "pointer", padding: 0, textAlign: "left", color: "var(--wf-text)", fontFamily: "inherit" }}>
              <Inicial igl={r} size={30} />
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13.5, fontWeight: 700 }}>{r.nombre}</span>
                <span style={{ display: "block", fontSize: 12, color: "var(--wf-muted)" }}>Creada {fechaCorta(r.creada)}{r.ayuda_enviada_en ? " · correo de ayuda enviado" : ""}</span>
              </span>
            </button>
            <span style={{ fontSize: 11, fontWeight: 800, borderRadius: 10, padding: "2px 8px", background: r.ultima_transmision ? "rgba(31,138,115,0.14)" : "rgba(194,59,50,0.12)", color: r.ultima_transmision ? "#1F8A73" : "#C23B32" }}>
              {r.ultima_transmision ? "Ya proyectó" : "No ha proyectado"}
            </span>
            <span style={{ flex: "1 1 100%", display: "flex", gap: 6, flexWrap: "wrap", paddingLeft: 40 }}>
              {admins.length === 0 && <span style={{ fontSize: 12, color: "var(--wf-faint)" }}>Sin administrador con correo</span>}
              {admins.map((u) => (
                <span key={u.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <a href={`mailto:${u.email}?subject=${encodeURIComponent(ASUNTO_AYUDA)}`} style={{ fontSize: 12.5, color: "#2F5FA8", fontWeight: 600 }}>{u.nombre ? `${u.nombre} · ` : ""}{u.email}</a>
                  <button onClick={() => copiar(u.email)} aria-label={`Copiar ${u.email}`} style={{ background: "none", border: "none", cursor: "pointer", padding: 2, color: "var(--wf-muted)", display: "flex" }}><Copy size={12} /></button>
                  <BotonWhatsapp telefono={telefonos?.get(u.id)} nombre={u.nombre} iglesia={r.nombre} />
                </span>
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function ListaIglesias({ resumen, sinActividad, usuariosBasicos, telefonos, filtro, setFiltro, busqueda, setBusqueda, onAbrir }) {
  const ahora = Date.now();
  const conSalud = useMemo(() => resumen.map((r) => ({ r, estado: estadoSalud(r, ahora), alertas: sinActividad ? [] : alertasIglesia(r, ahora) })), [resumen, sinActividad, ahora]);
  const vivo = conSalud.filter((x) => x.r.en_vivo_ahora).sort((a, b) => a.r.nombre.localeCompare(b.r.nombre, "es"));
  const cuenta = (fn) => conSalud.filter(fn).length;
  const necesitan = (x) => x.estado === "dormida" || x.estado === "bajando" || x.alertas.some((a) => a.nivel === "alta");
  const FILTROS = [
    { id: "atencion", label: "Necesitan atención", n: cuenta(necesitan) },
    { id: "vivo", label: "En vivo", n: cuenta((x) => x.r.en_vivo_ahora) },
    { id: "todas", label: "Todas", n: conSalud.length },
    { id: "activas", label: "Activas", n: cuenta((x) => x.estado === "activa" || x.estado === "nueva") },
    { id: "pausadas", label: "Pausadas", n: cuenta((x) => x.estado === "pausada") },
  ];
  const q = busqueda.trim().toLowerCase();
  let lista = conSalud.filter((x) => !q || x.r.nombre.toLowerCase().includes(q));
  if (filtro === "atencion") lista = lista.filter(necesitan).sort((a, b) => prioridadAtencion(a.r, ahora) - prioridadAtencion(b.r, ahora));
  else if (filtro === "vivo") lista = ordenarPor(lista.filter((x) => x.r.en_vivo_ahora), (x) => x.r.nombre);
  else if (filtro === "activas") lista = lista.filter((x) => x.estado === "activa" || x.estado === "nueva");
  else if (filtro === "pausadas") lista = lista.filter((x) => x.estado === "pausada");
  else lista = ordenarPor(lista, (x) => x.r.nombre);

  return (
    <>
      {sinActividad && (
        <div style={{ ...cardStyle, background: "rgba(232,130,30,0.10)", display: "flex", gap: 10, alignItems: "flex-start" }}>
          <AlertTriangle size={16} color="#E8821E" style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 12.5 }}>Falta correr el SQL de la consola (20261109000000_consola_actividad.sql) para ver la actividad de cada iglesia. Mientras tanto se ve lo básico.</div>
        </div>
      )}

      {/* En vivo ahora: QUÉ iglesias transmiten, no solo cuántas. Tocar una abre su perfil. */}
      <div style={{ ...cardStyle, border: vivo.length ? "1px solid rgba(194,59,50,0.35)" : "none" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: vivo.length ? 10 : 0 }}>
          <Radio size={15} color={vivo.length ? "#C23B32" : "var(--wf-faint)"} />
          <div style={{ ...tituloSeccion, marginBottom: 0 }}>En vivo ahora · {vivo.length}</div>
        </div>
        {vivo.length === 0 ? (
          <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>Ninguna iglesia está transmitiendo en este momento.</div>
        ) : vivo.map(({ r }) => (
          <button key={r.id} onClick={() => onAbrir(r.id)} aria-label={`Ver perfil de ${r.nombre} (en vivo)`}
            className="hoverable" style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "8px 0", background: "none", border: "none", borderTop: "1px solid var(--wf-border)", cursor: "pointer", fontFamily: "inherit", color: "var(--wf-text)", textAlign: "left" }}>
            <Inicial igl={r} size={32} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>{r.nombre}</div>
              <div style={{ fontSize: 12, color: "var(--wf-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {r.en_vivo_detalle?.libre ? "Transmisión libre" : r.en_vivo_detalle?.evento_titulo || "Transmitiendo"}
                {r.en_vivo_detalle?.evento_fecha ? ` · ${fechaEvento(r.en_vivo_detalle.evento_fecha)}` : ""}
              </div>
            </div>
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: "#fff", background: "#C23B32", borderRadius: 10, padding: "2px 8px", display: "inline-block" }}>EN VIVO</div>
              <div style={{ fontSize: 11, color: "var(--wf-muted)", marginTop: 3 }}>{haceCuantoVivo(r.en_vivo_detalle?.desde)}</div>
            </div>
          </button>
        ))}
      </div>

      {/* Panorama */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginBottom: 12 }}>
        {[
          { label: "Iglesias", valor: conSalud.length, color: "#16324F", icon: LayoutGrid },
          { label: "Activas esta semana", valor: cuenta((x) => x.estado === "activa"), color: "#1F8A73", icon: CheckCircle2 },
          { label: "Necesitan atención", valor: cuenta(necesitan), color: "#C23B32", icon: AlertTriangle },
          { label: "En vivo ahora", valor: cuenta((x) => x.r.en_vivo_ahora), color: "#E8821E", icon: Radio },
        ].map((t) => (
          <div key={t.label} style={{ ...cardStyle, marginBottom: 0, display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 36, height: 36, borderRadius: 12, background: `${t.color}1A`, display: "flex", alignItems: "center", justifyContent: "center" }}><t.icon size={17} color={t.color} /></div>
            <div><div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1 }}>{t.valor}</div><div style={{ fontSize: 11.5, color: "var(--wf-muted)" }}>{t.label}</div></div>
          </div>
        ))}
      </div>

      {/* Nuevas esta semana: cerrada en una línea, debajo del resumen (Eldin, 2026-12-07). */}
      <NuevasDeLaSemana resumen={resumen} usuariosBasicos={usuariosBasicos} telefonos={telefonos} onAbrir={onAbrir} />
      <OpinionesUsuarios resumen={resumen} usuariosBasicos={usuariosBasicos} />

      {/* Filtros y búsqueda */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", margin: "16px 0 12px" }}>
        {FILTROS.map((f) => (
          <button key={f.id} onClick={() => setFiltro(f.id)} aria-pressed={filtro === f.id}
            style={{ fontSize: 12.5, fontWeight: 700, padding: "7px 13px", borderRadius: 16, border: "none", cursor: "pointer", fontFamily: "inherit", background: filtro === f.id ? "var(--wf-brand-accent)" : "var(--wf-hover)", color: filtro === f.id ? "var(--wf-on-brand-accent)" : "var(--wf-text)" }}>
            {f.label} <span style={{ opacity: 0.75 }}>{f.n}</span>
          </button>
        ))}
        <div style={{ position: "relative", flex: "1 1 180px", minWidth: 160 }}>
          <Search size={14} color="var(--wf-faint)" style={{ position: "absolute", left: 10, top: 10 }} />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar iglesia" aria-label="Buscar iglesia" style={{ ...inputStyle, paddingLeft: 30 }} />
        </div>
      </div>

      {lista.length === 0 && (
        <div style={{ ...cardStyle, textAlign: "center", fontSize: 13, color: "var(--wf-muted)" }}>
          {filtro === "atencion" ? "Todas las iglesias van bien. 🙌" : "No hay iglesias aquí."}
        </div>
      )}

      {lista.map(({ r, estado, alertas }) => (
        <button key={r.id} onClick={() => onAbrir(r.id)} className="hoverable" aria-label={`Ver perfil de ${r.nombre}`}
          style={{ ...cardStyle, width: "100%", textAlign: "left", border: "none", cursor: "pointer", fontFamily: "inherit", color: "var(--wf-text)", display: "block" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Inicial igl={r} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{r.nombre}</span>
                <PildoraSalud estado={estado} />
                {r.en_vivo_ahora && <span style={{ fontSize: 10.5, fontWeight: 800, color: "#fff", background: "#C23B32", borderRadius: 10, padding: "2px 8px" }}>EN VIVO</span>}
              </div>
              <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 2 }}>
                {sinActividad ? `${r.usuarios} usuarios · creada el ${fechaCorta(r.creada)}` : `Última actividad: ${haceCuanto(ultimaActividad(r))} · creada el ${fechaCorta(r.creada)}`}
              </div>
            </div>
            <ChevronRight size={18} color="var(--wf-faint)" />
          </div>
          {!sinActividad && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))", gap: 10, marginTop: 12 }}>
              <Dato icon={Users} color="#5661B3" valor={r.usuarios} label={`usuarios · ${r.ingresaron_7d} entraron esta semana`} />
              <Dato icon={Music} color="#1F8A73" valor={r.canciones} label="canciones" extra={r.canciones_nuevas_7d ? `+${r.canciones_nuevas_7d} esta semana` : null} />
              <Dato icon={CalendarDays} color="#2F5FA8" valor={r.eventos_proximos} label={r.proximo_evento ? `próximos · ${fechaEvento(r.proximo_evento.fecha)}` : "eventos próximos"} />
              <Dato icon={Tv} color="#E8821E" valor={haceCuanto(r.ultima_transmision)} label="última transmisión" />
              <Dato icon={Radio} color="#C23B32" valor={r.transmisiones_30d ?? 0} label="transmisiones (30 días)" />
              <Dato icon={Sparkles} color="#B15EA0" valor={planCorto(r)} label={r.en_prueba ? "plan · en prueba" : "plan"} />
            </div>
          )}
          {alertas.length > 0 && (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
              {alertas.slice(0, 3).map((a) => (
                <span key={a.texto} style={{ fontSize: 11.5, fontWeight: 600, color: COLOR_ALERTA[a.nivel], background: `${COLOR_ALERTA[a.nivel]}14`, borderRadius: 10, padding: "3px 9px" }}>{a.texto}</span>
              ))}
            </div>
          )}
        </button>
      ))}

      {/* Códigos de invitación: al final, para que no estorben la lista de iglesias */}
      <div style={{ marginTop: 16 }}>
        <CodigosInvitacion iglesias={resumen} usuarios={usuariosBasicos} />
      </div>
    </>
  );
}

// Plan corto para el indicador de cada iglesia ("Ministerio · $9.99" → "Ministerio").
const planCorto = (r) => (NOMBRE_PLAN[r.plan_efectivo] || "—").split(" · ")[0];

// Invitaciones para iglesias nuevas: puede haber VARIOS códigos pendientes al mismo tiempo (uno por
// iglesia invitada). Cada uno sirve para una sola iglesia; generar otro ya no anula los anteriores.
// Pedido de Eldin (2026-11-12): ver todos los datos de un código (la nota se cortaba), borrar cualquier
// código (pendiente, usado o vencido) y buscar por código, nota, iglesia o correo del administrador.
// La RLS "super admin administra los códigos de invitación" (FOR ALL con soy_super_admin()) ya deja
// borrar a la consola general.
const ESTADO_CODIGO = {
  disponible: { label: "Disponible", color: "#1F8A73" },
  usado: { label: "Usado", color: "#5661B3" },
  vencido: { label: "Vencido", color: "#8996A6" },
};
const fechaHora = (f) => (f ? new Date(f).toLocaleString("es-GT", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—");

function CodigosInvitacion({ iglesias, usuarios = [] }) {
  const [codigos, setCodigos] = useState(null); // null = cargando
  const [verUsados, setVerUsados] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [detalle, setDetalle] = useState(null); // código que se está viendo completo
  const [ventana, setVentana] = useState(false); // la lista completa se abre aparte (no ocupa la consola)
  const cerrarVentana = () => { setVentana(false); setDetalle(null); };
  useCerrarConAtras(ventana, cerrarVentana); // atrás del teléfono cierra la ventana (ver lib/atras.js)
  const cargar = () => {
    supabase.from("codigos_invitacion").select("codigo, nota, creado_at, vence_at, usado_at, iglesia_id, plan_fundadora").order("creado_at", { ascending: false })
      .then(({ data, error }) => setCodigos(error ? [] : data || []));
  };
  useEffect(cargar, []);

  const enlaceDe = (codigo) => `${window.location.origin}/?crear-iglesia&codigo=${encodeURIComponent(codigo)}`;
  const copiar = (texto, msg) => navigator.clipboard?.writeText(texto).then(() => showToast(msg, "info")).catch(() => {});
  const nombreIglesia = (id) => (id ? iglesias.find((i) => i.id === id)?.nombre || "" : "");
  const correosAdmin = (id) => (id ? usuarios.filter((u) => u.iglesia_id === id && u.rol === "admin").map((u) => u.email).filter(Boolean) : []);

  const crear = async () => {
    const nota = await promptDialog("¿Para quién es esta invitación? (opcional, ej. «Iglesia Betel — pastor Juan»)", { textoConfirmar: "Crear código" });
    if (nota === null) return;
    const nuevo = generarCodigo();
    const { error } = await supabase.from("codigos_invitacion").insert({ codigo: nuevo, nota: nota.trim() || null });
    if (error) { showToast("No se pudo crear el código: " + error.message, "error"); return; }
    copiar(enlaceDe(nuevo), "Código nuevo listo — enlace copiado.");
    cargar();
  };
  const eliminar = async (c) => {
    const usado = estadoCodigo(c) === "usado";
    if (!(await confirmDialog(usado
      ? `¿Seguro que quieres borrar este código? (${c.codigo}) Ya lo usó ${nombreIglesia(c.iglesia_id) || "una iglesia"}: la iglesia sigue igual, solo se borra el registro del código.`
      : `¿Seguro que quieres borrar este código? (${c.codigo}) Dejará de funcionar.`, { textoConfirmar: "Borrar", danger: true }))) return;
    const { data, error } = await supabase.from("codigos_invitacion").delete().eq("codigo", c.codigo).select("codigo");
    if (error) { showToast("No se pudo borrar: " + error.message, "error"); return; }
    if (!data?.length) { showToast("No se pudo borrar el código (sin permiso o ya no existe).", "error"); cargar(); return; }
    setCodigos((lista) => (lista || []).filter((x) => x.codigo !== c.codigo));
    setDetalle((d) => (d?.codigo === c.codigo ? null : d));
    showToast("Código borrado.", "info");
  };

  const ahora = Date.now();
  const diasParaVencer = (c) => Math.max(0, Math.ceil((new Date(c.vence_at).getTime() - ahora) / 86400000));
  const q = busqueda.trim();
  // Los vencidos sin usar ya no se muestran (Eldin, 2026-12-05): siguen en la base para que quien abra ese
  // enlace vea "el beneficio expiró" (si se borraran, saldría "código incorrecto").
  const visibles = (codigos || []).filter((c) => estadoCodigo(c, ahora) !== "vencido");
  const filtrados = visibles.filter((c) => codigoCoincide(c, q, { nombreIglesia, correosAdmin }));
  const pendientes = filtrados.filter((c) => estadoCodigo(c, ahora) === "disponible");
  const usados = filtrados.filter((c) => estadoCodigo(c, ahora) !== "disponible");
  const mostrarUsados = verUsados || !!q; // al buscar se busca en todos

  const botonesFila = (c) => (
    <>
      <button onClick={() => setDetalle(c)} style={ghostBtn} aria-label={`Ver detalles del código ${c.codigo}`} title="Ver detalles"><Eye size={14} /></button>
      <button onClick={() => eliminar(c)} style={dangerBtn} aria-label={`Borrar código ${c.codigo}`} title="Borrar"><Trash2 size={14} /></button>
    </>
  );

  const disponibles = visibles.filter((c) => estadoCodigo(c, ahora) === "disponible").length;
  const usadosOVencidos = visibles.length - disponibles;
  const resumen = (
    <div style={cardStyle}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
        <div style={{ ...tituloSeccion, marginBottom: 0 }}>Invitar iglesias nuevas</div>
        <button onClick={crear} style={{ ...ghostBtn, marginLeft: "auto", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", border: "none" }}><KeyRound size={14} /> Nuevo código</button>
      </div>
      <div style={{ fontSize: 12.5, color: "var(--wf-muted)", marginBottom: 10 }}>
        {codigos === null ? "Cargando…" : `${disponibles} ${disponibles === 1 ? "código disponible" : "códigos disponibles"} · ${usadosOVencidos} usados`}
      </div>
      <button onClick={() => setVentana(true)} style={ghostBtn}>Ver y gestionar códigos</button>
    </div>
  );

  if (!ventana) return resumen;
  return (
    <>
      {resumen}
      {createPortal(
    <div role="dialog" aria-modal="true" aria-label="Códigos de invitación" onClick={cerrarVentana}
      style={{ position: "fixed", inset: 0, zIndex: 55, background: "rgba(8,10,14,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
    <div onClick={(e) => e.stopPropagation()} style={{ background: "var(--wf-card)", color: "var(--wf-text)", width: "min(640px, 100%)", maxHeight: "90%", overflowY: "auto", borderRadius: 18, padding: 18, boxShadow: "0 20px 60px rgba(0,0,0,0.3)", boxSizing: "border-box" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <KeyRound size={18} color="var(--wf-brand-accent)" />
        <span style={{ fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: 18, fontWeight: 600, flex: 1 }}>Códigos de invitación</span>
        <button onClick={cerrarVentana} aria-label="Cerrar códigos" style={{ ...ghostBtn, padding: 7 }}><X size={16} /></button>
      </div>
      {(codigos || []).length > 0 && (
        <div style={{ position: "relative", marginBottom: 8 }}>
          <Search size={14} color="var(--wf-faint)" style={{ position: "absolute", left: 10, top: 10 }} />
          <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por código, nombre o iglesia" aria-label="Buscar códigos" style={{ ...inputStyle, paddingLeft: 30 }} />
        </div>
      )}
      {codigos === null ? <div style={{ fontSize: 12.5, color: "var(--wf-faint)" }}>Cargando…</div> : pendientes.length === 0 ? (
        <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>{q ? "Ningún código disponible coincide con la búsqueda." : "No hay códigos pendientes. Crea uno para cada iglesia que quieras invitar."}</div>
      ) : pendientes.map((c) => (
        <div key={c.codigo} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "8px 0", borderTop: "1px solid var(--wf-border)" }}>
          <div style={{ flex: "1 1 180px", minWidth: 0 }}>
            <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13.5, fontWeight: 600 }} aria-label="Código de invitación">{c.codigo}</div>
            <div style={{ fontSize: 11.5, color: "var(--wf-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.nota || "Sin nota"} · creado el {fechaCorta(c.creado_at)}{c.vence_at && <> · <span style={{ color: diasParaVencer(c) <= 3 ? "#C23B32" : undefined }}>vence en {diasParaVencer(c)} {diasParaVencer(c) === 1 ? "día" : "días"}</span></>}</div>
          </div>
          <button onClick={() => copiar(enlaceDe(c.codigo), "Enlace de invitación copiado.")} style={ghostBtn}><Link2 size={14} /> Copiar enlace</button>
          <button onClick={() => copiar(c.codigo, "Código copiado.")} style={ghostBtn} aria-label={`Copiar código ${c.codigo}`}><Copy size={14} /></button>
          {botonesFila(c)}
        </div>
      ))}
      <div style={{ fontSize: 11.5, color: "var(--wf-faint)", marginTop: 6 }}>
        Cada código sirve para <b>una sola iglesia</b>. Puedes tener varios pendientes a la vez: crear uno nuevo no anula los anteriores. Vence a los 30 días si no se usa. El enlace ya lleva el código puesto.
      </div>
      {usados.length > 0 && (
        <>
          {!q && <button onClick={() => setVerUsados((v) => !v)} style={{ ...ghostBtn, marginTop: 10 }}>{verUsados ? "Ocultar" : "Ver"} códigos usados ({usados.length})</button>}
          {q && <div style={{ ...tituloSeccion, marginTop: 12, marginBottom: 4 }}>Usados</div>}
          {mostrarUsados && usados.map((c) => (
            <div key={c.codigo} style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 0", borderTop: "1px solid var(--wf-border)" }}>
              <div style={{ flex: 1, minWidth: 0, fontSize: 12, color: "var(--wf-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                <span style={{ fontFamily: "'JetBrains Mono', monospace", color: "var(--wf-text)" }}>{c.codigo}</span>{c.nota ? ` · ${c.nota}` : ""} · {c.usado_at ? <>usado el {fechaCorta(c.usado_at)}{nombreIglesia(c.iglesia_id) ? ` por ${nombreIglesia(c.iglesia_id)}` : ""}</> : <>venció el {fechaCorta(c.vence_at)} sin usarse</>}
              </div>
              {botonesFila(c)}
            </div>
          ))}
        </>
      )}
      {detalle && (
        <DetalleCodigo c={detalle} iglesia={nombreIglesia(detalle.iglesia_id)} correos={correosAdmin(detalle.iglesia_id)}
          enlace={enlaceDe(detalle.codigo)} copiar={copiar} onEliminar={() => eliminar(detalle)} onCerrar={() => setDetalle(null)} />
      )}
    </div>
    </div>, document.body)}
    </>
  );
}

// Todos los datos de un código, sin recortes.
function DetalleCodigo({ c, iglesia, correos, enlace, copiar, onEliminar, onCerrar }) {
  useCerrarConAtras(true, onCerrar); // atrás del teléfono cierra esta ventana (ver lib/atras.js)
  const estado = estadoCodigo(c);
  const fila = (k, v) => (
    <div style={{ display: "flex", gap: 12, padding: "8px 0", borderBottom: "1px solid var(--wf-border)", fontSize: 13 }}>
      <span style={{ color: "var(--wf-muted)", flex: "0 0 128px" }}>{k}</span>
      <span style={{ flex: 1, minWidth: 0, fontWeight: 600, overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}>{v}</span>
    </div>
  );
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Detalles del código ${c.codigo}`} onClick={onCerrar}
      style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(8,10,14,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: "var(--wf-card)", color: "var(--wf-text)", width: "min(460px, 100%)", maxHeight: "90%", overflowY: "auto", borderRadius: 18, padding: 20, boxShadow: "0 20px 60px rgba(0,0,0,0.3)", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <KeyRound size={18} color="var(--wf-brand-accent)" />
          <span style={{ fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: 18, fontWeight: 600, flex: 1 }}>Código de invitación</span>
          <button onClick={onCerrar} aria-label="Cerrar" style={{ ...ghostBtn, padding: 7 }}><X size={16} /></button>
        </div>
        {fila("Código", <span style={{ fontFamily: "'JetBrains Mono', monospace" }}>{c.codigo}</span>)}
        {fila("Nombre o nota", c.nota || <span style={{ color: "var(--wf-faint)", fontWeight: 500 }}>Sin nota</span>)}
        {fila("Estado", <span style={{ color: ESTADO_CODIGO[estado].color }}>{ESTADO_CODIGO[estado].label}</span>)}
        {fila("Creado", fechaHora(c.creado_at))}
        {estado !== "usado" && fila(estado === "vencido" ? "Venció" : "Vence", fechaHora(c.vence_at))}
        {c.plan_fundadora && fila("Plan", "Fundadora")}
        {fila("Iglesia que lo usó", iglesia || (c.usado_at ? "Ya no existe (fue borrada)" : "—"))}
        {fila("Correo del administrador", correos.length ? correos.join("\n") : "—")}
        {fila("Canjeado", fechaHora(c.usado_at))}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
          {estado === "disponible" && <button onClick={() => copiar(enlace, "Enlace de invitación copiado.")} style={ghostBtn}><Link2 size={14} /> Copiar enlace</button>}
          <button onClick={() => copiar(c.codigo, "Código copiado.")} style={ghostBtn}><Copy size={14} /> Copiar código</button>
          <button onClick={onEliminar} style={{ ...dangerBtn, marginLeft: "auto" }}><Trash2 size={14} /> Borrar</button>
        </div>
      </div>
    </div>,
    document.body
  );
}

const NOMBRE_PLAN = { gratis: "Gratis", ministerio: "Ministerio · $9.99", crecimiento: "Crecimiento · $19.99", iglesia: "Iglesia · $29.99" };
const DURACIONES = [
  { id: "mes", label: "1 mes", dias: 31 },
  { id: "anio", label: "1 año", dias: 366 },
  { id: "siempre", label: "Sin vencimiento", dias: null },
];

function PlanIglesia({ r, onCambio }) {
  const [plan, setPlan] = useState(r.plan);
  const [duracion, setDuracion] = useState("mes");
  const [nota, setNota] = useState(r.plan_nota || "");
  const [busy, setBusy] = useState(false);
  const vence = r.plan_vence ? new Date(r.plan_vence) : null;
  const vencido = vence && vence.getTime() < Date.now();

  const guardar = async () => {
    const d = DURACIONES.find((x) => x.id === duracion);
    const p_vence = plan === "gratis" || d.dias == null ? null : new Date(Date.now() + d.dias * 86400000).toISOString();
    if (!(await confirmDialog(`¿Poner a "${r.nombre}" en el plan ${NOMBRE_PLAN[plan]}${p_vence ? ` hasta el ${new Date(p_vence).toLocaleDateString()}` : plan === "gratis" ? "" : " sin vencimiento"}?`, { textoConfirmar: "Guardar plan" }))) return;
    setBusy(true);
    const { error } = await supabase.rpc("cambiar_plan_iglesia", { p_iglesia: r.id, p_plan: plan, p_vence, p_nota: nota });
    setBusy(false);
    if (error) { showToast("No se pudo cambiar el plan: " + error.message, "error"); return; }
    showToast("Plan actualizado.", "info");
    onCambio();
  };

  return (
    <div style={{ ...cardStyle, marginTop: 12 }}>
      <div style={tituloSeccion}>Plan</div>
      <div style={{ fontSize: 13, marginBottom: 10 }}>
        Ahora: <b>{NOMBRE_PLAN[r.plan_efectivo || r.plan]}</b>
        {r.en_prueba && !vencido && <span style={{ color: "#E8821E", fontWeight: 700 }}> · en prueba</span>}
        {vence && <span style={{ color: vencido ? "#C23B32" : "var(--wf-muted)" }}> · {vencido ? `venció el ${vence.toLocaleDateString()} (${NOMBRE_PLAN[r.plan]})` : `hasta el ${vence.toLocaleDateString()}`}</span>}
        {!vence && r.plan !== "gratis" && <span style={{ color: "var(--wf-muted)" }}> · sin vencimiento</span>}
        {r.plan_nota && <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 2 }}>Nota: {r.plan_nota}</div>}
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        {Object.keys(NOMBRE_PLAN).map((p) => (
          <button key={p} onClick={() => setPlan(p)} style={{ ...ghostBtn, background: plan === p ? "#E8821E" : ghostBtn.background, color: plan === p ? "#fff" : ghostBtn.color, border: "none" }}>{NOMBRE_PLAN[p]}</button>
        ))}
      </div>
      {plan !== "gratis" && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
          {DURACIONES.map((d) => (
            <button key={d.id} onClick={() => setDuracion(d.id)} style={{ ...ghostBtn, background: duracion === d.id ? "#16324F" : ghostBtn.background, color: duracion === d.id ? "#fff" : ghostBtn.color, border: "none" }}>{d.label}</button>
          ))}
        </div>
      )}
      <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Nota (ej. pagó por transferencia el 10/11, fundadora)" style={{ ...inputStyle, marginBottom: 8 }} />
      <button disabled={busy} onClick={guardar} style={{ ...ghostBtn, background: "#E8821E", color: "#fff", border: "none", opacity: busy ? 0.5 : 1 }}>Guardar plan</button>
    </div>
  );
}

function PerfilIglesia({ r, sinActividad, usuariosBasicos, telefonos, onVolver, onCambio, onBorrada }) {
  const [equipo, setEquipo] = useState(null);
  const [busy, setBusy] = useState(false);
  const ahora = Date.now();
  const estado = estadoSalud(r, ahora);
  const alertas = sinActividad ? [] : alertasIglesia(r, ahora);
  const pasos = pasosArranque(r);
  const hechos = pasos.filter((p) => p.hecho).length;

  useEffect(() => {
    let vivo = true;
    supabase.rpc("usuarios_iglesia_plataforma", { p_iglesia: r.id }).then(({ data, error }) => {
      if (!vivo) return;
      setEquipo(error ? usuariosBasicos.map((u) => ({ ...u, ultimo_ingreso: undefined })) : data || []);
    });
    return () => { vivo = false; };
  }, [r.id, usuariosBasicos]);

  const admins = (equipo || []).filter((u) => u.rol === "admin");

  const resetearPassword = async (usuario) => {
    const password = await promptDialog(`Nueva contraseña para ${usuario.nombre} (mínimo 8 caracteres, con letras y números):`, { esPassword: true, textoConfirmar: "Guardar" });
    if (!password) return;
    const err = validarPassword(password);
    if (err) { showToast(err, "error"); return; }
    setBusy(true);
    try {
      await callUsersFunction("reiniciar-password", { id: usuario.id, password });
      showToast(`Contraseña de ${usuario.nombre} actualizada. Pásasela por un medio seguro.`, "info");
    } catch (e) { showToast(e.message, "error"); } finally { setBusy(false); }
  };

  const corregirCorreo = async (usuario) => {
    const nuevo = await promptDialog(`Correo nuevo para ${usuario.nombre}. Hoy es ${usuario.email}. Desde que lo guardes, solo podrá entrar con el correo nuevo y su misma contraseña.`, { textoConfirmar: "Cambiar correo" });
    if (!nuevo) return;
    const correo = nuevo.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) { showToast("Ese correo no parece válido.", "error"); return; }
    setBusy(true);
    try {
      await callUsersFunction("cambiar-correo", { id: usuario.id, email: correo });
      showToast(`Correo de ${usuario.nombre} cambiado a ${correo}.`, "info");
      onCambio();
    } catch (e) { showToast(e.message, "error"); } finally { setBusy(false); }
  };

  const toggleActiva = async () => {
    const verbo = r.activa ? "Pausar" : "Reactivar";
    if (!(await confirmDialog(`¿${verbo} "${r.nombre}"? ${r.activa ? "No se borra nada: nadie de esa iglesia podrá entrar hasta que la reactives." : ""}`, { textoConfirmar: verbo }))) return;
    setBusy(true);
    const { error } = await supabase.from("iglesias").update({ activa: !r.activa }).eq("id", r.id);
    setBusy(false);
    if (error) { showToast("No se pudo cambiar: " + error.message, "error"); return; }
    showToast(`"${r.nombre}" ${r.activa ? "pausada" : "reactivada"}.`, "info");
    onCambio();
  };

  const forzarCierre = async () => {
    if (!(await confirmDialog(`¿Forzar el cierre de la transmisión en vivo de "${r.nombre}"? Úsalo solo si ellos no pudieron cerrarla.`, { textoConfirmar: "Forzar cierre" }))) return;
    setBusy(true);
    const { error } = await supabase.from("sesiones_en_vivo").update({ evento_id: null, liderado_por: null, slide_actual: null, blanked: false, ad_hoc_label: null, libre: false }).eq("iglesia_id", r.id);
    setBusy(false);
    if (error) { showToast("No se pudo cerrar: " + error.message, "error"); return; }
    showToast("Transmisión cerrada.", "info");
    onCambio();
  };

  const cambiarTope = async () => {
    const v = await promptDialog(`Mensajes al día del asistente para "${r.nombre}" (ahora: ${r.limite_asistente ?? 30}):`, { textoConfirmar: "Guardar", valorInicial: String(r.limite_asistente ?? 30) });
    if (v == null || v === "") return;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > 1000) { showToast("Escribe un número entre 0 y 1000.", "error"); return; }
    const { error } = await supabase.rpc("cambiar_limite_asistente", { p_iglesia: r.id, p_limite: n });
    if (error) { showToast("No se pudo cambiar: " + error.message, "error"); return; }
    showToast("Tope del asistente actualizado.", "info");
    onCambio();
  };

  const correoAdmins = admins.map((a) => a.email).filter(Boolean).join(",");

  // Borrar la iglesia con todo lo suyo (ver supabase/functions/eliminar-iglesia). Para no hacerlo por
  // error hay que escribir el nombre exacto; el servidor lo vuelve a revisar.
  const borrarIglesia = async () => {
    const cuantos = [
      r.usuarios != null && `${r.usuarios} ${r.usuarios === 1 ? "usuario" : "usuarios"}`,
      r.eventos != null && `${r.eventos} ${r.eventos === 1 ? "evento" : "eventos"}`,
      r.canciones != null && `${r.canciones} canciones`,
    ].filter(Boolean).join(", ");
    const escrito = await promptDialog(
      `Esto borra "${r.nombre}" para siempre${cuantos ? ` (${cuantos})` : ""}: sus canciones, eventos, grupos, archivos y las cuentas de su gente. No se puede deshacer. Escribe el nombre de la iglesia para confirmar:`,
      { titulo: "Borrar iglesia", textoConfirmar: "Borrar para siempre", danger: true, placeholder: r.nombre },
    );
    if (escrito == null) return;
    if (escrito.trim() !== String(r.nombre || "").trim()) { showToast("El nombre no coincide. No se borró nada.", "error"); return; }
    setBusy(true);
    try {
      const res = await callUsersFunction("eliminar-iglesia", { iglesia_id: r.id, confirmacion: escrito.trim() });
      showToast(`"${res.nombre}" se borró${res.usuarios ? ` junto con ${res.usuarios} ${res.usuarios === 1 ? "cuenta" : "cuentas"}` : ""}.`, "info");
      onBorrada?.();
    } catch (e) {
      showToast(e.message, "error");
      setBusy(false);
    }
  };

  return (
    <div style={{ padding: 20, maxWidth: 960, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
      <button onClick={onVolver} style={{ ...ghostBtn, marginBottom: 14 }}><ArrowLeft size={15} /> Todas las iglesias</button>

      {/* Encabezado */}
      <div style={{ ...cardStyle, display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <Inicial igl={r} size={56} />
        <div style={{ flex: 1, minWidth: 180 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: 21, fontWeight: 600 }}>{r.nombre}</span>
            <PildoraSalud estado={estado} />
            {r.en_vivo_ahora && <span style={{ fontSize: 10.5, fontWeight: 800, color: "#fff", background: "#C23B32", borderRadius: 10, padding: "2px 8px" }}>EN VIVO AHORA</span>}
          </div>
          <div style={{ fontSize: 12.5, color: "var(--wf-muted)", marginTop: 3 }}>
            Fundada en la app el {fechaCorta(r.creada)}{!sinActividad && ` · última actividad ${haceCuanto(ultimaActividad(r))}`}
          </div>
        </div>
        {correoAdmins && <a href={`mailto:${correoAdmins}?subject=${encodeURIComponent(`WorshipFlow · ${r.nombre}`)}`} style={{ ...ghostBtn, textDecoration: "none" }}><Mail size={14} /> Escribirle</a>}
      </div>

      {alertas.length > 0 && (
        <div style={cardStyle}>
          <div style={tituloSeccion}>Para darle seguimiento</div>
          {alertas.map((a) => (
            <div key={a.texto} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, padding: "4px 0" }}>
              <AlertTriangle size={14} color={COLOR_ALERTA[a.nivel]} style={{ flexShrink: 0 }} /> {a.texto}
            </div>
          ))}
        </div>
      )}

      {!sinActividad && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
          {/* Arranque de iglesia fundadora */}
          <div style={{ ...cardStyle, marginBottom: 0 }}>
            <div style={{ ...tituloSeccion, display: "flex", justifyContent: "space-between" }}><span>Primeros pasos</span><span style={{ color: hechos === pasos.length ? "#1F8A73" : "var(--wf-muted)" }}>{hechos} de {pasos.length}</span></div>
            <div style={{ height: 6, borderRadius: 3, background: "var(--wf-hover)", marginBottom: 10, overflow: "hidden" }}><div style={{ width: `${(hechos / pasos.length) * 100}%`, height: "100%", background: "#1F8A73" }} /></div>
            {pasos.map((p) => (
              <div key={p.clave} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, padding: "5px 0" }}>
                {p.hecho ? <CheckCircle2 size={16} color="#1F8A73" /> : <Circle size={16} color="var(--wf-faint)" />}
                <span style={{ flex: 1, color: p.hecho ? "var(--wf-text)" : "var(--wf-muted)" }}>{p.label}</span>
                <span style={{ fontSize: 11.5, color: "var(--wf-faint)" }}>{p.detalle}</span>
              </div>
            ))}
          </div>

          {/* Actividad */}
          <div style={{ ...cardStyle, marginBottom: 0 }}>
            <div style={tituloSeccion}>Actividad</div>
            {[
              ["Último ingreso", haceCuanto(r.ultimo_ingreso)],
              ["Última canción propia agregada", haceCuanto(r.ultima_cancion)],
              ["Último evento creado", haceCuanto(r.ultimo_evento_creado)],
              ["Último culto (fecha)", r.ultimo_evento ? fechaEvento(r.ultimo_evento) : "—"],
              ["Próximo evento", r.proximo_evento ? `${r.proximo_evento.titulo} · ${fechaEvento(r.proximo_evento.fecha)}` : "ninguno"],
              ["Última transmisión en vivo", haceCuanto(r.ultima_transmision)],
            ].map(([k, v]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, padding: "5px 0", borderBottom: "1px solid var(--wf-border)" }}>
                <span style={{ color: "var(--wf-muted)" }}>{k}</span><span style={{ fontWeight: 600, textAlign: "right" }}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!sinActividad && (
        <div style={{ ...cardStyle, marginTop: 12 }}>
          <div style={tituloSeccion}>Números</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
            <Dato icon={Users} color="#5661B3" valor={r.usuarios} label="personas en el equipo" extra={r.usuarios_nuevos_30d ? `+${r.usuarios_nuevos_30d} este mes` : null} />
            <Dato icon={Users} color="#8996A6" valor={r.ingresaron_7d} label="entraron esta semana" />
            <Dato icon={Music} color="#1F8A73" valor={r.canciones} label={`canciones (${r.canciones_propias ?? 0} propias)`} extra={r.canciones_nuevas_30d ? `+${r.canciones_nuevas_30d} este mes` : null} />
            <Dato icon={CalendarDays} color="#2F5FA8" valor={r.eventos} label={`eventos · ${r.eventos_proximos} próximos`} extra={r.eventos_creados_30d ? `+${r.eventos_creados_30d} este mes` : null} />
            <Dato icon={LayoutGrid} color="#B15EA0" valor={r.ministerios} label={`grupos · ${r.plantillas} plantillas`} />
            <Dato icon={Tv} color="#E8821E" valor={r.transmisiones_30d} label="transmisiones este mes" />
            <Dato icon={Sparkles} color="#F6A623" valor={r.bosquejos_30d} label="bosquejos enviados este mes" />
            <Dato icon={Bot} color="#16324F" valor={r.asistente_30d} label={`mensajes al asistente (tope ${r.limite_asistente ?? 30}/día)`} />
          </div>
        </div>
      )}

      {/* Equipo */}
      <div style={{ ...cardStyle, marginTop: 12 }}>
        <div style={tituloSeccion}>Equipo ({equipo ? equipo.length : "…"})</div>
        {!equipo ? <div style={{ fontSize: 13, color: "var(--wf-faint)" }}>Cargando…</div> : equipo.length === 0 ? <div style={{ fontSize: 13, color: "var(--wf-muted)" }}>Sin usuarios.</div> : equipo.map((u) => (
          <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid var(--wf-border)", flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>{u.nombre} {u.rol === "admin" && <span style={{ fontSize: 10.5, fontWeight: 700, color: "#E8821E", marginLeft: 4 }}>ADMIN</span>}</div>
              <div style={{ fontSize: 11.5, color: "var(--wf-muted)" }}>{u.email}{u.ultimo_ingreso !== undefined && ` · entró ${haceCuanto(u.ultimo_ingreso)}`}</div>
            </div>
            <BotonWhatsapp telefono={telefonos?.get(u.id)} nombre={u.nombre} iglesia={r.nombre} />
            <button disabled={busy} onClick={() => resetearPassword(u)} style={{ ...ghostBtn, opacity: busy ? 0.5 : 1 }}><KeyRound size={13} /> Nueva contraseña</button>
            <button disabled={busy} onClick={() => corregirCorreo(u)} style={{ ...ghostBtn, opacity: busy ? 0.5 : 1 }}><Mail size={13} /> Corregir correo</button>
          </div>
        ))}
      </div>

      {/* Plan de suscripción: se activa a mano (transferencias, fundadoras, regalos) hasta conectar la pasarela. */}
      {r.plan && <PlanIglesia r={r} onCambio={onCambio} />}

      {/* Soporte */}
      <div style={{ ...cardStyle, marginTop: 12 }}>
        <div style={tituloSeccion}>Soporte</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {!sinActividad && <button disabled={busy} onClick={cambiarTope} style={ghostBtn}><Bot size={13} /> Tope del asistente: {r.limite_asistente ?? 30}/día</button>}
          <button disabled={busy} onClick={forzarCierre} style={ghostBtn}><Radio size={13} /> Forzar cierre de transmisión</button>
          <button disabled={busy} onClick={toggleActiva} style={r.activa ? dangerBtn : ghostBtn}><Power size={13} /> {r.activa ? "Pausar iglesia" : "Reactivar iglesia"}</button>
        </div>
      </div>

      {/* Zona de peligro: borrar la iglesia (para las de prueba). Pausar no borra nada; esto sí. */}
      <div style={{ ...cardStyle, marginTop: 12, border: "1px solid #C23B3233" }}>
        <div style={{ ...tituloSeccion, color: "#C23B32" }}>Zona de peligro</div>
        <div style={{ fontSize: 12.5, color: "var(--wf-muted)", marginBottom: 10 }}>Borra la iglesia con todo lo suyo y las cuentas de su gente. Para dejar de darle acceso sin perder nada, usa "Pausar iglesia".</div>
        <button disabled={busy} onClick={borrarIglesia} style={{ ...dangerBtn, background: "#C23B32", color: "#fff", border: "none", opacity: busy ? 0.5 : 1 }}><Trash2 size={13} /> Borrar iglesia</button>
      </div>
    </div>
  );
}
