// Audio del culto (pedido de Eldin, 2026-11-22): música de fondo que ponen los botones de un solo toque
// (ver lib/botonesRapidos.js) y el audio de una "diapositiva de audio" del orden del culto.
//
// - Suena en la COMPUTADORA DE LA CONSOLA (no en la pantalla de proyección): así Multimedia la controla
//   y la oye, y sale por la "Salida de audio de los videos" elegida en Ajustes (lib/salidaAudio.js),
//   que normalmente va a la consola de sonido.
// - Un solo reproductor: lo nuevo reemplaza a lo que sonaba, con un fundido corto para que no corte feo.
// - Sirve un archivo subido a la biblioteca o un enlace directo a un audio/video (.mp3, .m4a, .wav,
//   .ogg, .mp4). YouTube y Spotify no se pueden: no dejan reproducir su audio fuera de su página.
// - origen: "musica" (de un botón rápido, sigue sonando al cambiar de diapositiva) o "diapositiva"
//   (la consola la baja sola al pasar a otra cosa, salvo que la diapositiva diga "seguir sonando").
import { useEffect, useState } from "react";
import { aplicarSalidaAudio, escucharSalidaAudio } from "./salidaAudio.js";
import { idDeYoutube, inicioDeYoutube } from "./pistaCancion.js";

export const FUNDIDO_ENTRADA_MS = 1200;
export const FUNDIDO_SALIDA_MS = 3000;

// tipo: "archivo" (un <audio>) o "youtube" (reproductor de YouTube pequeñito, solo para oírlo; ver
// lib/pistaCancion.js). item: el elemento del culto de una pista de canción (origen "pista").
const VACIO = { url: null, nombre: "", origen: null, clave: null, item: null, tipo: null, sonando: false, volumen: 1, repetir: false, seguir: false, error: "", tiempo: 0, duracion: 0 };
let estado = { ...VACIO };
let el = null;
let fundido = null;
let alTerminar = null;
const oyentes = new Set();

function avisar(cambios) {
  estado = { ...estado, ...cambios };
  oyentes.forEach((fn) => fn(estado));
}

// Nombre legible de un enlace: "https://…/1700000-Himno_de_entrada.mp3" → "Himno de entrada".
export function nombreDeAudio(url) {
  if (!url) return "";
  if (idDeYoutube(url)) return "Video de YouTube";
  try {
    const ultimo = decodeURIComponent(new URL(url).pathname.split("/").pop() || "");
    const sinNumero = ultimo.replace(/^\d{10,}-/, "").replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[_-]+/g, " ").trim();
    return sinNumero || "Audio";
  } catch {
    return "Audio";
  }
}

// ¿Se puede reproducir este enlace aquí? { ok, texto } para avisar al pegarlo.
export function avisoEnlaceAudio(url) {
  const u = String(url || "").trim();
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) return { ok: false, texto: "Pega un enlace que empiece con https://" };
  if (/youtu\.?be|spotify\.com|music\.apple|soundcloud\.com/i.test(u)) return { ok: false, texto: "YouTube, Spotify y SoundCloud no dejan sacar su audio. Sube el archivo (MP3) desde tu equipo." };
  if (/drive\.google\.com/i.test(u)) return { ok: false, texto: "Google Drive no deja reproducir audio fuera de su página. Sube el archivo (MP3) desde tu equipo." };
  return { ok: true, texto: "Listo: se escuchará en la computadora de la consola." };
}

// Volumen en cada paso de un fundido (0 a 1). Separado para poder probarlo.
export function volumenEnFundido(desde, hasta, transcurridoMs, duracionMs) {
  if (duracionMs <= 0 || transcurridoMs >= duracionMs) return hasta;
  const t = Math.max(0, transcurridoMs) / duracionMs;
  return Math.min(1, Math.max(0, desde + (hasta - desde) * t));
}

// ---------- YouTube (solo el sonido) ----------
// El reproductor vive en un cuadrito fijo pegado al <body>, así sigue sonando aunque se cambie de
// pestaña en la consola. Fuera de pantalla mientras nadie lo muestra; la tarjeta de la pista lo pone
// encima de su espacio con anclarVideoPista().
let yt = null; // { player, listo, pendiente }
let ytVol = 1;
let ytApi = null;
let ytReloj = null;
let caja = null;

function cargarYoutubeApi() {
  if (typeof window === "undefined") return Promise.reject(new Error("sin ventana"));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!ytApi) {
    ytApi = new Promise((resolve, reject) => {
      const antes = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { try { antes?.(); } catch { /* nada */ } resolve(window.YT); };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      s.onerror = () => { ytApi = null; reject(new Error("No cargó YouTube")); };
      document.head.appendChild(s);
    });
  }
  return ytApi;
}

const FUERA = { left: "-10000px", top: "0px", width: "200px", height: "113px" };
function cajaYoutube() {
  if (caja || typeof document === "undefined") return caja;
  caja = document.createElement("div");
  caja.setAttribute("data-wf-pista-youtube", "");
  caja.setAttribute("aria-hidden", "true");
  Object.assign(caja.style, { position: "fixed", zIndex: "60", borderRadius: "8px", overflow: "hidden", pointerEvents: "none", background: "#000", ...FUERA });
  const dentro = document.createElement("div");
  caja.appendChild(dentro);
  document.body.appendChild(caja);
  return caja;
}

let ancla = null;
let quitarAncla = null;
function ponerCaja() {
  if (!caja) return;
  if (!ancla || !ancla.isConnected || estado.tipo !== "youtube") { Object.assign(caja.style, FUERA); return; }
  const r = ancla.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) { Object.assign(caja.style, FUERA); return; }
  Object.assign(caja.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
}

// La tarjeta de la pista pasa el espacio donde se ve el video de YouTube (o null al cerrarse).
export function anclarVideoPista(nodo) {
  quitarAncla?.();
  quitarAncla = null;
  ancla = nodo || null;
  if (ancla && typeof window !== "undefined") {
    const f = () => ponerCaja();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(f) : null;
    ro?.observe(ancla);
    window.addEventListener("resize", f);
    document.addEventListener("scroll", f, true);
    const reloj = setInterval(f, 700); // por si el diseño se mueve sin avisar
    quitarAncla = () => { ro?.disconnect(); window.removeEventListener("resize", f); document.removeEventListener("scroll", f, true); clearInterval(reloj); };
  }
  ponerCaja();
}

function relojYoutube(encender) {
  if (ytReloj) { clearInterval(ytReloj); ytReloj = null; }
  if (!encender) return;
  ytReloj = setInterval(() => {
    const p = yt?.listo ? yt.player : null;
    if (!p || estado.tipo !== "youtube") return;
    const tiempo = Number(p.getCurrentTime?.()) || 0;
    const duracion = Number(p.getDuration?.()) || 0;
    if (Math.abs(tiempo - estado.tiempo) >= 0.4 || duracion !== estado.duracion) avisar({ tiempo, duracion });
  }, 500);
}

function alTerminarAlgo() {
  const fn = alTerminar;
  alTerminar = null;
  relojYoutube(false);
  avisar({ ...VACIO, volumen: estado.volumen });
  ponerCaja();
  fn?.();
}

function youtubeCambio(e) {
  const YT = window.YT;
  if (estado.tipo !== "youtube") return;
  if (e.data === YT.PlayerState.PLAYING) {
    // Sin subtítulos automáticos (Eldin, 2026-12-03).
    try { yt.player.unloadModule?.("captions"); yt.player.unloadModule?.("cc"); } catch { /* nada */ }
    avisar({ sonando: true, error: "" }); relojYoutube(true);
  }
  else if (e.data === YT.PlayerState.PAUSED) avisar({ sonando: false });
  else if (e.data === YT.PlayerState.ENDED) {
    if (estado.repetir) { yt.player.seekTo(inicioDeYoutube(estado.url), true); yt.player.playVideo(); }
    else { yt.player.stopVideo?.(); alTerminarAlgo(); }
  }
}

function youtubeError() {
  if (estado.tipo !== "youtube") return;
  avisar({ sonando: false, error: "Este video de YouTube no se deja reproducir fuera de YouTube (o ya no existe). Prueba con otro enlace o sube el MP3." });
}

function arrancarYoutube(url) {
  const id = idDeYoutube(url);
  const inicio = inicioDeYoutube(url);
  const c = cajaYoutube();
  if (!id || !c) return;
  if (yt?.listo) {
    yt.player.setVolume(0);
    yt.player.loadVideoById({ videoId: id, startSeconds: inicio });
    return;
  }
  if (yt) { yt.pendiente = { id, inicio }; return; }
  yt = { player: null, listo: false, pendiente: { id, inicio } };
  cargarYoutubeApi().then((YT) => {
    const destino = c.firstChild;
    yt.player = new YT.Player(destino, {
      width: "100%", height: "100%", videoId: yt.pendiente.id,
      playerVars: { autoplay: 0, controls: 0, disablekb: 1, playsinline: 1, rel: 0, modestbranding: 1, fs: 0, iv_load_policy: 3, cc_load_policy: 0, start: yt.pendiente.inicio },
      events: {
        onReady: () => {
          yt.listo = true;
          const p = yt.pendiente;
          yt.pendiente = null;
          // Si mientras cargaba ya se quitó o se cambió a un archivo, no se arranca.
          if (estado.tipo !== "youtube" || !p) return;
          yt.player.setVolume(Math.round(ytVol * 100));
          yt.player.loadVideoById({ videoId: idDeYoutube(estado.url) || p.id, startSeconds: inicioDeYoutube(estado.url) });
        },
        onStateChange: youtubeCambio,
        onError: youtubeError,
      },
    });
  }).catch(() => {
    yt = null;
    if (estado.tipo === "youtube") avisar({ sonando: false, error: "No se pudo cargar YouTube. Revisa el internet o sube el MP3." });
  });
}

// ---------- Lo común a los dos reproductores ----------
function volumenActual() {
  return estado.tipo === "youtube" ? ytVol : el ? el.volume : 0;
}
function ponerVolumen(v) {
  if (estado.tipo === "youtube") {
    ytVol = v;
    if (yt?.listo) yt.player.setVolume(Math.round(v * 100));
  } else if (el) el.volume = v;
}
function enPausa() {
  if (estado.tipo === "youtube") return !estado.sonando;
  return !el || el.paused;
}

function pararFundido() {
  if (fundido) { clearInterval(fundido); fundido = null; }
}

function fundir(hasta, ms, alAcabar) {
  pararFundido();
  if (!estado.url) { alAcabar?.(); return; }
  const desde = volumenActual();
  const inicio = Date.now();
  fundido = setInterval(() => {
    const v = volumenEnFundido(desde, hasta, Date.now() - inicio, ms);
    ponerVolumen(v);
    if (v === hasta) { pararFundido(); alAcabar?.(); }
  }, 50);
}

function reproductor() {
  if (el || typeof Audio === "undefined") return el;
  el = new Audio();
  el.preload = "auto";
  el.addEventListener("play", () => { if (estado.tipo === "archivo") avisar({ sonando: true, error: "" }); });
  el.addEventListener("pause", () => { if (estado.tipo === "archivo") avisar({ sonando: false }); });
  el.addEventListener("ended", () => { if (estado.tipo === "archivo") alTerminarAlgo(); });
  el.addEventListener("timeupdate", () => {
    if (estado.tipo !== "archivo") return;
    const tiempo = el.currentTime || 0;
    if (Math.abs(tiempo - estado.tiempo) >= 0.4) avisar({ tiempo });
  });
  el.addEventListener("loadedmetadata", () => { if (estado.tipo === "archivo") avisar({ duracion: Number.isFinite(el.duration) ? el.duration : 0 }); });
  el.addEventListener("error", () => { if (estado.tipo === "archivo" && el?.getAttribute("src")) avisar({ sonando: false, error: "No se pudo reproducir este audio. Revisa el enlace o vuelve a subir el archivo." }); });
  aplicarSalidaAudio(el);
  escucharSalidaAudio((salida) => aplicarSalidaAudio(el, salida));
  return el;
}

function soltar() {
  pararFundido();
  alTerminar = null;
  if (el) { el.pause(); if (el.getAttribute("src")) { el.removeAttribute("src"); el.load(); } }
  relojYoutube(false);
  if (yt?.listo) { try { yt.player.stopVideo(); } catch { /* nada */ } }
  if (yt) yt.pendiente = null;
}

// Pone un audio (archivo o, para las pistas, YouTube). Si ya suena el mismo (misma clave), no lo vuelve
// a empezar.
export function reproducirAudio({ url, nombre = "", origen = "musica", clave = null, item = null, repetir = false, seguir = false, onTerminar = null }) {
  if (!url) return;
  const claveFinal = clave || `${origen}|${url}`;
  const tipo = idDeYoutube(url) ? "youtube" : "archivo";
  if (estado.clave === claveFinal && estado.url === url && !enPausa()) { alTerminar = onTerminar; return; }
  if (tipo === "archivo" && !reproductor()) return;
  const arrancar = () => {
    soltar();
    alTerminar = onTerminar;
    avisar({ url, nombre: nombre || nombreDeAudio(url), origen, clave: claveFinal, item, tipo, repetir: !!repetir, seguir: !!seguir, error: "", sonando: false, tiempo: 0, duracion: 0 });
    ponerCaja();
    if (tipo === "youtube") {
      ytVol = 0;
      arrancarYoutube(url);
    } else {
      el.src = url;
      el.loop = !!repetir;
      el.volume = 0;
      const p = el.play();
      if (p && typeof p.catch === "function") p.catch(() => avisar({ sonando: false, error: "El navegador no dejó empezar el audio. Toca ▶ para reproducirlo." }));
    }
    fundir(estado.volumen, FUNDIDO_ENTRADA_MS);
  };
  // Lo que sonaba se va rápido (medio segundo) antes de que entre lo nuevo.
  if (estado.url && !enPausa()) fundir(0, 500, arrancar);
  else arrancar();
}

function vaciar() {
  soltar();
  avisar({ ...VACIO, volumen: estado.volumen });
  ponerCaja();
}

// Baja el volumen poco a poco y lo detiene.
export function bajarAudio(ms = FUNDIDO_SALIDA_MS) {
  if (!estado.url) return;
  alTerminar = null;
  if (enPausa()) { vaciar(); return; }
  fundir(0, ms, vaciar);
}

export function detenerAudio() {
  if (!estado.url) return;
  vaciar();
}

export function pausarAudio() {
  pararFundido();
  if (estado.tipo === "youtube") {
    if (yt?.listo) yt.player.pauseVideo();
    else if (yt) yt.pendiente = null; // todavía cargando: que no arranque
    avisar({ sonando: false });
  } else el?.pause();
}

export function reanudarAudio() {
  if (!estado.url) return;
  if (estado.tipo === "youtube") {
    ponerVolumen(estado.volumen);
    if (yt?.listo) yt.player.playVideo();
    else arrancarYoutube(estado.url);
    return;
  }
  if (!el) return;
  el.volume = estado.volumen;
  const p = el.play();
  if (p && typeof p.catch === "function") p.catch(() => {});
}

// Salta a un segundo de lo que suena (la barra de avance de la pista).
export function irAlSegundo(seg) {
  const s = Math.max(0, Number(seg) || 0);
  if (!estado.url) return;
  if (estado.tipo === "youtube") { if (yt?.listo) yt.player.seekTo(s, true); }
  else if (el) el.currentTime = s;
  avisar({ tiempo: s });
}

// Cambia "repetir" de lo que ya suena.
export function setRepetirAudio(v) {
  if (!estado.url) return;
  if (estado.tipo === "archivo" && el) el.loop = !!v;
  avisar({ repetir: !!v });
}

export function setVolumenAudio(v) {
  const vol = Math.min(1, Math.max(0, Number(v) || 0));
  pararFundido();
  ponerVolumen(vol);
  avisar({ volumen: vol });
}

export function estadoAudio() { return estado; }

export function escucharAudio(fn) {
  oyentes.add(fn);
  return () => oyentes.delete(fn);
}

export function useAudioCulto() {
  const [e, setE] = useState(estado);
  useEffect(() => escucharAudio(setE), []);
  return e;
}

// Borrador de una diapositiva de audio nueva (texto vacío, fondo de Estilo).
export function nuevaDiapositivaAudio() {
  return { title: "", subtitle: "", name: "", bg: "#1B2029", bgType: "color", videoUrl: "", imageUrl: "", audio: { url: "", nombre: "", alTerminar: "quedarse", repetir: false, seguir: false } };
}

// ¿Esta diapositiva/ítem trae audio?
export function tieneAudio(x) {
  return !!x && !!x.audio && typeof x.audio.url === "string" && !!x.audio.url;
}

// Clave de la diapositiva de audio que suena. Va por ELEMENTO del culto, no por cada parte: si el texto
// de un audio se divide en varias diapositivas ("id~parte"), pasar de una a otra no debe volver a empezar
// el audio (2026-12-05). Mismo audio en el mismo elemento = misma clave = sigue sonando.
export function claveDiapositivaAudio(slideId, url) {
  const elemento = String(slideId || "").split("~")[0];
  return `diapositiva|${elemento}|${url}`;
}
