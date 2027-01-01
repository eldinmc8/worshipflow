import { useState } from "react";
import SelectorZonaHoraria from "./components/SelectorZonaHoraria.jsx";
import { zonaDelDispositivo } from "./lib/zonasHorarias.js";
import { callUsersFunction } from "./lib/supabaseClient.js";
import MarkCircle from "./MarkCircle.jsx";
import CodigoDelEnlace, { mensajeErrorCodigo } from "./components/CodigoDelEnlace.jsx";
import PuertaNueva from "./components/PuertaNueva.jsx";
import { useAspectoNuevo } from "./lib/aspecto.js";
import { useDetieneApertura } from "./lib/apertura.js";
import { nombreSugerido, olvidarPedidoCrear } from "./lib/crearIglesiaGoogle.js";
import { registrarEvento } from "./lib/anuncios.js";
import { leerOrigen } from "./lib/origenVisita.js";
import { planInicial, irAPagarAlCrear } from "./lib/pagoTrasCrear.js";
import ElegirPlanAlCrear from "./components/ElegirPlanAlCrear.jsx";
import CampoWhatsapp from "./components/CampoWhatsapp.jsx";
import { armarTelefono, paisSugerido, separarTelefono } from "./lib/telefonoWhatsapp.js";

const inputStyle = { width: "100%", background: "var(--wf-card)", border: "1px solid var(--wf-border)", borderRadius: 8, padding: "10px 12px", fontSize: 14, color: "var(--wf-text)", outline: "none", boxSizing: "border-box", fontFamily: "inherit" };
const labelStyle = { fontSize: 12, fontWeight: 700, color: "var(--wf-muted)", marginBottom: 4, display: "block" };
const primaryBtn = { width: "100%", background: "#E8821E", border: "none", borderRadius: 8, padding: "11px", fontSize: 14, fontWeight: 700, color: "#16324F", cursor: "pointer", fontFamily: "inherit" };
const segundoBtn = { ...primaryBtn, background: "var(--wf-card)", border: "1px solid var(--wf-border)", color: "var(--wf-text)", fontWeight: 600 };
const enlaceBtn = { background: "none", border: "none", color: "var(--wf-muted)", fontSize: 13, cursor: "pointer", textDecoration: "underline", fontFamily: "inherit", padding: 4, alignSelf: "center" };
const tarjeta = { width: 400, maxWidth: "100%", background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 8px 32px rgba(22,50,79,0.15)", padding: 24, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 14 };

// Entró con Google (u otra cuenta) y su correo no está en ninguna iglesia (2026-11-26). Antes se le decía "Todavía
// no tienes acceso" y se borraba la cuenta; ahora elige: crear su iglesia (queda de administrador, sin plan hasta que pague) o, si
// lo invitaron, se le explica cómo pedir el acceso. Ver lib/crearIglesiaGoogle.js y la función crear-iglesia.
export default function SinIglesia({ session, codigoInicial = "", abrirCrear = false, onCreada, onSalir }) {
  const email = session?.user?.email || "";
  const meta = session?.user?.user_metadata || {}; // lo que escribió al registrarse con correo (CrearIglesia.jsx)
  const [modo, setModo] = useState(abrirCrear || meta.iglesia_nombre ? "crear" : "elegir"); // elegir | crear | invitado
  const [iglesiaNombre, setIglesiaNombre] = useState(() => String(meta.iglesia_nombre || ""));
  const [zonaHoraria, setZonaHoraria] = useState(() => meta.zona_horaria || zonaDelDispositivo() || "Etc/GMT+6");
  const [adminNombre, setAdminNombre] = useState(() => nombreSugerido(session?.user));
  const [codigo, setCodigo] = useState(codigoInicial || String(meta.codigo_invitacion || ""));
  // WhatsApp (Eldin, 2026-12-20): si lo escribió en Crear mi iglesia viene en user_metadata; con Google se pide aquí.
  const telGuardado = separarTelefono(meta.telefono, paisSugerido(zonaHoraria));
  const [paisManual, setPaisManual] = useState(() => (meta.telefono ? telGuardado.pais : ""));
  const paisTel = paisManual || paisSugerido(zonaHoraria);
  const [telefono, setTelefono] = useState(() => telGuardado.numero);
  // Cobrar al crear (Eldin, 2027-01-01): el plan que eligió en Crear mi iglesia (o aquí) y al crear, directo al pago.
  const [planElegido, setPlanElegido] = useState(() => planInicial({ meta }));
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [creada, setCreada] = useState(false);
  const nuevo = useAspectoNuevo();
  useDetieneApertura(creada); // la bienvenida espera a que cargue la iglesia nueva

  const crear = async (e) => {
    e.preventDefault();
    if (!iglesiaNombre.trim()) { setError("Escribe el nombre de la iglesia."); return; }
    if (!adminNombre.trim()) { setError("Escribe tu nombre."); return; }
    const tel = armarTelefono(paisTel, telefono);
    if (tel.error) { setError(tel.error); return; }
    setCargando(true); setError("");
    try {
      const creadaResp = await callUsersFunction("crear-iglesia", {
        con_sesion: true,
        codigo_invitacion: codigo.trim(),
        iglesia_nombre: iglesiaNombre.trim(),
        zona_horaria: zonaHoraria,
        admin_nombre: adminNombre.trim(),
        telefono: tel.telefono,
        origen: leerOrigen(), // de dónde llegó (lib/origenVisita.js)
      });
      olvidarPedidoCrear();
      setCreada(true);
      await registrarEvento("registro"); // pixeles de anuncios (lib/anuncios.js), máx. ~800 ms; se espera porque la página cambia
      // La iglesia ya quedó creada: directo al pago de su plan (Paddle). Sin el id, entra a la app y se abre "Tu plan".
      if (irAPagarAlCrear({ iglesiaId: creadaResp?.iglesia_id, correo: email, ...planElegido })) return;
      onCreada(iglesiaNombre.trim());
    } catch (err) {
      setError(mensajeErrorCodigo(err.message));
      setCargando(false);
    }
  };

  const salir = () => { olvidarPedidoCrear(); onSalir(); };

  const cuerpo = (<>
        {modo === "elegir" && (
          <>
            <div style={{ fontSize: 13, color: "var(--wf-muted)", lineHeight: 1.5, textAlign: "center" }}>
              Este correo todavía no está en ninguna iglesia. ¿Qué quieres hacer?
            </div>
            <button type="button" onClick={() => setModo("crear")} style={primaryBtn}>Crear mi iglesia</button>
            <button type="button" onClick={() => setModo("invitado")} style={segundoBtn}>Quiero entrar a la iglesia donde sirvo</button>
            <button type="button" onClick={salir} style={enlaceBtn}>Usar otra cuenta</button>
          </>
        )}

        {modo === "invitado" && (
          <>
            <div style={{ fontSize: 13, color: "var(--wf-text)", lineHeight: 1.55 }}>
              Pídele al administrador de tu iglesia una de estas dos cosas:
              <ul style={{ margin: "8px 0 0", paddingLeft: 18, color: "var(--wf-muted)" }}>
                <li style={{ marginBottom: 6 }}>Que te invite desde <b>Ajustes → Miembros</b> con este mismo correo.</li>
                <li>O que te mande el <b>enlace para unirte</b> a la iglesia y lo abras aquí.</li>
              </ul>
            </div>
            <button type="button" onClick={salir} style={primaryBtn}>Entendido, salir</button>
            <button type="button" onClick={() => setModo("elegir")} style={enlaceBtn}>Volver</button>
          </>
        )}

        {modo === "crear" && (
          <form onSubmit={crear} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <span style={{ fontSize: 12.5, color: "var(--wf-muted)", textAlign: "center", lineHeight: 1.5 }}>
              Quedas como administrador. Después invitas a tu equipo desde Ajustes.
            </span>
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
            <CodigoDelEnlace codigo={codigo} hayError={/código de tu enlace/.test(error)} onQuitar={() => { setCodigo(""); setError(""); }} />
            <ElegirPlanAlCrear plan={planElegido.plan} periodo={planElegido.periodo} onCambiar={setPlanElegido} estiloLabel={labelStyle} />
            {error && <div style={{ fontSize: 12, color: "#C23B32" }}>{error}</div>}
            <div style={{ fontSize: 12, color: "var(--wf-muted)", textAlign: "center" }}>Al crear tu iglesia te llevamos al pago de tu plan con Paddle.com. Si prefieres pagar después, tu iglesia queda creada y la pruebas con 2 transmisiones en modo práctica.</div>
            <button type="submit" disabled={cargando} style={{ ...primaryBtn, opacity: cargando ? 0.6 : 1 }}>{cargando ? (creada ? "Abriendo el pago…" : "Creando…") : "Crear mi iglesia"}</button>
            <button type="button" onClick={() => (abrirCrear ? salir() : setModo("elegir"))} style={enlaceBtn}>{abrirCrear ? "Cancelar" : "Volver"}</button>
          </form>
        )}
  </>);
  if (nuevo) return (
    <PuertaNueva titulo={modo === "crear" ? "Crea tu iglesia" : modo === "invitado" ? "Pide tu acceso" : "Te damos la bienvenida"} sub={email || null}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>{cuerpo}</div>
    </PuertaNueva>
  );
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--wf-bg)", fontFamily: "var(--wf-font-ui)", padding: "32px 16px", boxSizing: "border-box" }}>
      <div className="screen-enter" style={tarjeta}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, textAlign: "center" }}>
          <MarkCircle size={64} />
          <span style={{ fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: 17, fontWeight: 600, color: "var(--wf-heading)" }}>
            {modo === "crear" ? "Crear mi iglesia" : modo === "invitado" ? "Pide tu acceso" : "Bienvenido a WorshipFlow"}
          </span>
          {email && <span style={{ fontSize: 12.5, color: "var(--wf-muted)", wordBreak: "break-all" }}>{email}</span>}
        </div>

        {cuerpo}
      </div>
    </div>
  );
}
