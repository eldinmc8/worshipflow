// Ajustes: perfil, iglesia, miembros, pantallas y TV, apariencia y ayuda. Separada de PrototipoWorshipFlow.jsx el 2026-11-02 sin cambiar el código.
import ConPlan from "../components/ConPlan.jsx";
import { useState, useEffect, useMemo } from "react";
import { useSubpantalla } from "../lib/atras.js";
import { getInstallState, subscribeInstallState, promptInstall, isIosSafari } from "../lib/pwaInstall.js";
import { showToast, notifyError } from "../lib/toast.js";
import { getTema, setTema } from "../lib/theme.js";
import { supabase } from "../lib/supabaseClient.js";
import { confirmDialog } from "../lib/confirm.js";
import { estaSuscritoPush, suscribirPush, desuscribirPush, esRechazoDeNotificaciones } from "../lib/notificaciones.js";
import { isUpcoming, formatFullDate } from "../lib/dates.js";
import { usePreferencias, TAMANOS_LETRA, setTamanoLetra, NOTACIONES, setNotacion, acordeEn, setInstrumento } from "../lib/preferencias.js";
import { INSTRUMENTOS } from "../lib/cambioTono.js";
import { ChevronRight, ChevronLeft, Wallet, KeyRound, Check, Calendar, Bell, Moon, Type, Music, Download, Radio, Tv, Users, Palette, Shield, Sparkles, MessageCircle, Send, LogOut, Trash2, Speaker, Clock, Crown, WifiOff, ClipboardCheck } from "lucide-react";
import PantallaOtroEquipo from "../components/PantallaOtroEquipo.jsx";
import { SalidaAudioModal, useSalidaAudioActual } from "../components/SalidaAudioVideos.jsx";
import { BibleDownloadSection } from "./biblia.jsx";
import PrepararSinConexion from "../components/PrepararSinConexion.jsx";
import ConectarConClaude from "../components/ConectarConClaude.jsx";
import FinanzasEnAjustes from "../components/FinanzasEnAjustes.jsx";
import { planFinanzas } from "../lib/finanzas.js";
import { IdentidadIglesiaModal, PantallaProyeccionModal, ChangePasswordModal, ChangeEmailModal, ZonaHorariaModal, MiWhatsappModal, EliminarIglesiaModal, EliminarCuentaModal } from "./ventanas.jsx";
import { etiquetaZona } from "../lib/zonasHorarias.js";
import { inputStyle, ModalShell, EncabezadoPestana, VolverHero } from "./compartido.jsx";
import { esTelefono } from "../lib/equipo.js";
import { nombreBotonIniciar, ponerAspectoNuevo, useAspectoNuevo } from "../lib/aspecto.js";
import { CORREO_SOPORTE, WHATSAPP_SOPORTE } from "../lib/soporte.js";
import { usePlan, planPorId, planActual, diasRestantes, abrirPlanes, tiene, nombrePlanRequerido } from "../lib/planes.js";
import { beneficioPorGrupo, estadoBeneficio, fechaBeneficio } from "../lib/beneficios.js";
import { AvisoBeneficioVencido } from "../components/BeneficioPlan.jsx";
import { configurarPredicacion, configurarAvisoTresDias } from "../lib/revisionBosquejo.js";

function NavRow({ icon: Icon, label, onClick, right, danger }) {
  const nuevo = useAspectoNuevo();
  // Si no hay onClick propio de la fila (ej. cuando "right" ya es interactivo, como un ToggleSwitch),
  // usamos un <div> en vez de <button> — un <button> no puede contener otro <button> (HTML inválido).
  const Tag = onClick ? "button" : "div";
  if (nuevo) return (
    <Tag onClick={onClick} className="wf-fila wf-ajuste" style={{ cursor: onClick ? "pointer" : "default" }}>
      <span className="wf-icono" style={{ "--c": danger ? "#C23B32" : "#5661B3" }}><Icon size={20} /></span>
      <span className="wf-fila-textos" style={{ color: danger ? "#C23B32" : "var(--wf-text)" }}>{label}</span>
      {right}
    </Tag>
  );
  return (
    <Tag onClick={onClick} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", background: "var(--wf-card)", border: "none", boxShadow: "var(--wf-sombra)", borderRadius: 14, padding: "14px 16px", marginBottom: 8, cursor: onClick ? "pointer" : "default", boxSizing: "border-box" }}>
      <Icon size={18} color={danger ? "#C23B32" : "var(--wf-text-2)"} />
      <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: danger ? "#C23B32" : "var(--wf-text)" }}>{label}</span>
      {right}
    </Tag>
  );
}

function SectionLabel({ children }) {
  if (useAspectoNuevo()) return <div className="wf-seccion"><h2>{typeof children === "string" ? children[0] + children.slice(1).toLowerCase() : children}</h2></div>;
  return <div style={{ fontSize: 12, fontWeight: 700, color: "var(--wf-muted)", letterSpacing: 0.5, margin: "18px 0 8px" }}>{children}</div>;
}

function GrupoAjustes({ titulo, nota, children }) {
  if (useAspectoNuevo()) return (
    <div>
      <div className="wf-seccion"><h2>{titulo}</h2>{nota && <span style={{ fontSize: 14, color: "var(--wf-muted)" }}>{nota}</span>}</div>
      <div style={{ background: "var(--wf-card)", borderRadius: 22, boxShadow: "var(--wf-sombra)", overflow: "hidden" }}>{children}</div>
    </div>
  );
  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "0 4px", marginBottom: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--wf-muted)" }}>{titulo}</span>
        {nota && <span style={{ fontSize: 12, color: "var(--wf-faint)" }}>{nota}</span>}
      </div>
      <div style={{ background: "var(--wf-card)", borderRadius: 18, boxShadow: "var(--wf-sombra)", overflow: "hidden" }}>{children}</div>
    </div>
  );
}

// Fila de la portada de Ajustes: ícono en cuadrito de color, título, resumen y flecha. Las filas van
// separadas por una línea fina (regla .fila-ajuste + .fila-ajuste en index.css).
function FilaAjuste({ icon: Icon, color, label, sub, onClick }) {
  if (useAspectoNuevo()) return (
    <button type="button" onClick={onClick} className="wf-renglon" style={{ minHeight: 68, padding: "11px 14px" }}>
      <span className="wf-icono" style={{ "--c": color === "#16324F" ? "var(--wf-heading)" : color }}><Icon size={20} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 16, fontWeight: 700, letterSpacing: "-0.012em" }}>{label}</span>
        {sub && <span className="wf-fila-sub" style={{ display: "block" }}>{sub}</span>}
      </span>
      <ChevronRight size={20} color="var(--wf-faint)" style={{ flexShrink: 0 }} aria-hidden="true" />
    </button>
  );
  return (
    <button onClick={onClick} className="hoverable fila-ajuste" style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", minHeight: 60, textAlign: "left", background: "transparent", border: "none", padding: "12px 14px", cursor: "pointer", color: "var(--wf-text)", fontFamily: "inherit" }}>
      <span style={{ width: 34, height: 34, borderRadius: 10, background: color + "1F", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon size={18} color={color} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{label}</span>
        {sub && <span style={{ display: "block", fontSize: 12, color: "var(--wf-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sub}</span>}
      </span>
      <ChevronRight size={16} color="var(--wf-faint)" style={{ flexShrink: 0 }} />
    </button>
  );
}

function useInstallState() {
  const [state, setState] = useState(getInstallState);
  useEffect(() => subscribeInstallState(() => setState(getInstallState())), []);
  return state;
}

export function SettingsView({ realIsAdmin, myRole, roleOverride, setRoleOverride, myName, nameOverride, setNameOverride, usuariosReales, perfil, events, onSelectEvent, onGoToUsuarios, onGoToRoles, onGoToPlataforma, userId, myIglesiaId, teamName, isCompact, onVerTutorial, predicacion = null, onPredicacion = null, finanzas = null, onFinanzas = null, onAbrirFinanzas = null, logoUrl = null }) {
  const [showTeamList, setShowTeamList] = useState(false);
  // Finanzas (Eldin, 2027-01-02): los administradores de una iglesia en Crecimiento o Iglesia la encienden aquí.
  const [finPlan, setFinPlan] = useState(null);
  useEffect(() => { if (realIsAdmin && myIglesiaId) planFinanzas().then(setFinPlan).catch(() => {}); }, [realIsAdmin, myIglesiaId]);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showChangeEmail, setShowChangeEmail] = useState(false);
  const [showWhatsapp, setShowWhatsapp] = useState(false);
  const [showEliminarIglesia, setShowEliminarIglesia] = useState(false);
  const [showEliminarCuenta, setShowEliminarCuenta] = useState(false);
  const [showIdentidad, setShowIdentidad] = useState(false);
  const [showPantalla, setShowPantalla] = useState(false);
  const [showSalidaAudio, setShowSalidaAudio] = useState(false);
  const [showZona, setShowZona] = useState(false);
  const [zonaIglesia, setZonaIglesia] = useState(perfil?.iglesias?.zona_horaria || null);
  useEffect(() => { if (perfil?.iglesias?.zona_horaria) setZonaIglesia(perfil.iglesias.zona_horaria); }, [perfil?.iglesias?.zona_horaria]);
  const salidaAudio = useSalidaAudioActual();
  const [showOtroEquipoAjustes, setShowOtroEquipoAjustes] = useState(false); // false · "proyeccion" · "escenario"
  const [pushEstado, setPushEstado] = useState("cargando"); // cargando | activo | inactivo | bloqueado | sin-soporte
  const [pushBusy, setPushBusy] = useState(false);
  const [screensBusy, setScreensBusy] = useState(false);
  const activarDeteccionPantallas = async () => {
    setScreensBusy(true);
    try {
      await window.getScreenDetails();
      showToast(`Listo. Con el proyector conectado, "${nombreBotonIniciar()}" abre la proyección ahí sola. Dale doble clic y sale en pantalla completa de una vez.`, "info");
    } catch {
      showToast("No se concedió el permiso. Intenta de nuevo y acepta el permiso de \"administrar ventanas en varias pantallas\" que pida el navegador.");
    } finally {
      setScreensBusy(false);
    }
  };
  // Modo oscuro del chrome — de este dispositivo nada más (ver lib/theme.js), NO afecta a Proyección.
  // Por defecto la app se queda clara; "Automático" sigue el tema del celular/computadora.
  const [tema, setTemaState] = useState(getTema());
  const cambiarTema = (t) => { setTema(t); setTemaState(t); };
  const install = useInstallState();
  // "Continuar con Google" en Ajustes: vincula/desvincula Google como método alterno de inicio de
  // sesión para ESTA cuenta ya invitada — no reemplaza la invitación, solo evita tener que escribir la
  // contraseña la próxima vez. Ver AuthGate.jsx para el resguardo de que nadie sin invitación entre así.
  const [googleLinked, setGoogleLinked] = useState(null); // null: cargando · true/false
  const [googleBusy, setGoogleBusy] = useState(false);
  useEffect(() => {
    supabase.auth.getUserIdentities()
      .then(({ data }) => setGoogleLinked(!!data?.identities?.some((i) => i.provider === "google")))
      .catch(() => setGoogleLinked(false));
  }, []);
  const vincularGoogle = async () => {
    setGoogleBusy(true);
    const { error } = await supabase.auth.linkIdentity({ provider: "google", options: { redirectTo: window.location.origin } });
    if (error) { notifyError("No se pudo vincular Google", error); setGoogleBusy(false); }
    // si no hay error, el navegador redirige a Google — vuelve solo a esta pantalla ya vinculada
  };
  const desvincularGoogle = async () => {
    if (!(await confirmDialog("¿Dejar de poder entrar con Google? Vas a seguir pudiendo entrar con tu correo y contraseña.", { textoConfirmar: "Desvincular" }))) return;
    setGoogleBusy(true);
    try {
      const { data } = await supabase.auth.getUserIdentities();
      const identidad = data?.identities?.find((i) => i.provider === "google");
      if (identidad) { await supabase.auth.unlinkIdentity(identidad); setGoogleLinked(false); }
    } catch (e) {
      notifyError("No se pudo desvincular", e);
    } finally {
      setGoogleBusy(false);
    }
  };
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setPushEstado("sin-soporte");
      return;
    }
    const bloqueado = () => (typeof Notification !== "undefined" && Notification.permission === "denied" ? "bloqueado" : "inactivo");
    estaSuscritoPush().then((si) => setPushEstado(si ? "activo" : bloqueado())).catch(() => setPushEstado(bloqueado()));
  }, []);
  const activarPush = async () => {
    setPushBusy(true);
    try {
      await suscribirPush(userId);
      setPushEstado("activo");
    } catch (e) {
      // No dar permiso no es una falla: se explica cómo desbloquearlo (sin "inténtalo de nuevo" ni alerta).
      if (esRechazoDeNotificaciones(e)) setPushEstado(e.codigo === "sin-soporte" ? "sin-soporte" : "bloqueado");
      else notifyError("No se pudo activar las notificaciones push", e);
    } finally {
      setPushBusy(false);
    }
  };
  const desactivarPush = async () => {
    setPushBusy(true);
    try {
      await desuscribirPush();
      setPushEstado("inactivo");
    } catch (e) {
      notifyError("No se pudo desactivar las notificaciones push", e);
    } finally {
      setPushBusy(false);
    }
  };
  const ROLE_OPTIONS = ["Administrador", "Multimedia", "Músico", "Miembro", "Supervisor", ...(predicacion ? ["Pastor"] : [])];
  const initials = (myName || "?").split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const misEventos = useMemo(
    () => events.filter((e) => !e.esPlantilla && isUpcoming(e) && (
      e.serviceOrder.some((item) => (item.encargados || []).some((m) => m.n === myName)) ||
      (e.worshipRoles || []).some((r) => (r.members || []).some((m) => m.n === myName))
    )),
    [events, myName]
  );
  // Reorganizado (pedido de Eldin, 2026-10-09): agrupado por lo que la persona busca — su cuenta
  // arriba, lo suyo, cómo se ve, este aparato, la iglesia (admins), ayuda. Lo de pruebas de
  // administrador queda guardado en "Opciones avanzadas" para que nadie lo toque sin querer.
  const { tamanoLetra, notacion, instrumento } = usePreferencias();
  const plan = usePlan();
  const [seccion, setSeccion] = useSubpantalla("ajustes", null); // null = portada · "cuenta" · "apariencia" · … (atrás regresa a la portada)
  const nuevo = useAspectoNuevo();
  const letraChica = nuevo ? 14 : 11; // notas debajo de cada ajuste
  const gris = nuevo ? "var(--wf-muted)" : "var(--wf-faint)";
  const chevron = <ChevronRight size={nuevo ? 20 : 16} color="var(--wf-faint)" style={{ flexShrink: 0 }} />;
  const tarjeta = { background: "var(--wf-card)", boxShadow: "var(--wf-sombra)", borderRadius: nuevo ? 22 : 14, padding: nuevo ? 16 : "12px 16px", marginBottom: nuevo ? 12 : 8 };
  const opcion = (activa) => ({ flex: 1, ...(nuevo ? { minHeight: 48, fontFamily: "inherit" } : {}), fontSize: nuevo ? 14.5 : 12.5, fontWeight: 700, padding: "9px 6px", borderRadius: nuevo ? 16 : 12, border: "none", cursor: "pointer", background: activa ? "var(--wf-brand-accent)" : "var(--wf-hover)", color: activa ? "var(--wf-brand-primary)" : "var(--wf-text)" });
  const subtitulo = (icono, texto) => (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
      {icono}
      <span style={{ fontSize: nuevo ? 16.5 : 14, fontWeight: nuevo ? 700 : 600, color: "var(--wf-text)" }}>{texto}</span>
    </div>
  );

  const signOut = async () => {
    if (!(await confirmDialog("¿Cerrar sesión?", { textoConfirmar: "Cerrar sesión" }))) return;
    supabase.auth.signOut();
  };

  // Ventanas: se dibujan igual que antes, estén donde estén (portada o sub-pantalla).
  const modales = (
    <>
      {showOtroEquipoAjustes && <PantallaOtroEquipo tipo={showOtroEquipoAjustes} iglesiaId={myIglesiaId} onCerrar={() => setShowOtroEquipoAjustes(false)} />}
      {showIdentidad && <ConPlan funcion="identidad" onCerrar={() => setShowIdentidad(false)}><IdentidadIglesiaModal iglesiaId={myIglesiaId} onClose={() => setShowIdentidad(false)} /></ConPlan>}
      {showZona && <ZonaHorariaModal iglesiaId={myIglesiaId} actual={zonaIglesia} onClose={() => setShowZona(false)} onGuardada={setZonaIglesia} />}
      {showPantalla && <PantallaProyeccionModal iglesiaId={myIglesiaId} onClose={() => setShowPantalla(false)} />}
      {showTeamList && (
        <ModalShell title={teamName} icon={Users} color="#6E63C7" onClose={() => setShowTeamList(false)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2, maxHeight: "60vh", overflowY: "auto" }}>
            {usuariosReales.map((u) => (
              <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 2px", borderBottom: "1px solid var(--wf-hover)" }}>
                {u.foto_url ? (
                  <img src={u.foto_url} alt="" style={{ width: 30, height: 30, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
                ) : (
                  <div style={{ width: 30, height: 30, borderRadius: "50%", background: "#6E63C7", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: "#fff", flexShrink: 0 }}>
                    {u.nombre.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase()}
                  </div>
                )}
                <span style={{ fontSize: 13, fontWeight: 600, flex: 1 }}>{u.nombre}</span>
                {u.rol === "admin" && <span style={{ fontSize: 11.5, fontWeight: 700, color: "#2F5FA8", background: "#E8F1FB", border: "1px solid #2F5FA8", borderRadius: 16, padding: "2px 8px" }}>ADMIN</span>}
              </div>
            ))}
          </div>
        </ModalShell>
      )}

      {showSalidaAudio && <SalidaAudioModal onClose={() => setShowSalidaAudio(false)} />}
      {showChangePassword && <ChangePasswordModal onClose={() => setShowChangePassword(false)} />}
      {showChangeEmail && <ChangeEmailModal emailActual={perfil?.email || ""} onClose={() => setShowChangeEmail(false)} />}
      {showWhatsapp && <MiWhatsappModal userId={userId} iglesiaId={myIglesiaId} zona={zonaIglesia} onClose={() => setShowWhatsapp(false)} />}
      {showEliminarIglesia && <EliminarIglesiaModal nombreIglesia={teamName || perfil?.iglesias?.nombre || ""} miembros={(usuariosReales || []).length} onClose={() => setShowEliminarIglesia(false)} />}
      {showEliminarCuenta && <EliminarCuentaModal nombreIglesia={teamName || perfil?.iglesias?.nombre || ""} onClose={() => setShowEliminarCuenta(false)} />}
    </>
  );

  // Ajustes con "menú por categorías" (rediseño, idea A — 2026-11-11): la portada es corta y cada
  // categoría abre su propia pantalla con EXACTAMENTE los mismos controles de antes. No cambia ninguna
  // función: solo dónde se encuentra cada cosa.
  const estadoAvisos = { "sin-soporte": "No disponibles en este navegador", activo: "Activados", inactivo: "Desactivados", bloqueado: "Bloqueados en este navegador", cargando: "" }[pushEstado] || "";
  const nombreTema = { claro: "Claro", oscuro: "Oscuro", auto: "Automático" }[tema] || "";
  const nombreTamano = (TAMANOS_LETRA.find((t) => t.value === tamanoLetra) || {}).label || "";
  const nombreNotacion = ((NOTACIONES.find((n) => n.value === notacion) || {}).label || "").replace(/\s+/g, " ");
  const textoPlan = plan ? (plan.en_prueba ? `${planPorId(plan.plan, plan.version).nombre} · Prueba, ${diasRestantes(plan.vence)} días` : planActual(plan).nombre) : "";
  // Beneficio de lanzamiento por grupo (2026-11-23): el grupo y hasta cuándo es gratis, junto al plan.
  const infoBeneficio = beneficioPorGrupo(plan?.beneficio?.grupo);
  const estadoBen = estadoBeneficio(plan?.beneficio);
  const textoBeneficio = !infoBeneficio ? "" : estadoBen === "activo"
    ? (infoBeneficio.mesesGratis > 0 ? `${infoBeneficio.nombre} · gratis hasta ${fechaBeneficio(plan.beneficio.gratis_hasta)}` : `${infoBeneficio.nombre} · $9.99 hasta ${fechaBeneficio(plan.beneficio.precio_hasta)}`)
    : estadoBen === "disponible" ? `${infoBeneficio.nombre} · beneficio por activar` : `${infoBeneficio.nombre} · plazo vencido`;
  const TITULOS = { cuenta: "Mi cuenta", fechas: "Mis próximas fechas", avisos: "Notificaciones", apariencia: "Apariencia", dispositivo: "Este dispositivo", proyeccion: "Proyección y pantallas", sinconexion: "Usar sin conexión", identidad: "Identidad y horario", predicacion: "Predicación", ayuda: "Ayuda y contacto", avanzado: "Avanzado", claude: "Conectar con tu IA", finanzas: "Finanzas" };

  if (seccion) {
    return (
      <div className="screen-enter wf-pantalla" style={{ padding: nuevo ? "20px 20px 96px" : 20, maxWidth: 640, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
        {nuevo ? <EncabezadoPestana titulo={TITULOS[seccion]} subtitulo={seccion === "apariencia" ? "Solo cambia cómo ves la app en este dispositivo" : null} antes={<VolverHero onClick={() => setSeccion(null)} etiqueta="Volver a Ajustes" />} /> : (<>
        <button onClick={() => setSeccion(null)} style={{ display: "inline-flex", alignItems: "center", gap: 2, background: "none", border: "none", padding: "10px 0", minHeight: 44, cursor: "pointer", fontSize: 15, fontWeight: 600, color: "#2F5FA8", fontFamily: "inherit" }}>
          <ChevronLeft size={20} /> Volver a Ajustes
        </button>
        <h2 style={{ fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.03em", fontSize: 28, fontWeight: 700, color: "var(--wf-heading)", margin: "4px 0 18px" }}>{TITULOS[seccion]}</h2>
        {seccion === "apariencia" && <div style={{ fontSize: 13.5, color: "var(--wf-muted)", margin: "-10px 0 16px" }}>Solo cambia cómo ves la app en este dispositivo. La proyección no se afecta.</div>}
        </>)}

        {seccion === "cuenta" && (
          <>
          {(
            <div style={{ marginBottom: 6 }}>
              <NavRow icon={KeyRound} label="Cambiar contraseña" onClick={() => setShowChangePassword(true)} right={chevron} />
              <NavRow icon={KeyRound} label="Cambiar mi correo" onClick={() => setShowChangeEmail(true)} right={chevron} />
              {userId && myIglesiaId && <NavRow icon={MessageCircle} label="Mi WhatsApp" onClick={() => setShowWhatsapp(true)} right={chevron} />}
              {googleLinked === true ? (
                <NavRow
                  icon={Check} label="Puedes entrar con Google"
                  right={googleBusy ? null : <span onClick={(e) => { e.stopPropagation(); desvincularGoogle(); }} style={{ fontSize: letraChica, color: gris, fontWeight: 600, cursor: "pointer" }}>Desvincular</span>}
                />
              ) : googleLinked === false ? (
                <NavRow icon={KeyRound} label="Entrar con Google" onClick={googleBusy ? undefined : vincularGoogle} right={googleBusy ? null : chevron} />
              ) : null}
            </div>
          )}
          {/* Eliminar mi cuenta (todos) y mi iglesia (solo el administrador de verdad, no "ver como otro rol"). Eldin, 2027-01-01. */}
          {userId && (
            <>
              <SectionLabel>ZONA DE PELIGRO</SectionLabel>
              <NavRow icon={Trash2} label="Eliminar mi cuenta" danger onClick={() => setShowEliminarCuenta(true)} right={chevron} />
              {realIsAdmin && myIglesiaId && <NavRow icon={Trash2} label="Eliminar mi iglesia" danger onClick={() => setShowEliminarIglesia(true)} right={chevron} />}
            </>
          )}

          </>
        )}
        {seccion === "fechas" && (
          <>
          {(
            misEventos.length ? (
              <div style={{ marginBottom: 8, display: "flex", flexDirection: "column", gap: 6 }}>
                {misEventos.map((e) => (
                  <button key={e.id} onClick={() => onSelectEvent(e.id)} className="hoverable" data-pieza={nuevo ? `evento-${e.id}` : undefined} style={{ textAlign: "left", fontFamily: nuevo ? "inherit" : undefined, color: nuevo ? "var(--wf-text)" : undefined, background: "var(--wf-card)", border: "none", boxShadow: nuevo ? "var(--wf-sombra)" : "0 2px 10px rgba(22,50,79,0.07)", borderRadius: nuevo ? 20 : 14, padding: nuevo ? "14px 16px" : "10px 14px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <div style={{ fontSize: nuevo ? 16 : 13, fontWeight: 700 }}>{e.title}</div>
                      <div style={{ fontSize: letraChica, color: gris }}>{formatFullDate(e.date) || e.dateLabel}</div>
                    </div>
                    <ChevronRight size={14} color="var(--wf-faint)" />
                  </button>
                ))}
              </div>
            ) : (
              <div style={nuevo ? { ...tarjeta, fontSize: 15, color: "var(--wf-muted)" } : { fontSize: 12, color: "var(--wf-faint)", marginBottom: 8, padding: "0 4px" }}>No tienes nada asignado en los próximos eventos.</div>
            )
          )}

          </>
        )}
        {seccion === "avisos" && (
          <>
          {pushEstado === "sin-soporte" ? (
            <NavRow icon={Bell} label="Avisos no disponibles en este navegador" right={null} />
          ) : pushEstado === "activo" ? (
            // A propósito sin un botón de un solo toque para desactivar — solo un enlace chico que primero
            // confirma con una advertencia, para que nadie las apague sin querer o sin pensarlo.
            <NavRow
              icon={Bell}
              label="Avisos al celular activados"
              right={pushBusy ? null : (
                <span
                  onClick={async (e) => { e.stopPropagation(); if (await confirmDialog("¿Seguro que quieres desactivar los avisos? Podrías perderte avisos de tus asignaciones y recordatorios de eventos.", { danger: true, textoConfirmar: "Desactivar" })) desactivarPush(); }}
                  style={{ fontSize: letraChica, color: gris, fontWeight: 600, cursor: "pointer" }}
                >
                  Desactivar
                </span>
              )}
            />
          ) : pushEstado === "inactivo" ? (
            <NavRow icon={Bell} label="Activar avisos al celular" onClick={activarPush} right={pushBusy ? null : chevron} />
          ) : pushEstado === "bloqueado" ? (
            <div style={{ ...tarjeta, display: "flex", gap: 10, alignItems: "flex-start" }}>
              <Bell size={18} color="var(--wf-brand-accent)" style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ fontSize: nuevo ? 15 : 12.5, color: "var(--wf-text-2)", lineHeight: 1.5 }}>
                <div style={{ fontSize: nuevo ? 16 : 13.5, fontWeight: 700, color: "var(--wf-text)", marginBottom: 2 }}>Tus avisos están bloqueados en este navegador</div>
                Para recibirlos, permite las notificaciones y vuelve a abrir la app:
                <br />• <b>Computadora (Chrome o Edge):</b> clic en el ícono junto a la dirección → Notificaciones → Permitir.
                <br />• <b>Android (Chrome):</b> toca el candado junto a la dirección → Permisos → Notificaciones → Permitir.
                <br />• <b>iPhone con la app instalada:</b> Ajustes del iPhone → WorshipFlow → Notificaciones → Activar.
              </div>
            </div>
          ) : null}

          </>
        )}
        {seccion === "apariencia" && (
          <>
          {/* Aspecto nuevo (Eldin, 2026-12-22): todos pueden volver al anterior por un tiempo. */}
          <div style={{ ...tarjeta, display: "flex", alignItems: "center", gap: 12 }}>
              <Sparkles size={nuevo ? 20 : 18} color="var(--wf-brand-accent)" style={{ flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: nuevo ? 16.5 : 14, fontWeight: 700, color: "var(--wf-text)" }}>Aspecto nuevo</div>
                <div style={{ fontSize: nuevo ? 14 : 12, color: "var(--wf-muted)", marginTop: 1 }}>Apágalo si prefieres el anterior. Solo cambia en {esTelefono() ? "este teléfono" : "este equipo"}.</div>
              </div>
              <button type="button" role="switch" aria-checked={nuevo} aria-label="Aspecto nuevo" onClick={() => ponerAspectoNuevo(!nuevo)}
                style={{ flexShrink: 0, width: 52, height: 32, borderRadius: 16, border: "none", position: "relative", cursor: "pointer", background: nuevo ? "var(--wf-brand-accent)" : "var(--wf-border)", transition: "background .2s" }}>
                <span style={{ position: "absolute", top: 4, left: 4, width: 24, height: 24, borderRadius: "50%", background: "#fff", boxShadow: "0 1px 4px rgba(0,0,0,.25)", transform: nuevo ? "translateX(20px)" : "none", transition: "transform .22s" }} />
              </button>
            </div>
          <div style={tarjeta}>
            {subtitulo(<Moon size={18} color="var(--wf-text-2)" />, "Modo de color")}
            <div style={{ display: "flex", gap: 6 }}>
              {[["claro", "Claro"], ["oscuro", "Oscuro"], ["auto", "Automático"]].map(([val, label]) => (
                <button key={val} onClick={() => cambiarTema(val)} style={opcion(tema === val)}>{label}</button>
              ))}
            </div>
          </div>
          <div style={tarjeta}>
            {subtitulo(<Type size={18} color="var(--wf-text-2)" />, "Tamaño de letra")}
            <div style={{ display: "flex", gap: 6 }}>
              {TAMANOS_LETRA.map((t, i) => (
                <button key={t.value} onClick={() => setTamanoLetra(t.value)} aria-pressed={tamanoLetra === t.value} style={{ ...opcion(tamanoLetra === t.value), display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                  <span style={{ fontSize: 14 + i * 4, lineHeight: 1.1 }}>Aa</span>
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
            <div style={{ fontSize: letraChica, color: "var(--wf-muted)", marginTop: 8, lineHeight: 1.4 }}>Solo en este dispositivo. No cambia la pantalla de proyección.</div>
          </div>
          <div style={tarjeta}>
            {subtitulo(<Music size={18} color="var(--wf-text-2)" />, "Cómo ver los tonos y acordes")}
            <div style={{ display: "flex", gap: 6 }}>
              {NOTACIONES.map((n) => (
                <button key={n.value} onClick={() => setNotacion(n.value)} aria-pressed={notacion === n.value} style={{ ...opcion(notacion === n.value), fontFamily: "'JetBrains Mono', monospace" }}>{n.label}</button>
              ))}
            </div>
            <div style={{ fontSize: letraChica, color: "var(--wf-muted)", marginTop: 8, lineHeight: 1.4 }}>
              Ejemplo: <b style={{ fontFamily: "'JetBrains Mono', monospace", color: "#1F8A73" }}>{acordeEn("G", notacion)} · {acordeEn("Em", notacion)} · {acordeEn("D/F#", notacion)}</b> — solo cambia lo que tú ves.
            </div>
          </div>
          <div style={tarjeta}>
            {subtitulo(<Music size={18} color="var(--wf-text-2)" />, "Mi instrumento")}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {INSTRUMENTOS.map((ins) => (
                <button key={ins.value} onClick={() => setInstrumento(ins.value)} aria-pressed={instrumento === ins.value} style={{ ...opcion(instrumento === ins.value), display: "flex", flexDirection: "column", alignItems: "flex-start", textAlign: "left", gap: 2 }}>
                  <span>{ins.label}</span>
                  <span style={{ fontSize: nuevo ? 13 : 10.5, fontWeight: 500, opacity: 0.8, lineHeight: 1.3 }}>{ins.detalle}</span>
                </button>
              ))}
            </div>
            <div style={{ fontSize: letraChica, color: "var(--wf-muted)", marginTop: 8, lineHeight: 1.4 }}>Para trompeta, saxo o corno: verás los acordes en el tono que tú lees. Solo en este dispositivo.</div>
          </div>

          </>
        )}
        {seccion === "dispositivo" && (
          <>
          {install.installed ? (
            <NavRow icon={Check} label="La app ya está instalada" right={null} />
          ) : install.canInstall ? (
            <NavRow icon={Download} label="Instalar la app" onClick={() => promptInstall()} right={chevron} />
          ) : isIosSafari() ? (
            <NavRow icon={Download} label="Compartir → Agregar a inicio para instalar" right={null} />
          ) : (
            <NavRow icon={Download} label="Instalar la app" right={<span style={{ fontSize: letraChica, color: gris }}>Desde el menú del navegador</span>} />
          )}
          {/* El navegador pide permiso para "administrar ventanas en varias pantallas" la primera vez que
              se usa getScreenDetails() -- si esa primera vez coincide con el clic de "Iniciar evento", para
              cuando la persona responde ya se perdió el "gesto de usuario" y la pantalla completa automática
              en el segundo monitor falla en silencio. Pidiéndolo acá, una sola vez, Chrome lo recuerda.
              Solo en computadora: un teléfono no maneja "otra pantalla" por HDMI. */}
          {!isCompact && typeof window !== "undefined" && "getScreenDetails" in window && (
            <>
              <NavRow
                icon={Radio}
                label={screensBusy ? "Pidiendo permiso…" : "Activar detección automática de pantalla"}
                onClick={screensBusy ? undefined : activarDeteccionPantallas}
                right={screensBusy ? null : chevron}
              />
              <div style={{ fontSize: letraChica, color: gris, margin: "-4px 4px 10px", lineHeight: 1.4 }}>
                Hazlo una vez, con el proyector o monitor ya conectado: así "{nombreBotonIniciar()}" abre la proyección ahí sola. Con doble clic sale en pantalla completa de una vez.
              </div>
            </>
          )}
          {/* Salida de audio de los videos (2026-11-08): imagen al proyector, sonido a la consola/mixer.
              Solo en computadora: es la que proyecta. */}
          {!isCompact && (
            <>
              <NavRow
                icon={Speaker}
                label="Salida de audio de los videos"
                onClick={() => setShowSalidaAudio(true)}
                right={<span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: letraChica, color: gris, maxWidth: 170, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{salidaAudio ? salidaAudio.label || "Elegida" : "Predeterminada"} {chevron}</span>}
              />
              <div style={{ fontSize: letraChica, color: gris, margin: "-4px 4px 10px", lineHeight: 1.4 }}>
                Para mandar el sonido del video a la consola o mixer mientras la imagen va al proyector.
              </div>
                </>
          )}
          {/* Solo tiene sentido en la computadora que proyecta. */}
          {!isCompact && <BibleDownloadSection />}

          </>
        )}
        {seccion === "sinconexion" && (tiene(plan, "sin_conexion") ? <PrepararSinConexion /> : (
          <div style={{ background: "var(--wf-card)", borderRadius: 16, padding: 16, boxShadow: "var(--wf-sombra)", textAlign: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--wf-heading)", marginBottom: 6 }}>Usar sin conexión es del plan {nombrePlanRequerido("sin_conexion")}</div>
            <p style={{ fontSize: 12.5, color: "var(--wf-text-2)", lineHeight: 1.5, margin: "0 0 12px" }}>Guarda canciones, cultos, fondos y la Biblia en esta computadora para proyectar aunque se vaya el internet.</p>
            <button onClick={abrirPlanes} style={{ border: "none", borderRadius: 12, padding: "10px 16px", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>Ver planes</button>
          </div>
        ))}
        {seccion === "proyeccion" && (
          <>
          <NavRow icon={Tv} label="Pantallas y TV" onClick={() => setShowOtroEquipoAjustes("proyeccion")} right={<span style={{ fontSize: letraChica, color: gris, display: "flex", alignItems: "center", gap: 4 }}>Proyección · Escenario {chevron}</span>} />

            {realIsAdmin && (
              <>
              <NavRow icon={Radio} label="Ajustes de la proyección" onClick={() => setShowPantalla(true)} right={<span style={{ fontSize: letraChica, color: gris, display: "flex", alignItems: "center", gap: 4 }}>Letra y versículos {chevron}</span>} />

              </>
            )}
          </>
        )}
        {seccion === "identidad" && realIsAdmin && (
          <>
              <NavRow icon={Palette} label="Identidad de la iglesia" onClick={() => setShowIdentidad(true)} right={chevron} />
              <NavRow icon={Clock} label="Zona horaria" onClick={() => setShowZona(true)} right={<span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: letraChica, color: gris, maxWidth: 190, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{zonaIglesia ? etiquetaZona(zonaIglesia) : ""} {chevron}</span>} />

          </>
        )}
        {seccion === "finanzas" && realIsAdmin && finPlan && (
          <FinanzasEnAjustes estado={finPlan} iglesia={teamName} logoUrl={logoUrl} puedoVer={!!finanzas?.veo} tarjeta={tarjeta} letra={nuevo ? 14.5 : 13}
            onCambio={(e) => { if (e) setFinPlan(e); onFinanzas?.(); showToast("Listo: Finanzas quedó encendida. La encuentras en la barra de abajo.", "info"); }}
            onAbrir={onAbrirFinanzas} />
        )}
        {seccion === "predicacion" && realIsAdmin && predicacion && (
          // Revisión del pastor (Eldin, 2026-12-25; ver lib/revisionBosquejo.js).
          <>
            <div style={tarjeta}>
              {subtitulo(<ClipboardCheck size={nuevo ? 20 : 17} color="#1F8A73" />, "Revisión del pastor")}
              <div style={{ fontSize: nuevo ? 14.5 : 13, color: "var(--wf-text-2)", lineHeight: 1.5 }}>
                Quien predica puede mandarle su bosquejo al pastor. El pastor lo devuelve con comentarios y correcciones, o lo aprueba.
              </div>
              <div style={{ fontSize: letraChica, fontWeight: 700, color: gris, letterSpacing: 0.4, margin: "14px 0 6px" }}>QUIÉN REVISA</div>
              {predicacion.pastores.length ? (
                <div style={{ fontSize: nuevo ? 15 : 13.5, color: "var(--wf-text)", lineHeight: 1.5 }}>{predicacion.pastores.map((p) => p.nombre).join(", ")}</div>
              ) : (
                <div style={{ fontSize: nuevo ? 14.5 : 13, color: "var(--wf-text-2)", lineHeight: 1.5 }}>Nadie todavía. En Miembros, dale el rol <b>Pastor</b> a quien revisa los bosquejos.</div>
              )}
              {onGoToUsuarios && (
                <button type="button" onClick={onGoToUsuarios} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10, background: "var(--wf-hover)", border: "none", borderRadius: 12, padding: "9px 12px", fontSize: 13.5, fontWeight: 700, color: "var(--wf-text)", cursor: "pointer", fontFamily: "inherit" }}>
                  <Users size={15} /> Ir a Miembros y roles
                </button>
              )}
            </div>
            <button type="button" role="switch" aria-checked={predicacion.revisionObligatoria}
              onClick={async () => {
                try {
                  const e = await configurarPredicacion(!predicacion.revisionObligatoria);
                  if (e) onPredicacion?.(e);
                  showToast(e?.revisionObligatoria ? "Listo: el bosquejo necesita el visto bueno del pastor." : "Listo: la revisión del pastor queda opcional.", "info");
                } catch (err) { notifyError("No se pudo guardar", err); }
              }}
              style={{ ...tarjeta, display: "flex", alignItems: "center", gap: 12, width: "100%", border: "none", cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontSize: nuevo ? 15.5 : 14, fontWeight: 700, color: "var(--wf-text)" }}>El visto bueno del pastor es obligatorio</span>
                <span style={{ display: "block", fontSize: letraChica, color: gris, lineHeight: 1.45, marginTop: 2 }}>{predicacion.revisionObligatoria ? "Sin el visto bueno, el bosquejo no se puede enviar a Multimedia." : "Apagado: mandarlo al pastor es opcional."}</span>
              </span>
              <span style={{ width: 44, height: 26, borderRadius: 13, background: predicacion.revisionObligatoria ? "#1F8A73" : "var(--wf-border)", position: "relative", flexShrink: 0, transition: "background .15s" }}>
                <span style={{ position: "absolute", top: 3, left: predicacion.revisionObligatoria ? 21 : 3, width: 20, height: 20, borderRadius: 10, background: "#fff", transition: "left .15s" }} />
              </span>
            </button>
            {/* Recordar el bosquejo 3 días antes (Eldin, 2027-01-01): cada iglesia decide; el del día antes sale siempre.
                null = todavía no se corrió 20270101000100_aviso_bosquejo_tres_dias.sql: no se muestra. */}
            {predicacion.avisoTresDias !== null && predicacion.avisoTresDias !== undefined && (
            <button type="button" role="switch" aria-checked={!!predicacion.avisoTresDias}
              onClick={async () => {
                try {
                  const e = await configurarAvisoTresDias(!predicacion.avisoTresDias);
                  if (e) onPredicacion?.(e);
                  showToast(e?.avisoTresDias ? "Listo: quien predica recibe el recordatorio 3 días antes y el día antes." : "Listo: quien predica recibe el recordatorio solo el día antes.", "info");
                } catch (err) { notifyError("No se pudo guardar", err); }
              }}
              style={{ ...tarjeta, display: "flex", alignItems: "center", gap: 12, width: "100%", border: "none", cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontSize: nuevo ? 15.5 : 14, fontWeight: 700, color: "var(--wf-text)" }}>Recordar el bosquejo 3 días antes</span>
                <span style={{ display: "block", fontSize: letraChica, color: gris, lineHeight: 1.45, marginTop: 2 }}>{predicacion.avisoTresDias ? "Si no ha enviado su bosquejo, quien predica recibe un aviso 3 días antes y otro el día antes." : "Apagado: el aviso sale solo el día antes."}</span>
              </span>
              <span style={{ width: 44, height: 26, borderRadius: 13, background: predicacion.avisoTresDias ? "#1F8A73" : "var(--wf-border)", position: "relative", flexShrink: 0, transition: "background .15s" }}>
                <span style={{ position: "absolute", top: 3, left: predicacion.avisoTresDias ? 21 : 3, width: 20, height: 20, borderRadius: 10, background: "#fff", transition: "left .15s" }} />
              </span>
            </button>
            )}
          </>
        )}
        {seccion === "claude" && <ConectarConClaude plan={plan} />}
        {seccion === "ayuda" && (
          <>
          {onVerTutorial && <NavRow icon={Sparkles} label="Ver el tutorial de nuevo" onClick={onVerTutorial} right={chevron} />}
          <NavRow icon={MessageCircle} label="Escríbenos por WhatsApp" onClick={() => { window.open(`https://wa.me/${WHATSAPP_SOPORTE}?text=${encodeURIComponent(`Hola, te escribo de ${teamName || "mi iglesia"} sobre WorshipFlow: `)}`, "_blank", "noopener"); }} right={<span style={{ fontSize: letraChica, color: gris }}>Dudas o ideas</span>} />
          <NavRow icon={Send} label="Escríbenos por correo" onClick={() => { window.location.href = `mailto:${CORREO_SOPORTE}?subject=${encodeURIComponent("WorshipFlow — " + (teamName || "mi iglesia"))}`; }} right={<span style={{ fontSize: letraChica, color: gris }}>{CORREO_SOPORTE}</span>} />

          </>
        )}
        {seccion === "avanzado" && realIsAdmin && (
          <>
              {/* Visible solo si soy_super_admin() dio true para esta cuenta (ver AuthGate.jsx). */}
              {onGoToPlataforma && <NavRow icon={Shield} label="Consola general" onClick={onGoToPlataforma} right={chevron} />}
              <SectionLabel>VER LA APP COMO OTRA PERSONA</SectionLabel>
              {(
            <div style={{ background: "var(--wf-card)", boxShadow: "var(--wf-sombra)", borderRadius: nuevo ? 22 : 16, padding: nuevo ? 16 : 14, marginBottom: 8 }}>
              <div style={{ fontSize: nuevo ? 16 : 12, fontWeight: 700, color: "var(--wf-text-2)", marginBottom: 6 }}>Elige a quién</div>
              <div style={{ fontSize: nuevo ? 14 : 11.5, color: "var(--wf-muted)", marginBottom: 8 }}>Para revisar que cada quien vea solo lo que le corresponde.</div>
              <select value={nameOverride || ""} onChange={(e) => setNameOverride(e.target.value || null)} style={{ ...inputStyle, marginBottom: 14 }}>
                <option value="">Yo mismo</option>
                {usuariosReales.map((u) => <option key={u.nombre} value={u.nombre}>{u.nombre}{u.rol === "admin" ? " (administrador)" : ""}</option>)}
              </select>
              <div style={{ fontSize: nuevo ? 16 : 12, fontWeight: 700, color: "var(--wf-text-2)", marginBottom: 6 }}>Probar la app con otro rol</div>
              <div style={{ fontSize: nuevo ? 14 : 11.5, color: "var(--wf-muted)", marginBottom: 8 }}>Solo en este dispositivo. Solo Administrador y Multimedia pueden controlar la transmisión en vivo.</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
                {ROLE_OPTIONS.map((r) => (
                  <button key={r} onClick={() => setRoleOverride(r === myRole && roleOverride ? null : r)} style={{ fontSize: nuevo ? 14.5 : 12, fontWeight: 700, padding: nuevo ? "0 16px" : "7px 12px", minHeight: nuevo ? 42 : undefined, fontFamily: nuevo ? "inherit" : undefined, borderRadius: nuevo ? 21 : 20, border: "none", cursor: "pointer", background: myRole === r ? "var(--wf-brand-accent)" : "var(--wf-hover)", color: myRole === r ? "var(--wf-brand-primary)" : "var(--wf-text)" }}>{r}</button>
                ))}
              </div>
            </div>
              )}

          </>
        )}
        {modales}
      </div>
    );
  }

  return (
    <div className="screen-enter wf-pantalla" style={{ padding: nuevo ? "20px 20px 96px" : 20, maxWidth: 640, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
      <EncabezadoPestana titulo="Ajustes" subtitulo="Tu cuenta, este dispositivo y tu iglesia" />

      {/* Perfil: abre "Mi cuenta" (contraseña y Google). */}
      <button onClick={() => setSeccion("cuenta")} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 14, width: "100%", textAlign: "left", background: "var(--wf-card)", border: "none", boxShadow: "var(--wf-sombra)", borderRadius: nuevo ? 24 : 18, padding: 16, cursor: "pointer", marginBottom: 12, color: "var(--wf-text)", fontFamily: "inherit" }}>
        {perfil?.foto_url ? (
          <img src={perfil.foto_url} alt="" style={{ width: 56, height: 56, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
        ) : (
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: "var(--wf-brand-primary)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, fontWeight: 700, flexShrink: 0, color: "var(--wf-on-brand-primary)" }}>{initials}</div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: nuevo ? 19 : 17, fontWeight: nuevo ? 800 : 700, letterSpacing: nuevo ? "-0.02em" : undefined }}>{myName || "Sin nombre"}</div>
          {perfil?.email && <div style={{ fontSize: nuevo ? 14.5 : 13, color: "var(--wf-muted)", overflow: "hidden", textOverflow: "ellipsis" }}>{perfil.email}</div>}
          <span style={{ display: "inline-block", marginTop: 6, background: "var(--wf-hover)", borderRadius: nuevo ? 10 : 6, padding: nuevo ? "4px 10px" : "3px 8px", fontSize: nuevo ? 13 : 11, fontWeight: 600, color: "var(--wf-text-2)" }}>{myRole}</span>
        </div>
        <span style={{ fontSize: 12, color: "var(--wf-faint)", display: "flex", alignItems: "center", gap: 2 }}>{nuevo ? null : "Mi cuenta "}{chevron}</span>
      </button>

      {realIsAdmin && plan && <AvisoBeneficioVencido beneficio={plan.beneficio} teamName={teamName} compacto />}

      {realIsAdmin && plan && (plan.en_prueba || plan.vencido || plan.sin_plan) && (
        <button onClick={abrirPlanes} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", background: "var(--wf-active-bg)", border: "none", borderRadius: 16, padding: "14px 16px", cursor: "pointer", marginBottom: 12, fontFamily: "inherit" }}>
          <Crown size={20} color="var(--wf-active-text)" style={{ flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--wf-active-text)" }}>{plan.vencido ? "Tu plan venció" : plan.sin_plan ? "Tu iglesia aún no tiene plan" : `Plan ${planPorId(plan.plan, plan.version).nombre} · Prueba`}</span>
            {plan.en_prueba && <span style={{ display: "block", fontSize: 12, color: "var(--wf-active-text)" }}>Te quedan {diasRestantes(plan.vence)} días</span>}
          </span>
          <span style={{ fontSize: 13, fontWeight: 700, color: "var(--wf-active-text)" }}>Ver planes</span>
        </button>
      )}

      <GrupoAjustes titulo="Para mí" nota="Solo en este dispositivo">
        <FilaAjuste icon={Bell} color="#E8821E" label="Notificaciones" sub={estadoAvisos} onClick={() => setSeccion("avisos")} />
        <FilaAjuste icon={Moon} color="#5661B3" label="Apariencia" sub={[nombreTema, `Letra ${nombreTamano.toLowerCase()}`, nombreNotacion].filter(Boolean).join(" · ")} onClick={() => setSeccion("apariencia")} />
        <FilaAjuste icon={Download} color="#1F8A73" label="Este dispositivo" sub={install.installed ? "App instalada" : "Instalar la app"} onClick={() => setSeccion("dispositivo")} />
        {!isCompact && <FilaAjuste icon={WifiOff} color="#16324F" label="Usar sin conexión" sub="Guardar todo para el culto sin internet" onClick={() => setSeccion("sinconexion")} />}
        <FilaAjuste icon={Calendar} color="#2F5FA8" label="Mis próximas fechas" sub={misEventos.length ? `${misEventos.length} ${misEventos.length === 1 ? "fecha" : "fechas"}` : "Nada asignado por ahora"} onClick={() => setSeccion("fechas")} />
        <FilaAjuste icon={Sparkles} color="#D97757" label="Conectar con tu IA" sub="Claude, ChatGPT o Gemini" onClick={() => setSeccion("claude")} />
      </GrupoAjustes>

      <GrupoAjustes titulo="Mi iglesia" nota={realIsAdmin ? "Solo administradores" : ""}>
        <FilaAjuste icon={Users} color="#6E63C7" label={teamName || "Mi equipo"} sub={`${usuariosReales.length} ${usuariosReales.length === 1 ? "miembro" : "miembros"}`} onClick={() => setShowTeamList(true)} />
        {realIsAdmin && <FilaAjuste icon={Users} color="#2F5FA8" label="Miembros y roles" sub="Invitar, permisos y estado" onClick={onGoToUsuarios} />}
        <FilaAjuste icon={Tv} color="#C23B32" label="Proyección y pantallas" sub={realIsAdmin ? "Pantallas y TV · Letra y versículos" : "Proyección · Escenario"} onClick={() => setSeccion("proyeccion")} />
        {realIsAdmin && <FilaAjuste icon={Palette} color="#B15EA0" label="Identidad y horario" sub={["Logo y colores", zonaIglesia ? etiquetaZona(zonaIglesia) : ""].filter(Boolean).join(" · ")} onClick={() => setSeccion("identidad")} />}
        {realIsAdmin && predicacion && <FilaAjuste icon={ClipboardCheck} color="#1F8A73" label="Predicación" sub={predicacion.pastores.length ? `Revisa: ${predicacion.pastores.map((p) => p.nombre.split(" ")[0]).join(", ")}${predicacion.revisionObligatoria ? " · obligatorio" : ""}` : "Revisión del pastor"} onClick={() => setSeccion("predicacion")} />}
        {realIsAdmin && finPlan && <FilaAjuste icon={Wallet} color="#1F8A73" label="Finanzas" sub={finPlan.encendida && finPlan.plan_ok ? "Encendida" : finPlan.plan_ok ? "Lista para encender" : "Con los planes Crecimiento e Iglesia"} onClick={() => setSeccion("finanzas")} />}
        {realIsAdmin && <FilaAjuste icon={Crown} color="#E8821E" label="Plan" sub={[textoPlan, textoBeneficio].filter(Boolean).join(" · ")} onClick={abrirPlanes} />}
      </GrupoAjustes>

      <GrupoAjustes titulo="Más">
        <FilaAjuste icon={MessageCircle} color="#1F8A73" label="Ayuda y contacto" sub="Tutorial, WhatsApp y correo" onClick={() => setSeccion("ayuda")} />
        {realIsAdmin && <FilaAjuste icon={Shield} color="#64707F" label="Avanzado" sub={nameOverride || roleOverride ? `Viendo como: ${nameOverride || roleOverride}` : "Ver como otra persona" + (onGoToPlataforma ? " · Consola" : "")} onClick={() => setSeccion("avanzado")} />}
      </GrupoAjustes>

      <button onClick={signOut} style={{ width: "100%", minHeight: nuevo ? 54 : 48, borderRadius: nuevo ? 19 : 14, border: "1px solid var(--wf-divider)", background: "var(--wf-card)", color: "#C23B32", fontSize: 15, fontWeight: 600, cursor: "pointer", marginTop: nuevo ? 22 : 4, fontFamily: "inherit", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
        <LogOut size={17} /> Cerrar sesión
      </button>

      {modales}

      <div style={{ textAlign: "center", fontSize: nuevo ? 13 : 11, color: nuevo ? "var(--wf-faint)" : "var(--wf-border-soft)", marginTop: 20 }}>WorshipFlow</div>
    </div>
  );
}

