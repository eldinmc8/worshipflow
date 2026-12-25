import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, ClipboardCheck, BookOpen, MessageSquarePlus, Check, CornerUpLeft, Pencil, History } from "lucide-react";
import ComentarioPastor from "./ComentarioPastor.jsx";
import { letraSubpunto, ideasDe } from "../lib/bosquejos.js";
import { valorDeParte, parteConTexto, nombreDeParte, sugerenciaAplicada, cuandoFue, leerBorradorRevision, guardarBorradorRevision, olvidarBorradorRevision } from "../lib/revisionBosquejo.js";
import { useCerrarConAtras } from "../lib/atras.js";

// El pastor revisa un bosquejo (pedido de Eldin, 2026-12-25; ver lib/revisionBosquejo.js). Lee el bosquejo tal como se
// lo mandaron y, en cada parte (título, cita, idea central, cada punto, su nota, cada subpunto, las conclusiones),
// puede dejar un comentario y, si quiere, escribir cómo quedaría. Al final lo devuelve con sus comentarios o lo
// aprueba. Lo que lleva escrito se guarda en su equipo hasta que lo manda.
// Si el bosquejo ya se había devuelto y viene corregido, abajo de cada parte ve lo que pidió antes (y si se aplicó).

const NARANJA = "var(--wf-brand-accent)";
const VERDE = "#1F8A73";
const sombra = "0 3px 14px rgba(22,50,79,0.09)";
const input = { width: "100%", background: "var(--wf-card)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "10px 12px", fontSize: 14.5, color: "var(--wf-text)", outline: "none", boxSizing: "border-box", fontFamily: "inherit", resize: "vertical", lineHeight: 1.45 };
const etiqueta = { fontSize: 11, fontWeight: 700, color: "var(--wf-muted)", letterSpacing: 0.5 };
const botonIcono = { background: "transparent", border: "none", color: "var(--wf-muted)", cursor: "pointer", width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 10, flexShrink: 0 };
const boton = { display: "flex", alignItems: "center", justifyContent: "center", gap: 6, border: "none", borderRadius: 12, padding: "12px 14px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" };

function Versiculo({ v }) {
  if (!v) return null;
  return (
    <div style={{ display: "flex", gap: 7, alignItems: "flex-start", marginTop: 6 }}>
      <BookOpen size={13} color="#2F5FA8" style={{ marginTop: 3, flexShrink: 0 }} />
      <div style={{ fontSize: 13, lineHeight: 1.45, color: "var(--wf-text-2)" }}><b style={{ color: "#2F5FA8" }}>{v.ref}</b> <span style={{ color: "var(--wf-muted)" }}>· {v.version}</span> — {v.text}</div>
    </div>
  );
}

let contador = 0;
const idNuevo = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `c${Date.now()}-${++contador}`);

export default function RevisarBosquejo({ revision, nombrePredicador = "", tituloEvento = "", onDevolver, onClose }) {
  const b = revision?.copia || {};
  const bloqueId = revision?.bloqueId;
  const yaRevisado = revision?.estado === "devuelto" || revision?.estado === "aprobado";
  // Lo que pidió antes (si se lo devolvió y viene corregido): se ve abajo de cada parte, apagado.
  const anteriores = useMemo(() => (revision?.estado === "por_revisar" ? revision?.comentarios || [] : []), [revision]);
  const [comentarios, setComentarios] = useState(() => leerBorradorRevision(bloqueId) || (yaRevisado ? revision.comentarios || [] : []));
  const [editando, setEditando] = useState(null); // { parte, id?, texto, conSugerencia, sugerencia }
  const [mandando, setMandando] = useState(null); // "devolver" | "aprobar"
  const [error, setError] = useState(null);
  const contenido = useRef(null);
  useCerrarConAtras(true, () => (editando ? setEditando(null) : onClose()));
  useEffect(() => { if (bloqueId) guardarBorradorRevision(bloqueId, comentarios); }, [bloqueId, comentarios]);

  const general = comentarios.find((c) => c.parte === "general");
  const cambiarGeneral = (texto) => setComentarios((cs) => {
    const sin = cs.filter((c) => c.parte !== "general");
    return texto.trim() || texto ? [...sin, { id: general?.id || idNuevo(), parte: "general", texto }] : sin;
  });
  const deParte = (parte) => comentarios.filter((c) => c.parte === parte);
  const cuantos = comentarios.filter((c) => String(c.texto || "").trim() || String(c.sugerencia || "").trim()).length;

  const abrirEditor = (parte, c = null) => {
    setError(null);
    const original = valorDeParte(b, parte) ?? "";
    setEditando({ parte, id: c?.id || null, texto: c?.texto || "", conSugerencia: !!c?.sugerencia, sugerencia: c?.sugerencia ?? original, original });
  };
  const guardarEditor = () => {
    const e = editando;
    const sugerencia = e.conSugerencia && String(e.sugerencia).trim() && String(e.sugerencia).trim() !== String(e.original).trim() ? e.sugerencia : null;
    if (!String(e.texto).trim() && !sugerencia) { setEditando(null); return; }
    const nuevo = { id: e.id || idNuevo(), parte: e.parte, texto: e.texto.trim(), ...(sugerencia ? { original: e.original, sugerencia } : {}) };
    setComentarios((cs) => (e.id ? cs.map((c) => (c.id === e.id ? nuevo : c)) : [...cs, nuevo]));
    setEditando(null);
  };
  const quitar = (id) => setComentarios((cs) => cs.filter((c) => c.id !== id));

  const mandar = async (aprobar) => {
    if (mandando) return;
    if (!aprobar && cuantos === 0) { setError("Para devolverlo, escribe por lo menos un comentario."); return; }
    setMandando(aprobar ? "aprobar" : "devolver"); setError(null);
    try {
      await onDevolver(comentarios, aprobar);
      olvidarBorradorRevision(bloqueId);
      onClose();
    } catch (err) {
      setError(err?.message || "No se pudo mandar. Revisa tu conexión.");
    } finally {
      setMandando(null);
    }
  };

  // Una parte del bosquejo con su botón "Comentar", sus comentarios y lo que se pidió antes. Son funciones que devuelven
  // lo que se pinta (no componentes): definidas como componentes aquí dentro, React las volvería a montar en cada tecla
  // y el cuadro de texto perdería el foco.
  const parteDe = ({ parte, children, titulo = null, sangria = 0, key = parte }) => {
    const enEdicion = editando?.parte === parte && !editando.id;
    return (
      <div key={key} style={{ marginLeft: sangria, marginTop: 10 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            {titulo && <div style={{ ...etiqueta, marginBottom: 3 }}>{titulo}</div>}
            {children}
          </div>
          {!enEdicion && (
            <button type="button" onClick={() => abrirEditor(parte)} aria-label={`Comentar: ${nombreDeParte(b, parte)}`} title="Comentar esta parte"
              style={{ ...botonIcono, background: "rgba(246,195,68,0.16)", color: "#8A6300" }}><MessageSquarePlus size={16} /></button>
          )}
        </div>
        {anteriores.filter((c) => c.parte === parte).map((c) => (
          <ComentarioPastor key={`antes-${c.id}`} c={c} quien="Lo que pediste antes" apagado valorActual={valorDeParte(b, c.parte)} aplicada={sugerenciaAplicada(b, c)} />
        ))}
        {deParte(parte).map((c) => (editando?.id === c.id ? <div key={c.id}>{editor()}</div> : (
          <ComentarioPastor key={c.id} c={c} quien="Tu comentario" valorActual={valorDeParte(b, c.parte)} onEditar={() => abrirEditor(parte, c)} onQuitar={() => quitar(c.id)} />
        )))}
        {enEdicion && editor()}
      </div>
    );
  };

  // El cuadro para escribir el comentario (y, si es un texto, cómo quedaría).
  const editor = () => (
    <div style={{ background: "var(--wf-card)", boxShadow: sombra, borderRadius: 12, padding: 10, marginTop: 8, border: "1.5px solid #E0A800" }}>
      <div style={{ ...etiqueta, marginBottom: 6 }}>{nombreDeParte(b, editando.parte).toUpperCase()}</div>
      <textarea autoFocus value={editando.texto} onChange={(e) => setEditando((x) => ({ ...x, texto: e.target.value }))} rows={3}
        aria-label="Tu comentario" placeholder="¿Qué le dices de esta parte? Ej. Muy bien, pero agrega un versículo que lo respalde." style={input} maxLength={2000} />
      {parteConTexto(editando.parte) && (editando.conSugerencia ? (
        <>
          <div style={{ ...etiqueta, margin: "8px 0 4px" }}>ASÍ QUEDARÍA <span style={{ fontWeight: 500, textTransform: "none", letterSpacing: 0 }}>· lo podrá aplicar con un toque</span></div>
          <textarea value={editando.sugerencia} onChange={(e) => setEditando((x) => ({ ...x, sugerencia: e.target.value }))} rows={3} aria-label="Así quedaría" style={input} maxLength={4000} />
          <button type="button" onClick={() => setEditando((x) => ({ ...x, conSugerencia: false }))} style={{ background: "transparent", border: "none", color: "var(--wf-muted)", fontSize: 12.5, padding: "6px 0", cursor: "pointer", fontFamily: "inherit" }}>Quitar la corrección</button>
        </>
      ) : (
        <button type="button" onClick={() => setEditando((x) => ({ ...x, conSugerencia: true, sugerencia: x.sugerencia || x.original }))}
          style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, background: "var(--wf-hover)", border: "none", borderRadius: 10, padding: "8px 10px", fontSize: 13, fontWeight: 600, color: "var(--wf-text)", cursor: "pointer", fontFamily: "inherit" }}>
          <Pencil size={14} /> Escribir cómo quedaría
        </button>
      ))}
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button type="button" onClick={() => setEditando(null)} style={{ ...boton, flex: 1, background: "var(--wf-hover)", color: "var(--wf-text)", padding: "10px 12px" }}>Cancelar</button>
        <button type="button" onClick={guardarEditor} style={{ ...boton, flex: 1, background: "#E0A800", color: "#16233A", padding: "10px 12px" }}>Guardar comentario</button>
      </div>
    </div>
  );

  const puntos = b.puntos || [];
  const conclusiones = (b.conclusiones || []).map((c, k) => ({ c, k })).filter(({ c }) => String(c || "").trim());
  const ultimo = (revision?.historial || []).filter((h) => h.tipo !== "enviado").slice(-1)[0];

  return createPortal(
    <div className="wf-velo" style={{ position: "fixed", inset: 0, background: "rgba(8,10,14,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 60, paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)", boxSizing: "border-box" }}>
      <div role="dialog" aria-modal="true" aria-label="Revisar bosquejo" style={{ background: "var(--wf-bg, #F4F6FA)", borderRadius: 20, width: "min(560px, calc(100% - 16px))", height: "calc(100% - 16px)", maxHeight: 820, boxSizing: "border-box", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
        {/* Encabezado */}
        <div style={{ background: "var(--wf-card)", padding: "14px 16px 12px", boxShadow: "0 2px 10px rgba(22,50,79,0.06)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: 12, background: "rgba(31,138,115,0.14)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ClipboardCheck size={16} color={VERDE} /></div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14.5, fontWeight: 700, color: "var(--wf-text)" }}>Revisar bosquejo</div>
              <div style={{ fontSize: 11.5, color: "var(--wf-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{[nombrePredicador, tituloEvento].filter(Boolean).join(" · ")}</div>
            </div>
            <button type="button" onClick={onClose} style={botonIcono} aria-label="Cerrar"><X size={18} /></button>
          </div>
          <div style={{ fontSize: 12, color: "var(--wf-text-2)", marginTop: 8, lineHeight: 1.4 }}>
            {nombrePredicador || "Quien predica"} te lo mandó {cuandoFue(revision?.enviadoAt)}.
            {anteriores.length > 0 && " Es la versión corregida: debajo de cada parte ves lo que le pediste antes."}
            {yaRevisado && ultimo && ` Ya lo ${ultimo.tipo === "aprobado" ? "aprobaste" : "devolviste"} ${cuandoFue(ultimo.at)}; si cambias algo, vuelve a mandarlo.`}
          </div>
        </div>

        <div ref={contenido} style={{ flex: 1, overflowY: "auto", padding: "10px 16px 18px" }}>
          <div style={{ fontSize: 12.5, color: "var(--wf-muted)", display: "flex", alignItems: "center", gap: 6, margin: "4px 0 2px" }}>
            <MessageSquarePlus size={14} color="#8A6300" /> Toca el globito de cualquier parte para comentarla o escribir cómo quedaría.
          </div>
          <div style={{ background: "var(--wf-card)", boxShadow: sombra, borderRadius: 16, padding: "4px 14px 14px", marginTop: 8 }}>
            {parteDe({ parte: "titulo", titulo: "TÍTULO", children: (<>
              <div style={{ fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: 20, fontWeight: 700, color: "var(--wf-heading)", lineHeight: 1.25 }}>{b.titulo || "Sin título"}</div>
            </>) })}
            {parteDe({ parte: "cita", titulo: "CITA BASE", children: (<>
              {b.citaBase ? <Versiculo v={b.citaBase} /> : <div style={{ fontSize: 13, color: "var(--wf-faint)" }}>Sin cita base</div>}
            </>) })}
            {parteDe({ parte: "idea", titulo: `IDEA CENTRAL${String(b.ideaCentral || "").trim() && !b.mostrarIdea ? " · NO SE PROYECTA" : ""}`, children: (<>
              <div style={{ fontSize: 14, color: String(b.ideaCentral || "").trim() ? "var(--wf-text)" : "var(--wf-faint)", lineHeight: 1.45, whiteSpace: "pre-line" }}>{String(b.ideaCentral || "").trim() || "Sin idea central"}</div>
            </>) })}
          </div>

          {puntos.map((p, i) => (
            <div key={p.id} style={{ background: "var(--wf-card)", boxShadow: sombra, borderRadius: 16, padding: "4px 14px 14px", marginTop: 12 }}>
              {parteDe({ parte: `punto:${p.id}`, titulo: `PUNTO ${i + 1}`, children: (<>
                <div style={{ fontSize: 15.5, fontWeight: 700, color: "var(--wf-text)", lineHeight: 1.3 }}>{String(p.titulo || "").trim() || "Sin título"}</div>
                {(p.versiculos || []).map((v, k) => <Versiculo key={`${v.ref}-${k}`} v={v} />)}
              </>) })}
              {String(p.nota || "").trim() && parteDe({ parte: `nota:${p.id}`, titulo: "SU NOTA · NO SE PROYECTA", sangria: 6, children: (<>
                <div style={{ fontSize: 13.5, color: "var(--wf-text-2)", lineHeight: 1.45, whiteSpace: "pre-line" }}>{p.nota}</div>
              </>) })}
              {(p.subpuntos || []).map((s, k) => (
                <div key={s.id} style={{ marginLeft: 6, paddingLeft: 10, borderLeft: `3px solid ${NARANJA}`, marginTop: 8 }}>
                  {parteDe({ parte: `sub:${s.id}`, titulo: `SUBPUNTO ${letraSubpunto(k)}`, children: (<>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--wf-text)" }}>{String(s.titulo || "").trim() || "Sin título"}</div>
                    {(s.versiculos || []).map((v, x) => <Versiculo key={`${v.ref}-${x}`} v={v} />)}
                  </>) })}
                  {ideasDe(s.ideas).length > 0 && parteDe({ parte: `ideas:${s.id}`, titulo: "SUS IDEAS", children: (<>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>{ideasDe(s.ideas).map((idea, x) => <li key={x} style={{ fontSize: 13.5, color: "var(--wf-text-2)", lineHeight: 1.45 }}>{idea}</li>)}</ul>
                  </>) })}
                </div>
              ))}
            </div>
          ))}

          {conclusiones.length > 0 && (
            <div style={{ background: "var(--wf-card)", boxShadow: sombra, borderRadius: 16, padding: "4px 14px 14px", marginTop: 12 }}>
              {conclusiones.map(({ c, k }, x) => parteDe({ key: k, parte: `conclusion:${k}`, titulo: x === 0 ? "CONCLUSIONES" : null, children: (<>
                <div style={{ fontSize: 14, color: "var(--wf-text)", lineHeight: 1.45 }}><b>{x + 1}.</b> {c}</div>
              </>) }))}
            </div>
          )}

          {anteriores.filter((c) => c.parte === "general").map((c) => (
            <ComentarioPastor key={`antes-${c.id}`} c={c} quien="Lo que le dijiste antes" apagado />
          ))}
          <div style={{ ...etiqueta, marginTop: 16, marginBottom: 6 }}>COMENTARIO GENERAL (OPCIONAL)</div>
          <textarea value={general?.texto || ""} onChange={(e) => cambiarGeneral(e.target.value)} rows={3} aria-label="Comentario general"
            placeholder="Ej. Muy buen mensaje. Cuida el tiempo: con tres puntos alcanza." style={input} maxLength={2000} />

          {(revision?.historial || []).length > 1 && (
            <div style={{ marginTop: 16 }}>
              <div style={{ ...etiqueta, display: "flex", alignItems: "center", gap: 5, marginBottom: 4 }}><History size={12} /> IDAS Y VUELTAS</div>
              {revision.historial.map((h, k) => (
                <div key={k} style={{ fontSize: 12, color: "var(--wf-muted)", lineHeight: 1.6 }}>
                  {h.tipo === "enviado" ? `${h.nombre || "Quien predica"} lo mandó` : h.tipo === "aprobado" ? `${h.nombre || "El pastor"} lo aprobó` : `${h.nombre || "El pastor"} lo devolvió con ${h.comentarios || 0} comentario${h.comentarios === 1 ? "" : "s"}`} {cuandoFue(h.at)}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Barra de abajo: devolver con comentarios o aprobar */}
        <div style={{ padding: "10px 16px calc(12px + env(safe-area-inset-bottom))", background: "var(--wf-card)", boxShadow: "0 -2px 10px rgba(22,50,79,0.06)" }}>
          {error && <div role="alert" style={{ fontSize: 12.5, color: "#C23B32", marginBottom: 8 }}>{error}</div>}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={() => mandar(false)} disabled={!!mandando || !!editando}
              style={{ ...boton, flex: 1, background: cuantos ? NARANJA : "var(--wf-hover)", color: cuantos ? "var(--wf-on-brand-accent)" : "var(--wf-muted)", opacity: mandando || editando ? 0.6 : 1 }}>
              <CornerUpLeft size={16} /> {mandando === "devolver" ? "Mandando…" : cuantos ? `Devolver con ${cuantos} comentario${cuantos === 1 ? "" : "s"}` : "Devolver"}
            </button>
            <button type="button" onClick={() => mandar(true)} disabled={!!mandando || !!editando}
              style={{ ...boton, flex: 1, background: VERDE, color: "#fff", opacity: mandando || editando ? 0.6 : 1 }}>
              <Check size={16} /> {mandando === "aprobar" ? "Mandando…" : cuantos ? "Aprobar con comentarios" : "Aprobar"}
            </button>
          </div>
          {!cuantos && !error && <div style={{ fontSize: 11.5, color: "var(--wf-muted)", marginTop: 6, textAlign: "center" }}>Para devolverlo con correcciones, primero comenta alguna parte.</div>}
        </div>
      </div>
    </div>,
    document.body
  );
}
