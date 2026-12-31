import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Music, X, Send, Maximize2, Minimize2 } from "lucide-react";
import { acordeEn } from "../lib/preferencias.js";
import {
  TONALIDADES, ACORDE_REPITE_MS, acordesParaPanel, tonoDeLista, leerAcordeEscrito, mensajeAcorde, hayAcorde,
  acordeVisible, acordeParaMi,
} from "../lib/acordesEnVivo.js";

// Acordes en vivo (Eldin, 2026-12-30). Quien dirige a los músicos toca un acorde en su pantalla y a los
// demás les sale en grande. Ver src/lib/acordesEnVivo.js.

const FUENTE_ACORDE = "'JetBrains Mono', ui-monospace, monospace";

// Toda la lógica para SongView: lo que manda quien dirige y lo que recibe cada músico.
export function useAcordesEnVivo({ espejo, soyLider, liderId, deviceId, miNombre, tonoCancion }) {
  // ---- Quien dirige ----
  const [tono, setTono] = useState(() => tonoDeLista(tonoCancion) || "C");
  const [enviado, setEnviado] = useState({ ahora: null, sigue: null, seq: 0 });
  const [avisarSiguiente, setAvisarSiguiente] = useState(false);
  const enviadoRef = useRef(enviado);
  enviadoRef.current = enviado;
  const datosRef = useRef({});
  datosRef.current = { espejo, deviceId, miNombre, tono, soyLider };
  // Si cambia el tono del canto (alguien lo cambió en el setlist), el panel lo sigue.
  useEffect(() => { const t = tonoDeLista(tonoCancion); if (t) setTono(t); }, [tonoCancion]);

  const mandar = useCallback((sig) => {
    const d = datosRef.current;
    enviadoRef.current = sig;
    setEnviado(sig);
    d.espejo?.enviarAcorde(mensajeAcorde({ lider: d.deviceId, nombre: d.miNombre, ahora: sig.ahora, sigue: sig.sigue, seq: sig.seq, tono: d.tono }));
  }, []);
  const tocar = useCallback((acorde) => {
    const e = enviadoRef.current;
    if (datosRef.current.avisar) {
      mandar({ ...e, sigue: acorde, seq: e.seq + 1 });
    } else {
      mandar({ ahora: acorde, sigue: null, seq: e.seq + 1 });
    }
  }, [mandar]);
  datosRef.current.avisar = avisarSiguiente;
  const cambiarYa = useCallback(() => {
    const e = enviadoRef.current;
    if (e.sigue) mandar({ ahora: e.sigue, sigue: null, seq: e.seq + 1 });
  }, [mandar]);
  const quitar = useCallback(() => {
    const e = enviadoRef.current;
    if (hayAcorde(e)) mandar({ ahora: null, sigue: null, seq: e.seq + 1 });
  }, [mandar]);

  // Repetirlo cada pocos segundos: así lo ve quien abre la canción después, y si quien dirige se va,
  // en los demás se esconde solo.
  const activo = soyLider && hayAcorde(enviado);
  useEffect(() => {
    if (!activo) return undefined;
    const id = setInterval(() => {
      const d = datosRef.current;
      const e = enviadoRef.current;
      d.espejo?.enviarAcorde(mensajeAcorde({ lider: d.deviceId, nombre: d.miNombre, ahora: e.ahora, sigue: e.sigue, seq: e.seq, tono: d.tono }));
    }, ACORDE_REPITE_MS);
    return () => clearInterval(id);
  }, [activo]);
  // Deja de dirigir o sale de la canción: se quita de las pantallas de los demás.
  useEffect(() => {
    if (soyLider) return undefined;
    if (hayAcorde(enviadoRef.current)) setEnviado({ ahora: null, sigue: null, seq: enviadoRef.current.seq + 1 });
    return undefined;
  }, [soyLider]);
  useEffect(() => () => {
    const d = datosRef.current;
    if (d.soyLider && hayAcorde(enviadoRef.current)) d.espejo?.enviarAcorde(mensajeAcorde({ lider: d.deviceId, seq: enviadoRef.current.seq + 1 }));
  }, []);

  // ---- Cada músico ----
  const [recibido, setRecibido] = useState(() => espejo?.ultimoAcorde?.() || null);
  useEffect(() => {
    if (!espejo?.escucharAcorde) return undefined;
    return espejo.escucharAcorde((payload) => setRecibido({ payload, recibidoEn: Date.now() }));
  }, [espejo]);
  // Revisar cada 2 s si sigue llegando (si quien dirige perdió la señal, se esconde solo).
  const [, revisar] = useState(0);
  const hayRecibido = hayAcorde(recibido?.payload);
  useEffect(() => {
    if (!hayRecibido) return undefined;
    const id = setInterval(() => revisar((t) => t + 1), 2000);
    return () => clearInterval(id);
  }, [hayRecibido]);
  const visible = !soyLider && !!recibido && acordeVisible(recibido.payload, { liderId, deviceId, recibidoEn: recibido.recibidoEn });

  return {
    lider: { tono, setTono, enviado, tocar, cambiarYa, quitar, avisarSiguiente, setAvisarSiguiente },
    musico: { visible, acorde: visible ? recibido.payload : null },
  };
}

// ---------------- Lo que ven los músicos ----------------
// Tres tamaños, que cada músico elige y su equipo recuerda (Eldin, 2026-12-31: "¿podría aparecer en toda
// la pantalla?"): toda la pantalla (lo primero que sale), una franja arriba para seguir viendo la letra, o
// una pastilla pequeña en la esquina.
const CLAVE_TAMANO = "wf_acordes_vivo_tamano";
const TAMANOS = ["completa", "franja", "chico"];
function leerTamano() {
  try { const t = localStorage.getItem(CLAVE_TAMANO); return TAMANOS.includes(t) ? t : "completa"; } catch { return "completa"; }
}
// Que el acorde quepa a lo ancho: una letra de la fuente mide ~0.6 de su alto.
const tamanoAcorde = (texto, maxVw, maxVh) => `min(${Math.min(maxVw, Math.floor(150 / Math.max(1, String(texto || "").length)))}vw, ${maxVh}vh)`;

export function AcordeParaMusicos({ acorde, semitonos = 0, tonoLectura = null }) {
  const [tamano, setTamano] = useState(leerTamano);
  const cambiarTamano = (t) => { setTamano(t); try { localStorage.setItem(CLAVE_TAMANO, t); } catch { /* sin storage */ } };
  if (!acorde) return null;
  const ahora = acordeParaMi(acorde.ahora, semitonos, tonoLectura);
  const sigue = acordeParaMi(acorde.sigue, semitonos, tonoLectura);
  const suena = semitonos && acorde.ahora ? acorde.ahora : null;
  const nombre = acorde.nombre || "Quien dirige";
  const textoAhora = acordeEn(ahora) || "—";
  const botonClaro = { border: "none", borderRadius: 16, padding: "12px 16px", fontSize: 15, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", background: "rgba(255,255,255,0.14)", color: "#fff", display: "flex", alignItems: "center", gap: 8 };
  if (tamano === "chico") {
    return createPortal(
      <button type="button" className="wf-toque" onClick={() => cambiarTamano("completa")} aria-label={`Acorde de ${nombre}: ${ahora || "—"}. Ver en grande`}
        style={{ position: "fixed", top: "calc(10px + env(safe-area-inset-top))", right: 12, zIndex: 65, display: "flex", alignItems: "center", gap: 8, background: "var(--wf-brand-primary, #16324F)", color: "#fff", border: "none", borderRadius: 16, padding: "8px 12px", boxShadow: "0 6px 18px rgba(22,50,79,0.3)", cursor: "pointer", fontFamily: "inherit" }}>
        <Music size={15} color="var(--wf-brand-accent, #E8821E)" />
        <span key={acorde.seq} style={{ fontFamily: FUENTE_ACORDE, fontSize: 24, fontWeight: 700, color: "var(--wf-brand-accent, #E8821E)", animation: "wfAcordeEntra .35s ease" }}>{textoAhora}</span>
        {sigue && <span style={{ fontSize: 12, fontWeight: 700, opacity: 0.8 }}>→ {acordeEn(sigue)}</span>}
        <Maximize2 size={14} style={{ opacity: 0.7 }} />
      </button>,
      document.body,
    );
  }
  if (tamano === "completa") {
    return createPortal(
      <div role="status" aria-live="polite" aria-label={`${nombre} toca ${ahora || ""}${sigue ? `, sigue ${sigue}` : ""}`}
        style={{ position: "fixed", inset: 0, zIndex: 65, background: "var(--wf-brand-primary, #16324F)", color: "#fff", display: "flex", flexDirection: "column", boxSizing: "border-box", padding: "calc(16px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom))" }}>
        <div style={{ fontSize: 18, fontWeight: 700, opacity: 0.85, textAlign: "center" }}>{nombre} toca</div>
        <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "2vh" }}>
          <span key={acorde.seq} style={{ fontFamily: FUENTE_ACORDE, fontSize: tamanoAcorde(textoAhora, 42, 42), lineHeight: 1, fontWeight: 700, color: "var(--wf-brand-accent, #E8821E)", letterSpacing: "-0.04em", whiteSpace: "nowrap", animation: "wfAcordeEntra .35s ease" }}>
            {textoAhora}
          </span>
          {sigue && (
            <span style={{ display: "flex", alignItems: "baseline", gap: 12, fontWeight: 700 }}>
              <span style={{ fontSize: "min(5vw, 3.5vh)", opacity: 0.75 }}>Sigue</span>
              <span style={{ fontFamily: FUENTE_ACORDE, fontSize: tamanoAcorde(acordeEn(sigue), 16, 14), lineHeight: 1 }}>{acordeEn(sigue)}</span>
            </span>
          )}
          {suena && <span style={{ fontSize: 15, fontWeight: 600, opacity: 0.75 }}>Para tu instrumento · la banda suena en {acordeEn(suena)}</span>}
        </div>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <button type="button" className="wf-toque" onClick={() => cambiarTamano("franja")} style={botonClaro}><ChevronDown size={18} style={{ transform: "rotate(180deg)" }} /> Ver la letra</button>
          <button type="button" className="wf-toque" onClick={() => cambiarTamano("chico")} style={botonClaro}><Minimize2 size={16} /> Hacer pequeño</button>
        </div>
      </div>,
      document.body,
    );
  }
  return createPortal(
    <div role="status" aria-live="polite" aria-label={`${nombre} toca ${ahora || ""}${sigue ? `, sigue ${sigue}` : ""}`}
      style={{ position: "fixed", top: "calc(8px + env(safe-area-inset-top))", left: 10, right: 10, zIndex: 65, margin: "0 auto", maxWidth: 560, boxSizing: "border-box", background: "var(--wf-brand-primary, #16324F)", color: "#fff", borderRadius: 22, padding: "8px 10px 10px 16px", boxShadow: "0 10px 30px rgba(22,50,79,0.35)", display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, opacity: 0.8, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{nombre} toca</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 16, flexWrap: "wrap" }}>
          <span key={acorde.seq} style={{ fontFamily: FUENTE_ACORDE, fontSize: "clamp(56px, 15vw, 112px)", lineHeight: 1, fontWeight: 700, color: "var(--wf-brand-accent, #E8821E)", letterSpacing: "-0.03em", animation: "wfAcordeEntra .35s ease" }}>
            {textoAhora}
          </span>
          {sigue && (
            <span style={{ display: "flex", alignItems: "baseline", gap: 6, fontWeight: 700 }}>
              <span style={{ fontSize: 13, opacity: 0.75 }}>Sigue</span>
              <span style={{ fontFamily: FUENTE_ACORDE, fontSize: "clamp(26px, 7vw, 44px)", lineHeight: 1 }}>{acordeEn(sigue)}</span>
            </span>
          )}
        </div>
        {suena && <div style={{ fontSize: 12, fontWeight: 600, opacity: 0.75, marginTop: 2 }}>Para tu instrumento · la banda suena en {acordeEn(suena)}</div>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, alignSelf: "flex-start", flexShrink: 0 }}>
        <button type="button" onClick={() => cambiarTamano("completa")} aria-label="Toda la pantalla" title="Toda la pantalla"
          style={{ width: 40, height: 40, borderRadius: 20, border: "none", background: "rgba(255,255,255,0.12)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          <Maximize2 size={18} />
        </button>
        <button type="button" onClick={() => cambiarTamano("chico")} aria-label="Hacer más pequeño" title="Hacer más pequeño"
          style={{ width: 40, height: 40, borderRadius: 20, border: "none", background: "rgba(255,255,255,0.12)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          <Minimize2 size={18} />
        </button>
      </div>
    </div>,
    document.body,
  );
}

// ---------------- Lo que ve quien dirige ----------------
const pastilla = { border: "none", borderRadius: 12, padding: "8px 12px", fontSize: 13, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" };

export function PanelAcordesEnVivo({ tono, onTono, enviado, avisarSiguiente, onAvisarSiguiente, onTocar, onCambiarYa, onQuitar, onCerrar }) {
  const [otro, setOtro] = useState("");
  const [errorOtro, setErrorOtro] = useState(false);
  const grupos = acordesParaPanel(tono);
  const [triadas, ...resto] = grupos;
  const mandarOtro = () => {
    const a = leerAcordeEscrito(otro);
    if (!a) { setErrorOtro(true); return; }
    setErrorOtro(false);
    setOtro("");
    onTocar(a);
  };
  const boton = (a, grande) => {
    const esAhora = enviado.ahora === a.chord;
    const esSigue = enviado.sigue === a.chord;
    return (
      <button key={`${a.grado}-${a.chord}`} type="button" className="wf-toque" onClick={() => onTocar(a.chord)} aria-pressed={esAhora}
        aria-label={`${a.chord}${esAhora ? " (lo están viendo)" : esSigue ? " (sigue)" : ""}`}
        style={{
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2,
          minHeight: grande ? 74 : 52, padding: grande ? "8px 4px" : "6px 4px", borderRadius: grande ? 18 : 14, cursor: "pointer", fontFamily: "inherit",
          background: esAhora ? "var(--wf-brand-accent, #E8821E)" : "var(--wf-bg, #F4F6FA)",
          color: esAhora ? "var(--wf-on-brand-accent, #16324F)" : "var(--wf-text)",
          border: esSigue ? "2px dashed var(--wf-brand-accent, #E8821E)" : esAhora ? "2px solid var(--wf-brand-accent, #E8821E)" : "2px solid transparent",
        }}>
        <span style={{ fontFamily: FUENTE_ACORDE, fontSize: grande ? 28 : 18, fontWeight: 700, lineHeight: 1 }}>{acordeEn(a.chord)}</span>
        <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.6 }}>{a.grado}</span>
      </button>
    );
  };
  return createPortal(
    <div role="dialog" aria-label="Acordes en vivo"
      style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 120, margin: "0 auto", maxWidth: 760, maxHeight: "62vh", display: "flex", flexDirection: "column", background: "var(--wf-card)", color: "var(--wf-text)", borderRadius: "24px 24px 0 0", boxShadow: "0 -10px 40px rgba(10,20,32,.25)", boxSizing: "border-box", animation: "wfHojaSube .25s ease" }}>
      <div style={{ flexShrink: 0, padding: "12px 14px 8px", borderBottom: "1px solid var(--wf-divider)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Music size={18} color="var(--wf-brand-accent, #E8821E)" />
          <span style={{ flex: 1, minWidth: 0, fontSize: 18, fontWeight: 800, color: "var(--wf-heading)" }}>Acordes en vivo</span>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, color: "var(--wf-muted)" }}>
            Tono
            <select value={tono} onChange={(e) => onTono(e.target.value)} aria-label="Tono"
              style={{ fontSize: 15, fontWeight: 800, fontFamily: "inherit", padding: "6px 8px", borderRadius: 10, border: "1px solid var(--wf-border)", background: "var(--wf-card)", color: "var(--wf-text)" }}>
              {TONALIDADES.map((t) => <option key={t} value={t}>{acordeEn(t)}</option>)}
            </select>
          </label>
          <button type="button" onClick={onCerrar} aria-label="Esconder el panel" title="Esconder el panel (los músicos siguen viendo el acorde)"
            style={{ width: 40, height: 40, borderRadius: 20, border: "none", background: "var(--wf-hover)", color: "var(--wf-text)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}>
            <ChevronDown size={20} />
          </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--wf-muted)" }}>Los músicos ven:</span>
          <span style={{ fontFamily: FUENTE_ACORDE, fontSize: 20, fontWeight: 700, color: enviado.ahora ? "var(--wf-brand-accent, #E8821E)" : "var(--wf-muted)" }}>{enviado.ahora ? acordeEn(enviado.ahora) : "nada"}</span>
          {enviado.sigue && <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--wf-text-2)" }}>· Sigue <b style={{ fontFamily: FUENTE_ACORDE, fontSize: 16 }}>{acordeEn(enviado.sigue)}</b></span>}
          <span style={{ flex: 1 }} />
          {enviado.sigue && (
            <button type="button" className="wf-toque" onClick={onCambiarYa} style={{ ...pastilla, background: "var(--wf-brand-accent, #E8821E)", color: "var(--wf-on-brand-accent, #16324F)" }}>
              Cambiar a {acordeEn(enviado.sigue)} ya
            </button>
          )}
          {hayAcorde(enviado) && (
            <button type="button" className="wf-toque" onClick={onQuitar} style={{ ...pastilla, background: "var(--wf-hover)", color: "var(--wf-text)", display: "flex", alignItems: "center", gap: 4 }}>
              <X size={14} /> Quitar
            </button>
          )}
        </div>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", padding: "10px 14px calc(14px + env(safe-area-inset-bottom))" }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, color: "var(--wf-text)", marginBottom: 10, cursor: "pointer" }}>
          <input type="checkbox" checked={avisarSiguiente} onChange={(e) => onAvisarSiguiente(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--wf-brand-accent, #E8821E)" }} />
          Avisar el siguiente antes de cambiar
          <span style={{ fontWeight: 600, color: "var(--wf-muted)" }}>(el que toques sale como "Sigue")</span>
        </label>
        {triadas && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(78px, 1fr))", gap: 8 }}>
            {triadas.acordes.map((a) => boton(a, true))}
          </div>
        )}
        {resto.map((g) => (
          <div key={g.titulo} style={{ marginTop: 14 }}>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: "var(--wf-muted)", textTransform: "uppercase", letterSpacing: ".04em", marginBottom: 6 }}>{g.titulo}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(70px, 1fr))", gap: 6 }}>
              {g.acordes.map((a) => boton(a, false))}
            </div>
          </div>
        ))}
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, color: "var(--wf-muted)", textTransform: "uppercase", letterSpacing: ".04em", marginBottom: 6 }}>Otro acorde</div>
          <form onSubmit={(e) => { e.preventDefault(); mandarOtro(); }} style={{ display: "flex", gap: 8 }}>
            <input value={otro} onChange={(e) => { setOtro(e.target.value); setErrorOtro(false); }} placeholder="Ej. C#m7, Bb/D, Sol7" aria-label="Escribir otro acorde" autoCapitalize="off" autoCorrect="off" spellCheck={false}
              style={{ flex: 1, minWidth: 0, fontSize: 16, fontFamily: FUENTE_ACORDE, padding: "10px 12px", borderRadius: 12, border: `1px solid ${errorOtro ? "var(--wf-danger, #C23B32)" : "var(--wf-border)"}`, background: "var(--wf-card)", color: "var(--wf-text)" }} />
            <button type="submit" className="wf-toque" disabled={!otro.trim()} style={{ ...pastilla, display: "flex", alignItems: "center", gap: 6, background: "var(--wf-brand-primary, #16324F)", color: "#fff", opacity: otro.trim() ? 1 : 0.5 }}>
              <Send size={14} /> Mandar
            </button>
          </form>
          {errorOtro && <div role="alert" style={{ fontSize: 12.5, fontWeight: 600, color: "var(--wf-danger, #C23B32)", marginTop: 6 }}>No entendí ese acorde. Escríbelo como G, Bm7, F#m/C# o Sol7.</div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

// Con el panel escondido y un acorde puesto, quien dirige ve qué están viendo los demás y lo reabre.
export function ChipAcordeLider({ enviado, onAbrir, onQuitar }) {
  if (!hayAcorde(enviado)) return null;
  return createPortal(
    <div style={{ position: "fixed", right: 12, bottom: "calc(var(--bottom-nav-height, 78px) + 10px)", zIndex: 70, display: "flex", alignItems: "center", gap: 4, background: "var(--wf-brand-primary, #16324F)", color: "#fff", borderRadius: 18, padding: 4, boxShadow: "0 6px 18px rgba(22,50,79,0.3)" }}>
      <button type="button" className="wf-toque" onClick={onAbrir} aria-label="Abrir acordes en vivo"
        style={{ display: "flex", alignItems: "center", gap: 8, background: "transparent", border: "none", color: "#fff", padding: "6px 10px", cursor: "pointer", fontFamily: "inherit" }}>
        <Music size={15} color="var(--wf-brand-accent, #E8821E)" />
        <span style={{ fontSize: 12, fontWeight: 700, opacity: 0.85 }}>Ven</span>
        <span style={{ fontFamily: FUENTE_ACORDE, fontSize: 20, fontWeight: 700, color: "var(--wf-brand-accent, #E8821E)" }}>{acordeEn(enviado.ahora) || "—"}</span>
        {enviado.sigue && <span style={{ fontSize: 12, fontWeight: 700 }}>→ {acordeEn(enviado.sigue)}</span>}
      </button>
      <button type="button" onClick={onQuitar} aria-label="Quitar el acorde" style={{ width: 34, height: 34, borderRadius: 17, border: "none", background: "rgba(255,255,255,0.14)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
        <X size={16} />
      </button>
    </div>,
    document.body,
  );
}
