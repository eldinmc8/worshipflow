// Grupos (ministerios): lista y detalle con planificación y recursos. Separadas de PrototipoWorshipFlow.jsx el 2026-11-02 sin cambiar el código.
import { useState, useRef, useEffect } from "react";
import { useCerrarConAtras } from "../lib/atras.js";
import { monthKey, monthLabelFromKey } from "../lib/dates.js";
import { Plus, Users, LayoutGrid, ArrowLeft, Trash2, ChevronLeft, ChevronRight, CalendarDays, StickyNote, ChevronDown, ChevronUp, ClipboardList, FolderOpen, ExternalLink, Pencil, Paperclip, X, Settings } from "lucide-react";
import { subirArchivoRecurso, getResumenMensual, guardarResumenMensual } from "../lib/ministerios.js";
import { notifyError } from "../lib/toast.js";
import { PERMISOS_LIDER } from "../lib/roles.js";
import { CajaDelGrupo } from "../components/TesoreroGrupo.jsx";
import { iconGhost, ModalShell, Field, inputStyle, primaryBtn, nextMinistryChildId, miniBtnStyle, addBtnStyle, EncabezadoPestana, BotonAgregar } from "./compartido.jsx";
import { useAspectoNuevo } from "../lib/aspecto.js";

const MINISTRY_COLORS = ["var(--wf-brand-accent)", "#2E86AB", "#B15EA0", "#1F8A73", "#C23B32", "#5661B3"];

// Ideas de un toque para crear los grupos más comunes de una iglesia.
export const IDEAS_GRUPOS = ["Alabanza", "Caballeros", "Damas", "Jóvenes", "Multimedia", "Niños", "Ujieres"];
const porNombre = (a, b) => (a.name || "").localeCompare(b.name || "", "es", { sensitivity: "base" });

function TarjetaGrupo({ m, proximo, planesMes, nombreMes, onSelect }) {
  if (useAspectoNuevo()) return (
    <button type="button" onClick={() => onSelect(m.id)} className="wf-tarjeta wf-grupo" data-pieza={`grupo-${m.id}`} style={{ "--c": m.color }}>
      <span className="wf-grupo-fila">
        <span className="wf-icono"><Users size={21} /></span>
        <span className="wf-fila-textos">
          <span className="wf-fila-titulo">{m.name}</span>
          <span className="wf-fila-sub">{m.leaderName ? `Líder: ${m.leaderName}` : "Sin líder todavía"}</span>
        </span>
        <ChevronRight size={20} color="var(--wf-faint)" style={{ flexShrink: 0 }} aria-hidden="true" />
      </span>
      <span className="wf-grupo-proximo" data-nada={proximo ? undefined : ""}>
        <CalendarDays size={17} style={{ flexShrink: 0 }} aria-hidden="true" />
        {proximo ? <span><b>{fechaCorta(proximo.date)}</b> · {proximo.title}</span> : <span>Sin eventos próximos</span>}
      </span>
      <span className="wf-fila-sub" style={{ display: "block", marginTop: 9 }}>{planesMes ? `${planesMes} ${planesMes === 1 ? "fecha planificada" : "fechas planificadas"} en ${nombreMes}` : `Nada planificado en ${nombreMes}`}</span>
    </button>
  );
  return (
    <button onClick={() => onSelect(m.id)} className="hoverable" style={{ textAlign: "left", background: "var(--wf-card)", border: "none", boxShadow: "var(--wf-sombra)", borderRadius: 16, padding: 14, cursor: "pointer", display: "flex", flexDirection: "column", gap: 10, color: "var(--wf-text)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div style={{ width: 38, height: 38, borderRadius: 12, background: `${m.color}22`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Users size={18} color={m.color} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</div>
          <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 1 }}>{m.leaderName ? `Líder: ${m.leaderName}` : "Sin líder todavía"}</div>
        </div>
        <ChevronRight size={16} color="var(--wf-faint)" />
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 7, background: proximo ? `${m.color}12` : "var(--wf-hover)", borderRadius: 10, padding: "7px 9px", fontSize: 12 }}>
        <CalendarDays size={13} color={proximo ? m.color : "var(--wf-faint)"} style={{ flexShrink: 0 }} />
        {proximo ? (
          <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><b style={{ color: m.color }}>{fechaCorta(proximo.date)}</b> · {proximo.title}</span>
        ) : <span style={{ color: "var(--wf-faint)" }}>Sin eventos próximos</span>}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--wf-faint)" }}>{planesMes ? `${planesMes} ${planesMes === 1 ? "fecha planificada" : "fechas planificadas"} en ${nombreMes}` : `Nada planificado en ${nombreMes}`}</div>
    </button>
  );
}

export function MinistriesList({ ministries, usuariosReales, isAdminViewer, onSelect, onCreate, eventos = [], esDelGrupo = (e, id) => e.ministryId === id, myUserId = null }) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", leaderId: "", color: MINISTRY_COLORS[0] });
  const hoy = new Date();
  const mesActual = monthKey(hoy.getFullYear(), hoy.getMonth());
  const nombreMes = MESES[hoy.getMonth()].toLowerCase();
  const hoyIso = `${mesActual}-${String(hoy.getDate()).padStart(2, "0")}`;

  const submit = () => {
    if (!form.name.trim()) return;
    onCreate(form);
    setForm({ name: "", leaderId: "", color: MINISTRY_COLORS[0] });
    setShowForm(false);
  };
  const abrirNuevo = (name = "") => { setForm({ name, leaderId: "", color: MINISTRY_COLORS[ministries.length % MINISTRY_COLORS.length] }); setShowForm(true); };
  const yaExiste = (n) => ministries.some((m) => (m.name || "").trim().toLowerCase() === n.toLowerCase());
  const ideasLibres = IDEAS_GRUPOS.filter((n) => !yaExiste(n));

  const ordenados = [...ministries].sort(porNombre);
  const mios = myUserId ? ordenados.filter((m) => m.leaderId === myUserId) : [];
  const otros = ordenados.filter((m) => !mios.includes(m));
  const proximoDe = (id) => eventos.filter((e) => esDelGrupo(e, id) && (e.date || "") >= hoyIso).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  const planesDe = (m) => (m.plan || []).filter((p) => (p.date || "").slice(0, 7) === mesActual).length;
  const tarjetas = (lista) => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12, marginBottom: 18 }}>
      {lista.map((m) => <TarjetaGrupo key={m.id} m={m} proximo={proximoDe(m.id)} planesMes={planesDe(m)} nombreMes={nombreMes} onSelect={onSelect} />)}
    </div>
  );
  const nuevo = useAspectoNuevo();
  const subtitulo = (t) => nuevo ? <div className="wf-seccion"><h2>{t[0] + t.slice(1).toLowerCase()}</h2></div> : <div style={{ fontSize: 11, fontWeight: 700, color: "var(--wf-muted)", letterSpacing: 0.4, marginBottom: 8 }}>{t}</div>;

  return (
    <div className="screen-enter wf-pantalla" style={{ padding: "20px 20px 96px", maxWidth: 820, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
      <EncabezadoPestana titulo="Grupos" subtitulo="Alabanza, niños, jóvenes… cada uno planifica su mes" />
      {isAdminViewer && ministries.length > 0 && <BotonAgregar onClick={() => abrirNuevo()} etiqueta="Nuevo grupo" />}

      {ministries.length === 0 && (
        <div style={{ background: "var(--wf-card)", borderRadius: 16, boxShadow: "var(--wf-sombra)", padding: 18, marginBottom: 18 }}>
          <div style={{ width: 44, height: 44, borderRadius: 14, background: "rgba(232,130,30,0.14)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 10 }}><Users size={22} color="var(--wf-brand-accent)" /></div>
          <div style={{ fontSize: nuevo ? 19 : 16, fontWeight: nuevo ? 800 : 700, letterSpacing: nuevo ? "-0.02em" : undefined, marginBottom: 4 }}>Todavía no hay grupos</div>
          {isAdminViewer ? (<>
            <div style={{ fontSize: nuevo ? 15 : 13, color: "var(--wf-muted)", marginBottom: 12, lineHeight: 1.45 }}>Toca uno para crearlo al instante. Después le pones su líder.</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              {IDEAS_GRUPOS.map((n, i) => (
                <button key={n} onClick={() => onCreate({ name: n, leaderId: "", color: MINISTRY_COLORS[i % MINISTRY_COLORS.length] })} className={nuevo ? "wf-pastilla" : "hoverable"} style={nuevo ? undefined : { display: "flex", alignItems: "center", gap: 5, border: "1px solid var(--wf-border)", background: "var(--wf-hover)", borderRadius: 20, padding: "8px 13px", fontSize: 13, fontWeight: 600, cursor: "pointer", color: "var(--wf-text)" }}>
                  <Plus size={13} color="var(--wf-brand-accent)" /> {n}
                </button>
              ))}
            </div>
            <button onClick={() => abrirNuevo()} style={{ ...primaryBtn, width: "auto", padding: "9px 16px" }}>Crear otro grupo</button>
          </>) : (
            <div style={{ fontSize: 13, color: "var(--wf-muted)", lineHeight: 1.45 }}>Cuando un administrador cree los grupos de la iglesia, aquí verás los tuyos.</div>
          )}
        </div>
      )}

      {mios.length > 0 && (<>{subtitulo("MIS GRUPOS")}{tarjetas(mios)}</>)}
      {otros.length > 0 && (<>{mios.length > 0 && subtitulo("OTROS GRUPOS")}{tarjetas(otros)}</>)}

      {showForm && (
        <ModalShell title="Nuevo grupo" icon={LayoutGrid} color="#5661B3" onClose={() => setShowForm(false)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Field label="Nombre" required><input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej. Matrimonios" style={inputStyle} /></Field>
            {ideasLibres.length > 0 && !form.name && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: -4 }}>
                {ideasLibres.map((n) => <button key={n} onClick={() => setForm({ ...form, name: n })} style={{ border: "1px solid var(--wf-border)", background: "var(--wf-hover)", borderRadius: 16, padding: "5px 10px", fontSize: 12, cursor: "pointer", color: "var(--wf-text)" }}>{n}</button>)}
              </div>
            )}
            <Field label="Líder">
              <select value={form.leaderId} onChange={(e) => setForm({ ...form, leaderId: e.target.value })} style={inputStyle}>
                <option value="">Sin asignar</option>
                {[...usuariosReales].sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es")).map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
              </select>
            </Field>
            <Field label="Color">
              <div style={{ display: "flex", gap: 8 }}>
                {MINISTRY_COLORS.map((c) => (<button key={c} onClick={() => setForm({ ...form, color: c })} style={{ width: 30, height: 30, borderRadius: "50%", background: c, border: form.color === c ? "3px solid var(--wf-text)" : "1px solid var(--wf-border)", cursor: "pointer" }} />))}
              </div>
            </Field>
          </div>
          <button onClick={submit} disabled={!form.name.trim()} style={{ ...primaryBtn, marginTop: 14, opacity: form.name.trim() ? 1 : 0.4 }}>Crear grupo</button>
        </ModalShell>
      )}
    </div>
  );
}

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const diaSemana = (iso) => { const [y, m, d] = String(iso || "").split("-").map(Number); return d ? DIAS[new Date(y, m - 1, d).getDay()] : ""; };
const fechaLarga = (iso) => (iso ? `${diaSemana(iso)} ${fechaCorta(iso)}` : "");
const fechaCorta = (iso) => { const [, m, d] = String(iso || "").split("-").map(Number); return d ? `${d} ${MESES[m - 1].slice(0, 3).toLowerCase()}` : ""; };

// Plan anual del ministerio: los 12 meses de un vistazo, con sus eventos y su planificación.
// Tocar un mes abre ese mes; tocar un evento lo abre.
function VistaAnual({ anio, ministry, plan, eventos, onAbrirMes, onAbrirEvento }) {
  const nuevo = useAspectoNuevo();
  const hoy = new Date();
  // Al abrir el año en curso, ir directo al mes actual (lo de antes ya pasó).
  const mesActualRef = useRef(null);
  useEffect(() => {
    if (anio === hoy.getFullYear() && hoy.getMonth() > 1) mesActualRef.current?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }, [anio]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 10, marginBottom: 16 }}>
      {MESES.map((nombre, i) => {
        const key = monthKey(anio, i);
        const evs = eventos.filter((e) => (e.date || "").slice(0, 7) === key).sort((a, b) => a.date.localeCompare(b.date));
        const planes = plan.filter((p) => (p.date || "").slice(0, 7) === key && (p.title || "").trim()).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
        const esActual = anio === hoy.getFullYear() && i === hoy.getMonth();
        const vacio = !evs.length && !planes.length;
        return (
          <div key={key} ref={esActual ? mesActualRef : null} style={{ scrollMarginTop: 16, background: "var(--wf-card)", borderRadius: nuevo ? 20 : 16, padding: nuevo ? 14 : 12, boxShadow: esActual ? `0 0 0 2px ${ministry.color}` : nuevo ? "var(--wf-sombra)" : "0 3px 14px rgba(22,50,79,0.08)", display: "flex", flexDirection: "column", gap: 6 }}>
            <button onClick={() => onAbrirMes(key)} className="hoverable" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--wf-text)", textAlign: "left" }}>
              <span style={{ fontSize: nuevo ? 16.5 : 14, fontWeight: 700 }}>{nombre}</span>
              <span style={{ display: "flex", alignItems: "center", gap: 2, fontSize: nuevo ? 14 : 11, color: nuevo ? "var(--wf-muted)" : "var(--wf-faint)", minHeight: nuevo ? 34 : undefined }}>{vacio ? "Planificar" : "Abrir"} <ChevronRight size={13} /></span>
            </button>
            {evs.map((e) => (
              <button key={e.id} onClick={() => onAbrirEvento(e.id)} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 7, background: nuevo ? "color-mix(in srgb, var(--c) 11%, transparent)" : `${ministry.color}14`, border: "none", borderRadius: nuevo ? 13 : 10, padding: nuevo ? "10px 11px" : "6px 8px", cursor: "pointer", textAlign: "left", color: "var(--wf-text)" }}>
                <CalendarDays size={13} color={ministry.color} style={{ flexShrink: 0 }} />
                <span style={{ fontSize: nuevo ? 13.5 : 11, fontWeight: 700, color: ministry.color, flexShrink: 0 }}>{fechaCorta(e.date)}</span>
                <span style={{ fontSize: nuevo ? 14.5 : 12, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.title}</span>
              </button>
            ))}
            {planes.slice(0, 4).map((p) => (
              <div key={p.id} style={{ display: "flex", gap: 7, fontSize: nuevo ? 14.5 : 12, color: "var(--wf-text-2)", padding: "0 2px" }}>
                <span style={{ fontSize: nuevo ? 13.5 : 11, fontWeight: 700, color: "var(--wf-faint)", flexShrink: 0, minWidth: 40 }}>{fechaCorta(p.date)}</span>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.title}</span>
              </div>
            ))}
            {planes.length > 4 && <div style={{ fontSize: 11, color: "var(--wf-faint)", paddingLeft: 2 }}>+{planes.length - 4} más</div>}
            {vacio && <div style={{ fontSize: nuevo ? 14 : 12, color: "var(--wf-faint)" }}>Sin planes todavía</div>}
          </div>
        );
      })}
    </div>
  );
}

export function MinistryDetail({ myIglesiaId, ministry, usuariosReales, isAdminViewer, canEdit, onBack, onSavePlan, onAddResource, onEditResource, onRemoveResource, onSetLeader, onSetName, onSetColor, onSetPermisosLider, onDelete, eventos = [], puedeCrearEventos = false, onCrearEvento, onAbrirEvento, finanzas = null, myUserId = null }) {
  const [showResourceForm, setShowResourceForm] = useState(false);
  const [resourceDraft, setResourceDraft] = useState({ title: "", link: "" });
  // null = agregando uno nuevo; con valor = editando ese recurso ya existente (mismo modal para los dos).
  const [editingResourceId, setEditingResourceId] = useState(null);
  const [subiendoArchivoRecurso, setSubiendoArchivoRecurso] = useState(false);
  const [errorArchivoRecurso, setErrorArchivoRecurso] = useState("");
  const resourceFileInputRef = useRef(null);
  // El enlace de un recurso puede venir de pegarlo a mano O de subir un archivo (ver abajo) -- en
  // ambos casos termina siendo una URL normal en resourceDraft.link, pero una URL de Storage es larga
  // y fea para mostrarla tal cual en el campo de texto; esto la detecta para mostrar "Archivo
  // adjunto ✓" en su lugar.
  const esArchivoSubido = (link) => (link || "").includes("/storage/v1/object/public/recursos-ministerio/");
  const adjuntarArchivoRecurso = async (file) => {
    if (!file || !myIglesiaId) return;
    setSubiendoArchivoRecurso(true); setErrorArchivoRecurso("");
    try {
      const url = await subirArchivoRecurso(myIglesiaId, file);
      setResourceDraft((d) => ({ ...d, link: url, title: d.title || file.name.replace(/\.[^.]+$/, "") }));
    } catch (e) {
      setErrorArchivoRecurso(e.message || "No se pudo subir el archivo.");
    } finally {
      setSubiendoArchivoRecurso(false);
    }
  };

  // Planificación y recursos ahora viven por mes — cada ministerio puede tener años de historial, y
  // mezclar todos los meses en una sola lista larga (sobre todo los recursos, que antes no tenían
  // fecha) hacía difícil encontrar lo de AHORA. El mes elegido es solo de navegación (no se guarda);
  // siempre arranca en el mes actual al entrar al grupo.
  const hoy = new Date();
  const [selectedMonth, setSelectedMonth] = useState(monthKey(hoy.getFullYear(), hoy.getMonth()));
  const changeMonth = (delta) => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setSelectedMonth(monthKey(d.getFullYear(), d.getMonth()));
  };
  // Mes (planificar semana a semana) o Año (plan anual de un vistazo).
  const [vista, setVista] = useState("mes");
  useCerrarConAtras(vista !== "mes", () => setVista("mes")); // atrás desde Año regresa a Mes
  const anioSel = Number(selectedMonth.slice(0, 4));
  const cambiarAnio = (delta) => setSelectedMonth(`${anioSel + delta}${selectedMonth.slice(4)}`);
  // Nuevo evento del ministerio (Retiro, Vigilia, Reunión de damas…).
  const [nuevoEvento, setNuevoEvento] = useState(null); // null | { title, date, hora, location }
  const abrirNuevoEvento = () => {
    const hoyIso = new Date().toISOString().slice(0, 10);
    setNuevoEvento({ title: "", date: hoyIso.slice(0, 7) === selectedMonth ? hoyIso : `${selectedMonth}-01`, hora: "", location: "" });
  };
  const crearEvento = () => {
    if (!nuevoEvento?.title.trim() || !nuevoEvento.date) return;
    onCrearEvento?.({ title: nuevoEvento.title.trim(), date: nuevoEvento.date, hora: nuevoEvento.hora || null, dateLabel: "", location: nuevoEvento.location.trim() || "Por definir", ministryId: ministry.id });
    setNuevoEvento(null);
  };

  // La planificación se edita en un borrador LOCAL, no letra por letra contra Supabase — antes cada
  // tecla disparaba un guardado (borra-todo-y-reinserta) que la sincronización en tiempo real podía
  // llegar a pisar a mitad de camino (llega un refresco de otro dispositivo mientras el guardado de ESTE
  // todavía va de salida, y agarra la base de datos en el instante en que ya se borró lo viejo pero
  // todavía no se insertó lo nuevo). Ahora nada se manda hasta tocar "Guardar planificación".
  const [planDraft, setPlanDraft] = useState(ministry?.plan || []);
  const [planDirty, setPlanDirty] = useState(false);
  const [savingPlan, setSavingPlan] = useState(false);
  // El detalle de cada semana arranca colapsado (solo el título se ve de una) — con muchas semanas
  // cargadas, un cuadro de texto grande por cada una hacía la lista larguísima. La flechita lo
  // despliega para escribir o leer, y "Guardar planificación" vuelve a colapsar todo.
  const [expandedPlanIds, setExpandedPlanIds] = useState({});
  useEffect(() => {
    if (!planDirty) setPlanDraft(ministry?.plan || []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ministry?.id, ministry?.plan]);

  // Resumen del mes: texto libre aparte de la planificación semana a semana, para que el líder deje
  // un cierre general ("este mes nos enfocamos en...", asistencia, lo que destaca). Se carga/guarda
  // bajo demanda por mes (no viaja con el resto del ministerio) — ver la nota junto a
  // getResumenMensual en lib/ministerios.js sobre por qué.
  const [resumenGuardado, setResumenGuardado] = useState("");
  const [resumenDraft, setResumenDraft] = useState("");
  const [loadingResumen, setLoadingResumen] = useState(true);
  const [savingResumen, setSavingResumen] = useState(false);
  // Mismo criterio que expandedPlanIds más abajo (y que "Editar/Guardar" en el Setlist): colapsado por
  // defecto mostrando el texto fijo, un botón lo despliega para editar (o solo leer, si no puede
  // editar), y "Guardar" lo vuelve a colapsar — así no queda un cuadro de texto abierto todo el tiempo.
  const [expandedResumen, setExpandedResumen] = useState(false);
  useEffect(() => {
    if (!ministry) return;
    let cancelado = false;
    setLoadingResumen(true);
    getResumenMensual(ministry.id, selectedMonth)
      .then((texto) => { if (!cancelado) { setResumenGuardado(texto); setResumenDraft(texto); } })
      .catch((e) => { if (!cancelado) notifyError("No se pudo cargar el resumen del mes", e); })
      .finally(() => { if (!cancelado) setLoadingResumen(false); });
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ministry?.id, selectedMonth]);
  const resumenDirty = resumenDraft !== resumenGuardado;
  const saveResumen = async () => {
    setSavingResumen(true);
    try {
      await guardarResumenMensual(ministry.id, selectedMonth, resumenDraft);
      setResumenGuardado(resumenDraft);
      setExpandedResumen(false);
    } catch (e) {
      notifyError("No se pudo guardar el resumen del mes", e);
    } finally {
      setSavingResumen(false);
    }
  };
  const cancelEditResumen = () => { setResumenDraft(resumenGuardado); setExpandedResumen(false); };

  const [ajustesAbiertos, setAjustesAbiertos] = useState(false);
  const nuevo = useAspectoNuevo();

  if (!ministry) return null;

  const hoyIsoDet = `${monthKey(hoy.getFullYear(), hoy.getMonth())}-${String(hoy.getDate()).padStart(2, "0")}`;
  const proximoEvento = eventos.filter((e) => (e.date || "") >= hoyIsoDet).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  const grupoVacio = !(ministry.plan || []).length && !(ministry.resources || []).length && !eventos.length && !planDraft.length;

  const addDraftPlanItem = () => {
    const newId = nextMinistryChildId();
    // Propone el próximo domingo del mes elegido (o el 1 si ya pasaron todos).
    const [y, m] = selectedMonth.split("-").map(Number);
    let fecha = new Date(y, m - 1, 1);
    const hoyCero = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    if (fecha < hoyCero) fecha = hoyCero;
    while (fecha.getDay() !== 0) fecha = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate() + 1);
    const iso = fecha.getMonth() === m - 1 ? `${selectedMonth}-${String(fecha.getDate()).padStart(2, "0")}` : `${selectedMonth}-01`;
    setPlanDraft((plan) => [...plan, { id: newId, date: iso, title: "", detail: "" }]);
    setExpandedPlanIds((e) => ({ ...e, [newId]: true }));
    setPlanDirty(true);
  };
  const updateDraftPlanItem = (itemId, field, value) => { setPlanDraft((plan) => plan.map((p) => (p.id === itemId ? { ...p, [field]: value } : p))); setPlanDirty(true); };
  const removeDraftPlanItem = (itemId) => { setPlanDraft((plan) => plan.filter((p) => p.id !== itemId)); setPlanDirty(true); };
  const togglePlanExpanded = (itemId) => setExpandedPlanIds((e) => ({ ...e, [itemId]: !e[itemId] }));
  const savePlan = async () => {
    setSavingPlan(true);
    try {
      await onSavePlan(planDraft);
      setPlanDirty(false);
      setExpandedPlanIds({});
    } catch (e) {
      notifyError("No se pudo guardar la planificación", e);
    } finally {
      setSavingPlan(false);
    }
  };

  const submitResource = () => {
    if (!resourceDraft.title.trim()) return;
    if (editingResourceId) onEditResource(editingResourceId, { title: resourceDraft.title, link: resourceDraft.link });
    else onAddResource({ ...resourceDraft, month: selectedMonth });
    closeResourceForm();
  };
  const closeResourceForm = () => {
    setShowResourceForm(false);
    setEditingResourceId(null);
    setResourceDraft({ title: "", link: "" });
    setErrorArchivoRecurso("");
  };
  const startAddingResource = () => { setEditingResourceId(null); setResourceDraft({ title: "", link: "" }); setShowResourceForm(true); };
  const startEditingResource = (r) => { setEditingResourceId(r.id); setResourceDraft({ title: r.title, link: r.link || "" }); setShowResourceForm(true); };
  // Título de cada parte en el aspecto nuevo: el mes ya se ve arriba.
  const tituloParte = (texto, accion = null) => <div className="wf-seccion"><h2>{texto}</h2>{accion}</div>;
  const planForMonth = planDraft.filter((p) => (p.date || "").slice(0, 7) === selectedMonth).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const resourcesForMonth = ministry.resources.filter((r) => r.month === selectedMonth);

  return (
    <div className="screen-enter wf-pantalla" style={{ padding: nuevo ? "20px 20px 96px" : 20, maxWidth: 820, width: "100%", margin: "0 auto", boxSizing: "border-box", "--c": ministry.color }}>
      {nuevo ? (
        <header className="wf-hero wf-luz wf-portada" data-pieza={`grupo-${ministry.id}`} data-solo={proximoEvento ? undefined : ""}>
          <div className="wf-portada-fila">
            <button type="button" className="wf-redondo" onClick={onBack} aria-label="Volver a Grupos" title="Volver" style={{ marginLeft: -8 }}><ArrowLeft size={22} /></button>
            <span style={{ flex: 1 }} />
            {isAdminViewer && <button type="button" className="wf-pastilla" onClick={() => setAjustesAbiertos(true)}><Settings size={17} /> Ajustes</button>}
          </div>
          <div className="wf-portada-cuerpo">
            <span className="wf-icono" style={{ width: 54, height: 54, borderRadius: 18, background: "var(--wf-hover)", color: "inherit" }}><Users size={26} /></span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h1>{ministry.name}</h1>
              <div className="wf-hero-sub">{ministry.leaderName ? <>Líder: <b>{ministry.leaderName}</b></> : isAdminViewer ? <button type="button" className="wf-poner-lider" onClick={() => setAjustesAbiertos(true)}>+ Poner un líder</button> : "Sin líder todavía"}</div>
            </div>
          </div>
        </header>
      ) : (<>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <button onClick={onBack} style={iconGhost} aria-label="Volver a Grupos"><ArrowLeft size={16} /></button>
        {isAdminViewer && (
          <button onClick={() => setAjustesAbiertos(true)} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 6, border: "1px solid var(--wf-border)", background: "var(--wf-card)", borderRadius: 12, padding: "6px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer", color: "var(--wf-text)" }}>
            <Settings size={14} /> Ajustes del grupo
          </button>
        )}
      </div>
      {/* Encabezado limpio: nombre, líder y lo que viene. Lo que se configura vive en "Ajustes del grupo". */}
      <div style={{ borderRadius: 18, background: `linear-gradient(135deg, ${ministry.color}33, var(--wf-hover))`, padding: 18, marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 46, height: 46, borderRadius: 14, background: "var(--wf-card)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Users size={22} color={ministry.color} /></div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: 22, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ministry.name}</div>
            <div style={{ fontSize: 13, color: "var(--wf-text-2)", marginTop: 2 }}>{ministry.leaderName ? <>Líder: <b>{ministry.leaderName}</b></> : (isAdminViewer ? <button onClick={() => setAjustesAbiertos(true)} style={{ border: "none", background: "none", padding: 0, color: ministry.color, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>+ Poner un líder</button> : "Sin líder todavía")}</div>
          </div>
        </div>
        {proximoEvento && (
          <button onClick={() => onAbrirEvento?.(proximoEvento.id)} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", marginTop: 14, background: "var(--wf-card)", border: "none", borderRadius: 12, padding: "10px 12px", cursor: "pointer", textAlign: "left", color: "var(--wf-text)", boxShadow: "var(--wf-sombra)" }}>
            <CalendarDays size={16} color={ministry.color} style={{ flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--wf-muted)", letterSpacing: 0.4 }}>PRÓXIMO EVENTO</div>
              <div style={{ fontSize: 13.5, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><span style={{ color: ministry.color }}>{fechaLarga(proximoEvento.date)}</span> · {proximoEvento.title}</div>
            </div>
            <ChevronRight size={15} color="var(--wf-faint)" />
          </button>
        )}
      </div>
      </>)}
      {nuevo && proximoEvento && (
        <button type="button" onClick={() => onAbrirEvento?.(proximoEvento.id)} className="wf-fila wf-evento" data-pieza={`evento-${proximoEvento.id}`} style={{ marginBottom: 14 }}>
          <span className="wf-dia" data-claro="" aria-hidden="true"><b>{Number(proximoEvento.date.slice(8, 10))}</b><small>{MESES[Number(proximoEvento.date.slice(5, 7)) - 1]?.slice(0, 3)}</small></span>
          <span className="wf-fila-textos">
            <span className="wf-fila-sub" style={{ color: "var(--wf-active-text)", fontWeight: 600 }}>Próximo evento</span>
            <span className="wf-fila-titulo">{proximoEvento.title}</span>
          </span>
          <ChevronRight size={20} color="var(--wf-faint)" style={{ flexShrink: 0 }} aria-hidden="true" />
        </button>
      )}

      {/* Caja del grupo en Finanzas (Eldin, 2026-12-18): el líder elige aquí al tesorero; no se asigna dos veces. */}
      {finanzas && <CajaDelGrupo key={ministry.id} ministerioId={ministry.id} nombreGrupo={ministry.name} liderId={ministry.leaderId} miId={myUserId} puedoElegir={!!finanzas.veo} miembros={usuariosReales} />}

      {/* Mini guía cuando el grupo todavía no tiene nada. */}
      {canEdit && grupoVacio && (
        <div style={{ background: "var(--wf-card)", borderRadius: nuevo ? 22 : 16, boxShadow: "var(--wf-sombra)", padding: nuevo ? "18px 16px 8px" : 16, marginBottom: 18 }}>
          <div style={{ fontSize: nuevo ? 18 : 15, fontWeight: nuevo ? 800 : 700, letterSpacing: nuevo ? "-0.02em" : undefined, marginBottom: 2 }}>Así se usa un grupo</div>
          <div style={{ fontSize: nuevo ? 14.5 : 12.5, color: "var(--wf-muted)", marginBottom: 10 }}>Todo lo que pongas aquí lo ve el equipo del grupo.</div>
          {[
            { n: 1, t: "Planifica tus semanas", d: "Qué toca cada domingo o reunión.", b: "Agregar una fecha", f: () => { setVista("mes"); addDraftPlanItem(); } },
            { n: 2, t: "Comparte recursos", d: "Enlaces, PDF, audios para ensayar.", b: "Agregar recurso", f: startAddingResource },
            ...(puedeCrearEventos ? [{ n: 3, t: "Crea eventos del grupo", d: "Retiro, vigilia, reunión mensual…", b: "Nuevo evento", f: abrirNuevoEvento }] : []),
          ].map((paso) => nuevo ? (
            <button key={paso.n} type="button" className="wf-renglon wf-paso" onClick={paso.f} aria-label={`${paso.t}: ${paso.b}`}>
              <span className="wf-paso-n" aria-hidden="true">{paso.n}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 16, fontWeight: 700, letterSpacing: "-0.012em" }}>{paso.t}</span>
                <span className="wf-fila-sub" style={{ display: "block", whiteSpace: "normal" }}>{paso.d}</span>
              </span>
              <span className="wf-paso-mas" aria-hidden="true"><Plus size={19} /></span>
            </button>
          ) : (
            <div key={paso.n} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: "1px solid var(--wf-divider)" }}>
              <div style={{ width: 28, height: 28, borderRadius: "50%", background: `${ministry.color}22`, color: ministry.color, fontWeight: 800, fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{paso.n}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700 }}>{paso.t}</div>
                <div style={{ fontSize: 12, color: "var(--wf-muted)" }}>{paso.d}</div>
              </div>
              <button onClick={paso.f} className="hoverable" style={{ flexShrink: 0, border: "none", borderRadius: 10, padding: "7px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer", background: `${ministry.color}1f`, color: ministry.color }}>{paso.b}</button>
            </div>
          ))}
        </div>
      )}

      {/* Selector de mes: planificación y recursos viven todos en las mismas dos tablas sin importar
          el mes (se filtran acá por fecha/mes), así que cambiar de mes no pierde nada de lo ya
          cargado en otros meses — solo cambia qué parte de esa lista se ve y a qué mes se etiqueta
          lo nuevo que se agregue. */}
      {nuevo ? (
        <div className="wf-tarjeta wf-mes">
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button type="button" className="wf-redondo" onClick={() => (vista === "anio" ? cambiarAnio(-1) : changeMonth(-1))} aria-label={vista === "anio" ? "Año anterior" : "Mes anterior"}><ChevronLeft size={21} /></button>
            <b>{vista === "anio" ? anioSel : monthLabelFromKey(selectedMonth)}</b>
            <button type="button" className="wf-redondo" onClick={() => (vista === "anio" ? cambiarAnio(1) : changeMonth(1))} aria-label={vista === "anio" ? "Año siguiente" : "Mes siguiente"}><ChevronRight size={21} /></button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
            <button type="button" className="wf-pastilla" style={{ flex: 1 }} aria-pressed={vista === "anio"} onClick={() => setVista(vista === "anio" ? "mes" : "anio")}><CalendarDays size={17} /> {vista === "anio" ? "Ver el mes" : "Año completo"}</button>
            {puedeCrearEventos && <button type="button" className="wf-pastilla" style={{ flex: 1, background: "color-mix(in srgb, var(--wf-brand-accent) 16%, transparent)", color: "var(--wf-active-text)" }} onClick={abrirNuevoEvento}><Plus size={18} /> Nuevo evento</button>}
          </div>
        </div>
      ) : (
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        <div style={{ display: "flex", background: "var(--wf-hover)", borderRadius: 14, padding: 3 }}>
          {[["mes", "Mes"], ["anio", "Año completo"]].map(([v, t]) => (
            <button key={v} onClick={() => setVista(v)} style={{ border: "none", borderRadius: 11, padding: "7px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", background: vista === v ? ministry.color : "transparent", color: vista === v ? "#fff" : "var(--wf-text)" }}>{t}</button>
          ))}
        </div>
        <div style={{ flex: 1, minWidth: 210, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, background: "var(--wf-hover)", borderRadius: 14, padding: "5px 10px" }}>
          <button onClick={() => (vista === "anio" ? cambiarAnio(-1) : changeMonth(-1))} className="hoverable" style={iconGhost}><ChevronLeft size={16} /></button>
          <span style={{ fontSize: 13, fontWeight: 700, minWidth: 120, textAlign: "center" }}>{vista === "anio" ? anioSel : monthLabelFromKey(selectedMonth)}</span>
          <button onClick={() => (vista === "anio" ? cambiarAnio(1) : changeMonth(1))} className="hoverable" style={iconGhost}><ChevronRight size={16} /></button>
        </div>
        {puedeCrearEventos && (
          <button onClick={abrirNuevoEvento} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 6, border: "none", borderRadius: 14, padding: "9px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer", background: ministry.color, color: "#fff" }}>
            <Plus size={14} /> Nuevo evento
          </button>
        )}
      </div>
      )}

      {vista === "anio" ? (
        <VistaAnual anio={anioSel} ministry={ministry} plan={planDraft} eventos={eventos}
          onAbrirMes={(key) => { setSelectedMonth(key); setVista("mes"); }} onAbrirEvento={(id) => onAbrirEvento?.(id)} />
      ) : (<>
      {/* Eventos del ministerio en este mes (los crea el líder con "Nuevo evento"). */}
      {(() => {
        const delMes = eventos.filter((e) => (e.date || "").slice(0, 7) === selectedMonth).sort((a, b) => a.date.localeCompare(b.date));
        if (!delMes.length && !puedeCrearEventos) return null;
        if (nuevo) return (
          <>
            {tituloParte("Eventos")}
            {delMes.map((e) => (
              <button key={e.id} type="button" onClick={() => onAbrirEvento?.(e.id)} className="wf-fila wf-evento" data-pieza={e.id === proximoEvento?.id ? undefined : `evento-${e.id}`}>
                <span className="wf-dia" data-claro="" aria-hidden="true"><b>{Number(e.date.slice(8, 10))}</b><small>{diaSemana(e.date)}</small></span>
                <span className="wf-fila-textos"><span className="wf-fila-titulo">{e.title}</span>{e.location && <span className="wf-fila-sub">{e.location}</span>}</span>
                <ChevronRight size={20} color="var(--wf-faint)" style={{ flexShrink: 0 }} aria-hidden="true" />
              </button>
            ))}
            {!delMes.length && <div className="wf-nada">No hay eventos este mes. Toca “Nuevo evento” para crear uno (retiro, vigilia, reunión…).</div>}
          </>
        );
        return (
          <div style={{ background: "var(--wf-card)", boxShadow: "var(--wf-sombra)", borderRadius: 14, padding: 14, marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700, marginBottom: delMes.length ? 10 : 6 }}><CalendarDays size={15} color={ministry.color} /> Eventos de {monthLabelFromKey(selectedMonth)}</div>
            {delMes.map((e) => (
              <button key={e.id} onClick={() => onAbrirEvento?.(e.id)} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", background: `${ministry.color}12`, border: "none", borderRadius: 12, padding: "9px 10px", marginBottom: 6, cursor: "pointer", textAlign: "left", color: "var(--wf-text)" }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: ministry.color, minWidth: 44 }}>{fechaCorta(e.date)}</span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.title}</span>
                <ChevronRight size={15} color="var(--wf-faint)" />
              </button>
            ))}
            {!delMes.length && <div style={{ fontSize: 12, color: "var(--wf-faint)" }}>No hay eventos este mes. Toca "Nuevo evento" para crear uno (retiro, vigilia, reunión…).</div>}
          </div>
        );
      })()}

      {nuevo ? tituloParte("Planificación", canEdit && <button type="button" onClick={addDraftPlanItem} className="wf-pastilla wf-pastilla-chica"><Plus size={16} /> Agregar fecha</button>) : <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700 }}><ClipboardList size={15} color={ministry.color} /> Planificación de {monthLabelFromKey(selectedMonth)}</div>
        {canEdit && <button onClick={addDraftPlanItem} className="hoverable" style={miniBtnStyle}><Plus size={12} /> Agregar fecha</button>}
      </div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 10 }}>
        {planForMonth.map((p) => {
          const isExpanded = !!expandedPlanIds[p.id];
          if (!isExpanded && nuevo) return (
            <button key={p.id} type="button" onClick={() => togglePlanExpanded(p.id)} className="wf-fila wf-evento" style={{ marginBottom: 0 }}>
              <span className="wf-dia" data-claro="" data-color="" aria-hidden="true"><b>{Number(String(p.date || "").slice(8, 10)) || "?"}</b><small>{diaSemana(p.date)}</small></span>
              <span className="wf-fila-textos">
                <span className="wf-fila-titulo" style={{ color: p.title ? undefined : "var(--wf-faint)" }}>{p.title || "Sin título"}</span>
                {p.detail && <span className="wf-fila-sub">{p.detail.split("\n")[0]}</span>}
              </span>
              {canEdit ? <Pencil size={18} color="var(--wf-faint)" style={{ flexShrink: 0 }} /> : <ChevronDown size={18} color="var(--wf-faint)" style={{ flexShrink: 0 }} />}
            </button>
          );
          if (!isExpanded) return (
            // Cerrada se lee como una tarjeta ("Dom 20 dic · Tema"); al tocarla se abre para editar o leer el detalle.
            <button key={p.id} onClick={() => togglePlanExpanded(p.id)} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", background: "var(--wf-card)", border: "none", boxShadow: "var(--wf-sombra)", borderRadius: 14, padding: "10px 12px", cursor: "pointer", color: "var(--wf-text)" }}>
              <div style={{ width: 46, flexShrink: 0, textAlign: "center", background: `${ministry.color}14`, borderRadius: 10, padding: "5px 0" }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: ministry.color, textTransform: "uppercase" }}>{diaSemana(p.date)}</div>
                <div style={{ fontSize: 17, fontWeight: 800, color: ministry.color, lineHeight: 1.1 }}>{Number(String(p.date || "").slice(8, 10)) || "?"}</div>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: p.title ? "var(--wf-text)" : "var(--wf-faint)" }}>{p.title || "Sin título"}</div>
                {p.detail && <div style={{ fontSize: 12, color: "var(--wf-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: 1 }}>{p.detail.split("\n")[0]}</div>}
              </div>
              {canEdit ? <Pencil size={14} color="var(--wf-faint)" /> : <ChevronDown size={14} color="var(--wf-faint)" />}
            </button>
          );
          return (
          <div key={p.id} style={{ background: "var(--wf-card)", border: "none", boxShadow: nuevo ? "0 0 0 2px color-mix(in srgb, var(--c) 45%, transparent)" : `0 0 0 2px ${ministry.color}55`, borderRadius: nuevo ? 20 : 14, padding: 14 }}>
            {canEdit ? (<>
              <div style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                <input type="date" value={p.date || ""} onChange={(e) => updateDraftPlanItem(p.id, "date", e.target.value)} style={{ ...inputStyle, width: "auto", flex: "0 0 auto" }} aria-label="Fecha" />
                <input autoFocus={!p.title} value={p.title} onChange={(e) => updateDraftPlanItem(p.id, "title", e.target.value)} placeholder="¿Qué toca este día?" style={{ ...inputStyle, flex: 1, minWidth: 160, fontWeight: 700 }} />
              </div>
              <textarea value={p.detail} onChange={(e) => updateDraftPlanItem(p.id, "detail", e.target.value)} placeholder="Detalle, responsables, qué traer…" rows={4} style={{ ...inputStyle, resize: "vertical" }} />
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
                <button onClick={() => removeDraftPlanItem(p.id)} style={{ display: "flex", alignItems: "center", gap: 5, border: "none", background: "none", color: "#C23B32", fontSize: nuevo ? 15 : 12, fontWeight: 700, cursor: "pointer", padding: nuevo ? "10px 4px" : 0, fontFamily: nuevo ? "inherit" : undefined }}><Trash2 size={nuevo ? 16 : 13} /> Quitar</button>
                <button onClick={() => togglePlanExpanded(p.id)} style={{ display: "flex", alignItems: "center", gap: 4, border: "none", background: "none", color: "var(--wf-muted)", fontSize: nuevo ? 15 : 12, fontWeight: 700, cursor: "pointer", padding: nuevo ? "10px 4px" : 0, fontFamily: nuevo ? "inherit" : undefined }}>Listo <ChevronUp size={nuevo ? 17 : 13} /></button>
              </div>
            </>) : (
              <div onClick={() => togglePlanExpanded(p.id)} style={{ cursor: "pointer" }}>
                <div style={{ fontSize: nuevo ? 14 : 12, fontWeight: 700, color: ministry.color }}>{fechaLarga(p.date)}</div>
                <div style={{ fontSize: nuevo ? 17 : 14, fontWeight: 700, margin: "2px 0 6px" }}>{p.title}</div>
                <div style={{ fontSize: nuevo ? 15 : 12.5, color: "var(--wf-text-2)", whiteSpace: "pre-line", lineHeight: 1.5 }}>{p.detail || "Sin detalle."}</div>
              </div>
            )}
          </div>
          );
        })}
        {planForMonth.length === 0 && <div className={nuevo ? "wf-nada" : undefined} style={nuevo ? undefined : { color: "var(--wf-faint)", fontSize: 13 }}>Aún no hay planificación para {monthLabelFromKey(selectedMonth)}.</div>}
      </div>
      {/* Nada de lo de arriba se guarda solo — a propósito, para no disparar un guardado por cada tecla
          (ver el comentario junto al estado planDraft). Este botón es el único momento en que se manda
          todo a Supabase de una vez. */}
      {canEdit && (planDirty || savingPlan) && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 22 }}>
          <button onClick={savePlan} disabled={!planDirty || savingPlan} className="hoverable" style={{ ...primaryBtn, width: "auto", padding: nuevo ? "14px 22px" : "9px 18px", opacity: planDirty && !savingPlan ? 1 : 0.5, cursor: planDirty && !savingPlan ? "pointer" : "default" }}>
            {savingPlan ? "Guardando…" : "Guardar planificación"}
          </button>
          {planDirty && !savingPlan && <span style={{ fontSize: nuevo ? 14 : 11, color: nuevo ? "var(--wf-active-text)" : "var(--wf-brand-accent)", fontWeight: 700 }}>● Cambios sin guardar</span>}
        </div>
      )}

      {nuevo ? tituloParte("Recursos", canEdit && <button type="button" onClick={startAddingResource} className="wf-pastilla wf-pastilla-chica"><Plus size={16} /> Agregar</button>) : <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700 }}><FolderOpen size={15} color={ministry.color} /> Recursos de {monthLabelFromKey(selectedMonth)}</div>
        {canEdit && <button onClick={startAddingResource} className="hoverable" style={miniBtnStyle}><Plus size={12} /> Agregar recurso</button>}
      </div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {resourcesForMonth.map((r) => (
          <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, background: "var(--wf-card)", border: "none", boxShadow: "var(--wf-sombra)", borderRadius: nuevo ? 20 : 12, padding: nuevo ? "9px 8px 9px 12px" : "10px 12px" }}>
            {nuevo ? <span className="wf-icono"><FolderOpen size={20} /></span> : <FolderOpen size={14} color="var(--wf-faint)" />}
            <span style={{ fontSize: nuevo ? 15.5 : 13, fontWeight: nuevo ? 600 : undefined, flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{r.title}</span>
            {r.link && <a href={r.link} target="_blank" rel="noreferrer" aria-label={`Abrir ${r.title}`} style={{ color: "#2F5FA8", ...(nuevo ? { display: "flex", alignItems: "center", justifyContent: "center", width: 40, height: 44 } : {}) }}><ExternalLink size={nuevo ? 19 : 14} /></a>}
            {canEdit && <button onClick={() => startEditingResource(r)} title="Editar" style={{ ...iconGhost, color: "#2F5FA8", ...(nuevo ? { width: 40, height: 44 } : {}) }}><Pencil size={nuevo ? 18 : 14} /></button>}
            {canEdit && <button onClick={() => onRemoveResource(r.id)} title="Eliminar" style={{ ...iconGhost, color: "#C23B32", ...(nuevo ? { width: 40, height: 44 } : {}) }}><Trash2 size={nuevo ? 18 : 14} /></button>}
          </div>
        ))}
        {resourcesForMonth.length === 0 && <div className={nuevo ? "wf-nada" : undefined} style={nuevo ? undefined : { color: "var(--wf-faint)", fontSize: 13 }}>No hay recursos compartidos para {monthLabelFromKey(selectedMonth)}.</div>}
      </div>

      {/* Resumen del mes: nota de cierre general, aparte de la planificación semana a semana de abajo —
          a diferencia de esta, no se carga junto con el resto del ministerio (ver getResumenMensual). */}
      <div style={{ background: "var(--wf-card)", border: "none", boxShadow: "var(--wf-sombra)", borderRadius: nuevo ? 20 : 14, padding: nuevo ? 16 : 14, marginTop: 22, marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: nuevo ? 9 : 6, fontSize: nuevo ? 16.5 : 13, fontWeight: nuevo ? 800 : 700, letterSpacing: nuevo ? "-0.015em" : undefined, marginBottom: 8 }}>
          <StickyNote size={nuevo ? 19 : 15} color={ministry.color} /> Resumen de {monthLabelFromKey(selectedMonth)}
        </div>
        {loadingResumen ? (
          <div style={{ color: "var(--wf-faint)", fontSize: 13 }}>Cargando…</div>
        ) : !expandedResumen ? (
          // Colapsado por defecto (y después de cada "Guardar") — el texto queda fijo, con solo una
          // vista previa de una línea; tocar acá lo despliega, ya sea para editarlo o solo para leerlo
          // completo si no se puede editar.
          <div onClick={() => setExpandedResumen(true)} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: nuevo ? 15 : 12.5, color: resumenGuardado ? "var(--wf-text-2)" : "var(--wf-faint)" }}>
              {resumenGuardado || (canEdit ? "Sin resumen todavía — tocar para escribir uno." : "Sin resumen todavía.")}
            </span>
            <ChevronDown size={14} color="var(--wf-faint)" style={{ flexShrink: 0 }} />
          </div>
        ) : canEdit ? (
          <>
            <textarea
              autoFocus
              value={resumenDraft} onChange={(e) => setResumenDraft(e.target.value)}
              placeholder="Ej. este mes nos enfocamos en identidad en Cristo, 4 reuniones, buena asistencia..."
              rows={4} style={{ ...inputStyle, resize: "vertical" }}
            />
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
              <button onClick={saveResumen} disabled={!resumenDirty || savingResumen} className="hoverable" style={{ ...primaryBtn, width: "auto", padding: "7px 16px", fontSize: 12.5, opacity: resumenDirty && !savingResumen ? 1 : 0.5, cursor: resumenDirty && !savingResumen ? "pointer" : "default" }}>
                {savingResumen ? "Guardando…" : "Guardar resumen"}
              </button>
              {!savingResumen && <button onClick={cancelEditResumen} style={{ ...iconGhost, width: "auto", padding: "0 8px", fontSize: 12, fontWeight: 700 }}>Cancelar</button>}
              {resumenDirty && !savingResumen && <span style={{ fontSize: nuevo ? 14 : 11, color: nuevo ? "var(--wf-active-text)" : "var(--wf-brand-accent)", fontWeight: 700 }}>● Cambios sin guardar</span>}
            </div>
          </>
        ) : (
          <div onClick={() => setExpandedResumen(false)} className="hoverable" style={{ cursor: "pointer" }}>
            <div style={{ fontSize: nuevo ? 15 : 12.5, color: "var(--wf-text-2)", whiteSpace: "pre-line", lineHeight: 1.5 }}>{resumenGuardado || "Sin resumen todavía."}</div>
            <ChevronUp size={14} color="var(--wf-faint)" style={{ marginTop: 6 }} />
          </div>
        )}
      </div>

      </>)}

      {ajustesAbiertos && isAdminViewer && (
        <ModalShell title="Ajustes del grupo" icon={Settings} color={ministry.color} onClose={() => setAjustesAbiertos(false)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Field label="Nombre"><input value={ministry.name} onChange={(e) => onSetName(e.target.value)} style={inputStyle} /></Field>
            <Field label="Líder">
              <select value={ministry.leaderId || ""} onChange={(e) => onSetLeader(e.target.value || null)} style={inputStyle}>
                <option value="">Sin asignar</option>
                {[...usuariosReales].sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es")).map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
              </select>
            </Field>
            <Field label="Color">
              <div style={{ display: "flex", gap: 8 }}>
                {MINISTRY_COLORS.map((c) => (
                  <button key={c} onClick={() => onSetColor(c)} aria-label="Color del grupo" style={{ width: 30, height: 30, borderRadius: "50%", background: c, border: ministry.color === c ? "3px solid var(--wf-text)" : "1px solid rgba(0,0,0,0.15)", cursor: "pointer" }} />
                ))}
              </div>
            </Field>
            {/* Qué puede hacer el líder (permisos por grupo, 2026-10-30) — así no hace falta darle un rol aparte. */}
            <div style={{ background: "var(--wf-hover)", borderRadius: 14, padding: "10px 14px" }}>
              <div style={{ fontSize: nuevo ? 15.5 : 11, fontWeight: 700, color: nuevo ? "var(--wf-text)" : "var(--wf-muted)", letterSpacing: nuevo ? undefined : 0.4 }}>{nuevo ? "Qué puede hacer el líder" : "QUÉ PUEDE HACER EL LÍDER"}</div>
              <div style={{ fontSize: nuevo ? 14 : 11, color: nuevo ? "var(--wf-muted)" : "var(--wf-faint)", margin: "3px 0 4px", lineHeight: 1.4 }}>Siempre: editar este grupo y, en cada evento, el título y los encargados de los bloques vinculados a él. Además:</div>
              {PERMISOS_LIDER.map((pl) => {
                const activo = !!ministry.permisosLider?.[pl.clave];
                return (
                  <div key={pl.clave} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "7px 0", borderTop: "1px solid var(--wf-divider)" }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: nuevo ? 15 : 13, fontWeight: 700, color: "var(--wf-text)" }}>{pl.etiqueta}</div>
                      <div style={{ fontSize: nuevo ? 13.5 : 11, color: "var(--wf-muted)", marginTop: 1 }}>{pl.detalle}</div>
                    </div>
                    <button
                      type="button" role="switch" aria-checked={activo} aria-label={pl.etiqueta}
                      onClick={() => onSetPermisosLider({ ...(ministry.permisosLider || {}), [pl.clave]: !activo })}
                      style={{ flexShrink: 0, width: 42, height: 24, borderRadius: 14, border: "none", position: "relative", cursor: "pointer", background: activo ? "var(--wf-brand-accent)" : "var(--wf-border)" }}
                    >
                      <span style={{ position: "absolute", top: 3, left: activo ? 21 : 3, width: 18, height: 18, borderRadius: "50%", background: "#fff", transition: "left 0.15s" }} />
                    </button>
                  </div>
                );
              })}
            </div>
            {/* Borrar un grupo afecta a los bloques del Setlist vinculados en cualquier evento: solo administradores. */}
            <button onClick={() => { setAjustesAbiertos(false); onDelete(); }} style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, border: "1px solid rgba(194,59,50,0.35)", background: "transparent", color: "#C23B32", borderRadius: nuevo ? 17 : 12, padding: nuevo ? 14 : 10, fontSize: nuevo ? 15.5 : 13, fontWeight: 700, cursor: "pointer", fontFamily: nuevo ? "inherit" : undefined }}>
              <Trash2 size={nuevo ? 17 : 14} /> Eliminar este grupo
            </button>
          </div>
          <button onClick={() => setAjustesAbiertos(false)} style={{ ...primaryBtn, marginTop: 14 }}>Listo</button>
        </ModalShell>
      )}

      {nuevoEvento && (
        <ModalShell title={`Nuevo evento de ${ministry.name}`} icon={CalendarDays} color={ministry.color} onClose={() => setNuevoEvento(null)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Field label="¿Qué evento es?"><input autoFocus value={nuevoEvento.title} onChange={(e) => setNuevoEvento({ ...nuevoEvento, title: e.target.value })} placeholder="Ej. Retiro, Vigilia, Reunión mensual" style={inputStyle} /></Field>
            <Field label="Fecha"><input type="date" value={nuevoEvento.date} onChange={(e) => setNuevoEvento({ ...nuevoEvento, date: e.target.value })} style={inputStyle} /></Field>
            <Field label="Hora (opcional)"><input type="time" value={nuevoEvento.hora} onChange={(e) => setNuevoEvento({ ...nuevoEvento, hora: e.target.value })} style={inputStyle} /></Field>
            <Field label="Lugar (opcional)"><input value={nuevoEvento.location} onChange={(e) => setNuevoEvento({ ...nuevoEvento, location: e.target.value })} placeholder="Ej. Salón principal" style={inputStyle} /></Field>
          </div>
          <div style={{ fontSize: 11, color: "var(--wf-faint)", marginTop: 10 }}>Se abre el evento para que armes su programa y su equipo. Lo verán quienes asignes y los líderes.</div>
          <button onClick={crearEvento} disabled={!nuevoEvento.title.trim() || !nuevoEvento.date} style={{ ...primaryBtn, marginTop: 14, background: ministry.color, color: "#fff", opacity: nuevoEvento.title.trim() && nuevoEvento.date ? 1 : 0.4 }}>Crear evento</button>
        </ModalShell>
      )}

      {showResourceForm && (
        <ModalShell title={editingResourceId ? "Editar recurso" : "Agregar recurso"} icon={FolderOpen} color={ministry.color} onClose={closeResourceForm}>
          <Field label="Título" required><input value={resourceDraft.title} onChange={(e) => setResourceDraft({ ...resourceDraft, title: e.target.value })} placeholder="Ej. Guía de manualidades" style={inputStyle} /></Field>
          <div style={{ height: 10 }} />
          <Field label="Enlace (opcional si adjuntas un archivo)">
            <input
              value={esArchivoSubido(resourceDraft.link) ? "" : resourceDraft.link}
              onChange={(e) => setResourceDraft({ ...resourceDraft, link: e.target.value })}
              placeholder="https://..."
              style={inputStyle}
            />
          </Field>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
            <button type="button" onClick={() => resourceFileInputRef.current?.click()} disabled={subiendoArchivoRecurso} className="hoverable" style={{ ...addBtnStyle, flex: 1, opacity: subiendoArchivoRecurso ? 0.6 : 1 }}>
              <Paperclip size={13} color={ministry.color} />
              <span>{subiendoArchivoRecurso ? "Subiendo…" : esArchivoSubido(resourceDraft.link) ? "Archivo adjunto ✓ — tocar para cambiar" : "O adjuntar un archivo"}</span>
            </button>
            {esArchivoSubido(resourceDraft.link) && !subiendoArchivoRecurso && (
              <button type="button" onClick={() => setResourceDraft((d) => ({ ...d, link: "" }))} title="Quitar archivo" style={{ ...iconGhost, color: "#C23B32" }}><X size={14} /></button>
            )}
          </div>
          <input ref={resourceFileInputRef} type="file" style={{ display: "none" }} onChange={(e) => { adjuntarArchivoRecurso(e.target.files?.[0]); e.target.value = ""; }} />
          {errorArchivoRecurso && <div style={{ fontSize: 11, color: "#C23B32", marginTop: 6 }}>{errorArchivoRecurso}</div>}
          <div style={{ fontSize: 11, color: "var(--wf-faint)", marginTop: 6 }}>Hasta 20 MB — PDF, imagen, audio, lo que sea.</div>
          <button onClick={submitResource} disabled={subiendoArchivoRecurso} style={{ ...primaryBtn, marginTop: 14, opacity: subiendoArchivoRecurso ? 0.6 : 1 }}>{editingResourceId ? "Guardar cambios" : "Agregar"}</button>
        </ModalShell>
      )}
    </div>
  );
}
