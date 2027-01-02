// Página web pública de WorshipFlow (pedido de Eldin, 2026-11-10): inicio, precios, términos,
// privacidad y reembolsos. Vive en /web/... dentro de la misma app (main.jsx la muestra según la
// dirección), así que NO toca el inicio de sesión ni la app de las iglesias actuales. Paddle revisa
// estas páginas (precios + términos + privacidad + reembolsos) antes de aprobar la cuenta de cobro.
//
// Rediseño (2026-11-11): lienzo blanco, un solo acento naranja de marca, letra Inter con tracking
// cerrado, bandas grises para separar y pie oscuro. El logo es el ícono oficial (WorshipFlowIcon).
// Los planes, precios y la tabla salen de lib/planes.js: no se escriben a mano aquí.
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Check, MessageCircle, Menu, X, Minus, Plus, ShieldCheck, Play, Users, Globe, Tag, Volume2 } from "lucide-react";
import { Analytics } from "@vercel/analytics/react";
import WorshipFlowIcon from "./WorshipFlowIcon.jsx";
import CarruselPortada, { VentanaSuelta } from "./CarruselPortada.jsx";
import ComentariosUsuarios from "./components/ComentariosUsuarios.jsx";
import { PLANES, COMPARATIVO, planesDe, PLANES_LANZAMIENTO } from "./lib/planesDatos.js";
import { PREGUNTAS, REDES, CONFIANZA, PRUEBA_SOCIAL, VIDEO_PORTADA, PRECIO_DESDE, RESPALDO_PADDLE, DOMINIO, RUTAS_SITIO, TITULO_SITIO, DESCRIPCION_SITIO, DESCRIPCIONES_RUTA } from "./lib/sitioWebDatos.js";
import { CORREO_SOPORTE, WHATSAPP_SOPORTE } from "./lib/soporte.js";
import { direccionApp } from "./lib/portada.js";
import { PADDLE_TOKEN, pagosConfigurados, leerPedidoPago, cargarPaddle, consultarBeneficio, consultarSuscripcion, opcionesCheckout } from "./lib/paddle.js";
import { paisSinPaddle, consultarPais, enlaceOtroMetodoPago } from "./lib/paisesSinPaddle.js";
import { beneficioPorGrupo, enlaceProrroga, WHATSAPP_BENEFICIO_TEXTO } from "./lib/beneficios.js";
import { GRUPOS_TUTORIALES, TUTORIALES_INICIO, fotoTutorial, reproductorTutorial } from "./lib/videosTutoriales.js";
import { useLanzamiento, fechaLanzamientoTexto, fechaLanzamientoCorta } from "./lib/lanzamiento.js";
import { cargarAnuncios, registrarEvento, anunciosActivos, pixelesActivos } from "./lib/anuncios.js";
import { conOrigen } from "./lib/origenVisita.js";
import { videosDeLaPagina, PLAN_ANUNCIO } from "./lib/paginaAnuncios.js";

// "Abrir la app web" / "Entrar": en worshipflowapp.com lleva a app.worshipflowapp.com; en la dirección vieja, a "/".
const URL_APP = direccionApp(typeof window !== "undefined" ? window.location.hostname : "");

const AZUL = "#16324F";
const NARANJA = "#E8821E";
const SOBRE_NARANJA = "#16233A"; // texto encima del naranja (contraste AA)
const TINTA = "#0E1726";
const TEXTO = "#16233A";
const SUAVE = "#5A6678";
const NIEBLA = "#F3F5F9";
const LINEA = "#E3E7EE";
const OSCURO = "#0B1626";
const RESPONSABLE = "Eldin Mcfarlane";
const PAIS = "Guatemala";
const ACTUALIZADO = "30 de diciembre de 2026";

const PAGINAS = [
  { ruta: "/web", nombre: "Inicio" },
  { ruta: "/web/precios", nombre: "Precios" },
  { ruta: "/web/tutoriales", nombre: "Tutoriales" },
  { ruta: "/web/terminos", nombre: "Términos" },
  { ruta: "/web/privacidad", nombre: "Privacidad" },
  { ruta: "/web/reembolsos", nombre: "Reembolsos" },
  { ruta: "/web/pagar", nombre: "Pagar" },
  { ruta: "/web/empieza", nombre: "Empieza hoy" },
];

export const esRutaSitioWeb = (path) => /^\/web(\/(precios|tutoriales|terminos|privacidad|reembolsos|pagar|empieza))?\/?$/.test(path);

const whatsapp = (texto) => `https://wa.me/${WHATSAPP_SOPORTE}?text=${encodeURIComponent(texto)}`;
// Registro abierto (2026-11-18): "Crear mi iglesia" lleva directo al alta en la app, sin pedir código.
const CREAR_IGLESIA = `${URL_APP}${URL_APP.includes("?") ? "&" : "?"}crear-iglesia`;
const ESCRIBENOS = whatsapp("Hola, tengo una pregunta sobre WorshipFlow.");
// "Elegir plan" (2026-11-18): el pago necesita saber de qué iglesia es, así que lleva a la app, que abre "Tu plan"
// después de iniciar sesión (PlanesHost lee ?planes=1). Quien aún no tiene cuenta crea su iglesia primero.
const ELEGIR_PLAN = `${URL_APP}${URL_APP.includes("?") ? "&" : "?"}planes=1`;
// Cuenta regresiva (2026-11-19): hasta el lanzamiento oficial la página se ve completa (precios, información),
// pero los botones de crear iglesia y elegir plan se cambian por "Avísame del lanzamiento". La fecha se cambia
// en supabase/functions/_shared/lanzamiento.js.
// Lista de espera (2026-11-20): formulario de Google para quienes quieren los beneficios especiales de lanzamiento.
// Enlace, título y texto viven aquí, en un solo lugar. Se cierra sola en CIERRE_LISTA_ESPERA (lib/lanzamiento.js):
// desde ahí y hasta el lanzamiento ya no hay botones de lista de espera.
const LISTA_ESPERA = "https://docs.google.com/forms/d/e/1FAIpQLSe30hSHTDvqWe7h3o8bpvVEjD4B7c5wNNAfiFcgsJ_L9shurA/viewform";
const LISTA_ESPERA_TITULO = "Únete a la lista de espera";
const LISTA_ESPERA_TEXTO = "Sé de los primeros en entrar y recibe beneficios especiales de lanzamiento.";
const Lanzamiento = createContext({ lanzado: true, listaAbierta: false, dias: 0, horas: 0, minutos: 0, segundos: 0 });
const useEstadoLanzamiento = () => useContext(Lanzamiento);

// "Crear mi iglesia" antes y después del lanzamiento: mismo lugar, mismo estilo.
function BotonCrear({ children, ocultarAntes, ...props }) {
  const { lanzado, listaAbierta } = useEstadoLanzamiento();
  if (lanzado) return <Boton href={conOrigen(CREAR_IGLESIA)} mismaPestana {...props}>{children}</Boton>;
  if (ocultarAntes || !listaAbierta) return null;
  return <Boton href={LISTA_ESPERA} {...props}>{props.grande ? LISTA_ESPERA_TITULO : "Lista de espera"}</Boton>;
}

// Recuadro grande de la lista de espera: solo antes del lanzamiento.
function BannerListaEspera({ centrado }) {
  const { listaAbierta } = useEstadoLanzamiento();
  if (!listaAbierta) return null;
  return (
    <div style={{ background: "#FFF4E8", border: `1px solid ${NARANJA}`, borderRadius: 16, padding: "18px 20px", display: "flex", flexDirection: "column", gap: 12, alignItems: centrado ? "center" : "flex-start", textAlign: centrado ? "center" : "left", maxWidth: 520, width: "100%", boxSizing: "border-box" }}>
      <span style={{ fontSize: 15.5, lineHeight: 1.45, color: TINTA, fontWeight: 500 }}>🎁 {LISTA_ESPERA_TEXTO}</span>
      <Boton href={LISTA_ESPERA} grande style={{ width: "100%", minHeight: 58, fontSize: 18, whiteSpace: "normal" }}>{LISTA_ESPERA_TITULO} →</Boton>
    </div>
  );
}

const dos = (n) => String(n).padStart(2, "0");

// Reloj grande de la cuenta regresiva (días · horas · minutos · segundos).
function CuentaRegresiva({ centrada }) {
  const { lanzado, dias, horas, minutos, segundos } = useEstadoLanzamiento();
  if (lanzado) return null;
  const celdas = [[dias, dias === 1 ? "día" : "días"], [dos(horas), "horas"], [dos(minutos), "min"], [dos(segundos), "seg"]];
  return (
    <div role="timer" aria-label="Cuenta regresiva para el lanzamiento oficial" style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: centrada ? "center" : "flex-start", textAlign: centrada ? "center" : "left" }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: "#B4610F", textTransform: "uppercase", letterSpacing: "0.04em" }}>Lanzamiento oficial</span>
      <div style={{ display: "flex", gap: 8 }}>
        {celdas.map(([n, t]) => (
          <div key={t} style={{ background: OSCURO, color: "#fff", borderRadius: 12, minWidth: 66, padding: "10px 8px 8px", display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
            <span style={{ fontSize: "clamp(24px, 4vw, 32px)", fontWeight: 700, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }}>{n}</span>
            <span style={{ fontSize: 11.5, color: "#B9C2D0", fontWeight: 500 }}>{t}</span>
          </div>
        ))}
      </div>
      <span style={{ fontSize: 13.5, color: SUAVE }}>Abrimos el {fechaLanzamientoTexto()} (hora de Guatemala). Mientras tanto, conoce la app y sus precios.</span>
    </div>
  );
}

function irA(ruta, e) {
  if (e) e.preventDefault();
  window.history.pushState({}, "", ruta);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}

function Enlace({ ruta, children, style, className }) {
  return <a href={ruta} className={className} onClick={(e) => irA(ruta, e)} style={{ color: "inherit", textDecoration: "none", ...style }}>{children}</a>;
}

// Botón principal (naranja) o secundario (texto). Un enlace externo abre en otra pestaña.
function Boton({ href, ruta, children, tipo = "principal", grande, style, mismaPestana, onClick }) {
  const base = {
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: grande ? 50 : 44,
    padding: grande ? "13px 22px" : "10px 16px", borderRadius: 12, fontWeight: 600, fontSize: grande ? 16 : 14,
    textDecoration: "none", cursor: "pointer", whiteSpace: "nowrap", boxSizing: "border-box",
  };
  const estilos = {
    principal: { background: NARANJA, color: SOBRE_NARANJA },
    oscuro: { background: TINTA, color: "#fff" },
    suave: { background: NIEBLA, color: TINTA },
    texto: { background: "transparent", color: TINTA, padding: grande ? "13px 8px" : "10px 6px" },
  };
  const s = { ...base, ...estilos[tipo], ...style };
  if (ruta) return <Enlace ruta={ruta} style={s}>{children}</Enlace>;
  if (onClick) return <button type="button" onClick={onClick} style={{ ...s, border: "none", fontFamily: "inherit" }}>{children}</button>;
  return <a href={href} target={href?.startsWith("http") && !mismaPestana ? "_blank" : undefined} rel="noopener" style={s}>{children}</a>;
}

function Logo({ claro, tamano = 32 }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <WorshipFlowIcon size={tamano} style={{ borderRadius: tamano * 0.22 }} />
      <span style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.03em", color: claro ? "#fff" : TINTA }}>WorshipFlow</span>
    </span>
  );
}

function BarraAviso() {
  const { lanzado, dias, horas, minutos } = useEstadoLanzamiento();
  return (
    <div style={{ background: OSCURO, color: "#fff", padding: "10px 16px", textAlign: "center", fontSize: 12.5, fontWeight: 500, lineHeight: 1.5 }}>
      {!lanzado ? <>Lanzamiento oficial en {dias} {dias === 1 ? "día" : "días"}, {horas} h y {minutos} min.{" "}</> : <>Planes desde ${PRECIO_DESDE} al mes, con 14 días de garantía.{" "}</>}
      <Enlace ruta="/web/precios" style={{ color: NARANJA, fontWeight: 700 }}>Ver planes →</Enlace>
    </div>
  );
}

function Encabezado({ ruta }) {
  const [menu, setMenu] = useState(false);
  const enlace = (r, nombre) => (
    <Enlace ruta={r} style={{ color: ruta === r ? TINTA : SUAVE, fontWeight: ruta === r ? 600 : 500 }}>{nombre}</Enlace>
  );
  return (
    <>
      <BarraAviso />
      <header style={{ background: "#fff", borderBottom: `1px solid ${LINEA}`, position: "sticky", top: 0, zIndex: 20 }}>
        <nav style={{ maxWidth: 1200, margin: "0 auto", padding: "12px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
          <Enlace ruta="/web" style={{ display: "flex" }}><Logo /></Enlace>
          <div className="sw-escritorio" style={{ display: "flex", alignItems: "center", gap: 28, fontSize: 14 }}>
            {enlace("/web", "Inicio")}
            {enlace("/web/precios", "Precios")}
            {enlace("/web/tutoriales", "Tutoriales")}
          </div>
          <div className="sw-escritorio" style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 14 }}>
            <a href={URL_APP} style={{ color: TINTA, textDecoration: "none", fontWeight: 500 }}>Abrir la app web</a>
            <BotonCrear>Crear mi iglesia</BotonCrear>
          </div>
          <button className="sw-celular" onClick={() => setMenu((v) => !v)} aria-label={menu ? "Cerrar menú" : "Abrir menú"} aria-expanded={menu}
            style={{ background: NIEBLA, border: "none", color: TINTA, borderRadius: 12, width: 44, height: 44, display: "none", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
            {menu ? <X size={20} /> : <Menu size={20} />}
          </button>
        </nav>
        {menu && (
          <div className="sw-celular" style={{ display: "none", flexDirection: "column", gap: 4, padding: "0 20px 16px", fontSize: 16, fontWeight: 600 }}>
            <Enlace ruta="/web" style={{ padding: "12px 4px", color: TINTA }}>Inicio</Enlace>
            <Enlace ruta="/web/precios" style={{ padding: "12px 4px", color: TINTA }}>Precios</Enlace>
            <Enlace ruta="/web/tutoriales" style={{ padding: "12px 4px", color: TINTA }}>Tutoriales</Enlace>
            <a href={URL_APP} style={{ color: TINTA, textDecoration: "none", padding: "12px 4px" }}>Abrir la app web</a>
            <BotonCrear grande style={{ marginTop: 6 }}>Crear mi iglesia</BotonCrear>
          </div>
        )}
      </header>
    </>
  );
}

function Pie() {
  const col = (titulo, hijos) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 140 }}>
      <span style={{ fontSize: 14, fontWeight: 600, color: "#fff" }}>{titulo}</span>
      {hijos}
    </div>
  );
  const link = { fontSize: 14, color: "#B9C2D0", textDecoration: "none" };
  return (
    <footer style={{ background: OSCURO, color: "#fff", padding: "64px 20px 36px" }}>
      <div style={{ maxWidth: 1200, margin: "0 auto", display: "flex", flexDirection: "column", gap: 48 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 40, justifyContent: "space-between" }}>
          <div style={{ flex: "1 1 260px", maxWidth: 340, display: "flex", flexDirection: "column", gap: 14 }}>
            <Logo claro />
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: "#B9C2D0" }}>Todo el culto, en una sola app. Hecha para iglesias, en español.</p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 56 }}>
            {col("Producto", <>
              <Enlace ruta="/web" style={link}>Inicio</Enlace>
              <Enlace ruta="/web/precios" style={link}>Precios</Enlace>
              <Enlace ruta="/web/tutoriales" style={link}>Tutoriales</Enlace>
              <a href={URL_APP} style={link}>Abrir la app web</a>
            </>)}
            {col("Legal", <>
              <Enlace ruta="/web/terminos" style={link}>Términos</Enlace>
              <Enlace ruta="/web/privacidad" style={link}>Privacidad</Enlace>
              <Enlace ruta="/web/reembolsos" style={link}>Reembolsos</Enlace>
            </>)}
            {col("Contacto", <>
              <a href={`mailto:${CORREO_SOPORTE}`} style={link}>Correo</a>
              <a href={whatsapp("Hola, tengo una pregunta sobre WorshipFlow.")} target="_blank" rel="noopener" style={link}>WhatsApp</a>
            </>)}
            {col("Síguenos", <>
              {REDES.map((r) => <a key={r.nombre} href={r.url} target="_blank" rel="noopener me" style={link}>{r.nombre}</a>)}
            </>)}
          </div>
        </div>
        <div style={{ borderTop: "1px solid #1E2A3B", paddingTop: 22, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, fontSize: 12.5, color: "#8A96A8" }}>
          <span>© 2026 WorshipFlow · {RESPONSABLE}, {PAIS}</span>
          <span>Precios en dólares estadounidenses (USD)</span>
        </div>
      </div>
    </footer>
  );
}

const contenedor = { maxWidth: 1200, margin: "0 auto", padding: "0 20px" };
const eyebrow = { alignSelf: "flex-start", background: NIEBLA, color: SUAVE, fontSize: 12.5, fontWeight: 600, padding: "6px 10px", borderRadius: 6 };
const h2 = { margin: 0, fontSize: "clamp(30px, 4.6vw, 46px)", lineHeight: 1.1, fontWeight: 700, letterSpacing: "-0.035em", color: TINTA };

// Las preguntas frecuentes viven en lib/sitioWebDatos.js (también van a Google como datos FAQ).

// Portada como landing para la pauta de enero 2027 (Eldin, 2026-12-29: "un diseño más moderno que funcione como
// Landing Page"). Una idea por pantalla y un solo botón que se repite: el problema → cómo lo resuelve (3 beneficios)
// → prueba → precios → preguntas → último botón. En el celular, "Crear mi iglesia" queda fijo abajo.
// Las ventanas son ilustraciones de CarruselPortada.jsx (no capturas de la app real). Solo afirmaciones ciertas.
const PROBLEMAS = [
  "El líder cambió un canto y en la pantalla salió otro.",
  "La letra que se proyecta no es la versión que canta el grupo.",
  "Multimedia recibe el orden del culto cuando ya va a empezar.",
];

const BENEFICIOS = [
  {
    cual: "culto",
    etiqueta: "Un solo setlist",
    titulo: "Lo que el líder arma es lo que se proyecta.",
    texto: "Alabanza y multimedia trabajan con el mismo orden del culto: canciones, versículos, anuncios y bloques. Así todos trabajan con la misma versión.",
    puntos: ["¿Pidieron otro canto a última hora? Lo sacas de la biblioteca en pleno culto", "Biblia en 5 versiones, lista para proyectar", "Cultos desde plantillas, con diapositivas, imágenes y videos"],
  },
  {
    cual: "control",
    etiqueta: "Desde tu celular",
    titulo: "Proyecta el culto con el teléfono en la mano.",
    texto: "Abre la proyección en la computadora o en una Smart TV y pasa las diapositivas desde el celular. Sin instalar programas: funciona en el navegador.",
    puntos: ["Pantalla en negro, siguiente y anterior con un toque", "Pantalla de escenario para quien está en la plataforma", "Letras con fondo transparente para tu transmisión (OBS)"],
  },
  {
    cual: "musico",
    etiqueta: "Para los músicos",
    titulo: "Acordes arriba de la letra, en el tono de cada voz.",
    texto: "Los músicos ven los acordes, cambian el tono con un toque y la canción avanza sola al ritmo del tempo. Y cada quien sabe qué le toca y cuándo.",
    puntos: ["Transporte de tono y auto-avance", "Roles, confirmaciones y recordatorios", "Repertorios para ensayar en la semana"],
  },
];

const ANTES = [
  "El setlist llega por WhatsApp, y a veces cambia sin que multimedia se entere.",
  "Las letras se copian a mano en presentaciones, una por una.",
  "Los músicos buscan acordes en hojas o en otras apps.",
  "Nadie está seguro de quién sirve el domingo.",
];
const DESPUES = [
  "Un solo setlist que ven alabanza y multimedia.",
  "La letra correcta sale en pantalla, lista desde la biblioteca.",
  "Acordes arriba de la letra, en el tono de cada voz.",
  "Cada quien ve qué le toca, confirma y recibe recordatorio.",
];
const PASOS_CORTOS = [
  { titulo: "Crea tu iglesia", texto: "En minutos, desde el celular o la computadora. No hay nada que instalar." },
  { titulo: "Carga tus canciones", texto: "Búscalas con letra y acordes, impórtalas de tu programa de siempre o mándanos tu lista y te ayudamos." },
  { titulo: "Proyecta el domingo", texto: "Abre la proyección en la computadora o en una Smart TV y pasa las diapositivas desde tu mano." },
];

const MAS_FUNCIONES = ["Biblia en 5 versiones", "Pantalla de escenario", "Letras para OBS", "Grupos y roles", "Recordatorios", "Modo Músico", "Funciona en celular, tablet y TV", "Asistente con IA", "Importar canciones", "Sin instalar programas"];

// Países con iglesias que ya crearon su cuenta (zonas horarias en la base, 2026-12-29).
const PAISES = ["Honduras", "México", "El Salvador", "Venezuela", "Guatemala", "Nicaragua", "Colombia", "Perú", "Chile", "Ecuador", "República Dominicana", "Costa Rica", "Bolivia", "España"];

const cssLanding = `
.lp-hero{position:relative;overflow:hidden;background:radial-gradient(1200px 520px at 85% -10%,rgba(232,130,30,.16),transparent 60%),radial-gradient(900px 520px at -10% 20%,rgba(22,50,79,.12),transparent 60%),#fff}
.lp-sube{animation:lpSube .7s cubic-bezier(.2,.7,.2,1) both}
.lp-sube-2{animation-delay:.08s}.lp-sube-3{animation-delay:.16s}.lp-sube-4{animation-delay:.24s}
@keyframes lpSube{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.lp-marco{position:relative;border-radius:22px;padding:clamp(10px,2vw,16px);background:linear-gradient(160deg,rgba(255,255,255,.9),rgba(243,245,249,.9));box-shadow:0 30px 80px -30px rgba(22,50,79,.45),0 0 0 1px rgba(22,50,79,.06)}
.lp-marco::before{content:"";position:absolute;inset:-40px -30px auto auto;width:220px;height:220px;border-radius:50%;background:radial-gradient(circle,rgba(232,130,30,.35),transparent 70%);filter:blur(10px);z-index:-1}
.lp-tarjeta{transition:transform .25s ease,box-shadow .25s ease}
.lp-tarjeta:hover{transform:translateY(-3px);box-shadow:0 18px 40px -24px rgba(22,50,79,.35)}
.lp-fijo{display:none}
@media (max-width:760px){
  .lp-fijo{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:50;padding:10px 14px calc(10px + env(safe-area-inset-bottom));background:rgba(255,255,255,.94);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-top:1px solid #E3E7EE;gap:10px;align-items:center}
  .lp-con-fijo{padding-bottom:84px}
  .lp-beneficio{flex-direction:column!important}
}
@media (prefers-reduced-motion:reduce){.lp-sube{animation:none}.lp-tarjeta,.lp-tarjeta:hover{transition:none;transform:none}}
`;

function Inicio() {
  const masPopular = PLANES.find((p) => p.destacado);
  return (
    <div className="lp-con-fijo">
      <style>{cssLanding}</style>
      <Encabezado ruta="/web" />
      <main>
        {/* 1. Portada: el problema que resuelve, en una frase, y un solo botón */}
        <section className="lp-hero">
          <div style={{ ...contenedor, paddingTop: "clamp(44px, 7vw, 84px)", paddingBottom: "clamp(52px, 7vw, 92px)", display: "flex", flexWrap: "wrap", gap: 48, alignItems: "center" }}>
            <div style={{ flex: "1 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: 22 }}>
              <span className="lp-sube" style={{ ...eyebrow, background: "rgba(22,50,79,.07)" }}>Para los equipos de alabanza y multimedia</span>
              <h1 className="lp-sube lp-sube-2" style={{ margin: 0, fontSize: "clamp(40px, 6.6vw, 66px)", lineHeight: 1.02, fontWeight: 700, letterSpacing: "-0.045em", color: TINTA }}>
                Que la letra correcta salga en pantalla, <span style={{ color: "#B4610F" }}>cada domingo.</span>
              </h1>
              <p className="lp-sube lp-sube-3" style={{ margin: 0, fontSize: "clamp(17px, 2.2vw, 20px)", lineHeight: 1.5, color: SUAVE, maxWidth: 540 }}>
                Alabanza y multimedia trabajan con el mismo setlist: lo que el líder arma es lo que se proyecta. Letras, Biblia, acordes y tu equipo en un solo lugar, en español y sin instalar programas.
              </p>
              <CuentaRegresiva />
              <BannerListaEspera />
              <div className="lp-sube lp-sube-4" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <BotonCrear grande ocultarAntes>Crear mi iglesia</BotonCrear>
                <Boton ruta="/web/precios" tipo="texto" grande>Ver planes desde ${PRECIO_DESDE} →</Boton>
              </div>
              <p className="lp-sube lp-sube-4" style={{ margin: 0, display: "flex", alignItems: "center", gap: 10, fontSize: 15, fontWeight: 600, color: TINTA }}>
                <span aria-hidden="true" style={{ display: "inline-flex" }}>{["#16324F", "#E8821E", "#1F8A73"].map((c, i) => <span key={c} style={{ width: 26, height: 26, borderRadius: "50%", background: c, border: "2px solid #fff", marginLeft: i ? -8 : 0 }} />)}</span>
                {PRUEBA_SOCIAL}
              </p>
              <FraseConfianza />
            </div>
            <div className="lp-sube lp-sube-3" style={{ flex: "1 1 480px", minWidth: 0 }}>
              {/* Con VIDEO_PORTADA (sitioWebDatos.js) sale el video corto de la app en vivo; sin él, el carrusel. */}
              <div className="lp-marco">{VIDEO_PORTADA ? <div style={{ maxWidth: 340, margin: "0 auto" }}><VideoTutorial video={VIDEO_PORTADA} /></div> : <CarruselPortada />}</div>
            </div>
          </div>
        </section>

        {/* 2. Prueba rápida: cuántas iglesias y de dónde */}
        <section style={{ borderTop: `1px solid ${NIEBLA}`, borderBottom: `1px solid ${NIEBLA}`, background: "#fff" }}>
          <div style={{ ...contenedor, padding: "22px 20px", display: "flex", flexWrap: "wrap", gap: "10px 24px", alignItems: "center", justifyContent: "space-between" }}>
            <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: SUAVE, letterSpacing: ".02em" }}>IGLESIAS EN</p>
            <p style={{ margin: 0, flex: "1 1 520px", fontSize: 14, color: TINTA, lineHeight: 1.6 }}>{PAISES.join(" · ")}</p>
          </div>
        </section>

        {/* 3. El problema, como en los videos */}
        <section style={{ background: OSCURO, color: "#fff" }}>
          <div style={{ ...contenedor, padding: "clamp(64px, 9vw, 104px) 20px", display: "flex", flexWrap: "wrap", gap: 40, alignItems: "center" }}>
            <div style={{ flex: "1 1 340px", display: "flex", flexDirection: "column", gap: 16 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: NARANJA, letterSpacing: ".02em" }}>¿TE HA PASADO?</span>
              <h2 style={{ ...h2, color: "#fff" }}>El domingo no debería depender de mensajes de último minuto.</h2>
              <p style={{ margin: 0, fontSize: 17, lineHeight: 1.55, color: "#B9C2D0", maxWidth: 460 }}>WorshipFlow nació en una iglesia pequeña para resolver justo esto: que alabanza y multimedia por fin trabajen con la misma información.</p>
            </div>
            <div style={{ flex: "1 1 420px", display: "flex", flexDirection: "column", gap: 12 }}>
              {PROBLEMAS.map((t, i) => (
                <div key={t} style={{ display: "flex", gap: 14, alignItems: "flex-start", background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.08)", borderRadius: 14, padding: "18px 20px" }}>
                  <span style={{ flex: "none", width: 28, height: 28, borderRadius: 8, background: "rgba(194,59,50,.18)", color: "#FF8A80", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 700 }}>{i + 1}</span>
                  <span style={{ fontSize: 17, lineHeight: 1.45, color: "#fff" }}>{t}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3b. Antes y con WorshipFlow: lo que cambia el domingo */}
        <section style={{ ...contenedor, paddingTop: "clamp(64px, 9vw, 96px)", display: "flex", flexDirection: "column", gap: 28 }}>
          <h2 style={{ ...h2, textAlign: "center" }}>Lo que cambia el domingo.</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
            <div style={{ border: `1px solid ${LINEA}`, borderRadius: 16, padding: 26, display: "flex", flexDirection: "column", gap: 12 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: SUAVE }}>Sin WorshipFlow</span>
              {ANTES.map((x) => <span key={x} style={{ display: "flex", gap: 10, fontSize: 15.5, color: TEXTO, lineHeight: 1.45 }}><X size={18} color="#C23B32" strokeWidth={2.4} style={{ flexShrink: 0, marginTop: 2 }} />{x}</span>)}
            </div>
            <div style={{ border: `2px solid ${NARANJA}`, borderRadius: 16, padding: 25, display: "flex", flexDirection: "column", gap: 12, background: "#FFF9F2" }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: "#B4610F" }}>Con WorshipFlow</span>
              {DESPUES.map((x) => <span key={x} style={{ display: "flex", gap: 10, fontSize: 15.5, color: TINTA, lineHeight: 1.45 }}><Check size={18} color="#1F8A73" strokeWidth={2.6} style={{ flexShrink: 0, marginTop: 2 }} />{x}</span>)}
            </div>
          </div>
        </section>

        {/* 4. Cómo lo resuelve: tres beneficios grandes */}
        <section style={{ ...contenedor, padding: "clamp(64px, 9vw, 104px) 20px", display: "flex", flexDirection: "column", gap: "clamp(56px, 8vw, 96px)" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "center", textAlign: "center" }}>
            <h2 style={{ ...h2, maxWidth: 720 }}>Todo el culto en un solo lugar.</h2>
            <p style={{ margin: 0, fontSize: 17, lineHeight: 1.55, color: SUAVE, maxWidth: 560 }}>Desde el ensayo del jueves hasta el último coro del domingo.</p>
          </div>
          {BENEFICIOS.map((b, i) => (
            <div key={b.cual} className="lp-beneficio" style={{ display: "flex", flexDirection: i % 2 ? "row-reverse" : "row", flexWrap: "wrap", gap: "clamp(32px, 5vw, 64px)", alignItems: "center" }}>
              <div style={{ flex: "1 1 380px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: "#B4610F" }}>{b.etiqueta}</span>
                <h3 style={{ margin: 0, fontSize: "clamp(28px, 3.8vw, 38px)", lineHeight: 1.1, fontWeight: 700, letterSpacing: "-0.035em", color: TINTA }}>{b.titulo}</h3>
                <p style={{ margin: 0, fontSize: 17, lineHeight: 1.55, color: SUAVE, maxWidth: 500 }}>{b.texto}</p>
                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 10 }}>
                  {b.puntos.map((t) => (
                    <li key={t} style={{ display: "flex", gap: 10, fontSize: 15.5, color: TINTA }}><Check size={18} color={NARANJA} strokeWidth={2.6} style={{ flexShrink: 0, marginTop: 2 }} />{t}</li>
                  ))}
                </ul>
              </div>
              <div style={{ flex: "1 1 460px", minWidth: 0 }}>
                <div className="lp-marco"><VentanaSuelta cual={b.cual} /></div>
              </div>
            </div>
          ))}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
            {MAS_FUNCIONES.map((f) => <span key={f} style={{ fontSize: 13.5, fontWeight: 600, color: TINTA, background: NIEBLA, borderRadius: 999, padding: "8px 14px" }}>{f}</span>)}
          </div>
        </section>

        {/* 5. Lo que dicen las iglesias */}
        <section style={{ background: NIEBLA, padding: "clamp(64px, 9vw, 96px) 0" }}>
          <div style={contenedor}><ComentariosUsuarios /></div>
        </section>

        {/* 5b. Empezar es fácil */}
        <section style={{ ...contenedor, padding: "clamp(64px, 9vw, 96px) 20px 0", display: "flex", flexDirection: "column", gap: 28 }}>
          <h2 style={{ ...h2, textAlign: "center" }}>Tu primer culto, listo esta semana.</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
            {PASOS_CORTOS.map((p, i) => (
              <div key={p.titulo} style={{ background: NIEBLA, borderRadius: 16, padding: 26, display: "flex", flexDirection: "column", gap: 10 }}>
                <span style={{ width: 34, height: 34, borderRadius: 10, background: NARANJA, color: SOBRE_NARANJA, display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>{i + 1}</span>
                <span style={{ fontSize: 19, fontWeight: 700, color: TINTA, letterSpacing: "-0.02em" }}>{p.titulo}</span>
                <span style={{ fontSize: 15, color: SUAVE, lineHeight: 1.5 }}>{p.texto}</span>
              </div>
            ))}
          </div>
        </section>

        <FranjaTutoriales />

        {/* 6. Precios resumidos */}
        <section style={{ ...contenedor, padding: "clamp(64px, 9vw, 96px) 20px", display: "flex", flexDirection: "column", gap: 32 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "center", textAlign: "center" }}>
            <h2 style={{ ...h2 }}>Un plan para cada iglesia.</h2>
            <p style={{ margin: 0, fontSize: 17, color: SUAVE }}>Desde ${PRECIO_DESDE} al mes: menos de {Math.ceil((PRECIO_DESDE / 30) * 100)} centavos de dólar al día.</p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
            {PLANES.map((p) => {
              const destacado = p === masPopular;
              return (
                <Enlace key={p.id} ruta="/web/precios" className="lp-tarjeta" style={{ border: destacado ? `2px solid ${NARANJA}` : `1px solid ${LINEA}`, borderRadius: 16, padding: destacado ? 21 : 22, display: "flex", flexDirection: "column", gap: 8, background: "#fff" }}>
                  <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 24 }}>
                    <span style={{ fontSize: 17, fontWeight: 700, color: TINTA }}>{p.nombre}</span>
                    {destacado && <span style={{ fontSize: 11, fontWeight: 700, color: SOBRE_NARANJA, background: NARANJA, borderRadius: 6, padding: "3px 8px" }}>{p.destacado}</span>}
                  </span>
                  <span style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                    <span style={{ fontSize: 36, fontWeight: 700, letterSpacing: "-0.04em", color: TINTA }}>{p.precio === 0 ? "$0" : precioTexto(p.precio)}</span>
                    <span style={{ fontSize: 14, color: SUAVE }}>{p.precio === 0 ? "para conocerla" : "/mes"}</span>
                  </span>
                  <span style={{ fontSize: 14, color: SUAVE, lineHeight: 1.45 }}>{p.resumen}</span>
                </Enlace>
              );
            })}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", justifyContent: "center", background: "#F1FAF7", border: "1px solid #CDEBE2", borderRadius: 16, padding: "18px 22px" }}>
            <ShieldCheck size={30} color="#1F8A73" strokeWidth={1.9} style={{ flexShrink: 0 }} />
            <span style={{ fontSize: 15.5, color: TINTA, lineHeight: 1.5, maxWidth: 640 }}><strong>Garantía de 14 días.</strong> Si WorshipFlow no le sirve a tu iglesia, pides el reembolso completo de cualquier pago en los 14 días siguientes, sin condiciones. Y cancelas cuando quieras.</span>
          </div>
          <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
            <BotonCrear grande>Crear mi iglesia</BotonCrear>
            <Boton ruta="/web/precios" tipo="texto" grande>Comparar los planes →</Boton>
          </div>
        </section>

        <section style={{ ...contenedor }}>
          <RespaldoPaddle />
        </section>

        <section style={{ ...contenedor, paddingTop: "clamp(64px, 9vw, 96px)" }}>
          <PreguntasFrecuentes />
        </section>

        <LlamadoFinal titulo="¿Listo para este domingo?" texto={`Crea tu iglesia en minutos y prepara tu próximo culto. Planes desde $${PRECIO_DESDE} al mes, con 14 días de garantía.`} />
      </main>
      <Pie />
      {/* Botón fijo abajo en el celular: siempre a un toque de crear la iglesia */}
      <div className="lp-fijo" role="region" aria-label="Crear mi iglesia">
        <span style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: 1.3, color: SUAVE }}>Desde <strong style={{ color: TINTA }}>${PRECIO_DESDE}</strong> al mes</span>
        <BotonCrear ocultarAntes>Crear mi iglesia</BotonCrear>
      </div>
    </div>
  );
}

// Debajo de los botones de la portada: lo que da confianza, en una línea.
// Tutoriales en video (Eldin, 2026-11-28): YouTube Shorts verticales. Solo se ve la foto; el video de YouTube
// se carga cuando la persona lo toca, así la página no se hace lenta aunque haya muchos.
function VideoTutorial({ video }) {
  const [activo, setActivo] = useState(false);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
      <div style={{ position: "relative", aspectRatio: "9 / 16", borderRadius: 14, overflow: "hidden", background: OSCURO }}>
        {activo ? (
          <iframe src={reproductorTutorial(video.id)} title={video.titulo} loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }} />
        ) : (
          <button onClick={() => setActivo(true)} aria-label={`Ver el video: ${video.titulo}`}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0, padding: 0, cursor: "pointer", background: OSCURO }}>
            <img src={fotoTutorial(video.id)} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            <span style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: 56, height: 56, borderRadius: 28, background: NARANJA, color: SOBRE_NARANJA, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 14px rgba(0,0,0,0.35)" }}>
              <Play size={24} fill="currentColor" />
            </span>
          </button>
        )}
      </div>
      <span style={{ fontSize: 14.5, fontWeight: 600, lineHeight: 1.35, color: TINTA }}>{video.titulo}</span>
    </div>
  );
}

const rejillaVideos = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 16 };

function FranjaTutoriales() {
  return (
    <section style={{ ...contenedor, padding: "clamp(56px, 8vw, 88px) 20px", display: "flex", flexDirection: "column", gap: 32 }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
        <h2 style={{ ...h2, maxWidth: 620 }}>Aprende en 1 minuto</h2>
        <Enlace ruta="/web/tutoriales" style={{ fontSize: 15, fontWeight: 700, color: "#B4610F", minHeight: 44, display: "inline-flex", alignItems: "center" }}>Ver todos los tutoriales →</Enlace>
      </div>
      <div style={{ ...rejillaVideos, gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", maxWidth: 760 }}>
        {TUTORIALES_INICIO.map((v) => <VideoTutorial key={v.id} video={v} />)}
      </div>
    </section>
  );
}

function Tutoriales() {
  return (
    <>
      <Encabezado ruta="/web/tutoriales" />
      <main style={{ ...contenedor, padding: "clamp(40px, 7vw, 72px) 20px clamp(56px, 8vw, 96px)", display: "flex", flexDirection: "column", gap: 48 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 640 }}>
          <span style={eyebrow}>Videos de 1 minuto</span>
          <h1 style={{ margin: 0, fontSize: "clamp(34px, 5.4vw, 52px)", lineHeight: 1.06, fontWeight: 700, letterSpacing: "-0.04em", color: TINTA }}>Tutoriales de WorshipFlow</h1>
          <p style={{ margin: 0, fontSize: 18, lineHeight: 1.5, color: SUAVE }}>Elige tu servicio en la iglesia y mira cómo se usa WorshipFlow, paso a paso. Toca un video para verlo aquí mismo.</p>
        </div>
        {GRUPOS_TUTORIALES.map((g) => (
          <section key={g.nombre} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700, letterSpacing: "-0.03em", color: TINTA }}>{g.nombre}</h2>
              <span style={{ fontSize: 14.5, color: SUAVE }}>{g.para}</span>
            </div>
            <div style={rejillaVideos}>{g.videos.map((v) => <VideoTutorial key={v.id} video={v} />)}</div>
          </section>
        ))}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <BotonCrear grande ocultarAntes>Crear mi iglesia</BotonCrear>
          <Boton href={ESCRIBENOS} tipo="texto" grande>¿Dudas? Escríbenos →</Boton>
        </div>
      </main>
      <Pie />
    </>
  );
}

function FraseConfianza() {
  return (
    <span style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", fontSize: 13.5, color: SUAVE }}>
      {CONFIANZA.map((t) => <span key={t} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Check size={15} color={TINTA} strokeWidth={2.4} />{t}</span>)}
    </span>
  );
}

// Respaldo de los pagos (pedido de Eldin, 2026-11-25): que se vea que cobra Paddle.com, no nosotros.
function RespaldoPaddle() {
  return (
    <div style={{ background: NIEBLA, borderRadius: 16, padding: "clamp(22px, 4vw, 32px)", display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center" }}>
      <ShieldCheck size={34} color={AZUL} strokeWidth={1.8} style={{ flexShrink: 0 }} />
      <div style={{ flex: "1 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em", color: TINTA }}>Pagos seguros con Paddle.com</h2>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: SUAVE }}>{RESPALDO_PADDLE}</p>
      </div>
      <Enlace ruta="/web/reembolsos" style={{ fontSize: 14.5, fontWeight: 700, color: "#B4610F", minHeight: 44, display: "inline-flex", alignItems: "center" }}>Política de reembolsos →</Enlace>
    </div>
  );
}

// Preguntas frecuentes (Inicio y Precios). Las respuestas están en el HTML aunque estén cerradas, para que
// Google y las IAs las lean.
function PreguntasFrecuentes() {
  const [abierta, setAbierta] = useState(0);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 40 }}>
      <div style={{ flex: "1 1 280px", maxWidth: 380, display: "flex", flexDirection: "column", gap: 10 }}>
        <h2 style={{ ...h2, fontSize: "clamp(28px, 4vw, 40px)" }}>Preguntas frecuentes</h2>
        <p style={{ margin: 0, fontSize: 16, lineHeight: 1.55, color: SUAVE }}>
          ¿Otra duda? <a href={whatsapp("Hola, tengo una pregunta sobre WorshipFlow.")} target="_blank" rel="noopener" style={{ color: TINTA, textDecoration: "underline" }}>Escríbenos por WhatsApp</a>.
        </p>
      </div>
      <div style={{ flex: "2 1 520px", minWidth: 0 }}>
        {PREGUNTAS.map(([p, r], i) => (
          <div key={p} style={{ borderBottom: `1px solid ${LINEA}` }}>
            <h3 style={{ margin: 0 }}>
              <button onClick={() => setAbierta(abierta === i ? null : i)} aria-expanded={abierta === i}
                style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 14, background: "none", border: "none", padding: "20px 0", minHeight: 44, fontSize: 17, fontWeight: 600, letterSpacing: "-0.015em", color: TINTA, cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
                {p}
                <Plus size={20} color={SUAVE} style={{ flexShrink: 0, transform: abierta === i ? "rotate(45deg)" : "none", transition: "transform .2s" }} />
              </button>
            </h3>
            <p hidden={abierta !== i} style={{ margin: 0, padding: "0 0 20px", fontSize: 15, lineHeight: 1.6, color: SUAVE, maxWidth: 640 }}>{r}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function LlamadoFinal({ titulo, texto, gris }) {
  return (
    <section style={{ ...contenedor, padding: "clamp(64px, 9vw, 96px) 20px" }}>
      <div style={{ border: gris ? "none" : `1px solid ${LINEA}`, background: gris ? NIEBLA : "#fff", borderRadius: 16, padding: "clamp(32px, 5vw, 56px) clamp(24px, 4vw, 48px)", display: "flex", flexWrap: "wrap", gap: 28, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ flex: "1 1 360px", minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          <h2 style={{ ...h2, fontSize: "clamp(30px, 4.4vw, 44px)" }}>{titulo}</h2>
          <p style={{ margin: 0, fontSize: 18, color: SUAVE, lineHeight: 1.5 }}>{texto}</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <BotonCrear grande>Crear mi iglesia</BotonCrear>
          <Boton href={ESCRIBENOS} tipo="texto" grande><MessageCircle size={18} /> ¿Dudas? Escríbenos</Boton>
          {!gris && <Boton ruta="/web/precios" tipo="texto" grande>Ver planes →</Boton>}
        </div>
      </div>
    </section>
  );
}

const precioTexto = (n) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

function Precios() {
  const [anual, setAnual] = useState(false);
  const { lanzado, listaAbierta } = useEstadoLanzamiento();
  return (
    <>
      <Encabezado ruta="/web/precios" />
      <main>
        <section style={{ ...contenedor, paddingTop: "clamp(48px, 7vw, 72px)", paddingBottom: 28, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, textAlign: "center" }}>
          <h1 style={{ margin: 0, fontSize: "clamp(38px, 6vw, 60px)", lineHeight: 1.05, fontWeight: 700, letterSpacing: "-0.04em", color: TINTA }}>Planes para cada iglesia</h1>
          <p style={{ margin: 0, fontSize: "clamp(16px, 2vw, 19px)", color: SUAVE }}>Cultos en vivo sin límite en todos los planes. 14 días de garantía y cambias de plan cuando quieras.</p>
          <div style={{ marginTop: 8 }}><CuentaRegresiva centrada /></div>
          <BannerListaEspera centrado />
          <div role="group" aria-label="Periodo de pago" style={{ display: "inline-flex", background: NIEBLA, borderRadius: 12, padding: 4, marginTop: 6 }}>
            {[false, true].map((a) => (
              <button key={String(a)} onClick={() => setAnual(a)} aria-pressed={anual === a}
                style={{ border: "none", borderRadius: 10, padding: "10px 18px", minHeight: 44, fontSize: 14, fontWeight: anual === a ? 700 : 500, cursor: "pointer", fontFamily: "inherit", background: anual === a ? "#fff" : "transparent", color: anual === a ? TINTA : SUAVE, boxShadow: anual === a ? "0 1px 3px rgba(14,23,38,0.12)" : "none" }}>
                {a ? "Anual · 2 meses gratis" : "Mensual"}
              </button>
            ))}
          </div>
        </section>

        <section style={{ ...contenedor, paddingBottom: 16 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: 16, alignItems: "stretch" }}>
            {PLANES.map((p) => {
              const destacado = !!p.destacado; // Crecimiento, "Más popular" (Eldin, 2026-12-28)
              const gratis = p.precio === 0;
              return (
                <div key={p.id} style={{ border: destacado ? `2px solid ${NARANJA}` : `1px solid ${LINEA}`, borderRadius: 16, padding: destacado ? 25 : 26, display: "flex", flexDirection: "column", gap: 10, background: "#fff" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 24 }}>
                    <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.02em", color: TINTA }}>{p.nombre}</span>
                    {destacado && <span style={{ fontSize: 11, fontWeight: 700, color: SOBRE_NARANJA, background: NARANJA, borderRadius: 6, padding: "3px 8px" }}>{p.destacado}</span>}
                  </div>
                  <span style={{ fontSize: 14, color: SUAVE, lineHeight: 1.45, minHeight: 40 }}>{p.resumen}</span>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 6, paddingTop: 6 }}>
                    <span style={{ fontSize: 42, fontWeight: 700, letterSpacing: "-0.04em", lineHeight: 1, color: TINTA }}>{gratis ? "$0" : precioTexto(anual ? p.precioAnual : p.precio)}</span>
                    <span style={{ fontSize: 14, color: SUAVE }}>{gratis ? "para siempre" : anual ? "/año" : "/mes"}</span>
                  </div>
                  <span style={{ fontSize: 12.5, color: SUAVE, minHeight: 18 }}>
                    {gratis ? "Sin tarjeta" : anual ? `Equivale a ${precioTexto(Math.round((p.precioAnual / 12) * 100) / 100)} al mes` : `o ${precioTexto(p.precioAnual)} al año`}
                  </span>
                  {lanzado ? (
                    <Boton href={gratis ? conOrigen(CREAR_IGLESIA) : ELEGIR_PLAN} mismaPestana tipo={destacado ? "principal" : gratis ? "suave" : "oscuro"} style={{ margin: "8px 0 0", width: "100%" }}>
                      {gratis ? "Empezar gratis" : "Elegir plan"}
                    </Boton>
                  ) : listaAbierta && (
                    <Boton href={LISTA_ESPERA} tipo={destacado ? "principal" : gratis ? "suave" : "oscuro"} style={{ margin: "8px 0 0", width: "100%" }}>{LISTA_ESPERA_TITULO}</Boton>
                  )}
                  <span style={{ fontSize: 12.5, color: SUAVE, textAlign: "center", minHeight: 18, marginBottom: 6 }}>
                    {!lanzado ? `Disponible desde el ${fechaLanzamientoCorta()}` : gratis ? "" : <>¿Aún no tienes cuenta? <a href={conOrigen(`${CREAR_IGLESIA}&plan=${p.id}&periodo=${anual ? "anual" : "mensual"}`)} style={{ color: TINTA, textDecoration: "underline" }}>Crea tu iglesia</a></>}
                  </span>
                  <div style={{ borderTop: `1px solid ${NIEBLA}`, paddingTop: 16, display: "flex", flexDirection: "column", gap: 9, flex: 1 }}>
                    {p.incluye.map((t) => (
                      <div key={t} style={{ display: "flex", gap: 9, fontSize: 14, lineHeight: 1.45, color: TEXTO }}>
                        <Check size={16} color={TINTA} strokeWidth={2.2} style={{ flexShrink: 0, marginTop: 2 }} /> {t}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <p style={{ textAlign: "center", fontSize: 13, color: SUAVE, margin: "22px 0 0" }}>
            Precios en dólares estadounidenses (USD). Ver <Enlace ruta="/web/reembolsos" style={{ color: TINTA, textDecoration: "underline" }}>política de reembolsos</Enlace>.
          </p>
        </section>

        <section style={{ ...contenedor, paddingTop: 28 }}><RespaldoPaddle /></section>
        <section style={{ ...contenedor, paddingTop: "clamp(48px, 7vw, 72px)" }}><ComentariosUsuarios /></section>
        <section style={{ ...contenedor, paddingTop: "clamp(56px, 8vw, 80px)", display: "flex", flexDirection: "column", gap: 24 }}>
          <h2 style={{ ...h2, fontSize: "clamp(28px, 4vw, 40px)" }}>Compara los planes</h2>
          <Comparativo />
        </section>

        <section style={{ ...contenedor, paddingTop: "clamp(56px, 8vw, 80px)" }}>
          <PreguntasFrecuentes />
        </section>

        <LlamadoFinal gris titulo="Prepara tu iglesia hoy." texto="Crea tu iglesia, elige tu plan y prepara tu próximo culto. Si prefieres pagar después, la pruebas con 2 transmisiones en modo práctica. Tienes 14 días para pedir el reembolso completo." />
      </main>
      <Pie />
    </>
  );
}

function Comparativo() {
  const celda = { padding: "13px 12px", fontSize: 14, borderBottom: `1px solid ${NIEBLA}`, textAlign: "center", verticalAlign: "middle", color: TEXTO };
  const primera = { ...celda, textAlign: "left", position: "sticky", left: 0, background: "#fff", minWidth: 170, boxShadow: "6px 0 8px -8px rgba(14,23,38,0.25)" };
  const valor = (v) => v === true ? <Check size={18} color={TINTA} strokeWidth={2.4} aria-label="Incluido" style={{ display: "block", margin: "0 auto" }} />
    : v === false ? <Minus size={16} color="#B9C2D0" aria-label="No incluido" style={{ display: "block", margin: "0 auto" }} />
    : <span style={{ fontWeight: 500 }}>{v}</span>;
  return (
    <div style={{ border: `1px solid ${LINEA}`, borderRadius: 14, overflowX: "auto", background: "#fff" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 680 }}>
        <thead>
          <tr>
            <th scope="col" style={{ ...primera, fontWeight: 600, fontSize: 12, color: SUAVE, textTransform: "uppercase", letterSpacing: "0.04em", borderBottom: `1px solid ${LINEA}` }}>Función</th>
            {PLANES.map((p) => (
              <th key={p.id} scope="col" style={{ ...celda, borderBottom: `1px solid ${LINEA}`, background: p.destacado ? "#FAFBFD" : undefined, boxShadow: p.destacado ? `inset 0 2px 0 ${NARANJA}` : undefined }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: TINTA }}>{p.nombre}</div>
                <div style={{ fontSize: 13, fontWeight: 500, color: SUAVE, marginTop: 2 }}>{p.precio === 0 ? "$0" : `${precioTexto(p.precio)}/mes`}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {COMPARATIVO.map(({ grupo, filas }) => [
            // El subtítulo va en una celda fija (como la columna de funciones) para que no se corra al deslizar.
            <tr key={grupo}>
              <th scope="colgroup" style={{ ...primera, fontWeight: 700, fontSize: 12, color: TINTA, background: NIEBLA, textTransform: "uppercase", letterSpacing: "0.04em", boxShadow: "none" }}>{grupo}</th>
              <td colSpan={PLANES.length} style={{ ...celda, background: NIEBLA }} />
            </tr>,
            ...filas.map(([nombre, ...vals]) => (
              <tr key={nombre}>
                <td style={primera}>{nombre}</td>
                {vals.map((v, i) => <td key={i} style={{ ...celda, background: PLANES[i].destacado ? "#FAFBFD" : undefined }}>{valor(v)}</td>)}
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  );
}

function Legal({ ruta, titulo, children }) {
  return (
    <>
      <Encabezado ruta={ruta} />
      <main style={{ maxWidth: 720, margin: "0 auto", padding: "clamp(40px, 6vw, 64px) 20px 72px", lineHeight: 1.7, fontSize: 15.5, color: "#33415A" }}>
        <h1 style={{ color: TINTA, fontSize: "clamp(32px, 5vw, 44px)", fontWeight: 700, letterSpacing: "-0.035em", lineHeight: 1.1, margin: "0 0 8px" }}>{titulo}</h1>
        <p style={{ fontSize: 12.5, color: SUAVE, margin: "0 0 24px" }}>Última actualización: {ACTUALIZADO}</p>
        {children}
      </main>
      <Pie />
    </>
  );
}
const H = ({ children }) => <h2 style={{ color: TINTA, fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em", margin: "32px 0 8px" }}>{children}</h2>;
const correo = <a href={`mailto:${CORREO_SOPORTE}`} style={{ color: TINTA, textDecoration: "underline" }}>{CORREO_SOPORTE}</a>;

function Terminos() {
  return (
    <Legal ruta="/web/terminos" titulo="Términos del servicio">
      <p>WorshipFlow es una aplicación de gestión y presentación para iglesias (cancionero, eventos, proyección en vivo, equipos y ministerios). El servicio lo presta {RESPONSABLE}, persona individual con domicilio en {PAIS} ("nosotros"). Al crear una cuenta o usar la app aceptas estos términos.</p>
      <H>Cuentas</H>
      <p>Cada iglesia tiene su propio espacio, separado del de cualquier otra. Sus administradores deciden quién tiene acceso y son responsables de las cuentas de su equipo. Cuida tu contraseña: lo que se haga con tu cuenta es tu responsabilidad.</p>
      <H>Planes y pagos</H>
      <p>Nuestro proceso de compra lo realiza nuestro revendedor en línea, <strong>Paddle.com</strong>. Paddle.com es el comerciante registrado (Merchant of Record) de todos nuestros pedidos: cobra los pagos, emite los recibos, calcula y entrega los impuestos que correspondan, y atiende las consultas sobre cobros y las devoluciones. Al comprar un plan también aceptas los <a href="https://www.paddle.com/legal/checkout-buyer-terms" target="_blank" rel="noopener" style={{ color: TINTA, textDecoration: "underline" }}>términos para compradores de Paddle</a>.</p>
      <p>WorshipFlow ofrece planes de pago (Ministerio, Crecimiento e Iglesia) con los límites publicados en la página de <Enlace ruta="/web/precios" style={{ color: TINTA, textDecoration: "underline" }}>precios</Enlace>. Los precios vigentes, en dólares estadounidenses, son:</p>
      {/* Precios en los términos (Eldin, 2027-01-02: "actualicemos el tema de los precios"): salen de planesDatos.js, los mismos de la
          página de precios y de Paddle, así no vuelven a quedar distintos. */}
      <ul style={{ margin: "0 0 14px", paddingLeft: 22 }}>
        {PLANES.map((p) => <li key={p.id}><strong>{p.nombre}</strong>: {precioTexto(p.precio)} al mes o {precioTexto(p.precioAnual)} al año.</li>)}
      </ul>
      <p>Las iglesias creadas antes del 30 de diciembre de 2026 que no tienen una suscripción pueden elegir, hasta el 31 de marzo de 2027, los precios de lanzamiento: {PLANES_LANZAMIENTO.map((p) => `${p.nombre} ${precioTexto(p.precio)} al mes o ${precioTexto(p.precioAnual)} al año`).join(", ").replace(/, ([^,]*)$/, " e $1")}, y los conservan mientras mantengan esa suscripción. Quien ya paga un plan sigue con el precio de su suscripción. Los impuestos que correspondan los calcula Paddle al pagar.</p>
      <p>Los planes de pago son suscripciones que se cobran por adelantado y se renuevan solas, de forma mensual o anual, en dólares estadounidenses, hasta que las canceles. Si un plan de pago vence o no se renueva, la iglesia queda sin plan: no se borra ningún dato, pero no puede transmitir sus cultos ni agregar más de lo que permite una iglesia sin plan. Podemos cambiar los precios avisando con al menos 30 días de anticipación; el cambio aplica a partir de la siguiente renovación.</p>
      <H>Iglesias sin plan</H>
      <p>Crear una iglesia no tiene costo ni pide tarjeta. Una iglesia sin plan puede preparar sus cultos (hasta 3 miembros, 1 grupo y 20 canciones) y probarlos con 2 transmisiones en modo práctica, que muestran la marca "Modo práctica" en la pantalla. Una transmisión cuenta cuando dura 2 minutos o tiene 5 cambios de diapositiva. Para seguir transmitiendo hay que elegir y pagar un plan. Desde el 30 de diciembre de 2026 ya no existe el plan Gratis: las iglesias que lo tenían lo conservan hasta el 31 de marzo de 2027 y después quedan sin plan, sin perder sus datos. Las iglesias que recibieron una prueba gratis la conservan hasta su fecha.</p>
      <H>Cancelación y reembolsos</H>
      <p>Puedes cancelar cuando quieras desde la app, desde el enlace del recibo de Paddle o escribiéndonos; el plan sigue activo hasta el final del periodo pagado y no se te vuelve a cobrar. Puedes pedir el reembolso completo de cualquier pago dentro de los 14 días siguientes, como explica nuestra <Enlace ruta="/web/reembolsos" style={{ color: TINTA, textDecoration: "underline" }}>política de reembolsos</Enlace>.</p>
      <H>Uso aceptable</H>
      <p>Usa la app para organizar los cultos, canciones, equipos y la comunicación de tu iglesia. No está permitido subir contenido ilegal u ofensivo, intentar acceder a datos de otra iglesia, ni usar la app para enviar spam. Podemos suspender cuentas que incumplan estas reglas.</p>
      <H>Tu contenido y derechos de autor</H>
      <p>Lo que tu iglesia sube (canciones, letras, eventos, imágenes) sigue siendo tuyo; solo lo guardamos para que la app funcione. Tu iglesia es responsable de contar con las licencias necesarias para proyectar canciones con derechos de autor (por ejemplo, una licencia CCLI o equivalente).</p>
      <H>Disponibilidad</H>
      <p>Hacemos lo posible para que la app funcione siempre, pero no garantizamos que esté libre de interrupciones o errores. Podemos hacer mantenimiento o cambios para mejorarla. En la medida que lo permita la ley, no somos responsables por daños indirectos derivados del uso o la imposibilidad de usar la app, y nuestra responsabilidad total no excederá lo que tu iglesia haya pagado en los últimos 12 meses.</p>
      <H>Cambios a estos términos</H>
      <p>Podemos actualizar estos términos. Si el cambio es importante, lo avisaremos en la app o por correo antes de que aplique.</p>
      <H>Contacto</H>
      <p>Escríbenos a {correo}.</p>
    </Legal>
  );
}

function Privacidad() {
  return (
    <Legal ruta="/web/privacidad" titulo="Política de privacidad">
      <p>Esta política explica qué datos recopila WorshipFlow, servicio prestado por {RESPONSABLE} ({PAIS}), y cómo los usa.</p>
      <H>Qué datos recopilamos</H>
      <ul>
        <li><strong>Cuenta:</strong> nombre, correo electrónico y, si entras con Google, tu foto de perfil.</li>
        <li><strong>Contenido de tu iglesia:</strong> canciones, eventos, asignaciones, ministerios y mensajes que tu equipo crea en la app.</li>
        <li><strong>Notificaciones:</strong> si las activas, la información técnica necesaria para enviarte avisos.</li>
        <li><strong>Pagos:</strong> si tu iglesia paga un plan, el nombre de la iglesia, el plan y las fechas. Los pagos los procesa Paddle.com, nuestro revendedor y comerciante registrado: Paddle recibe los datos de pago y facturación según su propia política de privacidad, y nosotros nunca vemos ni guardamos los datos de tu tarjeta.</li>
      </ul>
      <H>Cómo los usamos</H>
      <p>Solo para hacer funcionar la app dentro de tu iglesia: mostrar tus asignaciones, mandarte recordatorios, permitir que tu equipo coordine los cultos, dar soporte y administrar tu plan. No usamos tus datos para publicidad y nunca los vendemos.</p>
      <H>Con quién los compartimos</H>
      <p>Con los proveedores que hacen funcionar el servicio: Supabase (base de datos e inicio de sesión), Vercel (alojamiento de la app), Anthropic (el asistente con IA, solo con lo que escribes en él) y Paddle.com (cobros y facturación) cuando tu iglesia paga un plan. Cada iglesia solo ve sus propios datos.</p>
      {anunciosActivos() && <>
        <H>Anuncios y medición de la página web</H>
        <p>En la página worshipflowapp.com usamos {pixelesActivos()} para saber qué anuncios nos traen visitas, registros y pagos. Esas empresas pueden usar cookies de tu navegador según sus propias políticas. Solo se les avisa que alguien visitó la página, creó una iglesia o pagó un plan (con el monto); nunca el nombre de tu iglesia, tu correo, tu teléfono ni nada de lo que tu equipo guarda en la app. Si llegaste por un enlace marcado (por ejemplo, desde TikTok o Facebook), guardamos con tu iglesia de qué red y campaña venía ese enlace.</p>
      </>}
      <H>Inicio de sesión con Google</H>
      <p>Solo pedimos tu nombre, correo y foto. No accedemos a tu Gmail, Drive ni a ningún otro dato de tu cuenta de Google.</p>
      <H>Cuánto tiempo los guardamos</H>
      <p>Mientras tu cuenta o la de tu iglesia siga activa. Puedes pedir que se elimine tu cuenta al administrador de tu iglesia o escribiéndonos; la borramos en un plazo razonable, salvo lo que la ley obligue a conservar.</p>
      <H>Tus derechos</H>
      <p>Puedes pedir ver, corregir o eliminar tus datos escribiéndonos a {correo}.</p>
    </Legal>
  );
}

// Antes de abrir Paddle se revisa el país (2026-12-05): en Nicaragua, Venezuela, Cuba y Haití Paddle no trabaja, así que
// se muestra un aviso con el WhatsApp de soporte para pedir otro método de pago. Si no se sabe el país, sigue normal.
function Pagar() {
  const [pais, setPais] = useState(undefined); // undefined = preguntando
  useEffect(() => {
    let vivo = true;
    consultarPais().then((p) => { if (vivo) setPais(p); });
    return () => { vivo = false; };
  }, []);
  if (pais === undefined) return <Legal ruta="/web/pagar" titulo="Pagar tu plan"><p style={{ color: SUAVE }}>Cargando…</p></Legal>;
  const restringido = paisSinPaddle(pais);
  if (restringido) {
    return (
      <Legal ruta="/web/pagar" titulo="Pago no disponible en tu país">
        <p>Por el momento nuestro socio de pagos tiene restricciones en Nicaragua, Venezuela, Cuba y Haití, así que desde <strong>{restringido}</strong> no se puede pagar aquí con tarjeta.</p>
        <p>Escríbenos por WhatsApp y te damos otro método de pago para activar tu plan.</p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Boton href={enlaceOtroMetodoPago(restringido)}>Pedir otro método de pago por WhatsApp</Boton>
          <Boton href={URL_APP} mismaPestana tipo="texto">Volver a la app</Boton>
        </p>
      </Legal>
    );
  }
  return <PagarConPaddle />;
}

// Página de pago (2026-11-13): aquí se abre Paddle Checkout. Llega desde la app con ?plan=&periodo=&iglesia=&correo=.
// Paddle solo deja cobrar desde un dominio aprobado y público, por eso el pago vive aquí y no en app.worshipflowapp.com.
function PagarConPaddle() {
  const [pedido] = useState(() => leerPedidoPago(window.location.search));
  const [estado, setEstado] = useState(pedido && pagosConfigurados() ? "cargando" : "invalido"); // cargando · abierto · cerrado · listo · error · invalido · sin_beneficio · ya_suscrita
  const [error, setError] = useState("");
  // Beneficio de lanzamiento (2026-11-23): undefined = todavía preguntando; null = sin beneficio; o el grupo.
  const [grupo, setGrupo] = useState(undefined);
  const plan = pedido ? planesDe(pedido.version).find((p) => p.id === pedido.plan) : null;
  const beneficio = beneficioPorGrupo(grupo);

  const abrir = (g = grupo) => {
    if (!pedido) return;
    setError("");
    cargarPaddle().then((Paddle) => {
      if (!Paddle.Initialized) {
        Paddle.Initialize({
          token: PADDLE_TOKEN,
          eventCallback: (ev) => {
            if (ev?.name === "checkout.completed") {
              setEstado("listo");
              const total = Number(ev?.data?.totals?.total);
              registrarEvento(pedido.periodo === "prueba" ? "prueba" : "compra", {
                valor: Number.isFinite(total) ? total : pedido.periodo === "anual" ? plan?.precioAnual : plan?.precio,
                moneda: ev?.data?.currency_code || "USD",
                plan: pedido.plan,
              });
            }
            else if (ev?.name === "checkout.closed") setEstado((e) => (e === "listo" ? e : "cerrado"));
          },
        });
      }
      // Con beneficio: precio y descuento del grupo (discountId, sin código visible). Sin grupo: el pago de siempre.
      Paddle.Checkout.open(opcionesCheckout(pedido, g));
      setEstado("abierto");
    }).catch((e) => { setError(e.message || "No se pudo abrir el pago."); setEstado("error"); });
  };
  useEffect(() => {
    if (estado !== "cargando") return;
    let vivo = true;
    // Doble suscripción (Eldin, 2026-12-29): si la iglesia ya tiene una suscripción viva, no se abre otro pago (Bethesda
    // pagó dos veces en noviembre). Para cambiar de plan o arreglar el pago está "Tu plan" en la app.
    Promise.all([consultarSuscripcion(pedido.iglesia), consultarBeneficio(pedido.iglesia)]).then(([ya, g]) => {
      if (!vivo) return;
      if (ya === true) { setEstado("ya_suscrita"); return; }
      setGrupo(g);
      // Enlace de "Activar mi beneficio" pero el beneficio ya no está disponible (venció o ya se usó): no se abre un
      // pago normal por sorpresa.
      if (!g && pedido.beneficio) setEstado("sin_beneficio");
      // Con el enlace del beneficio no se abre Paddle solo: primero se lee la información y se toca "Continuar al pago"
      // (pedido de Eldin, 2026-11-29: la página de Paddle salía tan rápido que no daba tiempo de leer).
      else if (g && pedido.beneficio) setEstado("espera");
      else abrir(g);
    });
    return () => { vivo = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (estado === "ya_suscrita") {
    return (
      <Legal ruta="/web/pagar" titulo="Tu iglesia ya tiene una suscripción">
        <p>Tu iglesia ya paga una suscripción con tarjeta, así que aquí no abrimos un segundo pago (se te cobraría dos veces).</p>
        <p>Para cambiar de plan, arreglar tu pago o cancelar, entra a la app y ve a <strong>Tu plan</strong>.</p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Boton href={ELEGIR_PLAN} mismaPestana>Abrir Tu plan</Boton>
        </p>
      </Legal>
    );
  }
  if (beneficio && estado !== "invalido") {
    const sinGratis = !beneficio.mesesGratis;
    const gratis = `${beneficio.mesesGratis} ${beneficio.mesesGratis === 1 ? "mes" : "meses"} gratis`;
    const despues = beneficio.mesesPrecio == null ? "precio especial para siempre" : `${beneficio.mesesPrecio} meses con precio especial`;
    // Reto de diciembre: sin nada gratis, 3 meses a $9.99 desde el primer cobro.
    const oferta = sinGratis ? `${beneficio.mesesPrecio} meses del plan Iglesia a $9.99 al mes y después el precio normal` : `${gratis} del plan Iglesia y después ${despues}`;
    return (
      <Legal ruta="/web/pagar" titulo={estado === "listo" ? "¡Gracias!" : "Activar tu beneficio"}>
        {estado === "listo" ? (
          <>
            <p>¡Listo! Activaste tu beneficio <strong>{beneficio.nombre}</strong>: {oferta}. En unos segundos tu iglesia ya lo tiene activo; si la app ya estaba abierta, ciérrala y vuelve a abrirla.</p>
            <p>Las fechas exactas las ves en la app, en <strong>Ajustes → Plan</strong>. Paddle te mandó el recibo por correo; desde ahí también puedes cancelar.</p>
            <p><Boton href={URL_APP} mismaPestana>Volver a WorshipFlow</Boton></p>
          </>
        ) : (
          <>
            <p>Beneficio <strong>{beneficio.nombre}</strong>: {oferta}. El descuento ya va aplicado. El pago lo procesa <strong>Paddle.com</strong>, nuestro revendedor oficial, de forma segura.</p>
            <p>{sinGratis ? "El primer cobro de $9.99 se hace hoy y los siguientes cada mes." : "Hoy no se te cobra nada: pedimos tu tarjeta para que, al terminar lo gratis, la suscripción siga sin interrupciones."} Si cancelas o el pago falla, tu iglesia pasa al plan Gratis sin perder nada, pero el beneficio solo se puede usar una vez.</p>
            {error && <p style={{ color: "#C23B32" }}>{error}</p>}
            <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Boton onClick={() => abrir()}>{estado === "espera" ? "Continuar al pago" : estado === "cerrado" || estado === "error" ? "Volver a abrir el pago" : "Abrir el pago"}</Boton>
              <Boton href={URL_APP} mismaPestana tipo="texto">Volver a la app</Boton>
            </p>
          </>
        )}
      </Legal>
    );
  }
  if (estado === "sin_beneficio") {
    return (
      <Legal ruta="/web/pagar" titulo="Beneficio no disponible">
        <p>Este beneficio ya no está disponible para tu iglesia: venció el plazo para activarlo o ya se usó (es de una sola vez). Tus datos siguen guardados y puedes elegir un plan cuando quieras.</p>
        <p>Si se te pasó la fecha, escríbenos por WhatsApp al <strong>{WHATSAPP_BENEFICIO_TEXTO}</strong> y pide una prórroga.</p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Boton href={enlaceProrroga()}>Pedir prórroga por WhatsApp</Boton>
          <Boton href={URL_APP} mismaPestana tipo="texto">Volver a la app</Boton>
        </p>
      </Legal>
    );
  }

  const prueba = pedido?.periodo === "prueba";
  const precio = plan ? (prueba ? `1 mes gratis, después $${plan.precio} al mes` : pedido.periodo === "anual" ? `$${plan.precioAnual} al año` : `$${plan.precio} al mes`) : "";
  return (
    <Legal ruta="/web/pagar" titulo={estado === "listo" ? "¡Gracias!" : "Pagar tu plan"}>
      {estado === "invalido" ? (
        <>
          <p>Este enlace de pago no es válido o los pagos todavía no están activos. Para elegir un plan, entra a la app y ve a <strong>Ajustes → Tu plan</strong>, o escríbenos por WhatsApp.</p>
          <p><Boton href={URL_APP} mismaPestana tipo="oscuro">Abrir la app web</Boton></p>
        </>
      ) : estado === "listo" ? (
        <>
          {prueba ? (
            <p>¡Listo! Empezó tu <strong>mes gratis del plan {plan.nombre}</strong>. En unos segundos tu iglesia ya lo tiene activo; si la app ya estaba abierta, ciérrala y vuelve a abrirla. Al terminar el mes se cobran ${plan.precio} al mes, salvo que canceles antes desde <strong>Tu plan → Administrar mi suscripción</strong>.</p>
          ) : (
            <p>Recibimos tu pago del plan <strong>{plan.nombre}</strong> ({pedido.codigo ? "con tu descuento" : precio}). En unos segundos tu iglesia ya tiene el plan activo; si la app ya estaba abierta, ciérrala y vuelve a abrirla.</p>
          )}
          <p>Paddle te mandó el recibo por correo. Desde ese correo también puedes cancelar o pedir un reembolso.</p>
          <p><Boton href={URL_APP} mismaPestana>Volver a WorshipFlow</Boton></p>
        </>
      ) : (
        <>
          <p>Plan <strong>{plan.nombre}</strong> · {precio}. El pago lo procesa <strong>Paddle.com</strong>, nuestro revendedor oficial, de forma segura.</p>
          {pedido.codigo && <p>Tu código de descuento <strong>{pedido.codigo}</strong> ya va puesto: el precio con descuento lo ves en la ventana de pago, antes de poner tu tarjeta.</p>}
          {prueba && <p>Hoy no se te cobra nada: pedimos tu tarjeta para que, al terminar el mes, la suscripción siga sin interrupciones. Si cancelas antes de que termine, no se te cobra.</p>}
          {error && <p style={{ color: "#C23B32" }}>{error}</p>}
          <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Boton onClick={() => abrir()}>{estado === "cerrado" || estado === "error" ? "Volver a abrir el pago" : "Abrir el pago"}</Boton>
            <Boton href={URL_APP} mismaPestana tipo="texto">{estado === "cerrado" && pedido.version === 3 ? "Pagar después" : "Volver a la app"}</Boton>
          </p>
          {/* Cobrar al crear (Eldin, 2027-01-01): quien cierra el pago ya tiene su iglesia creada y 2 transmisiones de prueba. */}
          {estado === "cerrado" && pedido.version === 3 && <p>¿Prefieres pagar después? Tu iglesia ya quedó creada. Entra a la app y pruébala con 2 transmisiones en modo práctica; cuando quieras seguir, eliges tu plan en <strong>Tu plan</strong>.</p>}
          <p style={{ fontSize: 13, color: SUAVE }}>Puedes cancelar cuando quieras y tienes 14 días para pedir el reembolso completo de cualquier pago. Ver <Enlace ruta="/web/reembolsos" style={{ color: TINTA, textDecoration: "underline" }}>política de reembolsos</Enlace>.</p>
        </>
      )}
    </Legal>
  );
}

function Reembolsos() {
  return (
    <Legal ruta="/web/reembolsos" titulo="Política de reembolsos">
      <p>Queremos que tu iglesia esté contenta con WorshipFlow. Los pagos los procesa nuestro revendedor, Paddle.com, que es el comerciante registrado (Merchant of Record) de todos nuestros pedidos y quien hace las devoluciones.</p>
      <H>14 días de garantía en cualquier pago</H>
      <p>Si no estás conforme, puedes pedir el reembolso completo (100%) de cualquier pago, sea el primero o una renovación, mensual o anual, dentro de los 14 días siguientes a ese pago. No tienes que darnos una razón.</p>
      <H>Cancelar</H>
      <p>Puedes cancelar tu suscripción cuando quieras y no se te volverá a cobrar. El plan sigue activo hasta el final del periodo pagado; después la iglesia queda sin plan, sin perder sus datos.</p>
      <H>Cómo pedir un reembolso</H>
      <p>Escríbenos a {correo} o por WhatsApp con el nombre de tu iglesia y la fecha del pago, o pídelo directamente a Paddle desde el enlace de tu recibo (también en <a href="https://paddle.net" target="_blank" rel="noopener" style={{ color: TINTA, textDecoration: "underline" }}>paddle.net</a>). El reembolso se hace al mismo medio con el que pagaste.</p>
    </Legal>
  );
}

// ---------- Página de venta para los anuncios (/web/empieza, Eldin 2026-12-30) ----------
// Ver lib/paginaAnuncios.js: videos, plan único y cómo cambiarlos. Un solo botón, sin plan Gratis, sin menú.
const CREAR_Y_PAGAR = `${URL_APP}${URL_APP.includes("?") ? "&" : "?"}crear-iglesia&planes=1`;

function ReproductorAnuncio({ video }) {
  const ref = useRef(null);
  const [ytActivo, setYtActivo] = useState(false);
  const [silenciado, setSilenciado] = useState(false);
  useEffect(() => { setYtActivo(false); }, [video]);
  // Eldin (2026-12-31): sin botón; el video arranca solo y con sonido. Los navegadores no dejan sonar un video
  // antes de que la persona toque la página: si lo bloquean, arranca en silencio y el sonido entra con el primer
  // toque, clic o tecla en cualquier parte de la página. Mientras está en silencio sale encima el botón
  // "Toca para activar el sonido" (Eldin, 2026-12-31: para quien solo arrastra la pantalla, que no cuenta).
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const reproducir = () => { try { const p = el.play(); return p && typeof p.then === "function" ? p : Promise.resolve(); } catch (e) { return Promise.reject(e); } };
    // pointerdown NO sirve: en el celular llega antes de que el navegador cuente el toque, y quitarle el silencio
    // ahí pausaba el video y gastaba el intento. Si el navegador todavía no deja, vuelve al silencio y espera otro toque.
    const eventos = ["touchend", "pointerup", "click", "keydown"];
    const conSonido = () => {
      el.muted = false;
      reproducir().then(() => { quitar(); setSilenciado(false); }, () => { el.muted = true; reproducir().catch(() => {}); });
    };
    const quitar = () => eventos.forEach((n) => document.removeEventListener(n, conSonido, true));
    el.muted = false;
    setSilenciado(false);
    reproducir().catch(() => {
      el.muted = true;
      setSilenciado(true);
      reproducir().catch(() => {});
      eventos.forEach((n) => document.addEventListener(n, conSonido, true));
    });
    return quitar;
  }, [video?.mp4]);
  const caja = { position: "relative", borderRadius: 16, overflow: "hidden", background: OSCURO, aspectRatio: video?.mp4 ? "16 / 9" : "9 / 16", maxHeight: video?.mp4 ? undefined : 560, margin: "0 auto", width: video?.mp4 ? "100%" : "min(100%, 315px)" };
  if (!video) return null;
  if (video.mp4) {
    return (
      <div style={caja}>
        <video ref={ref} key={video.mp4} src={video.mp4} poster={video.poster || undefined} loop playsInline preload="auto"
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} aria-label={video.titulo || "Video de WorshipFlow"} />
        {/* El toque en este botón lo recoge el oyente de la página (arriba): no necesita su propio onClick. */}
        {silenciado && (
          <button type="button"
            style={{ position: "absolute", left: "50%", bottom: 14, transform: "translateX(-50%)", display: "inline-flex", alignItems: "center", gap: 8, border: "none", borderRadius: 999, background: "rgba(11,22,38,.85)", color: "#fff", padding: "11px 18px", fontSize: 15, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap", boxShadow: "0 8px 24px rgba(0,0,0,.35)" }}>
            <Volume2 size={18} /> Toca para activar el sonido
          </button>
        )}
      </div>
    );
  }
  // Respaldo: tutorial de YouTube, se carga al tocarlo (así la página no pesa).
  return (
    <div style={caja}>
      {ytActivo ? (
        <iframe src={reproductorTutorial(video.youtube)} title={video.titulo} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen style={{ width: "100%", height: "100%", border: 0, display: "block" }} />
      ) : (
        <button type="button" onClick={() => setYtActivo(true)} aria-label={`Ver el video: ${video.titulo}`} style={{ all: "unset", cursor: "pointer", position: "absolute", inset: 0 }}>
          <img src={fotoTutorial(video.youtube)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ width: 72, height: 72, borderRadius: "50%", background: "rgba(255,255,255,.92)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 10px 30px rgba(0,0,0,.35)" }}><Play size={30} color={TINTA} fill={TINTA} style={{ marginLeft: 4 }} /></span>
          </span>
        </button>
      )}
    </div>
  );
}

function BotonPagar({ grande = true, texto, plan }) {
  const { lanzado } = useEstadoLanzamiento();
  if (!lanzado) return null;
  return (
    <a href={conOrigen(`${CREAR_Y_PAGAR}&plan=${plan.id}`)} onClick={() => registrarEvento("inicio", { valor: plan.precio, plan: plan.id })}
      style={{ display: "flex", alignItems: "center", justifyContent: "center", width: "100%", minHeight: grande ? 58 : 48, borderRadius: 14, background: NARANJA, color: SOBRE_NARANJA, fontSize: grande ? 18 : 16, fontWeight: 800, textDecoration: "none", letterSpacing: "-0.01em", boxShadow: "0 10px 24px -10px rgba(232,130,30,.7)" }}>
      {texto || `EMPEZAR POR $${precioTexto(plan.precio).slice(1)}/MES`}
    </a>
  );
}

function Empieza() {
  const plan = PLANES.find((p) => p.id === PLAN_ANUNCIO) || PLANES.find((p) => p.precio > 0);
  const videos = videosDeLaPagina();
  const [actual, setActual] = useState(0);
  const incluye = plan.incluye.filter((t) => !/^Todo lo del plan/.test(t));
  const fila = { display: "flex", alignItems: "center", gap: 8, fontSize: 15, color: TINTA };
  // Eldin (2026-12-31): el botón fijo de abajo sale solo cuando ningún botón naranja de la página está a la vista
  // (al bajar y perder el de arriba); nunca dos botones en pantalla a la vez. Sin IntersectionObserver, se queda visible.
  const botonArriba = useRef(null);
  const botonFinal = useRef(null);
  const [fijoVisible, setFijoVisible] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const aLaVista = new Set();
    const obs = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => (e.isIntersecting ? aLaVista.add(e.target) : aLaVista.delete(e.target)));
      setFijoVisible(aLaVista.size === 0);
    });
    [botonArriba.current, botonFinal.current].forEach((el) => el && obs.observe(el));
    return () => obs.disconnect();
  }, []);
  return (
    <div style={{ background: "#fff", paddingBottom: 96 }}>
      <style>{`.ea-fijo{transition:transform .25s ease,opacity .25s ease,visibility .25s;position:fixed;left:0;right:0;bottom:0;z-index:50;padding:10px 14px calc(10px + env(safe-area-inset-bottom));background:rgba(255,255,255,.95);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-top:1px solid ${LINEA}}
.ea-fijo.ea-oculto{transform:translateY(110%);opacity:0;visibility:hidden;pointer-events:none}
.ea-miniaturas{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}.ea-miniaturas::-webkit-scrollbar{display:none}`}</style>
      {/* Encabezado mínimo: sin menú, para que nada distraiga del botón */}
      <header style={{ borderBottom: `1px solid ${NIEBLA}` }}>
        <div style={{ maxWidth: 720, margin: "0 auto", padding: "12px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <Logo tamano={30} />
          <a href={ELEGIR_PLAN} style={{ fontSize: 14, fontWeight: 600, color: SUAVE, textDecoration: "none" }}>Ya tengo cuenta</a>
        </div>
      </header>

      <main style={{ maxWidth: 720, margin: "0 auto", padding: "18px 18px 0", display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h1 style={{ margin: 0, fontSize: "clamp(26px, 5.4vw, 38px)", lineHeight: 1.1, fontWeight: 800, letterSpacing: "-0.035em", color: TINTA }}>Que la letra correcta salga en pantalla, cada domingo.</h1>
          <p style={{ margin: 0, fontSize: 15.5, color: SUAVE, lineHeight: 1.5 }}>La app de alabanza y multimedia para iglesias, en español.</p>
        </div>

        {/* Video principal (se reproduce solo, en silencio) y fila de videos cortos */}
        <ReproductorAnuncio video={videos[actual]} />
        {videos.length > 1 && (
          <div className="ea-miniaturas" role="list" aria-label="Más videos">
            {videos.map((v, i) => (
              <button key={v.mp4 || v.youtube} type="button" role="listitem" onClick={() => setActual(i)} aria-label={`Ver: ${v.titulo}`} aria-current={i === actual}
                style={{ flex: "0 0 auto", width: 92, height: 64, borderRadius: 10, overflow: "hidden", padding: 0, border: i === actual ? `3px solid ${NARANJA}` : `1px solid ${LINEA}`, background: OSCURO, cursor: "pointer", position: "relative" }}>
                {(v.poster || v.youtube) && <img src={v.poster || fotoTutorial(v.youtube)} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />}
                <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><Play size={18} color="#fff" fill="#fff" /></span>
              </button>
            ))}
          </div>
        )}

        {/* Datos rápidos, como en las páginas de venta */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 16px" }}>
          <span style={fila}><Users size={18} color={AZUL} /> Más de 250 iglesias</span>
          <span style={fila}><Globe size={18} color={AZUL} /> En más de 10 países</span>
          <span style={fila}><Tag size={18} color={AZUL} /> ${precioTexto(plan.precio).slice(1)}/mes</span>
          <span style={fila}><ShieldCheck size={18} color={AZUL} /> Garantía de 14 días</span>
        </div>

        <div ref={botonArriba}><BotonPagar plan={plan} /></div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14, fontSize: 16, lineHeight: 1.55, color: TEXTO }}>
          <p style={{ margin: 0, fontWeight: 700, color: TINTA }}>🛡️ Úsala en tu iglesia. Si en 14 días no te sirve, te devolvemos tu dinero.</p>
          <p style={{ margin: 0 }}>¿El líder cambió un canto y en la pantalla salió otro? ¿Multimedia recibe el orden del culto cuando ya va a empezar? WorshipFlow nació en una iglesia pequeña para resolver justo eso.</p>
          <p style={{ margin: 0 }}>Alabanza y multimedia trabajan con <strong>el mismo setlist</strong>: lo que el líder arma es lo que se proyecta. Sin instalar programas, y lo controlas desde tu celular.</p>
          <div>
            <p style={{ margin: "0 0 8px", fontWeight: 700, color: TINTA }}>Con el plan {plan.nombre} tienes:</p>
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 8 }}>
              {incluye.map((t) => <li key={t} style={{ display: "flex", gap: 10 }}><Check size={18} color="#1F8A73" strokeWidth={2.6} style={{ flexShrink: 0, marginTop: 3 }} />{t}</li>)}
            </ul>
          </div>
          <p style={{ margin: 0 }}>🎁 Te ayudamos a cargar tus canciones: mándanos tu lista por WhatsApp.</p>
          <p style={{ margin: 0, fontWeight: 600, color: TINTA }}>${precioTexto(plan.precio).slice(1)} al mes, menos de {Math.ceil((plan.precio / 30) * 100)} centavos de dólar al día. Cancelas cuando quieras.</p>
          <p style={{ margin: 0, fontSize: 14, color: SUAVE }}>Primero creas tu iglesia, en minutos, y luego pagas con tarjeta por Paddle.com, de forma segura. ¿Tu iglesia es más grande? Desde la app puedes elegir Crecimiento (${precioTexto(PLANES.find((p) => p.id === "crecimiento")?.precio || 0).slice(1)}) o Iglesia (${precioTexto(PLANES.find((p) => p.id === "iglesia")?.precio || 0).slice(1)}).</p>
        </div>

        <div style={{ padding: "8px 0 0" }}><ComentariosUsuarios /></div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "stretch", padding: "8px 0 24px" }}>
          <div ref={botonFinal}><BotonPagar plan={plan} /></div>
          <a href={whatsapp("Hola, vi el anuncio de WorshipFlow y tengo una pregunta.")} target="_blank" rel="noopener" style={{ textAlign: "center", fontSize: 15, fontWeight: 600, color: TINTA }}>¿Dudas? Escríbenos por WhatsApp</a>
        </div>
      </main>

      <footer style={{ borderTop: `1px solid ${NIEBLA}`, padding: "18px", textAlign: "center", fontSize: 12.5, color: SUAVE, display: "flex", gap: 14, justifyContent: "center", flexWrap: "wrap" }}>
        <span>© 2026 WorshipFlow</span>
        <Enlace ruta="/web/terminos" style={{ color: SUAVE }}>Términos</Enlace>
        <Enlace ruta="/web/privacidad" style={{ color: SUAVE }}>Privacidad</Enlace>
        <Enlace ruta="/web/reembolsos" style={{ color: SUAVE }}>Reembolsos</Enlace>
      </footer>

      {/* Botón fijo abajo, siempre a la vista */}
      <div className={fijoVisible ? "ea-fijo" : "ea-fijo ea-oculto"} aria-hidden={fijoVisible ? undefined : true}><div style={{ maxWidth: 720, margin: "0 auto" }}><BotonPagar plan={plan} grande={false} /></div></div>
    </div>
  );
}

export default function SitioWeb() {
  const lanzamiento = useLanzamiento();
  const [ruta, setRuta] = useState(window.location.pathname.replace(/\/$/, "") || "/web");
  useEffect(() => {
    const alCambiar = () => setRuta(window.location.pathname.replace(/\/$/, "") || "/web");
    window.addEventListener("popstate", alCambiar);
    // La página web siempre se ve clara (es la vitrina); main.jsx no le aplica el tema oscuro.
    document.body.style.background = "#fff";
    return () => window.removeEventListener("popstate", alCambiar);
  }, []);
  useEffect(() => {
    const p = PAGINAS.find((x) => x.ruta === ruta);
    document.title = p && p.ruta !== "/web" ? `${p.nombre} · WorshipFlow` : TITULO_SITIO;
    // Descripción y dirección oficial de cada página (Google ejecuta JavaScript y las lee de aquí).
    const ponerEtiqueta = (selector, crear, attr, valor) => {
      let el = document.head.querySelector(selector);
      if (!el) { el = crear(); document.head.appendChild(el); }
      el.setAttribute(attr, valor);
    };
    ponerEtiqueta('meta[name="description"]', () => Object.assign(document.createElement("meta"), { name: "description" }), "content", DESCRIPCIONES_RUTA[ruta] || DESCRIPCION_SITIO);
    if (RUTAS_SITIO[ruta]) ponerEtiqueta('link[rel="canonical"]', () => Object.assign(document.createElement("link"), { rel: "canonical" }), "href", `${DOMINIO}${RUTAS_SITIO[ruta]}`);
  }, [ruta]);

  // Pixeles de Meta y TikTok (lib/anuncios.js): solo si están las variables en Vercel; cuenta cada página vista.
  useEffect(() => { cargarAnuncios(); }, [ruta]);

  const pagina = { "/web/empieza": <Empieza />, "/web/pagar": <Pagar />, "/web/precios": <Precios />, "/web/tutoriales": <Tutoriales />, "/web/terminos": <Terminos />, "/web/privacidad": <Privacidad />, "/web/reembolsos": <Reembolsos /> }[ruta] || <Inicio />;
  return (
    <div className="sw" style={{ minHeight: "100vh", background: "#fff", color: TEXTO, fontFamily: "var(--wf-font-ui)", letterSpacing: "-0.01em", userSelect: "text", WebkitUserSelect: "text" }}>
      <style>{`
        .sw *, .sw *::before, .sw *::after { box-sizing: border-box; }
        @media (max-width: 760px) { .sw-escritorio { display: none !important; } .sw-celular { display: flex !important; } }
      `}</style>
      <Lanzamiento.Provider value={lanzamiento}>{pagina}</Lanzamiento.Provider>
      {/* Cuenta visitas de la página web (Vercel Web Analytics, sin cookies). Solo aquí, no en la app. */}
      <Analytics />
    </div>
  );
}
