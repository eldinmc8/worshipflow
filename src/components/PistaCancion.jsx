// Pista de una canción (pedido de Eldin, 2026-12-03) — ver lib/pistaCancion.js.
// EditorPista: en Datos de la canción, subir un MP3 o pegar un enlace (también YouTube).
// TarjetaPista: el mini reproductor de la consola (play, pausa, barra de avance, volumen,
// "Arrancar sola" y "Repetir").
import { useEffect, useRef, useState } from "react";
import { Music, Play, Pause, Square, Repeat, Zap, Trash2, Lock } from "lucide-react";
import { MediaPicker } from "../pantallas/ventanas.jsx";
import { inputStyle } from "../pantallas/compartido.jsx";
import { avisoEnlacePista, esYoutube, normalizarPista, clavePista, formatoTiempo } from "../lib/pistaCancion.js";
import {
  useAudioCulto, reproducirAudio, pausarAudio, reanudarAudio, bajarAudio, setVolumenAudio,
  irAlSegundo, setRepetirAudio, anclarVideoPista, nombreDeAudio,
} from "../lib/audioCulto.js";

const VERDE = "#1F8A73";
const enlaceBtn = { background: "none", border: "none", padding: 0, fontSize: 12, fontWeight: 600, color: "#2F5FA8", cursor: "pointer", fontFamily: "inherit" };

function Interruptor({ activo, onCambiar, Icono, texto, ayuda, disabled = false }) {
  return (
    <button type="button" role="switch" aria-checked={activo} onClick={() => onCambiar(!activo)} disabled={disabled} title={ayuda}
      style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, padding: "6px 11px", borderRadius: 16, border: "none", cursor: disabled ? "default" : "pointer", fontFamily: "inherit",
        background: activo ? VERDE : "var(--wf-hover)", color: activo ? "#fff" : "var(--wf-text)", opacity: disabled ? 0.6 : 1 }}>
      <Icono size={13} /> {texto}
    </button>
  );
}

export function EditorPista({ iglesiaId, pista, onChange }) {
  const p = pista && typeof pista === "object" ? pista : null;
  const [enlace, setEnlace] = useState(() => !!p?.url && !/\/fondos-en-vivo\//.test(p.url));
  const url = p?.url || "";
  const aviso = enlace && url ? avisoEnlacePista(url) : null;
  const cambiar = (cambios) => {
    const nueva = { url: "", nombre: "", autoplay: false, repetir: false, ...(p || {}), ...cambios };
    onChange(nueva.url ? nueva : null);
  };
  return (
    <div>
      <div style={{ fontSize: 12.5, color: "var(--wf-muted)", marginBottom: 10, lineHeight: 1.45 }}>
        Para cuando se canta con pista (no con la banda en vivo). En la consola, Multimedia le da play y pasa la letra aparte. Suena en la computadora de la consola.
      </div>
      {!enlace ? (
        <>
          <MediaPicker iglesiaId={iglesiaId} tipo="audio" value={url} onChange={(u) => cambiar({ url: u, nombre: p?.nombre || nombreDeAudio(u) })} color={VERDE} />
          <button type="button" onClick={() => { setEnlace(true); if (url) onChange(null); }} style={{ ...enlaceBtn, marginTop: 8 }}>Mejor pegar un enlace (YouTube o MP3)</button>
        </>
      ) : (
        <>
          <input inputMode="url" placeholder="Enlace de YouTube o de un .mp3" value={url} onChange={(e) => cambiar({ url: e.target.value.trim() })} style={{ ...inputStyle, fontSize: 16, minHeight: 44, marginBottom: 6 }} />
          {aviso && <div style={{ fontSize: 11.5, fontWeight: 600, color: aviso.ok ? VERDE : "#C23B32", marginBottom: 6, lineHeight: 1.4 }}>{aviso.texto}</div>}
          <button type="button" onClick={() => { setEnlace(false); if (url) onChange(null); }} style={enlaceBtn}>Mejor subir el archivo desde mi equipo</button>
        </>
      )}
      {url && avisoEnlacePista(url)?.ok && (
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
          <input value={p?.nombre || ""} onChange={(e) => cambiar({ nombre: e.target.value })} placeholder="Nombre de la pista (opcional)" aria-label="Nombre de la pista" style={{ ...inputStyle, fontSize: 16, minHeight: 44 }} />
          {!esYoutube(url) && <audio controls preload="none" src={url} style={{ width: "100%", height: 36 }} />}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <Interruptor activo={!!p?.autoplay} onCambiar={(v) => cambiar({ autoplay: v })} Icono={Zap} texto="Arrancar sola" ayuda="Empieza a sonar sola cuando la canción sale al aire" />
            <Interruptor activo={!!p?.repetir} onCambiar={(v) => cambiar({ repetir: v })} Icono={Repeat} texto="Repetir" ayuda="Al terminar vuelve a empezar" />
          </div>
          <button type="button" onClick={() => onChange(null)} style={{ ...enlaceBtn, color: "#C23B32", display: "flex", alignItems: "center", gap: 5, alignSelf: "flex-start" }}><Trash2 size={13} /> Quitar la pista</button>
        </div>
      )}
    </div>
  );
}

// Mini reproductor de la consola para la pista de UNA canción del culto (itemId = su lugar en el orden).
export function TarjetaPista({ cancion, itemId, onGuardarPista = null, permitido = true, onSinPlan = null }) {
  const pista = normalizarPista(cancion?.pista);
  const a = useAudioCulto();
  const cajaVideo = useRef(null);
  const clave = pista ? clavePista(itemId, pista.url) : null;
  const activa = !!clave && a.clave === clave;
  const yt = pista ? esYoutube(pista.url) : false;
  const [arrastre, setArrastre] = useState(null);

  useEffect(() => {
    if (!activa || !yt) return undefined;
    anclarVideoPista(cajaVideo.current);
    return () => anclarVideoPista(null);
  }, [activa, yt]);

  if (!pista) return null;
  const nombre = pista.nombre || nombreDeAudio(pista.url);
  const tocar = () => {
    if (!permitido) { onSinPlan?.(); return; }
    if (activa) { if (a.sonando) pausarAudio(); else reanudarAudio(); return; }
    reproducirAudio({ url: pista.url, nombre, origen: "pista", clave, item: itemId, repetir: pista.repetir });
  };
  const guardar = (cambios) => onGuardarPista?.(cancion.id, { ...pista, ...cambios });
  const boton = { width: 34, height: 34, borderRadius: 17, border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };
  const tiempo = arrastre ?? (activa ? a.tiempo : 0);
  const duracion = activa ? a.duracion : 0;

  return (
    <div role="group" aria-label={`Pista de ${cancion.title}`} data-testid="tarjeta-pista"
      style={{ background: "color-mix(in srgb, #1F8A73 12%, var(--wf-card))", borderRadius: 14, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 8, flexShrink: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        <Music size={14} color={VERDE} style={{ flexShrink: 0 }} />
        <span style={{ fontSize: 11, fontWeight: 800, color: VERDE, letterSpacing: 0.4, flexShrink: 0 }}>PISTA</span>
        <span title={nombre} style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 700, color: "var(--wf-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nombre}</span>
        {!permitido && <Lock size={13} color="var(--wf-muted)" />}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {yt && activa && <div ref={cajaVideo} aria-hidden title="Solo se oye: este video no sale en la pantalla" style={{ width: 80, height: 45, borderRadius: 8, background: "#000", flexShrink: 0 }} />}
        <button type="button" onClick={tocar} aria-label={activa && a.sonando ? "Pausar la pista" : "Reproducir la pista"} title={activa && a.sonando ? "Pausar" : "Reproducir"}
          style={{ ...boton, background: VERDE, color: "#fff" }}>{activa && a.sonando ? <Pause size={16} /> : <Play size={16} />}</button>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
          <input type="range" min={0} max={Math.max(1, duracion)} step={0.5} value={Math.min(tiempo, Math.max(1, duracion))} disabled={!activa || !duracion}
            aria-label="Avance de la pista"
            onChange={(e) => setArrastre(Number(e.target.value))}
            onPointerUp={() => { if (arrastre != null) { irAlSegundo(arrastre); setArrastre(null); } }}
            onKeyUp={() => { if (arrastre != null) { irAlSegundo(arrastre); setArrastre(null); } }}
            style={{ width: "100%", accentColor: VERDE }} />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5, color: "var(--wf-muted)", fontVariantNumeric: "tabular-nums" }}>
            <span>{formatoTiempo(tiempo)}</span><span>{duracion ? formatoTiempo(duracion) : "--:--"}</span>
          </div>
        </div>
        {activa && (
          <button type="button" onClick={() => bajarAudio()} title="Bajar poco a poco y parar" aria-label="Bajar la pista poco a poco y pararla"
            style={{ ...boton, width: "auto", padding: "0 10px", background: "var(--wf-hover)", color: "var(--wf-text)", fontSize: 11.5, fontWeight: 800, gap: 4, fontFamily: "inherit" }}><Square size={11} /> Bajar</button>
        )}
      </div>
      {activa && a.error && <div style={{ fontSize: 11.5, fontWeight: 600, color: "#C23B32", lineHeight: 1.35 }}>{a.error}</div>}
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <Interruptor activo={pista.autoplay} onCambiar={(v) => guardar({ autoplay: v })} Icono={Zap} texto="Arrancar sola" disabled={!onGuardarPista}
          ayuda="Empieza a sonar sola cuando la canción sale al aire (se guarda en la canción)" />
        <Interruptor activo={activa ? a.repetir : pista.repetir} onCambiar={(v) => { guardar({ repetir: v }); if (activa) setRepetirAudio(v); }} Icono={Repeat} texto="Repetir" disabled={!onGuardarPista && !activa}
          ayuda="Al terminar vuelve a empezar (se guarda en la canción)" />
        <div style={{ flex: 1 }} />
        {activa && <input type="range" min={0} max={1} step={0.05} value={a.volumen} onChange={(e) => setVolumenAudio(e.target.value)} aria-label="Volumen de la pista" title="Volumen" style={{ width: 70, accentColor: VERDE }} />}
      </div>
      {yt && <div style={{ fontSize: 10.5, color: "var(--wf-faint)", lineHeight: 1.35 }}>De YouTube solo se oye el sonido; la pantalla sigue con la letra. Sale por la salida de sonido normal de la computadora.</div>}
    </div>
  );
}
