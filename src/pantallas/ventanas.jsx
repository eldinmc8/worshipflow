// Ventanas sueltas de Ajustes y del Setlist (contraseña, identidad de la iglesia, ajustes de la proyección, selector de fondos). Separadas de PrototipoWorshipFlow.jsx el 2026-11-02 sin cambiar el código.
import { useState, useEffect, useRef } from "react";
import SelectorZonaHoraria from "../components/SelectorZonaHoraria.jsx";
import { etiquetaZona } from "../lib/zonasHorarias.js";
import { supabase } from "../lib/supabaseClient.js";
import { Radio, Palette, Download, KeyRound, Play, Image as ImgIcon, LayoutGrid, Trash2, Clock, Music, MessageCircle } from "lucide-react";
import CampoWhatsapp from "../components/CampoWhatsapp.jsx";
import { puedoExportarFinanzas, exportarFinanzas } from "../lib/exportarFinanzas.js";
import { eliminarMiIglesia, nombreCoincide, QUE_SE_BORRA, eliminarMiCuenta, confirmacionValida, PALABRA_CONFIRMAR, QUE_SE_BORRA_CUENTA } from "../lib/eliminarIglesia.js";
import { armarTelefono, paisSugerido, separarTelefono, mostrarTelefono } from "../lib/telefonoWhatsapp.js";
import { FORMATOS_LETRA } from "../lib/dividirTexto.js";
import AppLogo from "../AppLogo.jsx";
import { validarPassword } from "../lib/passwordSegura.js";
import MedidorPassword from "../MedidorPassword.jsx";
import { listarFondos, subirFondo, borrarFondo, FONDO_MAX_BYTES } from "../lib/multimedia.js";
import { confirmDialog } from "../lib/confirm.js";
import { notifyError, showToast, esFalloDeConexion } from "../lib/toast.js";
import { ModalShell, Field, primaryBtn, inputStyle, addBtnStyle, LIVE_FONTS } from "./compartido.jsx";
import { avisoDeEnlace } from "../lib/videoEnlace.js";
import { nombreDeAudio, avisoEnlaceAudio } from "../lib/audioCulto.js";
import { colorPropioDe, fondoFijo, tipoDeFondo, COLORES_LISOS, COLORES_LETRA, colorLetraValido } from "../lib/fondoDiapositiva.js";
import GaleriaDisenos from "../components/GaleriaDisenos.jsx";

// +502 3981 6407, sin "+" ni espacios para wa.me

// Cambiar la propia contraseña sin depender de un administrador — a diferencia de "Reiniciar
// contraseña" en Usuarios (que un admin usa para OTRA persona), esto es autoservicio: updateUser()
// de Supabase Auth ya cambia la contraseña de la sesión actual sin pedir la anterior.

// Fase 5: nombre, zona horaria, logo y colores de ESTA iglesia — antes de esto, lo único que existía
// era la base de datos lista para guardarlos (Fase 3) y mostrarlos (ver myIglesia en
// WorshipFlowPrototype), pero ningún administrador podía cambiarlos desde la app. Recarga la página
// al guardar en vez de propagar el cambio en memoria -- es la forma más simple y confiable de que el
// logo/colores nuevos se vean de una en TODA la app (nav, header, botones...), y esto no se usa
// seguido como para que valga la pena evitar ese recargo.
// Peso máximo que deja subir el bucket "logos-iglesias" (ver migración 20261001000100) — se
// comprueba también acá, antes de intentar subir, para un error inmediato en vez de esperar a que
// el servidor lo rechace.
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

const LOGO_TIPOS_VALIDOS = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

// Ajustes → Pantalla de proyección (pedido de Eldin, 2026-10-09): todo lo que depende del tamaño de la
// pantalla de cada iglesia, en un solo lugar. Antes "letra de canciones" vivía en Identidad.
export function PantallaProyeccionModal({ iglesiaId, onClose }) {
  const [cargando, setCargando] = useState(true);
  const [formatoLetra, setFormatoLetra] = useState("dos_lineas");
  const [dividirVersiculos, setDividirVersiculos] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    supabase.from("iglesias").select("formato_letra, dividir_versiculos").eq("id", iglesiaId).single()
      .then(({ data }) => {
        if (data) {
          setFormatoLetra(data.formato_letra || "dos_lineas");
          setDividirVersiculos(!!data.dividir_versiculos);
        }
        setCargando(false);
      });
  }, [iglesiaId]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    const { error } = await supabase.from("iglesias").update({ formato_letra: formatoLetra, dividir_versiculos: dividirVersiculos }).eq("id", iglesiaId);
    if (error) { setError(error.message); setBusy(false); return; }
    window.location.reload();
  };

  return (
    <ModalShell title="Pantalla de proyección" icon={Radio} color="var(--wf-brand-accent)" onClose={onClose}>
      {cargando ? (
        <div style={{ fontSize: 13, color: "var(--wf-faint)" }}>Cargando…</div>
      ) : (
        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 12, color: "var(--wf-muted)" }}>Ajusta cómo se reparte el texto según el tamaño de la pantalla de tu iglesia. Se aplica al proyectar: las canciones y versículos guardados no cambian.</div>
          <Field label="Letra de canciones en pantalla">
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {FORMATOS_LETRA.map((f) => {
                const elegido = formatoLetra === f.value;
                const ejemplo = f.value === "dos_lineas" ? ["Eres mi refugio eterno", "mi lugar seguro, Señor"]
                  : f.value === "una_linea_dos_renglones" ? ["Eres mi refugio", "eterno, Señor"] : ["Eres mi refugio eterno, Señor"];
                return (
                  <button
                    key={f.value} type="button" onClick={() => setFormatoLetra(f.value)}
                    style={{ display: "flex", alignItems: "center", gap: 10, textAlign: "left", padding: 8, borderRadius: 12, cursor: "pointer", background: "var(--wf-card)", border: elegido ? "2px solid var(--wf-brand-accent)" : "1px solid var(--wf-border)" }}
                  >
                    <div style={{ width: 92, height: 52, flexShrink: 0, borderRadius: 8, background: "#0C0E13", color: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 4, boxSizing: "border-box", textAlign: "center", lineHeight: 1.25, fontSize: f.value === "dos_lineas" ? 7 : f.value === "una_linea" ? 7.5 : 10 }}>
                      {ejemplo.map((l, i) => <div key={i} style={f.value === "una_linea_dos_renglones" && i === 1 ? { fontWeight: 800, textTransform: "uppercase" } : undefined}>{l}</div>)}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--wf-text)" }}>{f.label}</div>
                      <div style={{ fontSize: 12, color: "var(--wf-muted)" }}>{f.ayuda}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label="Versículos largos">
            <button
              type="button" onClick={() => setDividirVersiculos((v) => !v)} aria-pressed={dividirVersiculos}
              style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", padding: 10, borderRadius: 12, cursor: "pointer", background: "var(--wf-card)", border: dividirVersiculos ? "2px solid var(--wf-brand-accent)" : "1px solid var(--wf-border)" }}
            >
              <span style={{ width: 40, height: 24, borderRadius: 12, flexShrink: 0, position: "relative", background: dividirVersiculos ? "var(--wf-brand-accent)" : "var(--wf-border)", transition: "background 0.15s" }}>
                <span style={{ position: "absolute", top: 3, left: dividirVersiculos ? 19 : 3, width: 18, height: 18, borderRadius: 9, background: "#fff", transition: "left 0.15s" }} />
              </span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13, fontWeight: 700, color: "var(--wf-text)" }}>Dividir versículos largos en 2 o 3 partes</span>
                <span style={{ display: "block", fontSize: 12, color: "var(--wf-muted)" }}>Para pantallas chicas: cada parte lleva su "(1/2)" en la cita. Apagado, el versículo se proyecta completo.</span>
              </span>
            </button>
          </Field>
          {error && <div style={{ fontSize: 12, color: "#C23B32" }}>{error}</div>}
          <button type="submit" disabled={busy} style={{ ...primaryBtn, opacity: busy ? 0.6 : 1 }}>{busy ? "Guardando…" : "Guardar"}</button>
        </form>
      )}
    </ModalShell>
  );
}

export function IdentidadIglesiaModal({ iglesiaId, onClose }) {
  const [cargando, setCargando] = useState(true);
  const [nombre, setNombre] = useState("");
  const [zonaHoraria, setZonaHoraria] = useState("Etc/GMT+6");
  const [logoUrl, setLogoUrl] = useState("");
  const [colorPrimario, setColorPrimario] = useState("#16324F");
  const [colorAcento, setColorAcento] = useState("#E8821E");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [subiendoLogo, setSubiendoLogo] = useState(false);
  const [mostrarEnlaceManual, setMostrarEnlaceManual] = useState(false);

  useEffect(() => {
    supabase.from("iglesias").select("nombre, zona_horaria, logo_url, color_primario, color_acento").eq("id", iglesiaId).single()
      .then(({ data }) => {
        if (data) {
          setNombre(data.nombre || "");
          setZonaHoraria(data.zona_horaria || "Etc/GMT+6");
          setLogoUrl(data.logo_url || "");
          setColorPrimario(data.color_primario || "#16324F");
          setColorAcento(data.color_acento || "#E8821E");
        }
        setCargando(false);
      });
  }, [iglesiaId]);

  // Un archivo por iglesia, siempre en la MISMA ruta ("<iglesia_id>/logo.<ext>") — volver a subir
  // reemplaza el anterior (upsert). Como el navegador podría tener cacheada la imagen vieja en esa
  // misma URL, se le agrega "?v=<hora>" al guardar para que SIEMPRE pida la versión nueva.
  const subirLogo = async (file) => {
    if (!LOGO_TIPOS_VALIDOS.includes(file.type)) { setError("El logo debe ser una imagen (PNG, JPG, WEBP o SVG)."); return; }
    if (file.size > LOGO_MAX_BYTES) { setError("El logo no puede pesar más de 2 MB."); return; }
    setSubiendoLogo(true); setError("");
    const ext = file.name.split(".").pop().toLowerCase();
    const ruta = `${iglesiaId}/logo.${ext}`;
    const { error: uploadError } = await supabase.storage.from("logos-iglesias").upload(ruta, file, { upsert: true, contentType: file.type });
    if (uploadError) { setError("No se pudo subir el logo: " + uploadError.message); setSubiendoLogo(false); return; }
    const { data } = supabase.storage.from("logos-iglesias").getPublicUrl(ruta);
    setLogoUrl(`${data.publicUrl}?v=${Date.now()}`);
    setSubiendoLogo(false);
  };

  const HEX_VALIDO = /^#[0-9A-Fa-f]{6}$/;
  const submit = async (e) => {
    e.preventDefault();
    if (!nombre.trim()) { setError("El nombre no puede quedar vacío."); return; }
    // El selector de color SIEMPRE escribe un hex válido, pero el campo de texto a su lado se puede
    // editar a mano -- un valor inválido ahí (ej. "naranja" en vez de "#E8821E") dejaría ese color
    // sin efecto en TODA la app (var() sin valor válido = transparente), no solo en esta pantalla.
    if (!HEX_VALIDO.test(colorPrimario) || !HEX_VALIDO.test(colorAcento)) {
      setError("Los colores deben ser un código hexadecimal válido, ej. #16324F.");
      return;
    }
    setBusy(true); setError("");
    const { error } = await supabase.from("iglesias").update({
      nombre: nombre.trim(), zona_horaria: zonaHoraria,
      logo_url: logoUrl.trim() || null, color_primario: colorPrimario, color_acento: colorAcento,
    }).eq("id", iglesiaId);
    if (error) { setError(error.message); setBusy(false); return; }
    window.location.reload();
  };

  return (
    <ModalShell title="Identidad de la iglesia" icon={Palette} color="var(--wf-brand-accent)" onClose={onClose}>
      {cargando ? (
        <div style={{ fontSize: 13, color: "var(--wf-faint)" }}>Cargando…</div>
      ) : (
        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 2 }}>
            <AppLogo width={64} logoUrl={logoUrl.trim() || null} />
          </div>
          <Field label="Nombre de la iglesia"><input required value={nombre} onChange={(e) => setNombre(e.target.value)} style={inputStyle} /></Field>
          <Field label="Logo (opcional)">
            <label className="hoverable" style={{ ...addBtnStyle, justifyContent: "center", opacity: subiendoLogo ? 0.6 : 1, cursor: subiendoLogo ? "not-allowed" : "pointer" }}>
              <Download size={14} style={{ transform: "rotate(180deg)" }} />
              {subiendoLogo ? "Subiendo…" : logoUrl ? "Cambiar imagen" : "Subir una imagen"}
              <input
                type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" disabled={subiendoLogo}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) subirLogo(f); e.target.value = ""; }}
                style={{ display: "none" }}
              />
            </label>
            <div style={{ fontSize: 12, color: "var(--wf-faint)", marginTop: 4 }}>PNG, JPG, WEBP o SVG — máximo 2 MB. Vacío = trazo genérico de WorshipFlow.</div>
            <button type="button" onClick={() => setMostrarEnlaceManual((v) => !v)} style={{ background: "none", border: "none", color: "var(--wf-muted)", fontSize: 12, textDecoration: "underline", cursor: "pointer", padding: "6px 0 0" }}>
              {mostrarEnlaceManual ? "Ocultar enlace manual" : "O pega un enlace en su lugar"}
            </button>
            {mostrarEnlaceManual && (
              <input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://…" style={{ ...inputStyle, marginTop: 6 }} />
            )}
          </Field>
          <Field label="Color primario (fondos oscuros: encabezado, navegación)">
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="color" value={colorPrimario} onChange={(e) => setColorPrimario(e.target.value)} style={{ width: 40, height: 36, padding: 2, border: "1px solid var(--wf-border)", borderRadius: 8, background: "none", cursor: "pointer" }} />
              <input value={colorPrimario} onChange={(e) => setColorPrimario(e.target.value)} style={{ ...inputStyle, flex: 1, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }} />
            </div>
          </Field>
          <Field label="Color de acento (botones, resaltados)">
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="color" value={colorAcento} onChange={(e) => setColorAcento(e.target.value)} style={{ width: 40, height: 36, padding: 2, border: "1px solid var(--wf-border)", borderRadius: 8, background: "none", cursor: "pointer" }} />
              <input value={colorAcento} onChange={(e) => setColorAcento(e.target.value)} style={{ ...inputStyle, flex: 1, fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }} />
            </div>
          </Field>
          <Field label="Zona horaria">
            <SelectorZonaHoraria value={zonaHoraria} onChange={setZonaHoraria} estiloCampo={inputStyle} />
          </Field>
          {error && <div style={{ fontSize: 12, color: "#C23B32" }}>{error}</div>}
          <button type="submit" disabled={busy} style={{ ...primaryBtn, opacity: busy ? 0.6 : 1 }}>{busy ? "Guardando…" : "Guardar"}</button>
        </form>
      )}
    </ModalShell>
  );
}

// Ajustes → Zona horaria (2026-11-09): a la vista, sin tener que entrar a "Identidad de la iglesia".
// Se guarda en iglesias.zona_horaria (la base solo acepta zonas válidas). La usan los recordatorios
// automáticos, el tope diario del asistente y qué eventos cuentan como "próximos".
export function ZonaHorariaModal({ iglesiaId, actual, onClose, onGuardada }) {
  const [zona, setZona] = useState(actual || "Etc/GMT+6");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const guardar = async () => {
    setBusy(true); setError("");
    const { error: err } = await supabase.from("iglesias").update({ zona_horaria: zona }).eq("id", iglesiaId);
    setBusy(false);
    if (err) { setError(esFalloDeConexion(err) ? "Sin conexión. Inténtalo de nuevo." : "No se pudo guardar la zona horaria."); return; }
    showToast(`Zona horaria: ${etiquetaZona(zona)}`, "info");
    onGuardada?.(zona);
    onClose();
  };
  return (
    <ModalShell title="Zona horaria" icon={Clock} color="#2F5FA8" onClose={onClose}>
      <div style={{ fontSize: 12, color: "var(--wf-muted)", lineHeight: 1.45, marginBottom: 12 }}>
        La hora de tu iglesia: con ella salen los recordatorios de los eventos a la hora correcta. Busca tu país o ciudad.
      </div>
      <SelectorZonaHoraria value={zona} onChange={setZona} estiloCampo={inputStyle} />
      <div style={{ fontSize: 12, color: "var(--wf-text-2)", margin: "10px 2px 12px" }}>
        Hora allí ahora: <b>{horaEnZona(zona)}</b>
      </div>
      {error && <div style={{ fontSize: 12, color: "#C23B32", marginBottom: 8 }}>{error}</div>}
      <button onClick={guardar} disabled={busy || zona === actual} style={{ ...primaryBtn, opacity: busy || zona === actual ? 0.6 : 1 }}>{busy ? "Guardando…" : "Guardar"}</button>
    </ModalShell>
  );
}

function horaEnZona(zona) {
  try { return new Intl.DateTimeFormat("es", { timeZone: zona, hour: "numeric", minute: "2-digit", weekday: "long" }).format(new Date()); } catch { return "—"; }
}

export function ChangePasswordModal({ onClose }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    { const err = validarPassword(password); if (err) { setError(err); return; } }
    if (password !== confirm) { setError("Las contraseñas no coinciden."); return; }
    setBusy(true); setError("");
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { setError(error.message); return; }
    setDone(true);
  };

  return (
    <ModalShell title="Cambiar contraseña" icon={KeyRound} color="var(--wf-heading)" onClose={onClose}>
      {done ? (
        <div style={{ fontSize: 13, color: "#1F8A73", fontWeight: 700 }}>Contraseña actualizada correctamente.</div>
      ) : (
        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input type="password" required placeholder="Nueva contraseña" value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} autoFocus autoComplete="new-password" />
          <MedidorPassword password={password} />
          <input type="password" required placeholder="Confirmar contraseña" value={confirm} onChange={(e) => setConfirm(e.target.value)} style={inputStyle} />
          {error && <div style={{ fontSize: 12, color: "#C23B32" }}>{error}</div>}
          <button type="submit" disabled={busy} style={{ ...primaryBtn, opacity: busy ? 0.6 : 1 }}>{busy ? "Guardando…" : "Guardar contraseña"}</button>
        </form>
      )}
    </ModalShell>
  );
}

// Cambiar el propio correo (2026-11-29): si se escribió mal al registrarse, la persona entra con el correo viejo y lo
// corrige aquí. Supabase manda un enlace de confirmación al correo NUEVO; hasta que lo toque, sigue valiendo el viejo.
// Al confirmar, un trigger copia el cambio a usuarios.email (migración 20261129000000).
export function ChangeEmailModal({ emailActual = "", onClose }) {
  const [correo, setCorreo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [enviado, setEnviado] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    const nuevo = correo.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nuevo)) { setError("Ese correo no parece válido. Revísalo."); return; }
    if (nuevo === String(emailActual).toLowerCase()) { setError("Ese ya es tu correo."); return; }
    setBusy(true); setError("");
    const { error } = await supabase.auth.updateUser({ email: nuevo }, { emailRedirectTo: window.location.origin });
    setBusy(false);
    if (error) { setError(/already|registered|exists/i.test(error.message || "") ? "Ese correo ya tiene una cuenta." : error.message); return; }
    setEnviado(nuevo);
  };

  return (
    <ModalShell title="Cambiar mi correo" icon={KeyRound} color="var(--wf-heading)" onClose={onClose}>
      {enviado ? (
        <div style={{ fontSize: 13, color: "var(--wf-text)", lineHeight: 1.5 }}>
          <div style={{ color: "#1F8A73", fontWeight: 700, marginBottom: 6 }}>Te mandamos un enlace a {enviado}</div>
          Abre ese correo y toca el botón para confirmar el cambio. Hasta entonces sigues entrando con <b>{emailActual}</b>. Si no lo ves, busca en spam; si el correo estaba mal escrito, vuelve a intentarlo.
        </div>
      ) : (
        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>Tu correo ahora: <b>{emailActual}</b></div>
          <input type="email" required placeholder="Correo nuevo" value={correo} onChange={(e) => setCorreo(e.target.value)} style={inputStyle} autoFocus autoComplete="email" />
          {error && <div style={{ fontSize: 12, color: "#C23B32" }}>{error}</div>}
          <button type="submit" disabled={busy} style={{ ...primaryBtn, opacity: busy ? 0.6 : 1 }}>{busy ? "Enviando…" : "Enviar enlace de confirmación"}</button>
        </form>
      )}
    </ModalShell>
  );
}

// Eliminar mi iglesia (Eldin, 2027-01-01: un usuario pidió por WhatsApp darse de baja y no encontró cómo). Solo
// administradores (ver Ajustes → Mi cuenta). Para confirmar hay que escribir el nombre de la iglesia. Al terminar la
// cuenta ya no existe: se cierra la sesión y se recarga la app.
export function EliminarIglesiaModal({ nombreIglesia = "", miembros = 0, onClose }) {
  const [escrito, setEscrito] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState(null);
  const coincide = nombreCoincide(escrito, nombreIglesia);
  // Antes de borrar: descargar las finanzas en PDF (Eldin, 2027-01-02). Solo quien las lleva ve los números.
  const [fin, setFin] = useState(null); // { hay, puedo }
  const [bajando, setBajando] = useState(false);
  const [finError, setFinError] = useState("");
  const [bajadas, setBajadas] = useState(false);
  useEffect(() => { let vivo = true; puedoExportarFinanzas().then((r) => { if (vivo) setFin(r); }); return () => { vivo = false; }; }, []);
  const bajarFinanzas = async () => {
    setBajando(true); setFinError("");
    try { await exportarFinanzas({ iglesia: nombreIglesia }); setBajadas(true); } catch (err) { setFinError(err?.message || "No se pudo hacer el PDF"); }
    setBajando(false);
  };

  const eliminar = async (e) => {
    e.preventDefault();
    if (!coincide || busy) return;
    setBusy(true); setError("");
    try {
      const r = await eliminarMiIglesia(nombreIglesia);
      setListo(r || {});
    } catch (err) {
      setError(err?.message || "No se pudo eliminar la iglesia. No se borró nada.");
    } finally {
      setBusy(false);
    }
  };
  const salir = () => { window.location.replace(window.location.origin); };

  if (listo) return (
    <ModalShell title="Iglesia eliminada" icon={Trash2} color="#C23B32" onClose={salir}>
      <div style={{ fontSize: 14, color: "var(--wf-text)", lineHeight: 1.5, display: "flex", flexDirection: "column", gap: 12 }}>
        <div><b>{listo.nombre || nombreIglesia}</b> y todo lo suyo se eliminaron.{listo.suscripciones_canceladas ? " Tu suscripción quedó cancelada y no se te volverá a cobrar." : ""}</div>
        <div style={{ color: "var(--wf-muted)" }}>Gracias por usar WorshipFlow. Si algún día quieres volver, puedes crear tu iglesia de nuevo.</div>
        <button type="button" onClick={salir} style={primaryBtn}>Salir</button>
      </div>
    </ModalShell>
  );

  return (
    <ModalShell title="Eliminar mi iglesia" icon={Trash2} color="#C23B32" onClose={busy ? () => {} : onClose}>
      <form onSubmit={eliminar} style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 14, color: "var(--wf-text)", lineHeight: 1.45 }}>
        <div style={{ background: "#FDECEA", color: "#8A1F17", borderRadius: 12, padding: "10px 12px", fontWeight: 700 }}>Esto no se puede deshacer.</div>
        <div>Se borra <b>{nombreIglesia}</b> para siempre:</div>
        <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 4 }}>
          {QUE_SE_BORRA.map((t) => <li key={t}>{t}{t.startsWith("Las cuentas") && miembros > 1 ? ` (${miembros} personas, también la tuya)` : ""}</li>)}
        </ul>
        <div>Si pagas con tarjeta, tu suscripción se cancela hoy y no se te vuelve a cobrar.</div>
        {fin?.hay && (
          <div style={{ background: "var(--wf-hover)", borderRadius: 12, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontWeight: 700 }}>Antes de borrar, guarda tus finanzas</div>
            {fin.puedo ? (<>
              <div style={{ fontSize: 13, color: "var(--wf-muted)" }}>Un PDF con todas las cajas, cada movimiento, los recibos y las ventas.</div>
              <button type="button" onClick={bajarFinanzas} disabled={bajando || busy} style={{ ...primaryBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, opacity: bajando || busy ? 0.6 : 1 }}>
                {bajando ? "Preparando el PDF…" : bajadas ? "Descargar otra vez" : "Descargar mis finanzas en PDF"}
              </button>
              {bajadas && <div style={{ fontSize: 13, color: "#1F8A73" }}>Listo, revisa tus descargas.</div>}
              {finError && <div role="alert" style={{ fontSize: 13, color: "#C23B32" }}>{finError}</div>}
            </>) : (
              <div style={{ fontSize: 13, color: "var(--wf-muted)" }}>Los números solo los ve quien lleva las finanzas. Pídele que las descargue en Finanzas, en el engrane, con "Descargar PDF", antes de borrar.</div>
            )}
          </div>
        )}
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 13, color: "var(--wf-muted)" }}>Para confirmar, escribe el nombre de tu iglesia: <b style={{ color: "var(--wf-text)" }}>{nombreIglesia}</b></span>
          <input value={escrito} onChange={(e) => { setEscrito(e.target.value); setError(""); }} style={inputStyle} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label="Nombre de tu iglesia" disabled={busy} />
        </label>
        {error && <div role="alert" style={{ fontSize: 13, color: "#C23B32" }}>{error}</div>}
        <button type="submit" disabled={!coincide || busy} style={{ ...primaryBtn, background: "#C23B32", color: "#fff", opacity: !coincide || busy ? 0.5 : 1, cursor: !coincide || busy ? "default" : "pointer" }}>{busy ? "Eliminando…" : "Eliminar mi iglesia para siempre"}</button>
        <button type="button" onClick={onClose} disabled={busy} style={{ background: "none", border: "none", padding: 10, fontSize: 14, fontWeight: 600, color: "var(--wf-muted)", cursor: "pointer", fontFamily: "inherit" }}>Cancelar</button>
      </form>
    </ModalShell>
  );
}

// Eliminar mi cuenta (Eldin, 2027-01-01): cualquier persona, solo su cuenta; la iglesia sigue. Se confirma escribiendo
// ELIMINAR. Si es el único administrador, el servidor lo detiene y explica qué hacer (ver _shared/borrarCuenta.js).
export function EliminarCuentaModal({ nombreIglesia = "", onClose }) {
  const [escrito, setEscrito] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);
  const vale = confirmacionValida(escrito);

  const eliminar = async (e) => {
    e.preventDefault();
    if (!vale || busy) return;
    setBusy(true); setError("");
    try {
      await eliminarMiCuenta(escrito);
      setListo(true);
    } catch (err) {
      setError(err?.message || "No se pudo eliminar tu cuenta. No se borró nada.");
    } finally {
      setBusy(false);
    }
  };
  const salir = () => { window.location.replace(window.location.origin); };

  if (listo) return (
    <ModalShell title="Cuenta eliminada" icon={Trash2} color="#C23B32" onClose={salir}>
      <div style={{ fontSize: 14, color: "var(--wf-text)", lineHeight: 1.5, display: "flex", flexDirection: "column", gap: 12 }}>
        <div>Tu cuenta se eliminó. Gracias por servir con WorshipFlow.</div>
        <button type="button" onClick={salir} style={primaryBtn}>Salir</button>
      </div>
    </ModalShell>
  );

  return (
    <ModalShell title="Eliminar mi cuenta" icon={Trash2} color="#C23B32" onClose={busy ? () => {} : onClose}>
      <form onSubmit={eliminar} style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 14, color: "var(--wf-text)", lineHeight: 1.45 }}>
        <div style={{ background: "#FDECEA", color: "#8A1F17", borderRadius: 12, padding: "10px 12px", fontWeight: 700 }}>Esto no se puede deshacer.</div>
        <div>Se borra para siempre:</div>
        <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 4 }}>
          {QUE_SE_BORRA_CUENTA.map((t) => <li key={t}>{t}</li>)}
        </ul>
        <div>{nombreIglesia ? <><b>{nombreIglesia}</b> sigue igual</> : "Tu iglesia sigue igual"}: sus canciones, cultos y grupos no se tocan. Si quieres volver, un administrador puede invitarte de nuevo.</div>
        <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 13, color: "var(--wf-muted)" }}>Para confirmar, escribe <b style={{ color: "var(--wf-text)" }}>{PALABRA_CONFIRMAR}</b></span>
          <input value={escrito} onChange={(e) => { setEscrito(e.target.value); setError(""); }} style={inputStyle} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-label="Escribe ELIMINAR" disabled={busy} />
        </label>
        {error && <div role="alert" style={{ fontSize: 13, color: "#C23B32" }}>{error}</div>}
        <button type="submit" disabled={!vale || busy} style={{ ...primaryBtn, background: "#C23B32", color: "#fff", opacity: !vale || busy ? 0.5 : 1, cursor: !vale || busy ? "default" : "pointer" }}>{busy ? "Eliminando…" : "Eliminar mi cuenta para siempre"}</button>
        <button type="button" onClick={onClose} disabled={busy} style={{ background: "none", border: "none", padding: 10, fontSize: 14, fontWeight: 600, color: "var(--wf-muted)", cursor: "pointer", fontFamily: "inherit" }}>Cancelar</button>
      </form>
    </ModalShell>
  );
}

// Mi WhatsApp (Eldin, 2026-12-20): el número que se pidió al crear la iglesia, para corregirlo o ponerlo si la iglesia
// es de antes. Tabla contactos_whatsapp: solo lo ven la persona y el equipo de WorshipFlow.
export function MiWhatsappModal({ userId, iglesiaId, zona, onClose }) {
  const [cargando, setCargando] = useState(true);
  const [paisManual, setPaisManual] = useState("");
  const [numero, setNumero] = useState("");
  const [guardado, setGuardado] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pais = paisManual || paisSugerido(zona);

  useEffect(() => {
    let vivo = true;
    supabase.from("contactos_whatsapp").select("telefono").eq("usuario_id", userId).maybeSingle().then(({ data }) => {
      if (!vivo) return;
      if (data?.telefono) {
        const partes = separarTelefono(data.telefono, paisSugerido(zona));
        setPaisManual(partes.pais); setNumero(partes.numero); setGuardado(data.telefono);
      }
      setCargando(false);
    });
    return () => { vivo = false; };
  }, [userId, zona]);

  const submit = async (e) => {
    e.preventDefault();
    const tel = armarTelefono(pais, numero);
    if (tel.error) { setError(tel.error); return; }
    setBusy(true); setError("");
    const { error: err } = await supabase.from("contactos_whatsapp")
      .upsert({ usuario_id: userId, iglesia_id: iglesiaId, telefono: tel.telefono }, { onConflict: "usuario_id" });
    setBusy(false);
    if (err) { setError("No se pudo guardar. Intenta de nuevo en un momento."); return; }
    showToast("Tu WhatsApp quedó guardado");
    onClose();
  };

  return (
    <ModalShell title="Mi WhatsApp" icon={MessageCircle} color="#1F8A73" onClose={onClose}>
      {cargando ? <div style={{ fontSize: 13, color: "var(--wf-faint)" }}>Cargando…</div> : (
        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {guardado && <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>Tu número ahora: <b>{mostrarTelefono(guardado)}</b></div>}
          <CampoWhatsapp pais={pais} onPais={setPaisManual} numero={numero} onNumero={setNumero} estiloCampo={inputStyle}
            estiloLabel={{ fontSize: 12, fontWeight: 700, color: "var(--wf-muted)", marginBottom: 4, display: "block" }}
            etiqueta={guardado ? "Número nuevo" : "Tu WhatsApp"} autoFocus />
          {error && <div style={{ fontSize: 12, color: "#C23B32" }}>{error}</div>}
          <button type="submit" disabled={busy} style={{ ...primaryBtn, opacity: busy ? 0.6 : 1 }}>{busy ? "Guardando…" : "Guardar"}</button>
        </form>
      )}
    </ModalShell>
  );
}

// Subir una imagen/video de fondo + elegir entre lo ya subido antes -- reemplaza el patrón viejo de
// "subir = FileReader.readAsDataURL" (guardaba el archivo entero como texto base64 dentro del propio
// registro, pesadísimo y sin forma de reutilizarlo). Ahora sube a Supabase Storage (lib/multimedia.js)
// y la galería de abajo deja elegir cualquier archivo ya subido antes por esta iglesia, sin resubirlo.
// galeriaAbierta: la biblioteca se ve de una vez, sin tener que tocar "Biblioteca" (2026-11-14: estaba
// muy escondida). grande: miniaturas anchas (16:9) para los paneles con espacio.
export function MediaPicker({ iglesiaId, tipo, value, onChange, color = "#B15EA0", galeriaAbierta = false, grande = false }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [showGallery, setShowGallery] = useState(galeriaAbierta);
  const fileInputRef = useRef(null);

  const cargar = () => {
    if (!iglesiaId) return;
    setLoading(true);
    listarFondos(iglesiaId, tipo).then(setItems).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(() => {
    if (showGallery) cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showGallery, iglesiaId, tipo]);

  const subir = async (file) => {
    if (!file || !iglesiaId) return;
    setUploading(true); setError("");
    try {
      const url = await subirFondo(iglesiaId, tipo, file);
      onChange(url);
      setShowGallery(true);
      cargar();
    } catch (e) {
      setError(e.message || "No se pudo subir el archivo.");
    } finally {
      setUploading(false);
    }
  };

  const eliminar = async (item, e) => {
    e.stopPropagation();
    if (!(await confirmDialog(`¿Quitar "${item.nombre}" de la biblioteca? Donde ya esté puesto como fondo no cambia, pero ya no se podrá volver a elegir.`, { danger: true, textoConfirmar: "Quitar" }))) return;
    try {
      await borrarFondo(item.ruta);
      setItems((its) => its.filter((i) => i.ruta !== item.ruta));
    } catch (err) {
      notifyError("No se pudo quitar el archivo", err);
    }
  };

  return (
    <div>
      <div style={{ display: "flex", gap: 6 }}>
        <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading} className="hoverable" style={{ ...addBtnStyle, flex: 1, opacity: uploading ? 0.6 : 1 }}>
          {value ? (
            tipo === "imagen"
              ? <span style={{ width: 16, height: 16, borderRadius: 8, backgroundImage: `url(${value})`, backgroundSize: "cover", backgroundPosition: "center", flexShrink: 0 }} />
              : tipo === "audio" ? <Music size={13} color={color} /> : <Play size={13} color={color} />
          ) : tipo === "imagen" ? <ImgIcon size={13} color="var(--wf-faint)" /> : tipo === "audio" ? <Music size={13} color="var(--wf-faint)" /> : <Play size={13} color="var(--wf-faint)" />}
          <span>{uploading ? "Subiendo…" : `Subir ${tipo === "imagen" ? (value ? "otra imagen" : "una imagen") : tipo === "audio" ? (value ? "otro audio" : "un audio") : (value ? "otro video" : "un video")} desde este equipo`}</span>
        </button>
        <button type="button" onClick={() => setShowGallery((s) => !s)} aria-expanded={showGallery} className="hoverable" title="Elegir de lo ya subido antes" style={{ ...addBtnStyle, width: "auto", padding: "0 12px", whiteSpace: "nowrap", ...(showGallery ? { borderColor: color } : {}) }}>
          <LayoutGrid size={13} color={color} /> {showGallery ? "Ocultar biblioteca" : "Biblioteca"}
        </button>
      </div>
      <input ref={fileInputRef} type="file" accept={tipo === "imagen" ? "image/*" : tipo === "audio" ? "audio/*,.mp3,.m4a,.wav,.ogg" : "video/*"} style={{ display: "none" }} onChange={(e) => { subir(e.target.files?.[0]); e.target.value = ""; }} />
      {!error && <div style={{ fontSize: 12, color: "var(--wf-faint)", marginTop: 6 }}>Máximo {Math.round(FONDO_MAX_BYTES[tipo] / (1024 * 1024))} MB por {tipo === "imagen" ? "imagen" : tipo === "audio" ? "audio" : "video"}.{tipo === "video" ? " Si pesa más, súbelo a YouTube o Google Drive y pega el enlace." : ""}</div>}
      {error && <div style={{ fontSize: 12, color: "#C23B32", marginTop: 6 }}>{error}</div>}
      {showGallery && (
        <div data-testid="biblioteca-fondos" style={{ marginTop: 10, display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${grande ? 118 : 72}px, 1fr))`, gap: 8, maxHeight: grande ? 300 : 220, overflowY: "auto", background: "var(--wf-hover)", borderRadius: 12, padding: 8 }}>
          {loading && <div style={{ fontSize: 12, color: "var(--wf-faint)", gridColumn: "1/-1" }}>Cargando…</div>}
          {!loading && items.length === 0 && <div style={{ fontSize: 12, color: "var(--wf-faint)", gridColumn: "1/-1" }}>{tipo === "imagen" ? "Todavía no hay imágenes guardadas: sube la primera con el botón de arriba." : tipo === "audio" ? "Todavía no hay audios guardados: sube el primero con el botón de arriba." : "Todavía no hay videos guardados: sube el primero con el botón de arriba."}</div>}
          {items.map((item) => (
            <div key={item.ruta} onClick={() => onChange(item.url)} title={item.nombre} role="button" aria-pressed={value === item.url} style={{ position: "relative", aspectRatio: grande ? "16/9" : "1", borderRadius: 10, overflow: "hidden", cursor: "pointer", background: "#000", border: value === item.url ? `3px solid ${color}` : "1px solid var(--wf-border)", boxSizing: "border-box" }}>
              {tipo === "imagen" ? (
                <div style={{ width: "100%", height: "100%", backgroundImage: `url(${item.url})`, backgroundSize: "cover", backgroundPosition: "center" }} />
              ) : tipo === "audio" ? (
                <div style={{ width: "100%", height: "100%", background: "var(--wf-card)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, padding: 6, boxSizing: "border-box" }}>
                  <Music size={18} color={color} />
                  <span style={{ fontSize: 9.5, color: "var(--wf-text)", textAlign: "center", lineHeight: 1.15, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", wordBreak: "break-word" }}>{nombreDeAudio(item.url)}</span>
                </div>
              ) : (
                <video src={item.url} muted preload="metadata" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              )}
              <button type="button" onClick={(e) => eliminar(item, e)} title="Quitar de la biblioteca" style={{ position: "absolute", top: 2, right: 2, width: 18, height: 18, borderRadius: 9, border: "none", background: "rgba(0,0,0,0.65)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0 }}><Trash2 size={10} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Elegir un audio (2026-11-22): subirlo a la biblioteca (MP3, M4A, WAV…) o pegar un enlace directo. Lo usan
// la diapositiva de audio y el paso "Poner música" de los botones de un solo toque.
export function SelectorAudio({ iglesiaId, value, onChange, color = "#1F8A73" }) {
  const [enlace, setEnlace] = useState(!!value && !/\/fondos-en-vivo\//.test(value));
  const aviso = enlace && value ? avisoEnlaceAudio(value) : null;
  return (
    <div>
      {!enlace ? (
        <>
          <MediaPicker iglesiaId={iglesiaId} tipo="audio" value={value} onChange={onChange} color={color} />
          <button type="button" onClick={() => { setEnlace(true); onChange(""); }} style={{ background: "none", border: "none", padding: 0, marginTop: 8, fontSize: 12, fontWeight: 600, color: "#2F5FA8", cursor: "pointer" }}>Mejor pegar un enlace directo a un audio</button>
        </>
      ) : (
        <>
          <input inputMode="url" placeholder="Pega el enlace de un .mp3 (no YouTube ni Spotify)" value={value || ""} onChange={(e) => onChange(e.target.value.trim())} style={{ ...inputStyle, marginBottom: 6 }} />
          {aviso && <div style={{ fontSize: 11.5, fontWeight: 600, color: aviso.ok ? "#1F8A73" : "#C23B32", marginBottom: 6, lineHeight: 1.4 }}>{aviso.texto}</div>}
          <button type="button" onClick={() => { setEnlace(false); onChange(""); }} style={{ background: "none", border: "none", padding: 0, fontSize: 12, fontWeight: 600, color: "#2F5FA8", cursor: "pointer" }}>Mejor subir el archivo desde mi equipo</button>
        </>
      )}
      {value && avisoEnlaceAudio(value)?.ok && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 11.5, color: "var(--wf-muted)", marginBottom: 4 }}>Escúchalo aquí: <b style={{ color: "var(--wf-text)" }}>{nombreDeAudio(value)}</b></div>
          <audio controls preload="none" src={value} style={{ width: "100%", height: 36 }} />
        </div>
      )}
    </div>
  );
}

// ¿El audio elegido sirve? (hay enlace y no es de YouTube/Spotify/Drive).
export function audioValido(url) {
  return !!url && avisoEnlaceAudio(url)?.ok === true;
}

// Qué se detectó en el enlace pegado, o por qué no se va a poder reproducir (2026-11-08).
export function AvisoEnlaceVideo({ url }) {
  const aviso = url && /^https?:/i.test(url) ? avisoDeEnlace(url) : null;
  if (!aviso) return null;
  return <div style={{ fontSize: 11.5, fontWeight: 600, color: aviso.ok ? "#1F8A73" : "#C23B32", marginBottom: 8, lineHeight: 1.4 }}>{aviso.texto}</div>;
}

// Agregar un video al Setlist para planificarlo (pedido de Eldin, 2026-11-08): enlace de YouTube/Vimeo/
// .mp4 o un archivo subido, más un nombre para reconocerlo en el orden del culto. Se proyecta como video
// solo: a pantalla completa y con sonido. Queda como una diapositiva de video (type "slide", bgType
// "video"), así que se edita, mueve y proyecta como cualquier otra.
export function VideoModal({ onClose, onAdd, iglesiaId, inicial = null, destino = null }) {
  const [url, setUrl] = useState(inicial?.videoUrl || "");
  const [nombre, setNombre] = useState(inicial?.name && inicial.name !== "Video" ? inicial.name : "");
  // Repetir en bucle (2026-11-27, lo pidió una iglesia: "el video se reproduce una vez y se pausa").
  const [repetir, setRepetir] = useState(!!inicial?.repetir);
  // Los videos subidos quedan guardados en la biblioteca de la iglesia (2026-11-27: "las cosas que subo
  // siempre las tengo que subir" — la biblioteca estaba escondida detrás de un enlace). Ahora se ve de una.
  const subido = !!url && /\/fondos-en-vivo\//.test(url);
  const aviso = url ? avisoDeEnlace(url) : null;
  const puede = !!url && aviso?.ok !== false;
  return (
    <ModalShell title={inicial ? "Editar video" : "Agregar video al setlist"} icon={Play} color="#C23B32" onClose={onClose}>
      {destino && <div style={{ fontSize: 12, color: "var(--wf-muted)", marginBottom: 10 }}>{destino}</div>}
      <label style={etiquetaCampo}>Enlace de YouTube o Google Drive</label>
      <input autoFocus={!inicial} inputMode="url" placeholder="Pega aquí el enlace de YouTube o Google Drive" value={subido ? "" : url} onChange={(e) => setUrl(e.target.value.trim())} style={{ ...inputStyle, marginBottom: 6 }} />
      {!subido && <AvisoEnlaceVideo url={url} />}
      <label style={{ ...etiquetaCampo, marginTop: 12 }}>O uno de tus videos guardados</label>
      <MediaPicker iglesiaId={iglesiaId} tipo="video" value={subido ? url : ""} onChange={(u) => setUrl(u)} color="#C23B32" galeriaAbierta />
      <div style={{ fontSize: 12, color: "var(--wf-faint)", marginTop: 4 }}>Lo que subes queda guardado aquí para usarlo otra vez, sin volver a subirlo.</div>
      <label style={{ ...etiquetaCampo, marginTop: 14 }}>Nombre · así sale en el orden del culto</label>
      <input placeholder='Ej. "Testimonio de Juan" o "Video de misiones"' value={nombre} onChange={(e) => setNombre(e.target.value)} style={inputStyle} />
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, marginTop: 12, cursor: "pointer" }}>
        <input type="checkbox" checked={repetir} onChange={(e) => setRepetir(e.target.checked)} aria-label="Repetir el video en bucle" /> Repetir en bucle (vuelve a empezar al terminar)
      </label>
      <div style={{ fontSize: 12, color: "var(--wf-faint)", marginTop: 6 }}>Queda en el orden del culto. Cuando lo toques en la consola sale a pantalla completa, empieza solo y con sonido; lo pausas, detienes o adelantas con los botones debajo de la vista previa.</div>
      <button onClick={() => puede && onAdd({ videoUrl: url, name: nombre.trim() || "Video", repetir })} disabled={!puede} style={{ ...primaryBtn, marginTop: 14, opacity: puede ? 1 : 0.5 }}>{inicial ? "Guardar cambios" : "Agregar al setlist"}</button>
    </ModalShell>
  );
}

const etiquetaCampo = { display: "block", fontSize: 11.5, fontWeight: 800, color: "var(--wf-text)", marginBottom: 6, letterSpacing: 0.2 };

// vistaPrevia(draft): la consola pasa una mini pantalla con el estilo en vivo, para ver el fondo ANTES
// de agregar (2026-11-14: el texto rápido salía con el fondo de las canciones y no se notaba hasta
// proyectarlo). Fondo: "El de Estilo" (el de siempre), un color liso propio, una imagen o un video.
// Oscurecer la imagen/video de una diapositiva (2026-11-27, una iglesia: "subí una imagen para la ofrenda
// pero la opacó"). Sin tocar: una imagen sin texto sale con su brillo normal y con texto, como en Estilo.
function ControlOscurecer({ draft, setDraft, que }) {
  const sinTexto = !String(draft.title || "").trim() && !String(draft.subtitle || "").trim();
  const propio = Number.isFinite(draft.oscurecer);
  const valor = propio ? draft.oscurecer : sinTexto && draft.bgType === "imagen" ? 0 : 45;
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--wf-muted)", marginBottom: 2 }}>
        <span>Oscurecer {que}{!propio ? (sinTexto && draft.bgType === "imagen" ? " · sin oscurecer (no lleva texto)" : " · como en Estilo") : ""}</span><b>{valor}%</b>
      </div>
      <input type="range" min={0} max={80} step={5} value={valor} aria-label={`Oscurecer ${que}`} onChange={(e) => setDraft({ ...draft, oscurecer: Number(e.target.value) })} style={{ width: "100%", accentColor: "var(--wf-brand-accent)" }} />
      {propio && <button type="button" onClick={() => { const { oscurecer: _o, ...resto } = draft; setDraft(resto); }} style={{ background: "none", border: "none", padding: 0, fontSize: 11.5, fontWeight: 600, color: "#2F5FA8", cursor: "pointer" }}>Volver a lo automático</button>}
      <div style={{ fontSize: 12, color: "var(--wf-faint)", marginTop: 2 }}>En 0 se ve con todo su brillo. Súbelo si el texto encima no se lee.</div>
    </div>
  );
}

export function SlideModal({ draft, setDraft, onClose, onAdd, title = "Diapositiva de texto", submitLabel = "Agregar al culto", iglesiaId, vistaPrevia = null, onDiseno = null }) {
  const tipo = tipoDeFondo(draft);
  // Diseños listos solo en computadora (la edición de diapositivas es solo para computadora).
  const verDisenos = !!onDiseno && !(typeof window !== "undefined" && window.innerWidth < 768);
  const [disenosAbiertos, setDisenosAbiertos] = useState(true);
  const liso = colorPropioDe(draft);
  const elegirTipo = (t) => {
    if (t === "estilo") setDraft({ ...draft, bgType: "color", bg: "#1B2029" });
    else if (t === "liso") setDraft({ ...draft, bgType: "color", bg: fondoFijo(liso || COLORES_LISOS[1]) });
    else setDraft({ ...draft, bgType: t });
  };
  // Diapositiva de audio (2026-11-22): el audio suena en la consola mientras se ve este texto o imagen.
  const audio = draft.audio || null;
  const setAudio = (patch) => setDraft({ ...draft, audio: { ...audio, ...patch } });
  // Horizontal en computadora (pedido de Eldin, 2026-11-22): la vista previa y el contenido quedan fijos a
  // la izquierda y las opciones (fondo, letra, color...) a la derecha, para ver cómo queda mientras se baja.
  const horizontal = !!vistaPrevia && !(typeof window !== "undefined" && window.innerWidth < 900);
  const colorLetra = colorLetraValido(draft.colorLetra);
  const seccionAudio = (
    <>
      {audio && (
        <div data-testid="seccion-audio" style={{ marginBottom: 14 }}>
          <label style={etiquetaCampo}>Audio · lo que va a sonar</label>
          <SelectorAudio iglesiaId={iglesiaId} value={audio.url} onChange={(url) => setAudio({ url, nombre: nombreDeAudio(url) })} />
          <label style={{ ...etiquetaCampo, marginTop: 12 }}>Cuando termine el audio</label>
          <div role="radiogroup" aria-label="Cuando termine el audio" style={{ display: "flex", gap: 3, background: "var(--wf-hover)", padding: 3, borderRadius: 12 }}>
            {[["quedarse", "Quedarse aquí"], ["avanzar", "Pasar a lo siguiente"]].map(([val, label]) => {
              const activo = (audio.alTerminar || "quedarse") === val && !audio.repetir;
              return <button key={val} type="button" role="radio" aria-checked={activo} onClick={() => setAudio({ alTerminar: val, repetir: false })} style={{ flex: 1, fontSize: 11.5, fontWeight: 700, padding: "6px 4px", borderRadius: 10, border: "none", cursor: "pointer", whiteSpace: "nowrap", background: activo ? "var(--wf-brand-accent)" : "transparent", color: activo ? "var(--wf-brand-primary)" : "var(--wf-text)" }}>{label}</button>;
            })}
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, marginTop: 10, cursor: "pointer" }}>
            <input type="checkbox" checked={!!audio.repetir} onChange={(e) => setAudio({ repetir: e.target.checked })} /> Repetir sin parar (en bucle)
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, marginTop: 6, cursor: "pointer" }}>
            <input type="checkbox" checked={!!audio.seguir} onChange={(e) => setAudio({ seguir: e.target.checked })} /> Que siga sonando al pasar a otra diapositiva
          </label>
          <div style={{ fontSize: 12, color: "var(--wf-faint)", marginTop: 6, lineHeight: 1.4 }}>Empieza solo cuando esta diapositiva sale en pantalla. Suena en la computadora de la consola, por la salida de audio elegida en Ajustes. Si no marcas lo de arriba, al pasar a otra cosa el audio se baja poco a poco.</div>
        </div>
      )}
    </>
  );
  const seccionDisenos = (
    <>
      {/* Galería de diseños listos (pedido de Eldin, 2026-11-22): tocar uno abre el editor de
          diapositivas con ese diseño puesto, para cambiar el texto y agregarlo con "Listo". */}
      {verDisenos && !audio && (
        <div style={{ marginBottom: 14, paddingBottom: 12, borderBottom: "1px solid var(--wf-border)" }}>
          <button type="button" onClick={() => setDisenosAbiertos((v) => !v)} aria-expanded={disenosAbiertos}
            style={{ ...etiquetaCampo, display: "flex", width: "100%", justifyContent: "space-between", alignItems: "center", background: "none", border: "none", padding: 0, cursor: "pointer" }}>
            <span>Diseños listos · ofrendas, jóvenes, sermón y anuncios</span>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: "#2F5FA8" }}>{disenosAbiertos ? "Ocultar" : "Ver"}</span>
          </button>
          {disenosAbiertos && (
            <>
              <GaleriaDisenos columnas={3} onElegir={onDiseno} />
              <div style={{ fontSize: 12, color: "var(--wf-faint)", marginTop: 6 }}>Se abre en el editor con el diseño puesto: cambias el texto y tocas Listo. O escribe abajo una diapositiva sencilla.</div>
            </>
          )}
        </div>
      )}
    </>
  );
  const seccionPrevia = (
    <>
      {vistaPrevia && (
        <div data-testid="vista-previa-diapositiva" style={{ width: "100%", aspectRatio: "16/9", borderRadius: 12, overflow: "hidden", marginBottom: 12, boxShadow: "var(--wf-sombra)" }}>
          {vistaPrevia(draft)}
        </div>
      )}
    </>
  );
  const seccionContenido = (
    <>
      {/* Textarea, no input: para un texto largo se puede tocar Enter y armar el salto de línea a mano
          (dónde se corta cada línea en la proyección), en vez de dejarlo todo al ajuste automático. */}
      {/* Contenido (lo que se proyecta) separado del NOMBRE (cómo aparece en la lista y en la miniatura)
          — pedido de Eldin, 2026-10-11, para que no se confundan. */}
      <label style={etiquetaCampo}>{audio ? "Lo que se ve mientras suena (opcional)" : "Contenido · lo que se ve en la pantalla"}</label>
      <textarea placeholder={audio ? "Un título, la letra o un aviso. Déjalo vacío para que se vea solo el fondo o la imagen." : "Escribe el texto que se va a proyectar (Enter para cambiar de línea). Opcional si es solo imagen o video."} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} style={{ ...inputStyle, height: 80, resize: "none" }} />
      {(draft.title || "").trim() && !audio && (
        <div style={{ marginTop: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--wf-muted)", marginBottom: 2 }}>
            <span>Tamaño del texto de arriba</span><b>{Math.round((draft.escalaTitulo ?? 1) * 100)}%</b>
          </div>
          <input type="range" aria-label="Tamaño del texto de arriba" min={0.5} max={1.5} step={0.05} value={draft.escalaTitulo ?? 1} onChange={(e) => { const v = parseFloat(e.target.value); setDraft({ ...draft, escalaTitulo: v === 1 ? undefined : v }); }} style={{ width: "100%", accentColor: "var(--wf-brand-accent)" }} />
        </div>
      )}
      <textarea placeholder="Texto de abajo, con su propio tamaño (opcional)" value={draft.subtitle} onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })} style={{ ...inputStyle, height: 44, resize: "none", marginTop: 8 }} />
      {(draft.subtitle || "").trim() && (
        <div style={{ marginTop: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "var(--wf-muted)", marginBottom: 2 }}>
            <span>Tamaño del texto de abajo (comparado con el de arriba)</span><b>{Math.round((draft.escalaSubtitulo ?? 0.65) * 100)}%</b>
          </div>
          <input type="range" aria-label="Tamaño del texto de abajo" min={0.4} max={1.6} step={0.05} value={draft.escalaSubtitulo ?? 0.65} onChange={(e) => setDraft({ ...draft, escalaSubtitulo: parseFloat(e.target.value) })} style={{ width: "100%", accentColor: "var(--wf-brand-accent)" }} />
        </div>
      )}
    </>
  );
  const seccionOpciones = (
    <>
      <label style={{ ...etiquetaCampo, marginTop: 14 }}>Fondo</label>
      <div role="radiogroup" aria-label="Fondo de la diapositiva" style={{ display: "flex", gap: 3, background: "var(--wf-hover)", padding: 3, borderRadius: 12, marginBottom: 10 }}>
        {[["estilo", "El de Estilo"], ["liso", "Color liso"], ["imagen", "Imagen"], ...(audio ? [] : [["video", "Video"]])].map(([val, label]) => (
          <button key={val} type="button" role="radio" aria-checked={tipo === val} onClick={() => elegirTipo(val)} style={{ flex: 1, fontSize: 11.5, fontWeight: 700, padding: "6px 4px", borderRadius: 10, border: "none", cursor: "pointer", whiteSpace: "nowrap", background: tipo === val ? "var(--wf-brand-accent)" : "transparent", color: tipo === val ? "var(--wf-brand-primary)" : "var(--wf-text)" }}>{label}</button>
        ))}
      </div>
      {tipo === "estilo" && (
        <div style={{ fontSize: 11.5, color: "var(--wf-muted)", lineHeight: 1.4 }}>Sale con el fondo que esté puesto en <b>Estilo</b> en ese momento (el mismo de las canciones). Si no combina con este texto, elige un color liso o una imagen.</div>
      )}
      {tipo === "liso" && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {COLORES_LISOS.map((c) => (
            <button key={c} type="button" onClick={() => setDraft({ ...draft, bgType: "color", bg: fondoFijo(c) })} title={c} aria-label={`Color ${c}`} aria-pressed={liso?.toLowerCase() === c.toLowerCase()}
              style={{ width: 34, height: 34, borderRadius: 12, background: c, border: liso?.toLowerCase() === c.toLowerCase() ? "3px solid var(--wf-brand-accent)" : "1px solid var(--wf-border)", cursor: "pointer", padding: 0, boxSizing: "border-box" }} />
          ))}
          <label title="Elegir otro color" style={{ width: 34, height: 34, borderRadius: 12, border: "1px solid var(--wf-border)", cursor: "pointer", position: "relative", overflow: "hidden", background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)", display: "flex", boxSizing: "border-box" }}>
            <input type="color" aria-label="Otro color" value={liso || "#0B0F17"} onChange={(e) => setDraft({ ...draft, bgType: "color", bg: fondoFijo(e.target.value) })} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer", border: "none", padding: 0 }} />
          </label>
        </div>
      )}
      {tipo === "imagen" && (
        <div>
          <MediaPicker iglesiaId={iglesiaId} tipo="imagen" value={draft.imageUrl} onChange={(url) => setDraft({ ...draft, bgType: "imagen", imageUrl: url })} galeriaAbierta />
          <div style={{ fontSize: 12, color: "var(--wf-faint)", marginTop: 6 }}>Se estira para cubrir toda la pantalla. Si dejas el contenido vacío, se proyecta a pantalla completa sin texto encima.</div>
          {draft.imageUrl && <ControlOscurecer draft={draft} setDraft={setDraft} que="la imagen" />}
        </div>
      )}
      {tipo === "video" && (
        <div>
          {/* El filtro !startsWith("http") es solo para no mostrar un video base64 viejo (de antes de
              este cambio) hecho ilegible dentro de este campo de texto -- uno nuevo (subido o elegido de
              la biblioteca) siempre es una URL https:// real, así que nunca lo oculta. */}
          <input placeholder="Pega un enlace de YouTube, Vimeo o un .mp4" value={draft.videoUrl && !draft.videoUrl.startsWith("http") ? "" : draft.videoUrl || ""} onChange={(e) => setDraft({ ...draft, videoUrl: e.target.value.trim() })} style={{ ...inputStyle, marginBottom: 6 }} />
          <AvisoEnlaceVideo url={draft.videoUrl} />
          <MediaPicker iglesiaId={iglesiaId} tipo="video" value={draft.videoUrl} onChange={(url) => setDraft({ ...draft, videoUrl: url })} galeriaAbierta />
          <div style={{ fontSize: 12, color: "var(--wf-faint)", marginTop: 6 }}>Con el contenido vacío se proyecta como video, a pantalla completa y <b>con sonido</b>. Con texto encima queda de fondo, sin sonido y en bucle.</div>
          {draft.videoUrl && !String(draft.title || "").trim() && !String(draft.subtitle || "").trim() ? (
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, marginTop: 8, cursor: "pointer" }}>
              <input type="checkbox" checked={!!draft.repetir} onChange={(e) => setDraft({ ...draft, repetir: e.target.checked || undefined })} /> Repetir en bucle (vuelve a empezar al terminar)
            </label>
          ) : draft.videoUrl ? <ControlOscurecer draft={draft} setDraft={setDraft} que="el video" /> : null}
        </div>
      )}
      {/* Letra propia (pedido de Eldin, 2026-11-22): sin elegir, sale con la tipografía de Estilo (la de
          las canciones); con una elegida, solo ESTA diapositiva cambia de letra. Viaja en estructura.fuente. */}
      <label style={{ ...etiquetaCampo, marginTop: 14 }}>Letra</label>
      <div role="radiogroup" aria-label="Letra de la diapositiva" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {[["", "La de Estilo", null], ...Object.entries(LIVE_FONTS).map(([k, f]) => [k, f.label, f])].map(([k, label, f]) => {
          const activo = (draft.fuente || "") === k;
          return (
            <button key={k || "estilo"} type="button" role="radio" aria-checked={activo} onClick={() => setDraft({ ...draft, fuente: k || undefined })}
              style={{ fontSize: 13, padding: "6px 10px", borderRadius: 12, cursor: "pointer", whiteSpace: "nowrap", border: activo ? "2px solid var(--wf-brand-accent)" : "1px solid var(--wf-border)", background: activo ? "var(--wf-hover)" : "var(--wf-card, #fff)", color: "var(--wf-text)", ...(f ? { fontFamily: f.family, fontWeight: f.weight, fontStyle: f.italic ? "italic" : "normal" } : { fontWeight: 700 }) }}>{label}</button>
          );
        })}
      </div>
      {!draft.fuente && <div style={{ fontSize: 11.5, color: "var(--wf-muted)", lineHeight: 1.4, marginTop: 6 }}>Sale con la letra que esté puesta en <b>Estilo</b> (la misma de las canciones). Elige otra para cambiar solo esta diapositiva.</div>}
      {/* Color de letra propio (pedido de Eldin, 2026-11-22): sin elegir, el de Estilo. Viaja en estructura.colorLetra. */}
      <label style={{ ...etiquetaCampo, marginTop: 14 }}>Color de la letra</label>
      <div role="radiogroup" aria-label="Color de la letra" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" role="radio" aria-checked={!colorLetra} aria-label="Color de letra de Estilo" onClick={() => setDraft({ ...draft, colorLetra: undefined })}
          style={{ fontSize: 12, fontWeight: 700, height: 34, padding: "0 10px", borderRadius: 12, cursor: "pointer", border: !colorLetra ? "2px solid var(--wf-brand-accent)" : "1px solid var(--wf-border)", background: !colorLetra ? "var(--wf-hover)" : "var(--wf-card, #fff)", color: "var(--wf-text)" }}>El de Estilo</button>
        {COLORES_LETRA.map((c) => {
          const activo = colorLetra?.toLowerCase() === c.toLowerCase();
          return <button key={c} type="button" role="radio" aria-checked={activo} aria-label={`Letra ${c}`} title={c} onClick={() => setDraft({ ...draft, colorLetra: c })}
            style={{ width: 34, height: 34, borderRadius: 12, background: c, border: activo ? "3px solid var(--wf-brand-accent)" : "1px solid var(--wf-border)", cursor: "pointer", padding: 0, boxSizing: "border-box" }} />;
        })}
        <label title="Elegir otro color de letra" style={{ width: 34, height: 34, borderRadius: 12, border: colorLetra && !COLORES_LETRA.some((c) => c.toLowerCase() === colorLetra.toLowerCase()) ? "3px solid var(--wf-brand-accent)" : "1px solid var(--wf-border)", cursor: "pointer", position: "relative", overflow: "hidden", background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)", display: "flex", boxSizing: "border-box" }}>
          <input type="color" aria-label="Otro color de letra" value={colorLetra || "#FFFFFF"} onChange={(e) => setDraft({ ...draft, colorLetra: e.target.value })} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer", border: "none", padding: 0 }} />
        </label>
      </div>
      <label style={{ ...etiquetaCampo, marginTop: 14 }}>Nombre de la diapositiva · no se proyecta</label>
      <input placeholder={`Ej. "Anuncio de ayuno" — así sale en el orden del culto y en la miniatura`} value={draft.name || ""} onChange={(e) => setDraft({ ...draft, name: e.target.value })} style={inputStyle} />
      <div style={{ fontSize: 12, color: "var(--wf-faint)", marginTop: 5 }}>Si lo dejas vacío, se usa el contenido como nombre.</div>
      <button onClick={onAdd} style={{ ...primaryBtn, marginTop: 14 }}>{submitLabel}</button>
    </>
  );
  if (horizontal) {
    return (
    <ModalShell title={title} icon={audio ? Music : ImgIcon} color={audio ? "#1F8A73" : "#B15EA0"} onClose={onClose} ancho>
        <div data-testid="ventana-horizontal" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.15fr) minmax(0, 1fr)", gap: 22, alignItems: "start" }}>
          <div style={{ position: "sticky", top: 0, alignSelf: "start", background: "var(--wf-card)", paddingBottom: 4 }}>
            {seccionPrevia}
            {seccionContenido}
          </div>
          <div>
            {seccionAudio}
            {seccionDisenos}
            {seccionOpciones}
          </div>
        </div>
      </ModalShell>
    );
  }
  return (
    <ModalShell title={title} icon={audio ? Music : ImgIcon} color={audio ? "#1F8A73" : "#B15EA0"} onClose={onClose}>
      {seccionAudio}
      {seccionDisenos}
      {seccionPrevia}
      {seccionContenido}
      {seccionOpciones}
    </ModalShell>
  );
}
