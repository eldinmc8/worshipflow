import { useEffect, useState } from "react";
import SelectorZonaHoraria from "./components/SelectorZonaHoraria.jsx";
import { zonaDelDispositivo } from "./lib/zonasHorarias.js";
import { supabase, callUsersFunction } from "./lib/supabaseClient.js";
import MarkCircle from "./MarkCircle.jsx";
import { validarPassword } from "./lib/passwordSegura.js";
import MedidorPassword from "./MedidorPassword.jsx";
import CodigoDelEnlace, { mensajeErrorCodigo } from "./components/CodigoDelEnlace.jsx";
import { GoogleIcon } from "./Login.jsx";
import ComentariosUsuarios from "./components/ComentariosUsuarios.jsx";
import PuertaNueva from "./components/PuertaNueva.jsx";
import { useAspectoNuevo } from "./lib/aspecto.js";
import { guardarPedidoCrear, olvidarPedidoCrear } from "./lib/crearIglesiaGoogle.js";
import CampoWhatsapp from "./components/CampoWhatsapp.jsx";
import { cargarAnuncios, registrarEvento } from "./lib/anuncios.js";
import { leerOrigen } from "./lib/origenVisita.js";
import { planInicial, recordarPlanAlCrear, irAPagarAlCrear } from "./lib/pagoTrasCrear.js";
import ElegirPlanAlCrear from "./components/ElegirPlanAlCrear.jsx";
import { armarTelefono, paisSugerido } from "./lib/telefonoWhatsapp.js";

const inputStyle = { width: "100%", background: "var(--wf-card)", border: "1px solid var(--wf-border)", borderRadius: 8, padding: "10px 12px", fontSize: 14, color: "var(--wf-text)", outline: "none", boxSizing: "border-box" };
const labelStyle = { fontSize: 12, fontWeight: 700, color: "var(--wf-muted)", marginBottom: 4, display: "block" };
const primaryBtn = { width: "100%", background: "#E8821E", border: "none", borderRadius: 8, padding: "11px", fontSize: 14, fontWeight: 700, color: "#16324F", cursor: "pointer" };


// Alta de una iglesia NUEVA (?crear-iglesia). Desde el lanzamiento (2026-11-18) el registro es abierto: la página
// web y el inicio de sesión traen el botón "Crear mi iglesia". El código de invitación es opcional (Fundadoras y
// enlaces de la consola, ?crear-iglesia&codigo=...).
// Sin código (2026-11-30, ya pasó el lanzamiento): no hay cuenta regresiva ni campo de código. El código solo llega
// por enlace (?crear-iglesia&codigo=...) y se muestra como nota (CodigoDelEnlace).
export default function CrearIglesia() {
  // El enlace que copia Eldin desde la consola ya trae el código (?crear-iglesia&codigo=...).
  const [codigoInvitacion, setCodigoInvitacion] = useState(() => {
    try { return new URLSearchParams(window.location.search).get("codigo") || ""; } catch { return ""; }
  });
  // Pixeles de anuncios (lib/anuncios.js): cuenta la visita al formulario, así TikTok y Meta ven el paso entre la
  // página y el registro. Sin las variables en Vercel no hace nada.
  useEffect(() => { cargarAnuncios(); }, []);
  const [iglesiaNombre, setIglesiaNombre] = useState("");
  // Arranca con la zona de este dispositivo (quien crea la iglesia suele estar en ella).
  const [zonaHoraria, setZonaHoraria] = useState(() => zonaDelDispositivo() || "Etc/GMT+6");
  const [adminNombre, setAdminNombre] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  // WhatsApp (Eldin, 2026-12-20): obligatorio, para acompañar a cada iglesia nueva. El país sale de la zona horaria
  // hasta que la persona elija otro.
  const [paisManual, setPaisManual] = useState("");
  const paisTel = paisManual || paisSugerido(zonaHoraria);
  const [telefono, setTelefono] = useState("");
  // Cobrar al crear (Eldin, 2027-01-01): el plan se elige aquí y al crear la iglesia se va directo al pago (lib/pagoTrasCrear.js).
  const [planElegido, setPlanElegido] = useState(() => planInicial());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);

  // Registro con correo y contraseña (2026-11-29): ya NO se crea la cuenta "a la fuerza" con el correo dado por bueno
  // (así se colaban correos mal escritos que rebotan, ej. una iglesia de Nicaragua). Ahora Supabase manda un enlace de
  // confirmación; al tocarlo la persona vuelve con sesión y AuthGate abre el formulario corto (SinIglesia.jsx) con los
  // datos que escribió aquí (viajan en user_metadata, así funciona aunque abra el correo en otro aparato).
  const [revisaCorreo, setRevisaCorreo] = useState(""); // correo al que se mandó el enlace
  const [avisoReenvio, setAvisoReenvio] = useState("");
  const nuevo = useAspectoNuevo();

  const submit = async (e) => {
    e.preventDefault();
    const tel = armarTelefono(paisTel, telefono);
    if (tel.error) { setError(tel.error); return; }
    const errPassword = validarPassword(adminPassword);
    if (errPassword) { setError(errPassword); return; }
    setLoading(true); setError("");
    const email = adminEmail.trim().toLowerCase();
    const { data, error: errSignUp } = await supabase.auth.signUp({
      email, password: adminPassword,
      options: {
        data: { nombre: adminNombre.trim(), iglesia_nombre: iglesiaNombre.trim(), zona_horaria: zonaHoraria, codigo_invitacion: codigoInvitacion.trim(), telefono: tel.telefono, plan_elegido: planElegido.plan, periodo_elegido: planElegido.periodo },
        emailRedirectTo: window.location.origin,
      },
    });
    if (errSignUp && /already|registered|exists/i.test(errSignUp.message || "")) {
      setLoading(false); setError("Ese correo ya tiene cuenta. Inicia sesión o usa \"¿Olvidaste tu contraseña?\"."); return;
    }
    if (errSignUp) { setLoading(false); setError(errSignUp.message); return; }
    // Correo ya registrado: Supabase devuelve una cuenta sin identidades en vez de un error.
    if (data?.user && data.user.identities?.length === 0) {
      setLoading(false); setError("Ese correo ya tiene cuenta. Inicia sesión o usa \"¿Olvidaste tu contraseña?\"."); return;
    }
    guardarPedidoCrear(codigoInvitacion);
    recordarPlanAlCrear(planElegido);
    if (data?.session) {
      // La confirmación por correo está apagada en Supabase: ya hay sesión, se crea la iglesia de una vez.
      try {
        const creada = await callUsersFunction("crear-iglesia", {
          con_sesion: true, codigo_invitacion: codigoInvitacion.trim(), iglesia_nombre: iglesiaNombre.trim(),
          zona_horaria: zonaHoraria, admin_nombre: adminNombre.trim(), telefono: tel.telefono,
          origen: leerOrigen(), // de dónde llegó (lib/origenVisita.js); null si no vino de un enlace marcado
        });
        olvidarPedidoCrear();
        await registrarEvento("registro"); // pixeles de anuncios (lib/anuncios.js), máx. ~800 ms; sin pixeles no espera
        // En el aspecto nuevo la bienvenida con el nombre de la iglesia sale en la entrada de la app (index.html).
        if (nuevo) { try { sessionStorage.setItem("wf_bienvenida", iglesiaNombre.trim()); } catch { /* entra sin saludo */ } }
        setListo(true);
        // La iglesia ya quedó creada: directo al pago de su plan (Paddle). Sin el id, entra a la app y se abre "Tu plan".
        if (irAPagarAlCrear({ iglesiaId: creada?.iglesia_id, correo: email, ...planElegido })) return;
        setTimeout(() => { window.location.href = window.location.origin + window.location.pathname; }, nuevo ? 350 : 1200);
      } catch (err) { setError(mensajeErrorCodigo(err.message)); setLoading(false); }
      return;
    }
    setLoading(false);
    setRevisaCorreo(email);
  };

  const reenviar = async () => {
    setAvisoReenvio("");
    const { error: errResend } = await supabase.auth.resend({ type: "signup", email: revisaCorreo, options: { emailRedirectTo: window.location.origin } });
    setAvisoReenvio(errResend ? "Espera un minuto antes de pedirlo otra vez." : "Listo, te lo mandamos de nuevo.");
  };

  // "Crear con Google" (2026-11-26): Google regresa a la dirección principal; AuthGate ve que no tiene iglesia y abre
  // el formulario corto (SinIglesia.jsx) con el código que haya escrito aquí. Ver lib/crearIglesiaGoogle.js.
  const crearConGoogle = async () => {
    setError("");
    guardarPedidoCrear(codigoInvitacion);
    recordarPlanAlCrear(planElegido);
    const { error: errGoogle } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
    if (errGoogle) { olvidarPedidoCrear(); setError(errGoogle.message); }
  };

  if (revisaCorreo) {
    const cuerpo = (<>
          <div style={{ fontSize: 13, color: "var(--wf-muted)", lineHeight: 1.5 }}>
            Te mandamos un mensaje a <b style={{ wordBreak: "break-all" }}>{revisaCorreo}</b>. Toca el botón del correo para terminar de crear tu iglesia y pagar tu plan. Si no lo ves, busca en spam.
          </div>
          {avisoReenvio && <div style={{ fontSize: 12.5, color: "var(--wf-text)" }}>{avisoReenvio}</div>}
          <button type="button" onClick={reenviar} style={primaryBtn}>Mandar el correo otra vez</button>
          <button type="button" onClick={() => { setRevisaCorreo(""); setAvisoReenvio(""); setAdminEmail(""); olvidarPedidoCrear(); }} style={{ background: "none", border: "none", color: "var(--wf-muted)", fontSize: 13, cursor: "pointer", textDecoration: "underline", fontFamily: "inherit" }}>Me equivoqué de correo: escribirlo de nuevo</button>
    </>);
    if (nuevo) return <PuertaNueva titulo="Confirma tu correo" sub="Es el último paso."><div style={{ display: "flex", flexDirection: "column", gap: 14, textAlign: "center" }}>{cuerpo}</div></PuertaNueva>;
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--wf-bg)", fontFamily: "var(--wf-font-ui)", padding: 20 }}>
        <div className="screen-enter" style={{ width: 380, maxWidth: "92vw", background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 8px 32px rgba(22,50,79,0.15)", padding: 28, textAlign: "center", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: "var(--wf-text)" }}>Confirma tu correo</div>
          {cuerpo}
        </div>
      </div>
    );
  }

  if (listo && nuevo) return <PuertaNueva titulo="¡Tu iglesia ya está lista!" sub="Abriendo el pago…"><div style={{ height: 40 }} /></PuertaNueva>;
  if (listo) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--wf-bg)", fontFamily: "'Poppins', sans-serif", padding: 20 }}>
        <div className="screen-enter" style={{ width: 360, maxWidth: "92vw", background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 8px 32px rgba(22,50,79,0.15)", padding: 28, textAlign: "center" }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: "var(--wf-text)", marginBottom: 8 }}>¡Tu iglesia ya está lista!</div>
          <div style={{ fontSize: 13, color: "var(--wf-muted)" }}>Abriendo el pago…</div>
        </div>
      </div>
    );
  }

  const formulario = (
        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <CodigoDelEnlace codigo={codigoInvitacion} hayError={/código de tu enlace/.test(error)} onQuitar={() => { setCodigoInvitacion(""); setError(""); }} />
          <button type="button" onClick={crearConGoogle} disabled={loading} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, background: "var(--wf-card)", border: "1px solid var(--wf-border)", borderRadius: 8, padding: "10px", fontSize: 14, fontWeight: 600, color: "var(--wf-text)", cursor: "pointer", fontFamily: "inherit" }}>
            <GoogleIcon /> Crear con Google
          </button>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ flex: 1, height: 1, background: "var(--wf-divider)" }} />
            <span style={{ fontSize: 11, color: "var(--wf-faint)", fontWeight: 600 }}>{nuevo ? "o con tu correo" : "O CON CORREO Y CONTRASEÑA"}</span>
            <div style={{ flex: 1, height: 1, background: "var(--wf-divider)" }} />
          </div>
          <div>
            <span style={labelStyle}>Nombre de la iglesia</span>
            <input required placeholder="Ej. Iglesia Fe y Esperanza" value={iglesiaNombre} onChange={(e) => setIglesiaNombre(e.target.value)} style={inputStyle} />
          </div>
          <div>
            <span style={labelStyle}>Zona horaria</span>
            <SelectorZonaHoraria value={zonaHoraria} onChange={setZonaHoraria} estiloCampo={inputStyle} />
          </div>
          <div>
            <span style={labelStyle}>Tu nombre</span>
            <input required placeholder="Ej. María López" value={adminNombre} onChange={(e) => setAdminNombre(e.target.value)} style={inputStyle} />
          </div>
          <CampoWhatsapp pais={paisTel} onPais={setPaisManual} numero={telefono} onNumero={setTelefono} estiloCampo={inputStyle} estiloLabel={labelStyle} />
          <div>
            <span style={labelStyle}>Tu correo</span>
            <input type="email" required placeholder="Correo" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} style={inputStyle} />
          </div>
          <div>
            <span style={labelStyle}>Contraseña</span>
            <input type="password" required placeholder="Mínimo 8 caracteres, con letras y números" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} style={inputStyle} autoComplete="new-password" />
            <div style={{ marginTop: 8 }}><MedidorPassword password={adminPassword} /></div>
          </div>
          <ElegirPlanAlCrear plan={planElegido.plan} periodo={planElegido.periodo} onCambiar={setPlanElegido} estiloLabel={labelStyle} />
          {error && <div style={{ fontSize: 12, color: "#C23B32" }}>{error}</div>}
          <div style={{ fontSize: 12, color: "var(--wf-muted)", textAlign: "center" }}>Al crear tu iglesia te llevamos al pago de tu plan con Paddle.com. Si prefieres pagar después, tu iglesia queda creada y la pruebas con 2 transmisiones en modo práctica.</div>
          <button type="submit" disabled={loading} style={{ ...primaryBtn, opacity: loading ? 0.6 : 1, marginTop: 4 }}>{loading ? "Creando…" : "Crear mi iglesia"}</button>
          <a href={window.location.origin + "/"} style={{ fontSize: 13, color: "var(--wf-muted)", textAlign: "center" }}>Ya tengo cuenta: iniciar sesión</a>
        </form>
  );
  if (nuevo) return <PuertaNueva titulo="Crea tu iglesia" sub="Quedas como administrador. Después invitas a tu equipo." abajo={<ComentariosUsuarios compacto />}>{formulario}</PuertaNueva>;
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--wf-bg)", fontFamily: "'Poppins', sans-serif", padding: "40px 20px" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Fraunces:wght@600&family=Poppins:wght@400;500;600;700&display=swap');`}</style>
      <div style={{ width: 400, maxWidth: "92vw", display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="screen-enter" style={{ background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 8px 32px rgba(22,50,79,0.15)", padding: 28 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, marginBottom: 20 }}>
          <MarkCircle size={80} />
          <span style={{ fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: 17, fontWeight: 600, color: "var(--wf-heading)", textAlign: "center" }}>Crear mi iglesia en WorshipFlow</span>
          <span style={{ fontSize: 12, color: "var(--wf-muted)", textAlign: "center" }}>Quedas como administrador — luego invitas a tu equipo desde Ajustes.</span>
        </div>

        {formulario}
      </div>
      {/* Comentarios reales de usuarios (Eldin, 2026-12-08): quien se registra los ve aquí mismo. */}
      <ComentariosUsuarios compacto />
      </div>
    </div>
  );
}
