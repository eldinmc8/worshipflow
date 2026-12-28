import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { WifiOff } from "lucide-react";
import { supabase, callUsersFunction } from "./lib/supabaseClient.js";
import { esFalloDeConexion } from "./lib/toast.js";
import { suscribirPush } from "./lib/notificaciones.js";
import { colorLegibleSobre } from "./lib/colores.js";
import Login, { GoogleIcon } from "./Login.jsx";
import UnirseIglesia, { EsperandoAprobacion } from "./UnirseIglesia.jsx";
import SinIglesia from "./SinIglesia.jsx";
import { pedidoCrear, olvidarPedidoCrear } from "./lib/crearIglesiaGoogle.js";
import { leerCodigoDeUrl, codigoPendiente, solicitarIngreso, miSolicitud, olvidarCodigo, nombreDeSesion } from "./lib/unirse.js";
import { validarPassword } from "./lib/passwordSegura.js";
import { leerSuscribirseDeUrl, guardarPendiente, hayPendiente } from "./lib/suscribirse.js";
import { leerRetoDeUrl, guardarPedidoReto } from "./lib/retoDiciembre.js";
import { planDeQuienEntro } from "./lib/planes.js";
import MedidorPassword from "./MedidorPassword.jsx";
import UsersAdmin from "./UsersAdmin.jsx";
import RolesAdmin from "./RolesAdmin.jsx";
import PrototipoWorshipFlow from "./PrototipoWorshipFlow.jsx";
import GenericMark from "./GenericMark.jsx";
import MarkCircle from "./MarkCircle.jsx";
import { identificarUsuario } from "./lib/monitoreo.js";
import { desfaseDeReloj, relojMal, describirDesfase } from "./lib/relojDispositivo.js";

import { esPopPropio, cuandoListo } from "./lib/atras.js";
import Cargando from "./components/Cargando.jsx";
import PuertaNueva from "./components/PuertaNueva.jsx";
import { useAspectoNuevo } from "./lib/aspecto.js";
import { bienvenida, recordarApertura } from "./lib/apertura.js";
const PlataformaAdmin = lazy(() => import("./PlataformaAdmin.jsx")); // la consola de iglesias va en su propio archivo: solo la abre el super admin
// Puerta de acceso real: exige sesión de Supabase antes de mostrar la app. La app en sí ya es el
// prototipo completo (Canciones, Eventos, En vivo, Ministerios...), pero ahora leyendo y guardando
// en Supabase de verdad en vez de datos de ejemplo en memoria — ver src/lib/canciones.js y
// src/lib/eventos.js. "Usuarios" es la única pantalla aparte: es funcionalidad nueva que el
// prototipo nunca tuvo (ahí solo había un selector de rol simulado en Ajustes).
export default function AuthGate() {
  const [session, setSession] = useState(undefined); // undefined: cargando · null: sin sesión · objeto: con sesión
  const [perfil, setPerfil] = useState(null); // fila de "usuarios" para la sesión actual
  const [view, setView] = useState("app"); // 'app' | 'usuarios'
  // Dónde estaba el scroll de la app al abrir Usuarios/Roles/Consola, para devolverlo al volver.
  const scrollAppRef = useRef(0);
  useLayoutEffect(() => {
    if (view === "app") window.scrollTo(0, scrollAppRef.current);
  }, [view]);
  // Un enlace de invitación (o de recuperar contraseña, si se agrega luego) trae type=invite/recovery
  // en el hash de la URL — el cliente de Supabase ya deja la sesión activa solo con eso, pero la cuenta
  // todavía no tiene contraseña propia: hay que pedirla antes de dejar entrar a la app de una.
  const [needsPassword, setNeedsPassword] = useState(() => /type=(invite|recovery)/.test(window.location.hash));
  // Después de elegir contraseña por primera vez, se le pide activar el push antes de dejarla entrar
  // a la app — así los usuarios nuevos quedan con las notificaciones activadas casi de una, en vez de
  // tener que encontrar el botón en Ajustes por su cuenta (donde muchos nunca lo harían).
  const [showPushPrompt, setShowPushPrompt] = useState(false);
  // Llegó por un enlace de "olvidé mi contraseña" (no por invitación): solo se pide la nueva.
  const [esRecuperacion, setEsRecuperacion] = useState(() => /type=recovery/.test(window.location.hash));
  // Pidió unirse con el enlace de la iglesia y espera aprobación: { estado, iglesia } (ver lib/unirse.js).
  const [solicitud, setSolicitud] = useState(null);
  const esperabaAprobacion = useRef(false);
  // El enlace para unirse que traía ESTA visita (?unirse=), para mostrar la pantalla de registro.
  const [codigoUnirseUrl] = useState(() => leerCodigoDeUrl());
  // Enlace ?suscribirse de los correos (activar el beneficio en un toque, ver lib/suscribirse.js): se guarda en este
  // equipo para seguir al pago después de iniciar sesión, aunque Google regrese sin el ?suscribirse.
  // Enlace ?reto de los correos del reto de diciembre: se guarda para abrir el paso a paso al entrar.
  useState(() => { if (leerRetoDeUrl()) guardarPedidoReto(); return null; });
  const [vieneASuscribirse] = useState(() => {
    if (leerSuscribirseDeUrl()) { guardarPendiente(); return true; }
    return hayPendiente();
  });

  // Se enciende si alguien logra obtener una sesión válida de Supabase (típicamente iniciando con
  // Google) sin tener una fila en "usuarios" ni una solicitud con enlace. Antes se le cerraba la sesión
  // ("Todavía no tienes acceso") y se borraba la cuenta; desde 2026-11-26 elige en SinIglesia.jsx: crear su
  // iglesia o pedir que lo inviten. Sigue sin ver nada de ninguna iglesia hasta tener su fila en "usuarios".
  const [sinIglesia, setSinIglesia] = useState(false);
  // Vino de "Crear con Google" en Crear mi iglesia: abre directo el formulario (con su código, si traía).
  const [pedidoCrearIglesia] = useState(() => pedidoCrear());
  // Consola general, acción "desactivar iglesia" (ver PlataformaAdmin.jsx) — hasta ahora iglesias.
  // activa no bloqueaba nada, era solo un interruptor sin efecto. Nada se borra al desactivar: sus
  // datos siguen intactos en la base, nada más se le niega la entrada a la app con un aviso claro,
  // igual que a Eldin le pasó con OnStage al dejar de pagar — y se reactiva solo con el interruptor,
  // sin que nadie tenga que recrear ni reconfigurar nada.
  const [iglesiaInactiva, setIglesiaInactiva] = useState(null); // null | nombre de la iglesia
  // Reloj de la computadora corrido (ver lib/relojDispositivo.js): segundos de diferencia, o null.
  const [relojCorrido, setRelojCorrido] = useState(null);
  // No se pudo leer el perfil por un error que NO es "no estás invitado" (y no hay copia guardada).
  const [errorPerfil, setErrorPerfil] = useState(false);
  const [reintento, setReintento] = useState(0);
  // Consola general (super admin DE LA PLATAFORMA, no de una iglesia) — soy_super_admin() es una
  // función de la base (ver migración 20261001000000) que revisa una tabla que ningún cliente puede
  // leer directamente (super_admins); esto es solo para decidir si mostrar la entrada en Ajustes,
  // la seguridad real vive en las políticas RLS que usan esa misma función, no acá.
  const [esSuperAdmin, setEsSuperAdmin] = useState(false);
  useEffect(() => { identificarUsuario(perfil); }, [perfil]); // monitoreo de errores: de quién viene
  useEffect(() => {
    if (!perfil) { setEsSuperAdmin(false); return; }
    supabase.rpc("soy_super_admin").then(({ data }) => setEsSuperAdmin(!!data));
  }, [perfil]);

  // Identidad de la iglesia (Fase 3/5: nombre, slug, logo, colores) — viene gratis del mismo select
  // de perfil de arriba (nested select sobre la FK iglesia_id), sin una consulta aparte. Vive ACÁ (no
  // dentro de WorshipFlowPrototype, donde vivía antes) porque este componente es el único que se
  // queda montado SIEMPRE que haya sesión, sin importar qué vista se esté mostrando (app/usuarios/
  // roles/plataforma son hermanas, no hijas una de otra — ver el return de más abajo); antes, el
  // useEffect que aplicaba los colores vivía en WorshipFlowPrototype y se desmontaba (limpiando las
  // variables de color) apenas se entraba a Usuarios/Roles/Consola general.
  const myIglesia = perfil?.iglesias
    ? { slug: perfil.iglesias.slug || null, nombre: perfil.iglesias.nombre || "", logoUrl: perfil.iglesias.logo_url || null, colorPrimario: perfil.iglesias.color_primario || null, colorAcento: perfil.iglesias.color_acento || null, categoriasCanciones: perfil.iglesias.categorias_canciones || null, formatoLetra: perfil.iglesias.formato_letra || "dos_lineas", dividirVersiculos: !!perfil.iglesias.dividir_versiculos }
    : { slug: null, nombre: "", logoUrl: null, colorPrimario: null, colorAcento: null, categoriasCanciones: null, formatoLetra: "dos_lineas", dividirVersiculos: false };
  // Pisa los valores por defecto de --wf-brand-primary/--wf-brand-accent (ver index.css) con los de
  // ESTA iglesia, si los tiene configurados. De paso calcula --wf-on-brand-primary/--wf-on-brand-
  // accent (el color de texto/ícono legible ENCIMA de cada uno, ver colorLegibleSobre) — se
  // recalculan siempre, incluso sin personalización, para que el texto siga viéndose bien aunque
  // algún día cambien los valores por defecto del CSS. React limpia solo (vuelve a los default) en
  // cuanto myIglesia.colorPrimario/colorAcento cambian de valor — ej. al cerrar sesión, o al entrar
  // con otra cuenta de otra iglesia — sin necesitar código aparte para ese caso.
  useEffect(() => {
    const root = document.documentElement.style;
    const primario = myIglesia.colorPrimario || "#16324F";
    const acento = myIglesia.colorAcento || "#E8821E";
    if (myIglesia.colorPrimario) root.setProperty("--wf-brand-primary", primario);
    if (myIglesia.colorAcento) root.setProperty("--wf-brand-accent", acento);
    root.setProperty("--wf-on-brand-primary", colorLegibleSobre(primario));
    root.setProperty("--wf-on-brand-accent", colorLegibleSobre(acento));
    return () => {
      root.removeProperty("--wf-brand-primary"); root.removeProperty("--wf-brand-accent");
      root.removeProperty("--wf-on-brand-primary"); root.removeProperty("--wf-on-brand-accent");
    };
  }, [myIglesia.colorPrimario, myIglesia.colorAcento]);
  // El nombre y los colores de la iglesia, para la entrada de la próxima vez (lib/apertura.js).
  useEffect(() => {
    if (!perfil?.iglesias) return; // también con el aspecto de siempre: así el nombre ya está cuando se prende el nuevo
    const i = perfil.iglesias;
    recordarApertura({ nombre: i.nombre, primario: i.color_primario, acento: i.color_acento, sobre: colorLegibleSobre(i.color_primario || "#16324F") });
  }, [perfil]);

  const [errorSesion, setErrorSesion] = useState("");
  const revisarSolicitud = useCallback(() => setReintento((n) => n + 1), []);
  // Sin internet (2026-10-17): si la app se abre o se recarga sin señal y el token ya venció, Supabase no
  // puede renovarlo y devolvía "sin sesión" — mandaba al login en pleno culto. Se usa la sesión que ya
  // estaba guardada en este dispositivo; al volver el internet, Supabase la renueva sola.
  const sesionGuardada = () => {
    try {
      const k = Object.keys(localStorage).find((x) => x.startsWith("sb-") && x.endsWith("-auth-token"));
      const s = k ? JSON.parse(localStorage.getItem(k)) : null;
      return s?.user ? s : null;
    } catch { return null; }
  };
  useEffect(() => {
    const sinRed = () => typeof navigator !== "undefined" && navigator.onLine === false;
    supabase.auth.getSession()
      .then(({ data }) => setSession(data.session ?? (sinRed() ? sesionGuardada() : null)))
      .catch((e) => {
        const guardada = sinRed() ? sesionGuardada() : null;
        setSession(guardada);
        if (!guardada) setErrorSesion(e.message);
      });
    const { data: sub } = supabase.auth.onAuthStateChange((evento, s) => {
      // Una llave recién renovada dice qué hora es en el servidor: si la computadora está muy corrida,
      // se corta aquí (cerrando la sesión solo en este equipo) antes de que se arme la cadena de
      // renovaciones que termina en "Todavía no tienes acceso".
      if (evento === "PASSWORD_RECOVERY") { setNeedsPassword(true); setEsRecuperacion(true); }
      if (evento === "TOKEN_REFRESHED") {
        const desfase = desfaseDeReloj(s);
        if (relojMal(desfase)) {
          setRelojCorrido(desfase);
          supabase.auth.signOut({ scope: "local" });
          return;
        }
      }
      setSession(s);
      if (evento === "SIGNED_OUT") recordarApertura(null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Depende del id de la persona, no del objeto de sesión: cada renovación de la llave trae un objeto
  // nuevo y antes eso volvía a leer el perfil cada vez (en la PC con el reloj mal, decenas por segundo).
  const userId = session?.user?.id || null;
  useEffect(() => {
    if (!userId) { setPerfil(null); setSolicitud(null); setSinIglesia(false); return; }
    let vigente = true; // una respuesta que llega después de cerrar sesión o cambiar de cuenta se ignora
    setErrorPerfil(false);
    const usarGuardado = () => {
      try {
        const guardado = JSON.parse(localStorage.getItem(`worshipflow_perfil_${userId}`) || "null");
        if (guardado) { setPerfil(guardado); return true; }
      } catch { /* sin storage */ }
      return false;
    };
    // La relación se nombra (usuarios_iglesia_id_fkey): desde que existe finanzas_acceso (llave
    // iglesia_id + usuario_id) la base ve dos caminos usuarios→iglesias y sin el nombre contesta
    // PGRST201, y a quien no tenía el perfil guardado le salía "No pudimos cargar tu cuenta".
    supabase.from("usuarios").select("*, iglesias!usuarios_iglesia_id_fkey(nombre, activa, slug, logo_url, color_primario, color_acento, categorias_canciones, formato_letra, dividir_versiculos, zona_horaria)").eq("id", userId).single()
      .then(async ({ data, error }) => {
        if (!vigente) return;
        // Sin internet: NUNCA cerrar la sesión por no poder leer el perfil (antes, recargar la app sin
        // señal la tomaba como "acceso no autorizado" y sacaba a la persona). Se usa el último perfil
        // guardado en este dispositivo.
        if (!data && error && esFalloDeConexion(error)) {
          usarGuardado();
          return;
        }
        if (!data) {
          // "No estás invitado" SOLO si la base contestó de verdad "no hay fila" (PGRST116) y la sesión de
          // ESTA persona sigue activa. Antes cualquier falla caía aquí: si la sesión se había caído a
          // media lectura (reloj de la PC corrido, ver lib/relojDispositivo.js), la lectura salía sin
          // sesión, no veía la fila, y a una persona invitada se le decía que no tenía acceso.
          const { data: { session: actual } } = await supabase.auth.getSession();
          if (!vigente) return;
          if (!actual || actual.user?.id !== userId) return; // se cerró la sesión: lo maneja onAuthStateChange
          if (error?.code !== "PGRST116") {
            if (!usarGuardado()) setErrorPerfil(true);
            return;
          }
          // Sin fila en "usuarios": ¿pidió unirse con el enlace de una iglesia? Entonces espera aprobación.
          try {
            let mia = await miSolicitud();
            const codigo = codigoPendiente(actual);
            if (codigo && (!mia || mia.estado === "rechazada")) {
              const r = await solicitarIngreso(codigo, nombreDeSesion(actual));
              olvidarCodigo();
              // Avisa a los administradores de esa iglesia (campanita + push). Si falla, la solicitud ya quedó.
              if (r?.estado === "pendiente") callUsersFunction("notificar-asignacion", { accion: "solicitud_ingreso" }).catch(() => {});
              if (!vigente) return;
              if (r?.estado === "miembro") { setReintento((n) => n + 1); return; }
              if (r?.estado === "pendiente" || r?.estado === "rechazada") mia = r;
            }
            if (!vigente) return;
            if (mia) { esperabaAprobacion.current = true; setSolicitud(mia); return; }
          } catch (e) {
            if (!vigente) return;
            if (esFalloDeConexion(e) || !usarGuardado()) setErrorPerfil(true);
            return;
          }
          setSinIglesia(true);
          return;
        }
        if (data.iglesias && data.iglesias.activa === false) {
          // Cierra la sesión también acá (no solo deja de mostrar la app) — así, si se reactiva
          // después, no queda una sesión vieja que nunca pasó por este chequeo otra vez.
          setIglesiaInactiva(data.iglesias.nombre || "tu iglesia");
          supabase.auth.signOut();
          return;
        }
        setPerfil(data);
        setSolicitud(null);
        setSinIglesia(false);
        olvidarPedidoCrear(); // ya tiene iglesia: un "Crear con Google" pendiente ya no aplica
        olvidarCodigo(); // ya es miembro: un enlace para unirse que traiga no hace falta
        if (esperabaAprobacion.current) { esperabaAprobacion.current = false; setShowPushPrompt(true); }
        try { localStorage.setItem(`worshipflow_perfil_${userId}`, JSON.stringify(data)); } catch { /* sin storage */ }
      });
    return () => { vigente = false; };
  }, [userId, reintento]);

  // Los planes se preguntan con la sesión de quien entró; al salir se olvidan (ver planDeQuienEntro).
  const perfilId = userId && perfil?.id === userId ? perfil.id : null;
  const iglesiaDelPerfil = perfilId ? perfil.iglesia_id : null;
  useEffect(() => { planDeQuienEntro(perfilId, iglesiaDelPerfil).catch(() => {}); }, [perfilId, iglesiaDelPerfil]);

  // Ir a Usuarios empuja su propia entrada del historial ("usuarios-root") — así el botón/gesto
  // "atrás" regresa a la app en vez de salir de golpe. El propio WorshipFlowPrototype maneja sus
  // entradas "app-nav"; aquí solo nos importa distinguir "estamos en Usuarios" de "estamos en la app".
  useEffect(() => {
    const onPopState = (e) => {
      if (esPopPropio()) return; // lo resolvió una ventana abierta (ver lib/atras.js)
      const screen = e.state?.screen;
      if (!screen) return;
      if (screen === "usuarios-root" || screen === "usuarios-profile") setView("usuarios");
      else if (screen === "roles-root") setView("roles");
      else if (screen === "plataforma-root") setView("plataforma");
      else if (screen === "app-root" || screen === "app-nav") setView("app");
    };
    window.addEventListener("popstate", onPopState);
    if (!window.history.state?.screen) {
      window.history.replaceState({ screen: "app-root" }, "");
    }
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  if (session === undefined) {
    // Antes esto se quedaba en blanco para siempre si getSession() fallaba (sin mensaje ni forma de
    // saber qué pasó) — ahora, pasados unos segundos sin respuesta, se ve al menos un aviso. El texto
    // técnico del error (errorSesion) queda solo en consola: a la iglesia se le muestra una tarjeta
    // igual de "de la app" que el resto de pantallas, no un error crudo de JavaScript.
    if (errorSesion) console.error("No se pudo conectar:", errorSesion);
    return (
      <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--wf-bg)", fontFamily: "'Poppins', sans-serif", padding: 20 }}>
        {!errorSesion ? (
          <Cargando style={{ fontSize: 13, color: "var(--wf-faint)" }} />
        ) : (
          <div className="screen-enter" style={{ width: 320, maxWidth: "92vw", background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 8px 32px rgba(22,50,79,0.15)", padding: 28, textAlign: "center" }}>
            <div style={{ width: 48, height: 48, borderRadius: "50%", background: "var(--wf-active-bg)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
              <WifiOff size={22} color="var(--wf-brand-accent)" />
            </div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--wf-text)", marginBottom: 8 }}>Sin conexión</div>
            <div style={{ fontSize: 13, color: "var(--wf-muted)", lineHeight: 1.5, marginBottom: 18 }}>No pudimos conectar con el servidor. Revisa tu internet e intenta de nuevo.</div>
            <button onClick={() => window.location.reload()} style={primaryBtn}>Reintentar</button>
          </div>
        )}
      </div>
    );
  }
  if (relojCorrido !== null) {
    const horaReal = new Date(Date.now() - relojCorrido * 1000);
    const formato = { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" };
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--wf-bg)", fontFamily: "var(--wf-font-ui)", padding: 20 }}>
        <div className="screen-enter" style={{ width: 380, maxWidth: "92vw", background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 8px 32px rgba(22,50,79,0.15)", padding: 28, textAlign: "center" }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: "var(--wf-text)", marginBottom: 8 }}>La fecha u hora de este equipo está mal</div>
          <div style={{ fontSize: 13, color: "var(--wf-muted)", lineHeight: 1.5, marginBottom: 12 }}>
            Tu reloj va {describirDesfase(relojCorrido)}, y así la sesión no se puede mantener abierta. Tu cuenta está bien: solo hay que corregir el reloj.
          </div>
          <div style={{ fontSize: 12.5, color: "var(--wf-text)", background: "var(--wf-bg)", borderRadius: 10, padding: "10px 12px", lineHeight: 1.6, marginBottom: 12, textAlign: "left" }}>
            Este equipo marca: <b>{new Date().toLocaleString("es", formato)}</b><br />
            Hora real aproximada: <b>{horaReal.toLocaleString("es", formato)}</b>
          </div>
          <div style={{ fontSize: 12.5, color: "var(--wf-muted)", lineHeight: 1.5, marginBottom: 18, textAlign: "left" }}>
            <b>En Windows:</b> Configuración → Hora e idioma → Fecha y hora → activa <i>Establecer la hora automáticamente</i> y <i>Establecer la zona horaria automáticamente</i>, y toca <i>Sincronizar ahora</i>. Después vuelve a entrar.
          </div>
          <button onClick={() => setRelojCorrido(null)} style={primaryBtn}>Ya lo corregí, volver a entrar</button>
        </div>
      </div>
    );
  }
  if (iglesiaInactiva) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--wf-bg)", fontFamily: "'Poppins', sans-serif", padding: 20 }}>
        <div className="screen-enter" style={{ width: 360, maxWidth: "92vw", background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 8px 32px rgba(22,50,79,0.15)", padding: 28, textAlign: "center" }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: "var(--wf-text)", marginBottom: 8 }}>{iglesiaInactiva} está pausada</div>
          <div style={{ fontSize: 13, color: "var(--wf-muted)", lineHeight: 1.5, marginBottom: 18 }}>El acceso está temporalmente desactivado. Nada de tu información se perdió — en cuanto se reactive, vuelves a entrar con normalidad.</div>
          <button onClick={() => setIglesiaInactiva(null)} style={primaryBtn}>Volver</button>
        </div>
      </div>
    );
  }
  if (!session) return codigoUnirseUrl ? <UnirseIglesia codigo={codigoUnirseUrl} /> : <Login aviso={vieneASuscribirse ? "Inicia sesión para activar tu beneficio." : ""} />;

  if (errorPerfil) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--wf-bg)", fontFamily: "var(--wf-font-ui)", padding: 20 }}>
        <div className="screen-enter" style={{ width: 360, maxWidth: "92vw", background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 8px 32px rgba(22,50,79,0.15)", padding: 28, textAlign: "center" }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: "var(--wf-text)", marginBottom: 8 }}>No pudimos cargar tu cuenta</div>
          <div style={{ fontSize: 13, color: "var(--wf-muted)", lineHeight: 1.5, marginBottom: 18 }}>Fue un problema momentáneo, no de tu acceso. Intenta de nuevo en unos segundos.</div>
          <button onClick={() => setReintento((n) => n + 1)} style={primaryBtn}>Reintentar</button>
          <button onClick={() => { setErrorPerfil(false); supabase.auth.signOut({ scope: "local" }); }} style={{ ...primaryBtn, background: "transparent", color: "var(--wf-muted)", marginTop: 6 }}>Cerrar sesión</button>
        </div>
      </div>
    );
  }

  if (needsPassword) {
    return (
      <SetPassword
        recuperar={esRecuperacion}
        onDone={() => {
          window.history.replaceState(null, "", window.location.pathname); // limpia el token del hash de la URL
          setNeedsPassword(false);
          if (esRecuperacion) setEsRecuperacion(false);
          else setShowPushPrompt(true);
        }}
      />
    );
  }

  if (sinIglesia && !perfil && !solicitud) {
    return (
      <SinIglesia
        session={session}
        abrirCrear={!!pedidoCrearIglesia}
        codigoInicial={pedidoCrearIglesia?.codigo || ""}
        // Sigue en "Creando…" hasta que llega su perfil. Entra directo a la app: el permiso de notificaciones ya no es lo
        // primero que ve quien crea su iglesia, se le pide en Inicio cuando ya proyectó (Eldin, 2026-12-22).
        onCreada={(nombre) => { bienvenida(nombre); setReintento((n) => n + 1); }}
        onSalir={() => {
          setSinIglesia(false);
          // Descarta la cuenta que Google acaba de crear en Auth (ver descartar-acceso-no-invitado) — si no, un
          // admin que después invite este mismo correo se topa con "ya registrado" (ver crear-usuario/index.ts).
          // Si falla (sin red, etc.) no importa: crear-usuario se auto-repara la próxima vez que un admin invite.
          callUsersFunction("descartar-acceso-no-invitado", {}).catch(() => {}).finally(() => supabase.auth.signOut());
        }}
      />
    );
  }

  if (solicitud && !perfil) {
    return (
      <EsperandoAprobacion
        solicitud={solicitud}
        onRevisar={revisarSolicitud}
        onSalir={() => { setSolicitud(null); esperabaAprobacion.current = false; supabase.auth.signOut(); }}
      />
    );
  }

  // Un admin puede invitar solo con correo+rol, sin nombre — falta que la propia persona lo complete
  // antes de dejarla entrar a la app (ver Edge Function completar-perfil). Si entró con Google, se le
  // sugiere su nombre y foto de ahí de una vez; si no, escribe su nombre a mano y se queda sin foto
  // (las iniciales de respaldo se ven bien igual).
  if (perfil && !perfil.perfil_completo) {
    return (
      <CompleteProfile
        session={session}
        onDone={(actualizado) => { setPerfil(actualizado); setShowPushPrompt(true); }}
      />
    );
  }

  if (showPushPrompt) {
    return <PushPrompt userId={session.user.id} onDone={() => setShowPushPrompt(false)} />;
  }

  const esAdmin = perfil?.rol === "admin";

  // Usuarios/Roles/Consola general se muestran ENCIMA de la app, pero la app NO se desmonta: queda
  // oculta con display:none. Antes se desmontaba y, al volver con "atrás", arrancaba de cero en
  // Inicio en vez de regresar a donde estaba (Ajustes, un evento abierto, etc.). La posición del
  // scroll se guarda al salir y se restaura al volver, por la misma razón.
  const pantallaAdmin = view === "usuarios" && esAdmin ? (
    <UsersAdmin myEmail={session.user.email} iglesiaId={perfil.iglesia_id} onExit={() => window.history.back()} />
  ) : view === "roles" && esAdmin ? (
    <RolesAdmin onExit={() => window.history.back()} />
  ) : view === "plataforma" && esSuperAdmin ? (
    <Suspense fallback={<Cargando style={{ padding: 40, textAlign: "center", color: "var(--wf-muted)" }} />}><PlataformaAdmin onExit={() => window.history.back()} /></Suspense>
  ) : null;
  const irAPantallaAdmin = (screen, nuevaView) => {
    scrollAppRef.current = window.scrollY;
    cuandoListo(() => window.history.pushState({ screen }, ""));
    setView(nuevaView);
  };

  return (
    <>
      {pantallaAdmin}
      <div style={{ display: pantallaAdmin ? "none" : "contents" }}>
    <PrototipoWorshipFlow
      userId={session.user.id}
      perfil={perfil}
      myIglesia={myIglesia}
      // Para cambios de la iglesia que se guardan sin recargar la página (ej. clasificaciones de
      // canciones): actualiza la copia local del perfil, así myIglesia se recalcula al instante.
      onIglesiaActualizada={(patch) => setPerfil((p) => (p ? { ...p, iglesias: { ...p.iglesias, ...patch } } : p))}
      onGoToUsuarios={esAdmin ? () => irAPantallaAdmin("usuarios-root", "usuarios") : null}
      onGoToRoles={esAdmin ? () => irAPantallaAdmin("roles-root", "roles") : null}
      onGoToPlataforma={esSuperAdmin ? () => irAPantallaAdmin("plataforma-root", "plataforma") : null}
    />
      </div>
    </>
  );
}

const inputStyle = { width: "100%", background: "var(--wf-card)", border: "1px solid var(--wf-border)", borderRadius: 8, padding: "10px 12px", fontSize: 14, color: "var(--wf-text)", outline: "none", boxSizing: "border-box" };
const primaryBtn = { width: "100%", background: "var(--wf-brand-accent)", border: "none", borderRadius: 8, padding: "11px", fontSize: 14, fontWeight: 700, color: "var(--wf-brand-primary)", cursor: "pointer" };

// Pantalla que ve quien acaba de aceptar una invitación (o, más adelante, un enlace de "olvidé mi
// contraseña"): ya tiene sesión válida gracias al enlace, solo le falta elegir su propia contraseña.
function SetPassword({ onDone, recuperar = false }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    { const err = validarPassword(password); if (err) { setError(err); return; } }
    if (password !== confirm) { setError("Las contraseñas no coinciden."); return; }
    setLoading(true); setError("");
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) { setError(error.message); return; }
    onDone();
  };

  // Ya tiene sesión válida (gracias al enlace de invitación) — vincular Google acá es más seguro que un
  // inicio de sesión "en frío" con signInWithOAuth: queda pegado a ESTA cuenta ya invitada, nunca crea
  // una cuenta nueva ni distinta. Google redirige fuera de la app y welcome vuelve con la sesión ya
  // vinculada — AuthGate detecta perfil_completo:false y muestra CompleteProfile con el nombre/foto de
  // Google ya sugeridos, sin que la persona tenga que inventar ni escribir una contraseña.
  const nuevo = useAspectoNuevo();
  const [googleLoading, setGoogleLoading] = useState(false);
  const continuarConGoogle = async () => {
    setGoogleLoading(true); setError("");
    const { error } = await supabase.auth.linkIdentity({ provider: "google", options: { redirectTo: window.location.origin } });
    if (error) { setError(error.message); setGoogleLoading(false); }
  };

  const cuerpo = (<>
        {!recuperar && <>
        <button
          type="button" onClick={continuarConGoogle} disabled={googleLoading || loading}
          style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 10, background: "var(--wf-card)", border: "1px solid var(--wf-border)", borderRadius: 8, padding: "10px", fontSize: 14, fontWeight: 600, color: "var(--wf-text)", cursor: "pointer", opacity: googleLoading ? 0.6 : 1, marginBottom: 14 }}
        >
          <GoogleIcon /> {googleLoading ? "Redirigiendo…" : "Continuar con Google"}
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <div style={{ flex: 1, height: 1, background: "var(--wf-divider)" }} />
          <span style={{ fontSize: 11, color: "var(--wf-faint)", fontWeight: 600 }}>{nuevo ? "o elige una contraseña" : "O ELIGE UNA CONTRASEÑA"}</span>
          <div style={{ flex: 1, height: 1, background: "var(--wf-divider)" }} />
        </div>
        </>}

        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input type="password" required placeholder="Nueva contraseña" value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} autoComplete="new-password" />
          <MedidorPassword password={password} />
          <input type="password" required placeholder="Confirmar contraseña" value={confirm} onChange={(e) => setConfirm(e.target.value)} style={inputStyle} />
          {error && <div style={{ fontSize: 12, color: "#C23B32" }}>{error}</div>}
          <button type="submit" disabled={loading || googleLoading} style={{ ...primaryBtn, opacity: loading ? 0.6 : 1, marginTop: 4 }}>{loading ? "Guardando…" : "Guardar y entrar"}</button>
        </form>
  </>);
  if (nuevo) return <PuertaNueva titulo={recuperar ? "Elige tu contraseña nueva" : "Te damos la bienvenida"} sub={recuperar ? "La usarás de ahora en adelante para entrar." : "Elige cómo quieres entrar de ahora en adelante."}>{cuerpo}</PuertaNueva>;
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--wf-bg)", fontFamily: "'Poppins', sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Fraunces:wght@600&family=Poppins:wght@400;500;600;700&display=swap');`}</style>
      <div className="screen-enter" style={{ width: 360, maxWidth: "92vw", background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 8px 32px rgba(22,50,79,0.15)", padding: 28 }}>
        <div style={{ marginBottom: 16 }}>
          <GenericMark size={58} />
        </div>
        <div style={{ fontSize: 14, fontWeight: 700, color: "var(--wf-text)", marginBottom: 4 }}>{recuperar ? "Elige tu contraseña nueva" : "¡Bienvenido/a!"}</div>
        <div style={{ fontSize: 12, color: "var(--wf-muted)", marginBottom: 16 }}>{recuperar ? "La usarás de ahora en adelante para entrar." : "Elige cómo quieres entrar de ahora en adelante."}</div>

        {cuerpo}
      </div>
    </div>
  );
}


// Cuando un admin invita solo con correo+rol (sin nombre), esto es lo primero que ve la persona al
// entrar (después de elegir contraseña, si vino por invitación por correo). Si la sesión trae datos de
// Google (entró con "Continuar con Google" o los vinculó), se le sugiere su nombre y foto de ahí de
// una — nada más tiene que confirmar. Si no, escribe su nombre a mano y se queda sin foto.
function CompleteProfile({ session, onDone }) {
  const nuevo = useAspectoNuevo();
  const meta = session.user.user_metadata || {};
  const fotoGoogle = meta.avatar_url || meta.picture || "";
  const [nombre, setNombre] = useState(meta.full_name || meta.name || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (!nombre.trim()) { setError("Escribe tu nombre."); return; }
    setLoading(true); setError("");
    try {
      const { usuario } = await callUsersFunction("completar-perfil", { nombre: nombre.trim(), foto_url: fotoGoogle || null });
      onDone(usuario);
    } catch (e) {
      setError(e.message);
      setLoading(false);
    }
  };

  const cuerpo = (
        <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <input required autoFocus placeholder="Tu nombre completo" value={nombre} onChange={(e) => setNombre(e.target.value)} style={inputStyle} />
          {error && <div style={{ fontSize: 12, color: "#C23B32" }}>{error}</div>}
          <button type="submit" disabled={loading} style={{ ...primaryBtn, opacity: loading ? 0.6 : 1, marginTop: 4 }}>{loading ? "Guardando…" : "Continuar"}</button>
        </form>
  );
  if (nuevo) return <PuertaNueva titulo="¿Cómo te llamas?" sub={fotoGoogle ? "Tomamos tu nombre y tu foto de Google. Puedes ajustar el nombre si hace falta." : "Este es el nombre que verá el resto del equipo."}>{cuerpo}</PuertaNueva>;
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--wf-bg)", fontFamily: "'Poppins', sans-serif" }}>
      <div className="screen-enter" style={{ width: 360, maxWidth: "92vw", background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 8px 32px rgba(22,50,79,0.15)", padding: 28 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, marginBottom: 16 }}>
          {fotoGoogle ? (
            <img src={fotoGoogle} alt="" style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover" }} />
          ) : (
            <MarkCircle size={72} />
          )}
        </div>
        <div style={{ fontSize: 14, fontWeight: 700, color: "var(--wf-text)", marginBottom: 4 }}>Ya casi — ¿cómo te llamas?</div>
        <div style={{ fontSize: 12, color: "var(--wf-muted)", marginBottom: 16 }}>
          {fotoGoogle ? "Tomamos tu foto de Google — puedes ajustar tu nombre si hace falta." : "Este va a ser el nombre que vea el resto del equipo."}
        </div>
        {cuerpo}
      </div>
    </div>
  );
}

// Justo después de elegir contraseña por primera vez — antes de dejar entrar a la app — se le pide
// de una vez activar el push, con un botón bien visible (para que sea casi automático con un solo
// toque) y un "Ahora no" chico y discreto para quien de verdad no lo quiera en ese momento.
function PushPrompt({ userId, onDone }) {
  const nuevo = useAspectoNuevo();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const activar = async () => {
    setLoading(true); setError("");
    try {
      await suscribirPush(userId);
      onDone();
    } catch (e) {
      setError(e.message || "No se pudo activar. Puedes intentarlo después desde Ajustes.");
      setLoading(false);
    }
  };

  if (nuevo) return (
    <PuertaNueva titulo="Entérate a tiempo" sub="Te avisamos cuando te asignen un encargo y antes de cada culto donde participas.">
      {error && <div style={{ fontSize: 12, color: "#C23B32", marginBottom: 10 }}>{error}</div>}
      <button type="submit" onClick={activar} disabled={loading} style={{ ...primaryBtn, opacity: loading ? 0.6 : 1 }}>{loading ? "Activando…" : "Activar notificaciones"}</button>
      <button type="button" onClick={onDone} disabled={loading} style={{ display: "block", margin: "8px auto 0", background: "none", border: "none", color: "var(--wf-muted)", fontSize: 13, cursor: "pointer" }}>Ahora no</button>
    </PuertaNueva>
  );
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--wf-bg)", fontFamily: "'Poppins', sans-serif" }}>
      <div className="screen-enter" style={{ width: 360, maxWidth: "92vw", background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 8px 32px rgba(22,50,79,0.15)", padding: 28, textAlign: "center" }}>
        <div style={{ width: 56, height: 56, borderRadius: "50%", background: "#FFF6EC", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
          <span style={{ fontSize: 26 }}>🔔</span>
        </div>
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--wf-text)", marginBottom: 6 }}>Activa tus notificaciones</div>
        <div style={{ fontSize: 12, color: "var(--wf-muted)", marginBottom: 18, lineHeight: 1.5 }}>Te avisamos cuando te asignen un encargo y antes de cada evento donde participes — así no se te pasa nada.</div>
        {error && <div style={{ fontSize: 12, color: "#C23B32", marginBottom: 10 }}>{error}</div>}
        <button onClick={activar} disabled={loading} style={{ ...primaryBtn, opacity: loading ? 0.6 : 1 }}>{loading ? "Activando…" : "Activar notificaciones"}</button>
        <button onClick={onDone} disabled={loading} style={{ background: "none", border: "none", color: "var(--wf-faint)", fontSize: 12, cursor: "pointer", marginTop: 12, padding: 4 }}>Ahora no</button>
      </div>
    </div>
  );
}
