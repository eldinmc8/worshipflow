import { useEffect, useState } from "react";
import { supabase } from "./lib/supabaseClient.js";
import Login, { TarjetaAcceso } from "./Login.jsx";
import { idDeAutorizacion, nombreDeLaApp, hostDeRegreso, urlParaVolver } from "./lib/consentimientoOAuth.js";

// Pantalla de permiso del conector de Claude (Eldin, 2027-01-01). Supabase (Authentication → OAuth Server, ruta
// /oauth/consent) manda aquí a quien conecta WorshipFlow a su Claude, con ?authorization_id=... La persona entra
// con su cuenta de siempre, ve qué app pide acceso y a qué iglesia, y toca Permitir o No permitir. Supabase le da
// a la app un token de ESA persona: el conector (api/mcp.js) solo ve lo que ella ve en la app.
// Con Google se vuelve a /?autorizar-app=<id> (la raíz con un dato, como ?unirse=), para no depender de que la ruta
// /oauth/consent esté en la lista de direcciones permitidas de Supabase.
const btn = { width: "100%", border: "none", borderRadius: 8, padding: "11px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" };

export default function ConsentimientoOAuth() {
  const autorizacion = idDeAutorizacion(window.location);
  const [sesion, setSesion] = useState(undefined);
  const [detalle, setDetalle] = useState(null);
  const [iglesia, setIglesia] = useState(undefined);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSesion(data.session || null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesion(s || null));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!sesion || !autorizacion) return undefined;
    let vigente = true;
    (async () => {
      if (!supabase.auth.oauth?.getAuthorizationDetails) { setError("Esta versión de la app no puede conectar otras apps todavía. Actualiza la página."); return; }
      const [det, fila] = await Promise.all([
        supabase.auth.oauth.getAuthorizationDetails(autorizacion),
        supabase.from("usuarios").select("nombre, estado, iglesias(nombre)").eq("id", sesion.user.id).maybeSingle(),
      ]);
      if (!vigente) return;
      if (det.error) { setError("Este enlace ya no sirve. Vuelve a Claude y conecta WorshipFlow otra vez."); return; }
      // Sin authorization_id en la respuesta = ya había dado permiso antes: se vuelve directo a la app.
      if (!det.data?.authorization_id && det.data?.redirect_url) { window.location.replace(det.data.redirect_url); return; }
      setDetalle(det.data);
      setIglesia(fila.data && fila.data.estado !== "inactivo" ? fila.data.iglesias?.nombre || "" : null);
    })().catch(() => { if (vigente) setError("No se pudo cargar. Revisa tu conexión y vuelve a intentar."); });
    return () => { vigente = false; };
  }, [sesion, autorizacion]);

  const decidir = async (permitir) => {
    setEnviando(true); setError("");
    const fn = permitir ? supabase.auth.oauth.approveAuthorization : supabase.auth.oauth.denyAuthorization;
    const { data, error: err } = await fn.call(supabase.auth.oauth, autorizacion);
    if (err || !data?.redirect_url) { setEnviando(false); setError("No se pudo completar. Vuelve a Claude e intenta conectar otra vez."); return; }
    window.location.replace(data.redirect_url);
  };

  if (!autorizacion) return <Aviso texto="Falta el dato de la conexión. Vuelve a Claude y conecta WorshipFlow otra vez." />;
  if (sesion === undefined) return <Aviso texto="Cargando…" suave />;
  if (!sesion) return <Login aviso="Inicia sesión con tu cuenta de WorshipFlow para conectarla con Claude." volverA={urlParaVolver(window.location.origin, autorizacion)} />;
  if (error) return <Aviso texto={error} />;
  if (!detalle || iglesia === undefined) return <Aviso texto="Cargando…" suave />;

  const app = nombreDeLaApp(detalle);
  const regreso = hostDeRegreso(detalle);
  if (iglesia === null) {
    return (
      <TarjetaAcceso>
        <h2 style={{ margin: "0 0 10px", fontSize: 18, color: "var(--wf-text)" }}>Tu cuenta no está en una iglesia</h2>
        <p style={{ fontSize: 14, color: "var(--wf-muted)", lineHeight: 1.5 }}>Para conectar {app}, primero tienes que ser parte de una iglesia en WorshipFlow, o tu cuenta está inactiva.</p>
        <button style={{ ...btn, background: "var(--wf-border)", color: "var(--wf-text)", marginTop: 12 }} disabled={enviando} onClick={() => decidir(false)}>Volver a {app}</button>
      </TarjetaAcceso>
    );
  }

  return (
    <TarjetaAcceso>
      <h2 style={{ margin: "0 0 6px", fontSize: 19, color: "var(--wf-text)" }}>{app} quiere usar tu cuenta de WorshipFlow</h2>
      <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--wf-muted)" }}>{sesion.user.email}{iglesia ? ` · ${iglesia}` : ""}</p>
      <ul style={{ margin: "0 0 14px", paddingLeft: 18, fontSize: 14, color: "var(--wf-text)", lineHeight: 1.6 }}>
        <li>Podrá ver tus próximos cultos, el orden de cada culto, tus asignaciones, el cancionero y los bosquejos.</li>
        <li>Solo verá lo que tu rol te deja ver en la app.</li>
        <li>En los planes de pago, si tu rol lo permite, podrá agregar y mover cantos y partes del culto y dejar bosquejos como borrador. No puede borrar nada ni asignar personas.</li>
      </ul>
      {regreso && <p style={{ margin: "0 0 14px", fontSize: 12, color: "var(--wf-faint)" }}>Al terminar vuelves a <strong>{regreso}</strong>.</p>}
      {error && <p style={{ color: "#C23B32", fontSize: 13 }}>{error}</p>}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <button style={{ ...btn, background: "#E8821E", color: "#16324F" }} disabled={enviando} onClick={() => decidir(true)}>Permitir</button>
        <button style={{ ...btn, background: "transparent", color: "var(--wf-muted)", border: "1px solid var(--wf-border)" }} disabled={enviando} onClick={() => decidir(false)}>No permitir</button>
      </div>
    </TarjetaAcceso>
  );
}

function Aviso({ texto, suave = false }) {
  return <TarjetaAcceso><div style={{ fontSize: suave ? 13 : 14, color: suave ? "var(--wf-faint)" : "var(--wf-text)", textAlign: "center", lineHeight: 1.5 }}>{texto}</div></TarjetaAcceso>;
}
