import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { ProjectionPanel } from "./pantallas/proyeccion.jsx";
import { precargarFuentesAnimacion } from "./components/LetrasAnimadas.jsx";
import { leerPantallaDeUrl } from "./lib/enlacePantalla.js";
import { anunciarProyeccion, enviarEstadoVideo, alPedirCerrarProyeccion } from "./lib/liveSession.js";
import { useSesionPublica } from "./lib/usarSesionPublica.js";
import EnlaceVencido from "./components/EnlaceVencido.jsx";
import { soportaPantallaCompleta, estaEnPantallaCompleta, ventanaCompleta, pedirPantallaCompleta, salirDePantallaCompleta, alCambiarPantallaCompleta, alCambiarVentanaCompleta, esFuenteDeTransmision } from "./lib/pantallaCompleta.js";
import AvisoIphone from "./components/AvisoIphone.jsx";
import { useMantenerPantallaEncendida } from "./lib/pantallaEncendida.js";
import MarcaPractica from "./components/MarcaPractica.jsx";
import { reenviarTecla } from "./lib/teclasProyeccion.js";

const CURSOR_IDLE_MS = 3000;
// El aviso de "Toca la pantalla para ponerla completa" se quita solo a los pocos segundos (2026-11-15): si
// nadie puede tocar esa pantalla (un programa de transmisión, un TV sin control a mano), la letra no se
// queda tapada. Queda el botón chico de "Pantalla completa" al mover el mouse.
const AVISO_SE_QUITA_MS = 8000;
const AVISO_SALE_MS = 500;
const AVISO_SALE_CON_CONSOLA_MS = 4000; // el botón chico: para entonces el mouse quieto ya lo esconde

export default function PublicScreen() {
  const [cursorHidden, setCursorHidden] = useState(false);
  const [needsTapToFullscreen, setNeedsTapToFullscreen] = useState(false);
  // Distinto de needsTapToFullscreen (la primera vez, antes de que se vea nada todavía): esta pantalla
  // YA estaba en pantalla completa, mostrando contenido con normalidad, y la perdió sola -- típicamente
  // porque en el panel de control alguien abrió el diálogo nativo de "elegir archivo" para subir un
  // fondo nuevo (ver MediaPicker en PrototipoWorshipFlow.jsx). Windows/Chrome a veces sacan de pantalla
  // completa a TODAS las ventanas de ese navegador cuando aparece un diálogo así en cualquiera de ellas,
  // sin que nadie haya tocado esta pantalla ni su contenido. Tapar todo con el aviso grande en ese caso
  // sería justo la interrupción que se quiere evitar -- acá se deja el contenido tal cual, visible, y
  // solo se ofrece un botón chico para recuperar la pantalla completa cuando convenga.
  const [fullscreenDroppedQuietly, setFullscreenDroppedQuietly] = useState(false);
  const everFullscreenRef = useRef(false);
  const idleTimerRef = useRef(null);
  // Dentro de OBS (fuente "Navegador") no hay nada que tocar: sin aviso de pantalla completa ni botón de salir.
  const [enTransmision] = useState(() => esFuenteDeTransmision());
  const [conConsola] = useState(() => { try { return !!window.opener; } catch { return false; } });

  // Las letras de los estilos animados se descargan al abrir la proyección, antes de que salga la primera diapositiva.
  useEffect(() => { precargarFuentesAnimacion(); }, []);
  useMantenerPantallaEncendida();
  // Esta pantalla no tiene sesión iniciada: la iglesia y el código secreto vienen del enlace
  // (/p/<iglesia>/<código>). Lo que está al aire llega por el canal local (misma computadora que la
  // consola) o por Supabase con el código, que vence al finalizar cada transmisión — ver useSesionPublica.
  const [enlace] = useState(() => leerPantallaDeUrl(window.location.pathname, window.location.search) || {});
  const { fila, vencido, iglesiaId } = useSesionPublica({ slug: enlace.slug || null, codigo: enlace.codigo || null });
  const live = fila
    ? { slide: fila.slide_actual, blanked: fila.blanked, liveStyle: fila.estilo_en_vivo || { theme: "stage", font: "elegante" } }
    : { slide: null, blanked: false, liveStyle: { theme: "stage", font: "elegante" } };

  // Avisa a la consola que esta pantalla está abierta (ver anunciarProyeccion): si no, la consola
  // muestra "La pantalla de proyección no está abierta". Con el enlace vencido no se anuncia.
  useEffect(() => (iglesiaId && !vencido ? anunciarProyeccion(iglesiaId) : undefined), [iglesiaId, vencido]);
  // Al finalizar el evento en la consola de esta computadora, esta ventana se cierra sola (ver
  // pedirCerrarProyeccion). Solo si la abrió la consola: un TV o equipo aparte se queda como está.
  useEffect(() => {
    if (!iglesiaId || typeof window === "undefined" || !window.opener) return undefined;
    return alPedirCerrarProyeccion(iglesiaId, () => { salirDePantallaCompleta(); window.close(); });
  }, [iglesiaId]);

  useEffect(() => {
    const resetIdle = () => {
      setCursorHidden(false);
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => setCursorHidden(true), CURSOR_IDLE_MS);
    };
    resetIdle();
    window.addEventListener("mousemove", resetIdle);
    window.addEventListener("touchstart", resetIdle); // esta pantalla no siempre tiene mouse (TV/tablet táctil)
    return () => { window.removeEventListener("mousemove", resetIdle); window.removeEventListener("touchstart", resetIdle); clearTimeout(idleTimerRef.current); };
  }, []);

  // Esta pantalla es deliberadamente de solo lectura, sin ningún botón ni navegación — pensada para un
  // dispositivo fijo junto al proyector que nunca debería necesitar interacción. Pero si un dispositivo
  // termina acá por error (ej. se instaló la PWA desde la URL ?screen=publico en vez de la del panel de
  // control), antes no había NINGUNA forma de salir desde la propia app — la única opción era desinstalar
  // y reinstalar. Este botón resuelve eso: se esconde solo junto con el cursor (igual que arriba), así
  // que la congregación nunca lo ve, pero aparece apenas alguien toca/mueve el mouse si lo necesita.
  const salirDePantallaPublica = () => {
    salirDePantallaCompleta();
    window.location.href = window.location.origin + "/";
  };

  // Se intenta pantalla completa apenas se monta: solo funciona donde el navegador la da sin clic. Abierta desde la
  // consola, ya la pidió antes el guion de index.html y la consola la acompaña (lib/delegarPantallaCompleta.js). Si no
  // entró, sale un aviso y un toque aquí sí cuenta siempre.
  // iPhone (2026-11-02): Safari en iPhone no permite pantalla completa para páginas web, así que el aviso
  // de "Toca para pantalla completa" nunca debe salir ahí — antes salía y, como tocarlo no hacía nada, se
  // quedaba tapando la proyección para siempre. Ver lib/pantallaCompleta.js.
  useEffect(() => {
    if (enTransmision || !soportaPantallaCompleta()) return undefined;
    const completa = conConsola ? ventanaCompleta : estaEnPantallaCompleta;
    // Abierta por la consola: el clic que falta se pide y se da allá (components/FaltaUnClic.jsx), así que en el proyector
    // no sale ningún letrero delante de la iglesia; solo queda el botón chico al mover el mouse (2026-12-26).
    const avisar = () => (conConsola ? setFullscreenDroppedQuietly(true) : setNeedsTapToFullscreen(true));
    if (completa()) everFullscreenRef.current = true;
    pedirPantallaCompleta();
    const checkTimer = setTimeout(() => { if (!completa()) avisar(); }, conConsola ? AVISO_SALE_CON_CONSOLA_MS : AVISO_SALE_MS);
    const onFsChange = () => {
      if (completa()) {
        everFullscreenRef.current = true;
        setNeedsTapToFullscreen(false);
        setFullscreenDroppedQuietly(false);
        return;
      }
      if (everFullscreenRef.current) {
        // A PROPÓSITO sin reintento automático acá (sí lo había en la primera versión de este arreglo,
        // 2026-10-04): aunque casi siempre falla por falta de gesto real, las pocas veces que SÍ
        // alcanzaba a funcionar la ventana de proyección saltaba al frente justo cuando el panel de
        // control estaba abriendo el diálogo nativo de "elegir archivo" (al subir un fondo) -- tapando
        // la pantalla de control y escondiendo ese diálogo detrás, viéndose como que "la app se puso en
        // negro y no deja hacer nada". Mejor esperar siempre al clic real en el botón de abajo.
        setFullscreenDroppedQuietly(true);
      } else {
        avisar();
      }
    };
    const dejar = (conConsola ? alCambiarVentanaCompleta : alCambiarPantallaCompleta)(onFsChange);
    return () => { clearTimeout(checkTimer); dejar(); };
  }, [enTransmision, conConsola]);

  // Las teclas de pasar diapositivas se le reenvían a la consola (ver lib/teclasProyeccion.js). Mientras todavía no ha
  // entrado en pantalla completa, la primera tecla es para eso (guion de index.html) y no pasa nada más.
  useEffect(() => {
    if (!conConsola) return undefined;
    const alTeclear = (e) => {
      if (!everFullscreenRef.current && !ventanaCompleta()) return;
      if (reenviarTecla(e, window.opener)) e.preventDefault();
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [conConsola]);

  useEffect(() => {
    if (!needsTapToFullscreen) return undefined;
    const t = setTimeout(() => { setNeedsTapToFullscreen(false); setFullscreenDroppedQuietly(true); }, AVISO_SE_QUITA_MS);
    return () => clearTimeout(t);
  }, [needsTapToFullscreen]);

  // Mientras falta la pantalla completa, tocar en cualquier parte la pide (un toque real sí lo permite).
  useEffect(() => {
    if (!needsTapToFullscreen) return undefined;
    const alTocar = () => { tapToFullscreen(); };
    window.addEventListener("pointerdown", alTocar);
    return () => window.removeEventListener("pointerdown", alTocar);
  }, [needsTapToFullscreen]); // eslint-disable-line react-hooks/exhaustive-deps

  // El aviso se quita con el toque aunque el navegador no conceda la pantalla completa: nunca debe
  // quedarse tapando la proyección.
  const tapToFullscreen = async () => {
    await pedirPantallaCompleta();
    setNeedsTapToFullscreen(false);
    setFullscreenDroppedQuietly(false);
  };

  return (
    <div style={{ height: "100vh", display: "flex", cursor: cursorHidden ? "none" : "default" }}>
      {vencido ? <EnlaceVencido tipo="proyeccion" /> : (
        <ProjectionPanel slide={live.slide} blanked={live.blanked} split={false} liveStyle={live.liveStyle}
          onEstadoVideo={(e) => enviarEstadoVideo(iglesiaId, enlace.codigo || null, { ...e, slideId: live.slide?.slideId || null })} />
      )}
      {!cursorHidden && !enTransmision && (
        <button
          onClick={salirDePantallaPublica}
          title="Salir de la pantalla de proyección"
          style={{ position: "fixed", top: 10, right: 10, width: 30, height: 30, borderRadius: "50%", background: "rgba(255,255,255,0.12)", border: "none", color: "rgba(255,255,255,0.55)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", zIndex: 1000 }}
        ><X size={15} /></button>
      )}
      {!vencido && fila?.practica && <MarcaPractica />}
      <AvisoIphone />
      {/* Aviso de pantalla completa (2026-11-15): antes era un cuadro oscuro que TAPABA toda la
          proyección hasta que alguien diera clic. En OBS (fuente "Navegador") nadie puede dar clic y la
          letra no se veía. Ahora es una etiqueta chica abajo que no tapa nada; tocar en CUALQUIER parte
          de la pantalla pide la pantalla completa (ver el efecto de arriba), y se quita sola. */}
      {needsTapToFullscreen && (
        <button
          onClick={tapToFullscreen}
          style={{ position: "fixed", left: "50%", bottom: 18, transform: "translateX(-50%)", maxWidth: "calc(100% - 32px)", background: "rgba(11,15,22,0.82)", color: "#fff", border: "1px solid rgba(255,255,255,0.18)", borderRadius: 24, padding: "9px 18px", cursor: "pointer", display: "flex", alignItems: "center", gap: 8, zIndex: 999, fontSize: 14, fontWeight: 700 }}
        >
          Toca la pantalla para ponerla completa
        </button>
      )}
      {/* A diferencia del aviso grande de arriba, este NO tapa el contenido -- la idea es justo que la
          congregación no note nada, solo quien esté junto al proyector/TV vea este botón chico (se
          esconde solo con el cursor, igual que "Salir") y lo toque si quiere recuperar la pantalla
          completa de verdad (sin él, el contenido se sigue viendo bien igual, solo con una franja fina
          de la ventana del navegador en vez de ocupar el monitor borde a borde). */}
      {!cursorHidden && fullscreenDroppedQuietly && (
        <button
          onClick={tapToFullscreen}
          title="Se perdió la pantalla completa sola — tocar para recuperarla"
          style={{ position: "fixed", bottom: 10, right: 10, fontSize: 11, fontWeight: 700, padding: "6px 12px", borderRadius: 20, background: "rgba(232,130,30,0.85)", color: "#16324F", border: "none", cursor: "pointer", zIndex: 1000 }}
        >
          Pantalla completa
        </button>
      )}
    </div>
  );
}
