// Canciones: biblioteca, vista de la canción (acordes, Modo Músico), editor y sus ventanas. Separadas de PrototipoWorshipFlow.jsx el 2026-11-02 sin cambiar el código.
import ConPlan from "../components/ConPlan.jsx";
import { EditorPista } from "../components/PistaCancion.jsx";
import { useState, useMemo, useRef, useEffect } from "react";
import { buscarCanciones } from "../lib/busqueda.js";
import { FileUp, Globe, Plus, Search, Heart, Pencil, Paperclip, Trash2, ListMusic, Music, Minus, FileText, Image as ImgIcon, Link2, ArrowLeft, ChevronDown, Radio, Pause, Users, Play, PencilLine, ChevronLeft, ChevronRight, RefreshCw, X, Check, ClipboardPaste, Lock, CheckSquare, Square, ListOrdered } from "lucide-react";
import { usePlan, permite, abrirPlanes } from "../lib/planes.js";
import { registrarModoMusico } from "../lib/retoDiciembre.js";
import { acordeEn, usePreferencias, lineaEn, setInstrumento, cambiarLetraCancion, LETRA_CANCION_MIN, LETRA_CANCION_MAX } from "../lib/preferencias.js";
import { cambiosPorPosicion, semitonosCambio, tonoMas, textoCambio, INSTRUMENTOS, instrumentoPorValor } from "../lib/cambioTono.js";
import { COLOR_CAMBIO } from "../components/CambioTono.jsx";
import { confirmDialog } from "../lib/confirm.js";
import { useCerrarConAtras } from "../lib/atras.js";
import { listarAdjuntos, tipoDeArchivo, subirAdjunto, agregarEnlace, borrarAdjunto, renombrarAdjunto, agruparAdjuntos, esVideo, tituloParaArchivo, SUGERENCIAS_ENLACE, SUGERENCIAS_ARCHIVO } from "../lib/adjuntosCancion.js";
import VisorImagen from "../components/VisorImagen.jsx";
import { notifyError, showToast } from "../lib/toast.js";
import { cargarNotas, guardarNota, DUENO_EQUIPO } from "../lib/notasSeccion.js";
import { clavesDeOrden } from "../lib/clavesNota.js";
import { clearMusicoLive } from "../lib/musicoLive.js";
import { liderFresco, liderAusente } from "../lib/liderMusicos.js";
import { puntoDeLectura, desplazamientoPara, contenedorDeScroll } from "../lib/espejoMusicos.js";
import EditorAnimacionCancion from "../components/EditorAnimacionCancion.jsx";
import MenuPuntos from "../components/MenuPuntos.jsx";
import { useAspectoNuevo } from "../lib/aspecto.js";
import { escalaPagina } from "../lib/preferencias.js";
import EditorTextoCancion from "../components/EditorTextoCancion.jsx";
import { PasoEstructura, PasoLetra, PasoAcordes } from "../components/PasosCancion.jsx";
import { tieneAcordes, normalizarOrden } from "../lib/pasosCancion.js";
import { NOTES, iconGhost, ModalShell, inputStyle, addBtnStyle, primaryBtn, clasificacionesActuales, transposeLine, semitoneShift, transposeChordToken, Field, BorrarBusqueda, EncabezadoPestana, BotonAgregar } from "./compartido.jsx";

function diatonicChords(keyStr) {
  if (!keyStr) return [];
  const isMinor = keyStr.endsWith("m");
  const root = isMinor ? keyStr.slice(0, -1) : keyStr;
  const rootIdx = NOTES.indexOf(root);
  if (rootIdx === -1) return [];
  const intervals = isMinor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  // 'dom' = quinto grado mayor (dominante) en tonalidad mayor -> 7ma dominante, no maj7
  const qualities = isMinor ? ["min", "dim", "maj", "min", "min", "maj", "maj"] : ["maj", "min", "min", "maj", "dom", "min", "dim"];
  const romans = isMinor ? ["i", "ii°", "III", "iv", "v", "VI", "VII"] : ["I", "ii", "iii", "IV", "V", "vi", "vii°"];
  return intervals.map((iv, i) => {
    const note = NOTES[(rootIdx + iv) % 12];
    const q = qualities[i];
    const triadSuffix = q === "min" ? "m" : q === "dim" ? "dim" : ""; // maj y dom son triadas mayores (sin sufijo)
    const sevenSuffix = q === "maj" ? "maj7" : q === "min" ? "m7" : q === "dom" ? "7" : "m7b5";
    return { roman: romans[i], chord: `${note}${triadSuffix}`, chord7: `${note}${sevenSuffix}` };
  });
}

// Todos los acordes útiles de una tonalidad, en grupos, para la barra del editor: una sola fila que
// se desliza hacia la derecha, en vez de alternar entre "Triadas" y "Con séptima". Además de los
// diatónicos trae los que más se usan en alabanza: suspendidos, con bajo (inversiones) y prestados.
function acordesDeTonalidad(keyStr) {
  const diat = diatonicChords(keyStr);
  if (diat.length === 0) return [];
  const isMinor = keyStr.endsWith("m");
  const rootIdx = NOTES.indexOf(isMinor ? keyStr.slice(0, -1) : keyStr);
  const n = (iv) => NOTES[(rootIdx + iv) % 12];
  const grupos = [
    { titulo: "Triadas", acordes: diat.map((c) => ({ chord: c.chord, grado: c.roman })) },
    { titulo: "Séptimas", acordes: diat.map((c) => ({ chord: c.chord7, grado: `${c.roman}7` })) },
  ];
  if (isMinor) {
    grupos.push(
      { titulo: "Suspendidos", acordes: [{ chord: `${n(0)}sus2`, grado: "isus2" }, { chord: `${n(0)}sus4`, grado: "isus4" }, { chord: `${n(7)}sus4`, grado: "Vsus4" }] },
      { titulo: "Con bajo", acordes: [{ chord: `${n(0)}m/${n(3)}`, grado: "i/3" }, { chord: `${n(8)}/${n(0)}`, grado: "VI/1" }, { chord: `${n(10)}/${n(2)}`, grado: "VII/2" }] },
      { titulo: "Dominante", acordes: [{ chord: n(7), grado: "V" }, { chord: `${n(7)}7`, grado: "V7" }] },
    );
  } else {
    grupos.push(
      { titulo: "Suspendidos", acordes: [{ chord: `${n(0)}sus2`, grado: "Isus2" }, { chord: `${n(0)}sus4`, grado: "Isus4" }, { chord: `${n(5)}sus2`, grado: "IVsus2" }, { chord: `${n(7)}sus4`, grado: "Vsus4" }, { chord: `${n(0)}add9`, grado: "Iadd9" }] },
      { titulo: "Con bajo", acordes: [{ chord: `${n(0)}/${n(4)}`, grado: "I/3" }, { chord: `${n(7)}/${n(11)}`, grado: "V/7" }, { chord: `${n(5)}/${n(9)}`, grado: "IV/6" }, { chord: `${n(9)}m/${n(7)}`, grado: "vi/5" }, { chord: `${n(5)}/${n(7)}`, grado: "IV/5" }] },
      { titulo: "Prestados", acordes: [{ chord: n(10), grado: "♭VII" }, { chord: n(8), grado: "♭VI" }, { chord: `${n(5)}m`, grado: "iv" }, { chord: n(2), grado: "II" }, { chord: n(4), grado: "III" }] },
    );
  }
  return grupos;
}

const KEY_OPTIONS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B", "Cm", "C#m", "Dm", "D#m", "Em", "Fm", "F#m", "Gm", "G#m", "Am", "A#m", "Bm"];

// Si el líder no manda un "sigo aquí" en 25 s, los demás quedan en pausa donde iban ("salió un
// momento"); recién a los 3 min se da por ido y otro puede tomar el mando (Eldin, 2026-12-10: sale a la
// app de la mixer y al volver debe seguir dirigiendo). Ver src/lib/liderMusicos.js.
const isMusicoLeaderFresh = (musicoState) => liderFresco(musicoState);

const nextSongId = () => crypto.randomUUID();

// ---------------- CANCIONES: LISTA ----------------
// Botones de arriba de la lista (Seleccionar, Internet, Importar). Las medidas en var() las agranda el aspecto nuevo.
const BOTON_LISTA = { display: "flex", alignItems: "center", gap: 6, height: "var(--wf-lista-alto, 30px)", padding: "0 var(--wf-lista-lado, 12px)", borderRadius: "var(--wf-lista-radio, 10px)", background: "var(--wf-lista-fondo, var(--wf-hover))", border: "var(--wf-lista-borde, 1px solid var(--wf-border))", boxShadow: "var(--wf-lista-sombra, none)", color: "var(--wf-text)", fontSize: "var(--wf-lista-letra, 12.5px)", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" };

export function CancionesList({ library, clasificaciones, puedeConfigurarClasificaciones, onGuardarClasificaciones, isAdminViewer, onToggleFavorite, onOpen, onNew, onImportarPdf, onBuscarWeb, onDelete, onDeleteMany, vista = "canciones", onVista = null, repertoriosPane = null, totalRepertorios = 0 }) {
  const nuevo = useAspectoNuevo();
  const [query, setQuery] = useState("");
  // Modo "Seleccionar" (2026-11-22): marcar varias canciones y borrarlas juntas (ej. las que se
  // agregaron por accidente). Atrás del teléfono sale del modo sin borrar nada.
  const [seleccionando, setSeleccionando] = useState(false);
  const [elegidas, setElegidas] = useState(() => new Set());
  const [borrando, setBorrando] = useState(false);
  const salirDeSeleccion = () => { setSeleccionando(false); setElegidas(new Set()); };
  useCerrarConAtras(seleccionando, salirDeSeleccion);
  const alternar = (id) => setElegidas((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  // "todos" + las clasificaciones de ESTA iglesia. "sin" (Sin clasificar) solo aparece si hay
  // canciones cuya clasificación ya no existe (ej. la borraron), para que no queden escondidas.
  const [categoryFilter, setCategoryFilter] = useState("todos");
  const [showClasificaciones, setShowClasificaciones] = useState(false);
  const claves = new Set(clasificaciones.map((c) => c.clave));
  const haySinClasificar = library.some((s) => !claves.has(s.category));
  const enFiltro = (s, key) => key === "todos" || (key === "favoritas" ? s.favorite : key === "sin" ? !claves.has(s.category) : s.category === key);
  // Búsqueda tolerante (sin tildes, en cualquier orden, con faltas de ortografía) — ver lib/busqueda.js.
  const filtered = useMemo(() => buscarCanciones(library.filter((s) => enFiltro(s, categoryFilter)), query), [library, categoryFilter, query, clasificaciones]);
  const todasVisiblesElegidas = filtered.length > 0 && filtered.every((s) => elegidas.has(s.id));
  const elegirTodasVisibles = () => setElegidas((prev) => {
    const n = new Set(prev);
    if (todasVisiblesElegidas) filtered.forEach((s) => n.delete(s.id)); else filtered.forEach((s) => n.add(s.id));
    return n;
  });
  const borrarElegidas = async () => {
    const lista = library.filter((s) => elegidas.has(s.id));
    if (lista.length === 0 || borrando) return;
    setBorrando(true);
    try { if (await onDeleteMany(lista)) salirDeSeleccion(); } finally { setBorrando(false); }
  };
  // Barra de clasificaciones (2026-10-10): cada chip dice cuántas canciones tiene, "Favoritas" va
  // fija al inicio, el borde se difumina cuando hay más a la derecha, y la elegida se trae a la vista.
  const filtros = [
    ["todos", "Todos"],
    ...(library.some((s) => s.favorite) || categoryFilter === "favoritas" ? [["favoritas", "Favoritas"]] : []),
    ...clasificaciones.map((c) => [c.clave, c.nombre]),
    ...(haySinClasificar ? [["sin", "Sin clasificar"]] : []),
  ].map(([key, label]) => ({ key, label, total: library.filter((s) => enFiltro(s, key)).length }));
  const barraRef = useRef(null);
  const [bordes, setBordes] = useState({ izq: false, der: false });
  const medirBordes = () => {
    const el = barraRef.current;
    if (!el) return;
    setBordes({ izq: el.scrollLeft > 4, der: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    medirBordes();
    window.addEventListener("resize", medirBordes);
    return () => window.removeEventListener("resize", medirBordes);
  }, [clasificaciones.length]);
  useEffect(() => {
    barraRef.current?.querySelector(`[data-filtro="${categoryFilter}"]`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [categoryFilter]);
  // Canciones | Repertorios (2026-11-26, components/Repertorios.jsx): listas fijas para ensayar sin evento.
  const selectorVista = onVista && repertoriosPane && (
    <div role="tablist" aria-label="Canciones o repertorios" className="wf-segmento" style={{ "--n": 2, "--i": vista === "repertorios" ? 1 : 0, display: "flex", gap: 4, background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 14, padding: 4, marginBottom: 14 }}>
      {[["canciones", `Canciones · ${library.length}`], ["repertorios", `Repertorios${totalRepertorios ? ` · ${totalRepertorios}` : ""}`]].map(([clave, texto]) => {
        const activa = vista === clave;
        return (
          <button key={clave} role="tab" aria-selected={activa} onClick={() => onVista(clave)}
            style={{ flex: 1, height: 34, borderRadius: 10, border: "none", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", background: activa ? "var(--wf-card)" : "transparent", color: activa ? "var(--wf-text)" : "var(--wf-muted)", boxShadow: activa ? "0 1px 3px rgba(22,50,79,0.12)" : "none" }}>
            {texto}
          </button>
        );
      })}
    </div>
  );
  if (selectorVista && vista === "repertorios") {
    return (
      <div className="screen-enter wf-pantalla" style={{ padding: "20px 20px 96px", maxWidth: 820, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
        <EncabezadoPestana titulo="Canciones" subtitulo="El cancionero de la iglesia y sus repertorios" />
        {selectorVista}
        {repertoriosPane}
      </div>
    );
  }
  return (
    <div className="screen-enter wf-pantalla" style={{ padding: "20px 20px 96px", maxWidth: 820, width: "100%", margin: "0 auto", boxSizing: "border-box" }}>
      <EncabezadoPestana titulo="Canciones" subtitulo={selectorVista ? "El cancionero de la iglesia y sus repertorios" : library.length === 1 ? "1 canción" : `${library.length} canciones`} />
      {selectorVista}
      {isAdminViewer && !seleccionando && <BotonAgregar dataTour="canciones-nueva" onClick={onNew} etiqueta="Nueva canción" />}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: isAdminViewer && !seleccionando ? 14 : 0 }}>
        {isAdminViewer && !seleccionando && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {onDeleteMany && library.length > 0 && (
              <button onClick={() => setSeleccionando(true)} title="Seleccionar varias canciones para borrarlas" style={BOTON_LISTA}>
                <CheckSquare size={14} /> Seleccionar
              </button>
            )}
            {onBuscarWeb && (
              <button onClick={onBuscarWeb} title="Buscar una canción en internet (letra y acordes)" style={BOTON_LISTA}>
                <Globe size={14} /> Internet
              </button>
            )}
            {onImportarPdf && (
              <button onClick={onImportarPdf} title="Importar canciones (PDF, texto, Word, Holyrics, ProPresenter, OpenLP…)" style={BOTON_LISTA}>
                <FileUp size={14} /> Importar
              </button>
            )}
          </div>
        )}
      </div>
      <div data-tour="canciones-buscar" className={nuevo ? "wf-buscar" : undefined} style={nuevo ? undefined : { display: "flex", alignItems: "center", gap: 8, background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 14, padding: "10px 14px", marginBottom: 12 }}>
        <Search size={nuevo ? 19 : 15} color="var(--wf-faint)" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por título o letra" style={nuevo ? undefined : { background: "transparent", border: "none", outline: "none", color: "var(--wf-text)", fontSize: 13, width: "100%" }} />
        <BorrarBusqueda valor={query} onBorrar={() => setQuery("")} />
      </div>
      <div style={{ position: "relative", marginBottom: 12 }}>
        <div ref={barraRef} onScroll={medirBordes} data-tour="canciones-filtros" className="chordbar-scroll" style={{ display: "flex", gap: 6, overflowX: "auto", padding: "2px 0 4px", scrollbarWidth: "none" }}>
          {filtros.map(({ key, label, total }) => {
            const activo = categoryFilter === key;
            return (
              <button
                key={key} data-filtro={key} onClick={() => setCategoryFilter(key)} aria-pressed={activo}
                className={nuevo ? "wf-filtro" : undefined}
                style={nuevo ? undefined : { flexShrink: 0, display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, padding: "7px 12px", borderRadius: 20, cursor: "pointer",
                  border: activo ? "1px solid var(--wf-brand-accent)" : "1px solid var(--wf-border)",
                  background: activo ? "var(--wf-brand-accent)" : "var(--wf-card)", color: activo ? "var(--wf-brand-primary)" : "var(--wf-text)" }}
              >
                {key === "favoritas" && <Heart size={12} fill={activo ? "currentColor" : "none"} />}
                {label}
                <span style={{ fontSize: 11, fontWeight: 600, opacity: activo ? 0.85 : 0.55 }}>{total}</span>
              </button>
            );
          })}
          {puedeConfigurarClasificaciones && (
            <button onClick={() => setShowClasificaciones(true)} title="Editar clasificaciones" aria-label="Editar clasificaciones" style={{ flexShrink: 0, width: 34, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 20, border: "1px dashed var(--wf-border)", background: "transparent", color: "var(--wf-muted)", cursor: "pointer" }}>
              <Pencil size={13} />
            </button>
          )}
        </div>
        {/* Difuminado en los bordes: avisa que hay más chips para deslizar. */}
        {bordes.izq && <div aria-hidden style={{ position: "absolute", left: 0, top: 0, bottom: 4, width: 28, pointerEvents: "none", background: "linear-gradient(to left, transparent, var(--wf-bg))" }} />}
        {bordes.der && <div aria-hidden style={{ position: "absolute", right: 0, top: 0, bottom: 4, width: 40, pointerEvents: "none", background: "linear-gradient(to right, transparent, var(--wf-bg))" }} />}
      </div>
      {showClasificaciones && (
        <ClasificacionesModal
          clasificaciones={clasificaciones}
          library={library}
          onClose={() => setShowClasificaciones(false)}
          onGuardar={async (lista) => { await onGuardarClasificaciones(lista); setShowClasificaciones(false); if (!lista.some((c) => c.clave === categoryFilter)) setCategoryFilter("todos"); }}
        />
      )}
      {seleccionando && (
        <div data-testid="barra-seleccion" style={{ position: "sticky", top: 8, zIndex: 5, display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, background: "var(--wf-card)", boxShadow: "0 2px 10px rgba(22,50,79,0.14)", borderRadius: 14, padding: "10px 12px", marginBottom: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 700, flex: 1, minWidth: 110 }}>
            {elegidas.size === 0 ? "Toca las canciones que quieres borrar" : elegidas.size === 1 ? "1 seleccionada" : `${elegidas.size} seleccionadas`}
          </span>
          {filtered.length > 0 && (
            <button onClick={elegirTodasVisibles} style={{ height: 32, padding: "0 12px", borderRadius: 10, background: "var(--wf-hover)", border: "1px solid var(--wf-border)", color: "var(--wf-text)", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
              {todasVisiblesElegidas ? "Quitar todas" : `Marcar todas (${filtered.length})`}
            </button>
          )}
          <button onClick={salirDeSeleccion} style={{ height: 32, padding: "0 12px", borderRadius: 10, background: "transparent", border: "1px solid var(--wf-border)", color: "var(--wf-text)", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
            Cancelar
          </button>
          <button onClick={borrarElegidas} disabled={elegidas.size === 0 || borrando} style={{ display: "flex", alignItems: "center", gap: 6, height: 32, padding: "0 14px", borderRadius: 10, background: elegidas.size === 0 ? "var(--wf-hover)" : "#C23B32", border: "none", color: elegidas.size === 0 ? "var(--wf-faint)" : "#FFFFFF", fontSize: 12.5, fontWeight: 700, cursor: elegidas.size === 0 ? "default" : "pointer", fontFamily: "inherit" }}>
            <Trash2 size={14} /> {borrando ? "Borrando…" : elegidas.size > 0 ? `Borrar (${elegidas.size})` : "Borrar"}
          </button>
        </div>
      )}
      {filtered.map((s) => {
        const marcada = seleccionando && elegidas.has(s.id);
        // Aspecto nuevo: fila grande, con el tono y el tempo como texto. Eliminar vive en la canción ("⋯") y en Seleccionar.
        if (nuevo) return (
          <div key={s.id} data-pieza={`cancion-${s.id}`} onClick={() => (seleccionando ? alternar(s.id) : onOpen(s.id))} role={seleccionando ? "checkbox" : undefined} aria-checked={seleccionando ? marcada : undefined}
            className="hoverable wf-fila" data-marcada={marcada ? "" : undefined}>
            {seleccionando ? (marcada ? <CheckSquare size={24} color="#C23B32" style={{ flexShrink: 0, margin: "0 9px" }} /> : <Square size={24} color="var(--wf-faint)" style={{ flexShrink: 0, margin: "0 9px" }} />)
              : <span aria-hidden="true" className="wf-icono" style={{ "--c": "var(--wf-brand-accent)" }}><Music size={20} /></span>}
            <div className="wf-fila-textos">
              <div className="wf-fila-titulo">{s.title}</div>
              <div className="wf-fila-sub">{s.artist && s.artist !== "Unknown" ? `${s.artist} · ` : ""}<b style={{ color: "#1F8A73" }}>{acordeEn(s.key)}</b>{s.tempo ? ` · ${s.tempo} bpm` : ""}{s.hasAttachment && <Paperclip size={14} style={{ marginLeft: 6, verticalAlign: -2 }} aria-label="Tiene material" />}</div>
            </div>
            {!seleccionando && <button type="button" aria-label={s.favorite ? `Quitar ${s.title} de favoritas` : `Marcar ${s.title} como favorita`} aria-pressed={!!s.favorite} onClick={(e) => { e.stopPropagation(); onToggleFavorite(s.id); }} style={{ ...iconGhost, width: 44, height: 44 }}><Heart size={20} color={s.favorite ? "#C23B32" : "var(--wf-faint)"} fill={s.favorite ? "#C23B32" : "none"} /></button>}
          </div>
        );
        return (
        <div key={s.id} onClick={() => (seleccionando ? alternar(s.id) : onOpen(s.id))} role={seleccionando ? "checkbox" : undefined} aria-checked={seleccionando ? marcada : undefined} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 10, background: marcada ? "rgba(194,59,50,0.07)" : "var(--wf-card)", border: "none", boxShadow: marcada ? "0 0 0 2px #C23B32" : "var(--wf-sombra)", borderRadius: 14, padding: "14px 16px", marginBottom: 8, cursor: "pointer" }}>
          {seleccionando && (marcada ? <CheckSquare size={20} color="#C23B32" style={{ flexShrink: 0 }} /> : <Square size={20} color="var(--wf-faint)" style={{ flexShrink: 0 }} />)}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{s.title}</div>
            <div style={{ fontSize: 12, color: "var(--wf-muted)" }}>{s.artist || "Unknown"}</div>
          </div>
          {s.hasAttachment && <Paperclip size={15} color="var(--wf-faint)" />}
          <span style={{ fontSize: 11, background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 20, padding: "3px 10px", color: "var(--wf-text-2)" }}>{acordeEn(s.key)}</span>
          <span style={{ fontSize: 11, background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 20, padding: "3px 10px", color: "var(--wf-text-2)" }}>{s.tempo} bpm</span>
          {!seleccionando && <button onClick={(e) => { e.stopPropagation(); onToggleFavorite(s.id); }} style={iconGhost}><Heart size={16} color={s.favorite ? "#C23B32" : "var(--wf-faint)"} fill={s.favorite ? "#C23B32" : "none"} /></button>}
          {isAdminViewer && !seleccionando && <button onClick={(e) => { e.stopPropagation(); onDelete(s); }} style={iconGhost}><Trash2 size={16} color="var(--wf-faint)" /></button>}
        </div>
        );
      })}
      {filtered.length === 0 && <div style={{ color: nuevo ? "var(--wf-muted)" : "var(--wf-faint)", fontSize: nuevo ? 15 : 13 }}>No hay canciones que coincidan con la búsqueda.</div>}
    </div>
  );
}

// Editor de las clasificaciones de canción de la iglesia — a propósito una sola lista corta (nombre +
// bloque del Setlist), sin más opciones, para que configurarlo tome segundos. Se abre desde el botón
// "Editar" junto a los filtros de Canciones, donde el administrador ve el resultado al instante.
function ClasificacionesModal({ clasificaciones, library, onClose, onGuardar }) {
  const [lista, setLista] = useState(() => clasificaciones.map((c) => ({ ...c })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cambiar = (i, campo, valor) => setLista((l) => l.map((c, j) => (j === i ? { ...c, [campo]: valor } : c)));
  const quitar = async (i) => {
    const c = lista[i];
    const usadas = library.filter((s) => s.category === c.clave).length;
    if (usadas > 0 && !(await confirmDialog(`${usadas} canción(es) tienen "${c.nombre || "esta clasificación"}". Si la quitas, quedarán como "Sin clasificar" hasta que les pongas otra. ¿Quitarla?`, { danger: true, textoConfirmar: "Quitar" }))) return;
    setLista((l) => l.filter((_, j) => j !== i));
  };
  const agregar = () => setLista((l) => [...l, { clave: `c_${Date.now().toString(36)}`, nombre: "", bloque: l[l.length - 1]?.bloque || "Alabanza" }]);
  const guardar = async () => {
    const limpia = lista.map((c) => ({ clave: c.clave, nombre: (c.nombre || "").trim(), bloque: (c.bloque || "").trim() }));
    if (limpia.length === 0) { setError("Deja al menos una clasificación."); return; }
    if (limpia.some((c) => !c.nombre)) { setError("Ponle nombre a cada clasificación (o quita las vacías)."); return; }
    setBusy(true); setError("");
    try { await onGuardar(limpia); } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <ModalShell title="Clasificaciones" icon={ListMusic} color="var(--wf-brand-accent)" onClose={onClose}>
      <div style={{ fontSize: 12, color: "var(--wf-muted)", marginBottom: 12 }}>
        Cómo agrupa tu iglesia sus canciones, y a qué bloque del Setlist va cada una al agregarla.
      </div>
      <div style={{ display: "flex", fontSize: 10, fontWeight: 700, color: "var(--wf-faint)", textTransform: "uppercase", gap: 6, marginBottom: 4 }}>
        <span style={{ flex: 1 }}>Nombre</span><span style={{ flex: 1 }}>Va al bloque</span><span style={{ width: 24 }} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 10 }}>
        {lista.map((c, i) => (
          <div key={c.clave} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input value={c.nombre} onChange={(e) => cambiar(i, "nombre", e.target.value)} placeholder="Ej. Himno" style={{ ...inputStyle, flex: 1, minWidth: 0 }} />
            <input value={c.bloque} onChange={(e) => cambiar(i, "bloque", e.target.value)} placeholder="Al final" style={{ ...inputStyle, flex: 1, minWidth: 0 }} />
            <button type="button" onClick={() => quitar(i)} title="Quitar" style={iconGhost}><Trash2 size={14} color="var(--wf-faint)" /></button>
          </div>
        ))}
      </div>
      <button type="button" onClick={agregar} className="hoverable" style={{ ...addBtnStyle, justifyContent: "center", marginBottom: 8 }}><Plus size={14} /> Agregar clasificación</button>
      <div style={{ fontSize: 11, color: "var(--wf-faint)", marginBottom: 12 }}>Si dejas el bloque vacío, la canción se agrega al final del Setlist.</div>
      {error && <div style={{ fontSize: 12, color: "#C23B32", marginBottom: 8 }}>{error}</div>}
      <button type="button" onClick={guardar} disabled={busy} style={{ ...primaryBtn, opacity: busy ? 0.6 : 1 }}>{busy ? "Guardando…" : "Guardar"}</button>
    </ModalShell>
  );
}

// ---------------- CANCIONES: EDITOR ----------------
function blankSong() {
  return { id: nextSongId(), title: "", tempo: "", compas: "", key: "", artist: "", themes: "", category: clasificacionesActuales[0]?.clave || "corito", favorite: false, hasAttachment: false, defaultStructure: [], blocks: {}, letra: {} };
}

function parseChordLine(raw) {
  let plain = "";
  const positions = [];
  const regex = /\[([^\]]+)\]/g;
  let lastIndex = 0, match;
  while ((match = regex.exec(raw)) !== null) {
    plain += raw.slice(lastIndex, match.index);
    positions.push({ index: plain.length, chord: match[1] });
    lastIndex = regex.lastIndex;
  }
  plain += raw.slice(lastIndex);
  return { plain, positions };
}

function buildChordRow(positions) {
  let row = "";
  positions.forEach(({ index, chord }) => {
    while (row.length < index) row += " ";
    row += `${chord} `;
  });
  return row;
}

// Antes esto armaba UNA sola l\u00EDnea monoespaciada por rengl\u00F3n (acordes arriba, letra abajo, alineados
// por car\u00E1cter con espacios de relleno) \u2014 perfecto para alinear, pero una l\u00EDnea larga nunca se
// achicaba: en el celular se sal\u00EDa del cuadro y quedaba cortada. Tocando en vivo (guitarra/bajo/piano)
// nadie puede estar arrastrando el dedo para ver el resto de cada l\u00EDnea. La soluci\u00F3n real es la que
// usan las apps de acordes (OnSong, Ultimate Guitar): partir la l\u00EDnea en PALABRAS, cada una con su
// propio acorde encima como una unidad chica independiente, y dejar que esas unidades se acomoden en
// varios renglones (flexWrap) seg\u00FAn el ancho real de la pantalla \u2014 el acorde nunca se separa de su
// palabra aunque el conjunto salte de l\u00EDnea, y no hace falta deslizar nada.
function ChordsAboveLyrics({ raw, semitones = 0 }) {
  // Do-Re-Mi o C-D-E según lo que eligió cada quien en Ajustes → Apariencia (solo cambia lo que se ve).
  const { notacion } = usePreferencias();
  const transposed = lineaEn(transposeLine(raw, semitones), notacion);
  const tokens = transposed.split(/(\s+)/).filter((t) => t !== "" && !/^\s+$/.test(t));
  if (tokens.length === 0) {
    return <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: "calc(13px * var(--wf-letra-cancion, 1))", marginBottom: "0.75em", minHeight: "2.6em" }}>&nbsp;</div>;
  }
  return (
    <div style={{ display: "flex", flexWrap: "wrap", rowGap: "calc(6px * var(--wf-letra-cancion, 1))", marginBottom: "calc(10px * var(--wf-letra-cancion, 1))" }}>
      {tokens.map((token, i) => {
        const { plain, positions } = parseChordLine(token);
        const chordRow = buildChordRow(positions);
        return (
          <span key={i} style={{ display: "inline-flex", flexDirection: "column", marginRight: "0.5em", fontFamily: "'JetBrains Mono', monospace", whiteSpace: "pre", fontSize: "calc(13px * var(--wf-letra-cancion, 1))" }}>
            <span style={{ color: "#1F8A73", fontWeight: 700, minHeight: "1.3em" }}>{chordRow || "\u00A0"}</span>
            <span style={{ color: "var(--wf-text)" }}>{plain || "\u00A0"}</span>
          </span>
        );
      })}
    </div>
  );
}

export function badgeColor(badge) {
  const b = (badge || "").toUpperCase();
  if (b.startsWith("↑")) return COLOR_CAMBIO; // "Sube de tono": naranja
  if (b.startsWith("INT")) return "#1F8A73"; // Interludio: teal como Instrumental
  if (b.startsWith("M") || b.startsWith("VI")) return "#1F8A73"; // Melodía / Vientos: también sin letra
  if (b.startsWith("IN")) return "#1F8A73"; // Intro/Instrumental (ambas sin letra): teal
  if (b.startsWith("PC")) return "#2F5FA8"; // Pre-coro: azul (chequeado ANTES que Puente, ya que "PC" también empieza con "P")
  if (b.startsWith("C")) return "#D98A54"; // Coro: durazno
  if (b.startsWith("P")) return "#B15EA0"; // Puente: orquídea
  if (b.startsWith("O") || b.startsWith("F")) return "#5661B3"; // Outro/Final (ambas de cierre): índigo
  return "#2E86AB"; // Estrofas y cualquier otro badge personalizado: celeste
}

// Compases más usados, el primero es el más común. Opcional en cada canción.
const COMPASES = ["4/4", "3/4", "6/8", "2/4", "12/8", "2/2", "5/4", "7/8"];

// Tiempos por compás para el auto-avance por BPM. En 6/8 y 12/8 el pulso se cuenta en negra con
// puntillo (2 y 4 tiempos), que es como se marca el BPM en la práctica. Sin compás: 4, como siempre.
function tiemposPorCompas(compas) {
  const m = String(compas || "").match(/^(\d+)\/(\d+)$/);
  if (!m) return 4;
  const num = parseInt(m[1], 10), den = parseInt(m[2], 10);
  return den === 8 && num % 3 === 0 ? num / 3 : num;
}


// Clave de sessionStorage donde SongView guarda la cejilla de cada canción, songId → traste (ver ahí).
// Nombre distinto al de la versión anterior ("wf-cejilla", un solo número global) para no leer ese formato.
const CEJILLA_SESSION_KEY = "wf-cejilla-por-cancion";

// Selector de tonalidad + cejilla — reemplaza al viejo <select> de transportar + la caja de Capo
// separada. Una sola pantalla para las dos capas: la raíz (letra natural + ♭/♯, el modo mayor/menor
// SIEMPRE se conserva del original, nunca se ofrece cambiarlo — tocar una tonalidad menor en otra
// tonalidad sigue siendo menor) y la cejilla (traste físico, siempre ≥0 — ya NO es un "transportador"
// con signo negativo como el Capo viejo). Quién puede tocar "Guardar" y qué hace ese guardado
// depende de dónde se abrió este modal — ver SongView, que decide puedeCambiarPermanente/Local.
function TonalidadModal({ song, keyOriginal, displayedKey, cejilla, setCejilla, cejillaResultKey, puedeCambiarPermanente, puedeCambiarLocal, onClose, onGuardarPermanente, onGuardarLocal }) {
  const { instrumento } = usePreferencias();
  const isMinorKey = song.key.endsWith("m");
  const parsed = displayedKey.match(/^([A-G])(#|b)?/);
  const [letra, setLetra] = useState(parsed?.[1] || "C");
  const [alteracion, setAlteracion] = useState(parsed?.[2] || null);
  const puedeCambiarRoot = puedeCambiarPermanente || puedeCambiarLocal;
  const nuevaTonalidad = `${letra}${alteracion || ""}${isMinorKey ? "m" : ""}`;
  const guardar = () => {
    if (puedeCambiarPermanente) onGuardarPermanente(nuevaTonalidad);
    else if (puedeCambiarLocal) onGuardarLocal(nuevaTonalidad);
  };
  const LETRAS = ["C", "D", "E", "F", "G", "A", "B"];
  const activeStyle = { background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)" };
  const inactiveStyle = { background: "var(--wf-hover)", color: "var(--wf-text)" };
  return (
    <ModalShell title="Cambiar tonalidad" icon={Music} color="var(--wf-brand-accent)" onClose={onClose}>
      <div style={{ fontSize: 12, color: "var(--wf-muted)", marginBottom: 12 }}>Original {acordeEn(keyOriginal || song.key)}{keyOriginal && keyOriginal !== song.key ? ` · en este repertorio ${acordeEn(song.key)}` : ""}</div>
      {keyOriginal && (
        <div style={{ fontSize: 11.5, color: "var(--wf-text-2)", background: "var(--wf-hover)", borderRadius: 10, padding: "7px 10px", marginBottom: 12, lineHeight: 1.4 }}>
          {puedeCambiarPermanente ? "El tono se guarda solo en este repertorio. La canción de la biblioteca no cambia." : "Solo cambia lo que tú ves. La canción no cambia para nadie más."}
        </div>
      )}

      {puedeCambiarRoot ? (
        <>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
            {LETRAS.map((l) => (
              <button key={l} onClick={() => setLetra(l)} className="hoverable" style={{ flex: "1 1 36px", padding: "10px 0", borderRadius: 10, border: "none", cursor: "pointer", fontSize: 14, fontWeight: 700, ...(letra === l ? activeStyle : inactiveStyle) }}>
                {acordeEn(l)}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", borderRadius: 10, overflow: "hidden", border: "1px solid var(--wf-border)", marginBottom: 16 }}>
            <button onClick={() => setAlteracion(alteracion === "b" ? null : "b")} style={{ flex: 1, padding: "9px 0", border: "none", cursor: "pointer", fontSize: 16, fontWeight: 700, ...(alteracion === "b" ? activeStyle : inactiveStyle) }}>♭</button>
            <button onClick={() => setAlteracion(alteracion === "#" ? null : "#")} style={{ flex: 1, padding: "9px 0", border: "none", cursor: "pointer", fontSize: 16, fontWeight: 700, ...(alteracion === "#" ? activeStyle : inactiveStyle) }}>♯</button>
          </div>
        </>
      ) : (
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 16 }}>
          {acordeEn(displayedKey)} <span style={{ fontWeight: 400, color: "var(--wf-faint)", fontSize: 11 }}>— solo un administrador puede cambiar la tonalidad desde la biblioteca (sería permanente)</span>
        </div>
      )}

      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--wf-faint)", marginBottom: 6, textTransform: "uppercase" }}>Cejilla</div>
      <div style={{ fontSize: 11, color: "var(--wf-muted)", marginBottom: 8 }}>En qué traste pones el capo — 0 es sin capo. Solo cambia lo que TÚ ves, solo en esta canción, y se recuerda hasta que cierres la app.</div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "6px 8px", marginBottom: 16 }}>
        <button onClick={() => setCejilla((c) => Math.max(0, c - 1))} className="hoverable" style={{ ...iconGhost, width: 28, height: 28 }}><Minus size={14} /></button>
        <span style={{ flex: 1, textAlign: "center", fontSize: 14, fontWeight: 700 }}>{cejilla}{cejillaResultKey ? ` (${acordeEn(cejillaResultKey)})` : ""}</span>
        <button onClick={() => setCejilla((c) => Math.min(11, c + 1))} className="hoverable" style={{ ...iconGhost, width: 28, height: 28 }}><Plus size={14} /></button>
      </div>

      {/* Mi instrumento (2026-11-24): trompeta, saxo y corno leen en otro tono. Se recuerda en este teléfono
          para todas las canciones y no cambia lo que ven los demás. */}
      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--wf-faint)", marginBottom: 6, textTransform: "uppercase" }}>Mi instrumento</div>
      <div style={{ fontSize: 11, color: "var(--wf-muted)", marginBottom: 8 }}>Si tocas trompeta, saxo o corno, elige tu afinación y verás los acordes en el tono que tú lees. Solo cambia lo que TÚ ves, en todas las canciones.</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 16 }}>
        {INSTRUMENTOS.map((ins) => {
          const activo = instrumento === ins.value;
          return (
            <button key={ins.value} type="button" onClick={() => setInstrumento(ins.value)} aria-pressed={activo} className="hoverable"
              style={{ textAlign: "left", padding: "8px 10px", borderRadius: 10, border: "none", cursor: "pointer", fontFamily: "inherit", ...(activo ? activeStyle : inactiveStyle) }}>
              <div style={{ fontSize: 13, fontWeight: 700 }}>{ins.label}</div>
              <div style={{ fontSize: 10.5, opacity: 0.8, lineHeight: 1.3 }}>{ins.detalle}</div>
            </button>
          );
        })}
      </div>

      {puedeCambiarRoot && <button onClick={guardar} style={primaryBtn}>Guardar</button>}
    </ModalShell>
  );
}

// Material de la canción para los músicos (PDF, fotos de partituras y enlaces/tutoriales) — ver
// src/lib/adjuntosCancion.js. Todos los de la iglesia los ven y los abren; agregan, renombran y quitan
// solo quienes pueden notas "para todos" (puedeEditar). Rediseño 2026-11-25: dos grupos en orden
// alfabético, nombre con sugerencias de un toque, renombrar, y fotos con zoom dentro de la app.
function AdjuntosModal({ song, iglesiaId, puedeEditar, onClose, onCambio }) {
  const [adjuntos, setAdjuntos] = useState(null);
  const [errorCarga, setErrorCarga] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [modo, setModo] = useState(null); // null | "archivo" | "enlace"
  const [enlace, setEnlace] = useState("");
  const [titulo, setTitulo] = useState("");
  const [renombrando, setRenombrando] = useState(null); // { id, titulo }
  const [visor, setVisor] = useState(null); // { imagenes, inicial }
  const inputArchivoRef = useRef(null);
  const formularioRef = useRef(null);
  // El formulario sale abajo de la lista: llevarlo a la vista para que no quede escondido.
  useEffect(() => { if (modo) formularioRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }); }, [modo]);
  useEffect(() => {
    let vivo = true;
    listarAdjuntos(song.id).then((r) => { if (vivo) setAdjuntos(r); }).catch(() => { if (vivo) { setAdjuntos([]); setErrorCarga(true); } });
    return () => { vivo = false; };
  }, [song.id]);
  const actualizar = (lista) => { setAdjuntos(lista); onCambio?.(lista.length > 0); };
  const { enlaces, archivos } = useMemo(() => agruparAdjuntos(adjuntos || []), [adjuntos]);
  const cerrarFormulario = () => { setModo(null); setEnlace(""); setTitulo(""); };
  const elegirArchivos = async (e) => {
    const elegidos = [...(e.target.files || [])];
    e.target.value = "";
    if (!elegidos.length) return;
    if (!iglesiaId) { notifyError("No se pudo identificar tu iglesia. Vuelve a abrir la app."); return; }
    const validos = elegidos.filter((file) => {
      if (tipoDeArchivo(file)) return true;
      notifyError(`"${file.name}" no es PDF ni foto.`);
      return false;
    });
    setSubiendo(true);
    let lista = adjuntos || [];
    for (const [i, file] of validos.entries()) {
      try {
        const nombre = tituloParaArchivo(titulo, i, validos.length, file.name, tipoDeArchivo(file));
        const nuevo = await subirAdjunto({ iglesiaId, cancionId: song.id, file, titulo: nombre });
        lista = [...lista, nuevo];
        actualizar(lista);
      } catch (err) {
        notifyError(err?.message ? `No se pudo subir "${file.name}": ${err.message}` : `No se pudo subir "${file.name}".`);
      }
    }
    setSubiendo(false);
    if (lista.length > (adjuntos || []).length) cerrarFormulario();
  };
  const guardarEnlace = async () => {
    setSubiendo(true);
    try {
      const nuevo = await agregarEnlace({ cancionId: song.id, url: enlace, titulo });
      actualizar([...(adjuntos || []), nuevo]);
      cerrarFormulario();
    } catch (err) {
      notifyError(err?.message || "No se pudo guardar el enlace.");
    }
    setSubiendo(false);
  };
  const guardarNombre = async () => {
    const r = renombrando;
    const original = (adjuntos || []).find((x) => x.id === r?.id);
    if (!original) { setRenombrando(null); return; }
    if (r.titulo.trim() === original.titulo) { setRenombrando(null); return; }
    try {
      const nuevo = await renombrarAdjunto(original, r.titulo);
      actualizar((adjuntos || []).map((x) => (x.id === nuevo.id ? nuevo : x)));
      setRenombrando(null);
    } catch (err) {
      notifyError(err?.message || "No se pudo cambiar el nombre.");
    }
  };
  const quitar = async (a) => {
    if (!(await confirmDialog(`¿Quitar "${a.titulo}" de esta canción?`, { danger: true, textoConfirmar: "Quitar" }))) return;
    try {
      await borrarAdjunto(a);
      actualizar((adjuntos || []).filter((x) => x.id !== a.id));
    } catch (err) {
      notifyError(err?.message || "No se pudo quitar.");
    }
  };
  const abrir = (a) => {
    if (a.tipo === "imagen") {
      const imagenes = archivos.filter((x) => x.tipo === "imagen");
      setVisor({ imagenes, inicial: Math.max(0, imagenes.findIndex((x) => x.id === a.id)) });
      return;
    }
    window.open(a.url, "_blank", "noopener");
  };
  const iconoDe = (a) => (a.tipo === "pdf" ? FileText : a.tipo === "imagen" ? ImgIcon : esVideo(a) ? Play : Link2);
  const colorDe = (a) => (a.tipo === "pdf" ? "#C23B32" : a.tipo === "imagen" ? "#B15EA0" : esVideo(a) ? "#C23B32" : "#2F5FA8");
  const subtipo = (a) => (a.tipo === "pdf" ? "PDF" : a.tipo === "imagen" ? "Foto · se puede agrandar" : esVideo(a) ? "Video" : "Enlace");
  const campo = { width: "100%", boxSizing: "border-box", borderRadius: 10, border: "1px solid var(--wf-border)", background: "var(--wf-bg)", color: "var(--wf-text)", padding: "10px 12px", fontSize: 14, fontFamily: "inherit", marginBottom: 8, outline: "none" };
  const botonAgregar = { flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "10px 4px", fontSize: 12, fontWeight: 700, color: "var(--wf-text)", cursor: "pointer", fontFamily: "inherit" };
  const tituloGrupo = { fontSize: 11, fontWeight: 800, letterSpacing: 0.6, textTransform: "uppercase", color: "var(--wf-muted)", margin: "4px 0 8px" };
  const chip = (activo) => ({ border: `1px solid ${activo ? "var(--wf-brand-accent)" : "var(--wf-border)"}`, background: activo ? "var(--wf-active-bg)" : "var(--wf-card)", color: activo ? "var(--wf-brand-accent)" : "var(--wf-text-2)", borderRadius: 999, padding: "6px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" });
  const sugerencias = (lista) => (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
      {lista.map((t) => <button key={t} type="button" onClick={() => setTitulo(t)} style={chip(titulo === t)}>{t}</button>)}
    </div>
  );
  const fila = (a) => {
    const Icono = iconoDe(a);
    const editandoEsta = renombrando?.id === a.id;
    return (
      <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 10, background: "var(--wf-bg)", borderRadius: 12, padding: 8, boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
        {editandoEsta ? (
          <>
            <input autoFocus value={renombrando.titulo} maxLength={80} onChange={(e) => setRenombrando({ ...renombrando, titulo: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter") guardarNombre(); if (e.key === "Escape") setRenombrando(null); }}
              style={{ ...campo, marginBottom: 0, flex: 1 }} aria-label="Nombre" />
            <button onClick={guardarNombre} title="Guardar nombre" style={{ ...iconGhost, width: 34, height: 34 }}><Check size={16} color="#1F8A73" /></button>
            <button onClick={() => setRenombrando(null)} title="Cancelar" style={{ ...iconGhost, width: 34, height: 34 }}><X size={16} /></button>
          </>
        ) : (
          <>
            <button onClick={() => abrir(a)} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 10, background: "transparent", border: "none", padding: 0, cursor: "pointer", textAlign: "left", color: "var(--wf-text)", fontFamily: "inherit" }}>
              {a.tipo === "imagen" ? (
                <img src={a.url} alt="" loading="lazy" style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 8, flexShrink: 0, background: "var(--wf-hover)" }} />
              ) : (
                <span style={{ width: 44, height: 44, borderRadius: 8, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: `${colorDe(a)}1A` }}><Icono size={20} color={colorDe(a)} /></span>
              )}
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 13.5, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.titulo}</span>
                <span style={{ display: "block", fontSize: 11, color: "var(--wf-faint)" }}>{subtipo(a)}</span>
              </span>
            </button>
            {puedeEditar && (
              <>
                <button onClick={() => setRenombrando({ id: a.id, titulo: a.titulo })} title="Cambiar nombre" style={{ ...iconGhost, width: 32, height: 32 }}><Pencil size={14} /></button>
                <button onClick={() => quitar(a)} title="Quitar" style={{ ...iconGhost, width: 32, height: 32 }}><Trash2 size={15} color="#C23B32" /></button>
              </>
            )}
          </>
        )}
      </div>
    );
  };
  const grupo = (nombre, lista) => lista.length > 0 && (
    <div style={{ marginBottom: 14 }}>
      <div style={tituloGrupo}>{nombre}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{lista.map(fila)}</div>
    </div>
  );
  return (
    <ModalShell title="Material de la canción" icon={Paperclip} color="var(--wf-brand-accent)" onClose={onClose}>
      <div style={{ fontSize: 12, color: "var(--wf-muted)", marginBottom: 12 }}>{song.title}</div>
      {adjuntos === null ? (
        <div style={{ fontSize: 13, color: "var(--wf-faint)", padding: "12px 0" }}>Cargando…</div>
      ) : adjuntos.length === 0 ? (
        <div style={{ fontSize: 13, color: "var(--wf-faint)", padding: "8px 0 14px" }}>
          {errorCarga ? "No se pudo cargar el material." : puedeEditar ? "Todavía no hay nada. Agrega la versión que se va a tocar, tutoriales por instrumento y partituras (PDF o fotos)." : "Esta canción todavía no tiene material."}
        </div>
      ) : (
        <>
          {grupo("Videos y tutoriales", enlaces)}
          {grupo("Partituras y fotos", archivos)}
        </>
      )}
      {puedeEditar && (
        modo === "enlace" ? (
          <div ref={formularioRef}>
            <input autoFocus type="url" inputMode="url" value={enlace} onChange={(e) => setEnlace(e.target.value)} placeholder="Pega el enlace (YouTube, Drive, Spotify…)" style={campo} />
            <input value={titulo} maxLength={80} onChange={(e) => setTitulo(e.target.value)} placeholder="Nombre — ej. Tutorial de trompeta" style={campo} />
            {sugerencias(SUGERENCIAS_ENLACE)}
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={cerrarFormulario} style={{ ...primaryBtn, flex: 1, background: "var(--wf-hover)", color: "var(--wf-text)" }}>Cancelar</button>
              <button onClick={guardarEnlace} disabled={subiendo || !enlace.trim()} style={{ ...primaryBtn, flex: 1, opacity: subiendo || !enlace.trim() ? 0.6 : 1 }}>{subiendo ? "Guardando…" : "Agregar"}</button>
            </div>
          </div>
        ) : modo === "archivo" ? (
          <div ref={formularioRef}>
            <input ref={inputArchivoRef} type="file" multiple accept="application/pdf,.pdf,image/*" onChange={elegirArchivos} style={{ display: "none" }} />
            <input autoFocus value={titulo} maxLength={80} onChange={(e) => setTitulo(e.target.value)} placeholder="Nombre — ej. Trompeta en Si bemol" style={campo} />
            {sugerencias(SUGERENCIAS_ARCHIVO)}
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={cerrarFormulario} disabled={subiendo} style={{ ...primaryBtn, flex: 1, background: "var(--wf-hover)", color: "var(--wf-text)" }}>Cancelar</button>
              <button onClick={() => inputArchivoRef.current?.click()} disabled={subiendo} style={{ ...primaryBtn, flex: 1, opacity: subiendo ? 0.6 : 1 }}>{subiendo ? "Subiendo…" : "Elegir PDF o fotos"}</button>
            </div>
            <div style={{ fontSize: 11, color: "var(--wf-faint)", marginTop: 10, textAlign: "center" }}>Hasta 20 MB por archivo. Si eliges varios, se numeran: "Voces 1", "Voces 2"…</div>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => setModo("enlace")} style={botonAgregar}><Play size={18} color="#C23B32" />Video o enlace</button>
            <button onClick={() => setModo("archivo")} style={botonAgregar}><FileText size={18} color="#B15EA0" />Partitura (PDF o foto)</button>
          </div>
        )
      )}
      {visor && <VisorImagen imagenes={visor.imagenes} inicial={visor.inicial} onClose={() => setVisor(null)} />}
    </ModalShell>
  );
}

export function SongView({ onAgregarCancion = null, onOrdenPartes = null, song, isAdminViewer, mode = "biblioteca", keyOriginal, autoInicio = false, alTerminar, onBack, onEdit, onTranspose, onDelete, onPrev, onNext, prevTitle, nextTitle, positionLabel, positionDonde = "en el setlist", enterDirection, structureOverride, liveSync, iglesiaId, notasCtx, onAdjuntosChange, piezaId = null }) {
  const nuevo = useAspectoNuevo(); // aspecto nuevo (2026-12-22): botones grandes y redondos, herramientas en una fila
  const modoMusicoPermitido = permite(usePlan(), "modo_musico");
  // Reto de diciembre: abrir una canción aquí (la vista del músico) cuenta como usar el Modo Músico.
  useEffect(() => { registrarModoMusico(); }, []);
  // Letra y acordes más grandes en tablet (Eldin, 2026-12-12); A− / A+ lo ajusta y se guarda en el equipo.
  const { letraCancion } = usePreferencias();
  const [, setAnchoVentana] = useState(0);
  useEffect(() => {
    const fn = () => setAnchoVentana(window.innerWidth);
    window.addEventListener("resize", fn);
    return () => window.removeEventListener("resize", fn);
  }, []);
  const sectionRefs = useRef({});
  const [showAdjuntos, setShowAdjuntos] = useState(false);
  // Ref aparte, por POSICIÓN en el orden (no por clave de sección): si una sección se repite (V1, V2,
  // V1, Coro...) sectionRefs solo guarda la primera aparición (para los pills de arriba, que son un
  // índice de secciones únicas) — pero el auto-avance de Modo Músico necesita saber a cuál repetición
  // exacta saltar, así que usa este mapa indexado por posición.
  const indexRefs = useRef({});
  const containerRef = useRef(null);
  // Cada canción nueva es un montaje fresco (key distinto en el sitio donde se usa <SongView>), pero el
  // contenedor que hace scroll de verdad es un ancestro que NO se remonta — así que si veníamos con la
  // anterior desplazada hasta el final, la canción siguiente arrancaba también abajo del todo en vez de
  // arriba. Se sube ese ancestro a mano (no con scrollIntoView: esta misma raíz lleva la animación de
  // deslizar entre canciones con transform: translateX, y scrollIntoView calcula la posición CON ese
  // transform aplicado — a mitad de la animación podía terminar calculando mal y no subir del todo).
  useEffect(() => {
    let el = containerRef.current?.parentElement;
    while (el && el !== document.body) {
      if (el.scrollHeight > el.clientHeight) { el.scrollTop = 0; break; }
      el = el.parentElement;
    }
  }, []);
  const pointerStartRef = useRef(null);
  const draggingRef = useRef(false); // true una vez que el gesto se confirmó horizontal (no scroll vertical)
  // Efecto "galería de fotos": mientras se arrastra, el contenido sigue al dedo en tiempo real (sin
  // transición, dragX se mueve 1 a 1 con el gesto); al soltar, si pasó el umbral termina de salir de la
  // pantalla hacia ese lado (con transición) y RECIÉN AHÍ cambia de canción — la que entra se monta de
  // cero (por el key en el sitio donde se usa <SongView>) y juega su propia animación de entrada desde
  // el lado opuesto. Si no pasó el umbral, vuelve a 0 con transición (como soltar una foto a medio camino).
  const [dragX, setDragX] = useState(0);
  const [phase, setPhase] = useState("idle"); // idle | dragging | exiting
  // blockKeys/order se calculan ANTES del "if (!song) return null" de abajo porque los hooks de Modo
  // Músico (justo debajo) los necesitan, y los hooks no se pueden llamar condicionalmente ni después
  // de un return — con song en null, quedan en su valor vacío por defecto sin romper nada.
  const blockKeys = song ? Object.keys(song.blocks) : [];
  // Lo que de verdad debe leer el músico es la canción EN ORDEN DE EJECUCIÓN — la Estructura, repitiendo
  // cada sección las veces que corresponda (V1, V2, V1, Coro...) — no una lista de secciones únicas en
  // el orden en que se crearon, que es lo que mostraba antes (la Estructura quedaba sin ningún efecto
  // real para quien toca). La Estructura ACTUAL de la canción manda siempre que exista: structureOverride
  // es solo una foto fija tomada el día que se agregó al Setlist (no hay pantalla para editarla aparte),
  // así que si después se ajusta la Estructura de la canción, esa foto vieja no debe ganarle. Solo se usa
  // como respaldo si la canción hoy no tiene ninguna Estructura propia; y si ninguna existe, las secciones únicas.
  const order = !song
    ? []
    : song.defaultStructure && song.defaultStructure.length > 0
      ? song.defaultStructure
      : structureOverride && structureOverride.length > 0
        ? structureOverride
        : blockKeys;
  // Notas y etiquetas por APARICIÓN (un Coro que vuelve dos veces tiene su nota en cada una; ver clavesNota.js).
  const clavesNota = clavesDeOrden(order);
  // ---- Modo Músico. Dos formas muy distintas de funcionar:
  // · Fuera de una transmisión en vivo (repaso/ensayo): sigue igual que siempre — auto-avance calculado
  //   por tempo (BPM) × compases de cada sección, con "tap tempo", sincronizado por un canal ad-hoc
  //   (song.id) entre quien tenga la MISMA canción abierta, sin un líder fijo.
  // · EN VIVO: nada de compases ni BPM — el pedido fue explícito, la música real no siempre respeta el
  //   tempo "de papel". El líder avanza a mano (‹›/pills) y cada movimiento se refleja al instante en
  //   todos los demás dispositivos, como un espejo — ver más abajo. ----
  // autoInicio: "Modo Músico" de un repertorio abre cada canción con el auto-avance ya prendido.
  const [autoMode, setAutoMode] = useState(() => !!autoInicio && modoMusicoPermitido);
  const [liveBpm, setLiveBpm] = useState(Number(song?.tempo) || 120);
  const [currentSectionIdx, setCurrentSectionIdx] = useState(0);
  // Si se ocultan partes con la canción abierta, la posición no puede quedar más allá de la última.
  useEffect(() => { if (order.length) setCurrentSectionIdx((i) => Math.min(i, order.length - 1)); }, [order.length]);
  const tapTimesRef = useRef([]);

  // ---- Tonalidad + cejilla de ESTA vista — ver TonalidadModal más abajo para el porqué de cada capa:
  // "tonalidadLocal" es un ajuste que SOLO ve quien lo puso, nunca se guarda en ningún lado (ni
  // siquiera para el mismo usuario en otra sesión) — sustituye a `song.key` únicamente para calcular
  // qué se muestra, nunca lo que hay guardado de verdad (ni la canción de la biblioteca, ni el
  // tonalidad_override compartido del ítem del Setlist, que ya viene aplicado en `song.key` cuando
  // corresponde — ver songWithKeyOverride). "cejilla" es lo que antes se llamaba "Capo": sube/baja
  // medio tono a la vez SOLO en lo que ve este dispositivo, nunca se manda a musico_en_vivo/
  // musicoState ni a ningún otro dispositivo, ni siquiera si este músico es el líder — el líder solo
  // transmite EN QUÉ SECCIÓN está, jamás su cejilla. A diferencia del capo viejo (que podía ir
  // negativo, ej. "Capo -2"), la cejilla representa un traste FÍSICO real — nunca negativa — así que
  // para "ver los acordes de un tono más abajo" ahora se cambia la tonalidad, no la cejilla.
  // Como este componente se remonta entero al cambiar de canción (ver el `key=` en el sitio donde se
  // usa <SongView>), tonalidadLocal arranca limpia en cada canción nueva. La cejilla NO: cada canción
  // recuerda la suya (solo las que el músico decidió ponerle capo), así al ir y volver entre las
  // canciones de una cadena no tiene que reponerla. Vive en sessionStorage como mapa songId → traste
  // (solo este dispositivo, dura hasta cerrar la app/pestaña, nunca se manda a nadie).
  const [tonalidadLocal, setTonalidadLocal] = useState(null);
  const [cejilla, setCejilla] = useState(() => {
    if (!song) return 0;
    try { return Math.min(11, Math.max(0, parseInt(JSON.parse(sessionStorage.getItem(CEJILLA_SESSION_KEY) || "{}")[song.id]) || 0)); } catch { return 0; }
  });
  useEffect(() => {
    if (!song) return;
    try {
      const map = JSON.parse(sessionStorage.getItem(CEJILLA_SESSION_KEY) || "{}");
      if (cejilla > 0) map[song.id] = cejilla; else delete map[song.id];
      sessionStorage.setItem(CEJILLA_SESSION_KEY, JSON.stringify(map));
    } catch { /* sin storage: la cejilla solo dura mientras esta canción esté abierta */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cejilla, song?.id]);
  const [showTonalidadModal, setShowTonalidadModal] = useState(false);
  const displayedKey = tonalidadLocal || song?.key;
  // Semitonos totales a aplicar sobre los acordes TAL COMO están guardados (en song.key): primero lo
  // que haga falta para llegar a la tonalidad mostrada, y encima, la cejilla resta (tocar más abajo
  // porque el capo físico ya sube esos semitonos al sonar).
  // "Mi instrumento": trompeta (Si bemol), saxo alto (Mi bemol), corno (Fa) leen más arriba que lo que suena.
  const { instrumento } = usePreferencias();
  const inst = instrumentoPorValor(instrumento);
  const semitonesDesdeOriginal = song ? semitoneShift(song.key, displayedKey) - cejilla + inst.semitonos : 0;
  const cejillaResultKey = song ? transposeChordToken(displayedKey, -cejilla) : null;
  // Tono que LEE este músico (con su instrumento) y "Sube de tono" en cada posición del orden.
  const tonoQueLeo = song ? transposeChordToken(displayedKey, inst.semitonos - cejilla) : null;
  const cambios = song ? cambiosPorPosicion(order, song.blocks) : [];

  // ---- Fuera de vivo (ensayo de un culto, repertorio, canción suelta), desde 2026-12-06: ya no existe
  // "Ensayar juntos". liveSync llega con ensayo: true (canal propio de ese ensayo, src/lib/ensayoDirigido.js)
  // y se usa la MISMA lógica de líder/seguidor que en vivo: "Dirigir a los músicos" / "Unirme a <nombre>".
  // Sin liveSync (no debería pasar) cada uno va a su ritmo, con auto-avance y TAP solo para él.
  // ---- En vivo: líder/seguidor por transmisión (ver tabla musico_en_vivo — src/lib/musicoLive.js —,
  // DEVICE_ID/musicoState en el componente principal). El primero que toque "Modo Músico" sin que haya
  // ya un líder activo se vuelve el líder: nada de temporizador por BPM, solo "espejo" — cada vez que
  // mueve la sección (‹›/pill) eso se escribe ahí y el resto lo refleja al instante. Si el líder se
  // queda callado más de MUSICO_LEADER_STALE_MS (cerró la app, se quedó sin señal), el siguiente que
  // toque "Modo Músico" toma el mando sin que nadie quede bloqueado a mitad de un culto. Un seguidor
  // puede seguir tocando los pills/‹› para mirar otra sección por su cuenta (no transmite nada) — en
  // cuanto el líder mueve algo de nuevo, ese nuevo estado le llega y lo vuelve a traer.
  const isLive = !!liveSync?.active;
  const isLeaderMe = isLive && liveSync.state?.liderId === liveSync.deviceId;
  const otherLeaderFresh = isLive && isMusicoLeaderFresh(liveSync.state) && liveSync.state.liderId !== liveSync.deviceId;
  // Unido = este músico eligió seguir a quien dirige. Si no se unió, va a su propio ritmo aunque haya
  // alguien dirigiendo (puede usar el auto-avance por BPM y TAP como en un ensayo, solo para él).
  const siguiendo = isLive && !!liveSync.unido && !isLeaderMe;
  const porMiCuenta = !isLive || (!isLeaderMe && !siguiendo);
  const nombreLider = liveSync?.state?.liderNombre || "el líder";
  const isFollowingNow = siguiendo && otherLeaderFresh && liveSync.state.songItemId === liveSync.itemId;
  // Líder registrado pero sin heartbeat reciente (se salió de la canción sin querer, el teléfono se
  // bloqueó, cambió de app un segundo) — TODOS quedan pausados exactamente donde estaban (nadie toma
  // el mando solo), y si estaba siguiendo a ESE líder en ESTA misma canción se lo avisa con claridad
  // en vez de mostrarle de golpe el botón normal de "Modo Músico" (que invitaría a tomar el mando por
  // error). Apenas el líder vuelve a mandar un heartbeat, esto se apaga solo y sigue como si nada.
  const leaderStale = isLive && !!liveSync.state?.liderId && liveSync.state.liderId !== liveSync.deviceId && !otherLeaderFresh;
  const wasFollowingStaleLeader = siguiendo && leaderStale;
  // Salió un momento (menos de 3 min): nadie puede quitarle el mando todavía.
  const leaderAway = leaderStale && liderAusente(liveSync.state);

  // BUG real (2026-08-30, culto en vivo): si el líder pierde la conexión, jamás vuelve a llegar un
  // heartbeat por Realtime — así que este componente no tiene ningún motivo para volver a renderizar,
  // y "otherLeaderFresh"/isFollowingNow se quedan calculados contra el Date.now() de la ÚLTIMA vez que
  // SÍ llegó algo, "frescos" para siempre aunque hace rato pasaron los MUSICO_LEADER_STALE_MS de
  // verdad. El botón para tomar el mando ni siquiera reaparecía: todos se quedaban viendo "Siguiendo
  // al líder" sin poder pasar ninguna canción más. Este tick fuerza a re-evaluar la frescura cada
  // 2s aunque no llegue ningún dato nuevo.
  const [, forzarRevision] = useState(0);
  useEffect(() => {
    if (!isLive) return;
    const id = setInterval(() => forzarRevision((t) => t + 1), 2000);
    return () => clearInterval(id);
  }, [isLive]);

  // "Soy el líder" se deriva de musicoState (persiste solo), así que no hace falta restaurar nada al
  // pasar de canción — pero SÍ hay que reflejar la sección donde arranca esta canción nueva (goToItem ya
  // dejó sectionIdx en 0 en musico_en_vivo antes de navegar), para que el propio líder empiece igual que
  // todos los demás.
  useEffect(() => {
    if (!isLeaderMe || !liveSync.state) return;
    setCurrentSectionIdx(liveSync.state.sectionIdx || 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveSync?.itemId]);

  // Ensayo (fuera de vivo): si quien dirige abre otra canción desde la lista del culto o del repertorio
  // (no solo con Anterior/Siguiente), los que se unieron lo siguen a esa canción.
  useEffect(() => {
    if (!liveSync?.ensayo || !isLeaderMe || liveSync.itemId == null) return;
    if (liveSync.state?.songItemId !== liveSync.itemId) liveSync.onUpdate({ songItemId: liveSync.itemId, sectionIdx: 0, heartbeat: new Date().toISOString() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveSync?.itemId, isLeaderMe]);

  // Late del líder: mientras este dispositivo sea el líder en vivo, avisa "sigo aquí" cada pocos
  // segundos aunque no haya movido nada — si no, un tramo largo sin cambiar de sección haría ver al
  // líder como "caído" y otro dispositivo podría tomarle el mando de encima.
  useEffect(() => {
    if (!isLive || !isLeaderMe) return;
    const id = setInterval(() => liveSync.onUpdate({ heartbeat: new Date().toISOString() }), 5000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLive, isLeaderMe]);

  // Seguidor: refleja la sección del líder apenas cambia — y si saltó a OTRA canción, le pide al
  // contenedor que navegue ahí (ver onFollowItem en el sitio donde se usa <SongView>, que resuelve el
  // id de canción a partir del ítem del Setlist). OJO: se engancha con otherLeaderFresh (hay un líder,
  // sin importar en qué canción), NO con isFollowingNow — ese ya EXIGE que la canción coincida, así que
  // el chequeo de "saltó a otra canción" de abajo nunca se cumplía: apenas el líder cambiaba de canción,
  // isFollowingNow pasaba a falso de una (dejaban de coincidir) y el efecto entero se cortaba antes de
  // llegar a onFollowItem — quien seguía se quedaba pegado en la canción vieja, tenía que deslizar él
  // mismo para alcanzar al líder.
  useEffect(() => {
    if (!otherLeaderFresh || !siguiendo) return;
    const state = liveSync.state;
    if (state.songItemId !== liveSync.itemId) { liveSync.onFollowItem(state.songItemId); return; }
    setCurrentSectionIdx(state.sectionIdx || 0);
    // Con el espejo andando, la posición exacta ya llega por ahí: saltar al inicio de la parte lo movería de más.
    if (Date.now() - ultimoEspejoRef.current < 2000) return;
    indexRefs.current[state.sectionIdx || 0]?.scrollIntoView({ behavior: "smooth", block: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otherLeaderFresh, siguiendo, liveSync?.state?.sectionIdx, liveSync?.state?.songItemId]);

  // ---- Modo espejo (Eldin, 2026-12-10, src/lib/espejoMusicos.js): quien dirige arrastra la pantalla y a
  // los que se unieron se les mueve igual, al mismo renglón aunque su pantalla sea de otro tamaño. ----
  const espejo = liveSync?.espejo || null;
  const ultimoEspejoRef = useRef(0);
  const saltoRef = useRef(0); // tocó una parte o una flecha: la marca la puso él, no el arrastre
  const marcaRef = useRef(currentSectionIdx);
  marcaRef.current = currentSectionIdx;
  const liveSyncRef = useRef(liveSync);
  liveSyncRef.current = liveSync;
  const orderRef = useRef(order);
  orderRef.current = order;
  const esPagina = (cont) => cont === document.scrollingElement || cont === document.documentElement;
  const lineaDeLectura = (cont) => (esPagina(cont) ? 0 : cont.getBoundingClientRect().top) + 12;
  const rectsDelOrden = () => orderRef.current.map((_, i) => {
    const el = indexRefs.current[i];
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: r.top, height: r.height };
  });
  // Quien dirige: manda su punto de lectura mientras arrastra (unas 8 veces por segundo) y la parte
  // marcada arriba sigue a la que está en el primer tercio de su pantalla.
  useEffect(() => {
    if (!espejo || !isLeaderMe || !containerRef.current) return undefined;
    const cont = contenedorDeScroll(containerRef.current);
    const blanco = esPagina(cont) ? window : cont;
    let timer = null;
    let ultimo = 0;
    const mandar = () => {
      timer = null;
      ultimo = Date.now();
      const ls = liveSyncRef.current;
      const linea = lineaDeLectura(cont);
      const rects = rectsDelOrden();
      const punto = puntoDeLectura(rects, linea);
      if (!punto || !ls) return;
      const alto = esPagina(cont) ? window.innerHeight : cont.clientHeight;
      const marca = puntoDeLectura(rects, linea + alto / 3)?.idx ?? punto.idx;
      espejo.enviar({ lider: ls.deviceId, itemId: ls.itemId, idx: punto.idx, frac: punto.frac, marca });
      if (marca !== marcaRef.current && Date.now() - saltoRef.current > 900) {
        marcaRef.current = marca;
        setCurrentSectionIdx(marca);
        ls.onUpdate({ sectionIdx: marca, heartbeat: new Date().toISOString() });
      }
    };
    const alMover = () => {
      if (timer) return;
      timer = setTimeout(mandar, Math.max(0, 120 - (Date.now() - ultimo)));
    };
    blanco.addEventListener("scroll", alMover, { passive: true });
    return () => { blanco.removeEventListener("scroll", alMover); if (timer) clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [espejo, isLeaderMe, liveSync?.itemId]);
  // Quien se unió: va al mismo punto. Si mueve su pantalla con el dedo se queda ahí hasta que quien
  // dirige se vuelva a mover.
  useEffect(() => {
    if (!espejo) return undefined;
    return espejo.escuchar((p) => {
      const ls = liveSyncRef.current;
      if (!p || !ls?.unido || !ls.state?.liderId || ls.state.liderId === ls.deviceId) return;
      if (p.lider !== ls.state.liderId || p.itemId !== ls.itemId || !containerRef.current) return;
      ultimoEspejoRef.current = Date.now();
      const cont = contenedorDeScroll(containerRef.current);
      const delta = desplazamientoPara(rectsDelOrden(), p, lineaDeLectura(cont));
      if (Math.abs(delta) > 1) (esPagina(cont) ? window : cont).scrollBy({ top: delta });
      if (typeof p.marca === "number" && p.marca !== marcaRef.current) setCurrentSectionIdx(p.marca);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [espejo]);
  // Al volver de otra app (la de la mixer), quien dirige avisa de una vez que sigue ahí.
  useEffect(() => {
    if (!isLeaderMe) return undefined;
    const alVolver = () => { if (document.visibilityState === "visible") liveSyncRef.current?.onUpdate({ heartbeat: new Date().toISOString() }); };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [isLeaderMe]);

  // ---- Notas por parte (pedido de Eldin, 2026-10-14): la del líder la ven todos; "mi nota" solo yo. ----
  const [notas, setNotas] = useState({ disponible: false, equipo: {}, mias: {} });
  // Modo "Anotar" (pedido de Eldin, 2026-10-14): toda la canción en edición a la vez — etiquetas de un
  // toque (x2, Sube, Solo voz…) y un renglón por parte, más una nota de toda la canción. Se guarda solo.
  // Todo vive en notas_seccion: la nota de la canción es seccion_clave "_cancion" y las etiquetas de una
  // parte son "<clave>#tags" (texto separado por comas) — sin tablas nuevas.
  useEffect(() => {
    if (!song?.id || !notasCtx?.usuarioId) return;
    let vivo = true;
    cargarNotas(song.id, notasCtx.usuarioId).then((r) => { if (vivo) setNotas(r); }).catch(() => {});
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song?.id, notasCtx?.usuarioId]);
  const [anotando, setAnotando] = useState(false);
  const [capaElegida, setCapa] = useState("equipo");
  const capa = notasCtx?.puedeEquipo ? capaElegida : "mias";
  const [guardandoNotas, setGuardandoNotas] = useState(0);
  const timersNotasRef = useRef({});
  const pendientesRef = useRef({});
  const textoNota = (c, campo) => notas[c]?.[campo]?.texto || "";
  const guardarCampo = (c, campo, texto) => {
    setGuardandoNotas((g) => g + 1);
    return guardarNota({ cancionId: song.id, seccionClave: campo, duenoId: c === "equipo" ? DUENO_EQUIPO : notasCtx.usuarioId, texto, nombre: notasCtx.nombre })
      .catch((e) => notifyError("No se pudo guardar la nota", e))
      .finally(() => setGuardandoNotas((g) => g - 1));
  };
  const ponerLocal = (c, campo, texto) => setNotas((prev) => ({ ...prev, [c]: { ...prev[c], [campo]: { ...(prev[c][campo] || {}), texto, editado_nombre: notasCtx.nombre } } }));
  const escribirNota = (c, campo, texto) => {
    ponerLocal(c, campo, texto);
    const k = `${c}|${campo}`;
    pendientesRef.current[k] = texto;
    clearTimeout(timersNotasRef.current[k]);
    timersNotasRef.current[k] = setTimeout(() => { delete timersNotasRef.current[k]; delete pendientesRef.current[k]; guardarCampo(c, campo, texto); }, 700);
  };
  const guardarPendientes = () => {
    Object.entries(timersNotasRef.current).forEach(([k, t]) => {
      clearTimeout(t);
      const [c, campo] = k.split("|");
      guardarCampo(c, campo, pendientesRef.current[k]);
    });
    timersNotasRef.current = {};
    pendientesRef.current = {};
  };
  useEffect(() => () => guardarPendientes(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const etiquetasDe = (c, clave) => textoNota(c, `${clave}#tags`).split(",").map((x) => x.trim()).filter(Boolean);
  const alternarEtiqueta = (c, clave, et) => {
    const act = etiquetasDe(c, clave);
    const sig = act.includes(et) ? act.filter((x) => x !== et) : [...act, et];
    ponerLocal(c, `${clave}#tags`, sig.join(","));
    guardarCampo(c, `${clave}#tags`, sig.join(","));
  };
  // Tocar una nota abre "Anotar" justo en esa parte; la × la borra de un toque.
  const puedeEditarCapa = (c) => c === "mias" || !!notasCtx?.puedeEquipo;
  const abrirAnotarEn = (c, campo) => {
    if (puedeEditarCapa(c)) setCapa(c);
    setAnotando(true);
    setTimeout(() => {
      const el = document.querySelector(`[data-anotar="${campo}"] textarea`);
      if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.focus({ preventScroll: true }); }
    }, 80);
  };
  const borrarNota = (c, campo) => { ponerLocal(c, campo, ""); guardarCampo(c, campo, ""); showToast("Nota borrada", "info"); };

  // La fila de partes sigue sola a la que suena (solo de lado: nunca mueve la página hacia arriba).
  const filaPartesRef = useRef(null);
  useEffect(() => {
    const fila = filaPartesRef.current;
    const pill = fila?.querySelector(`[data-pill="${currentSectionIdx}"]`);
    if (fila && currentSectionIdx === 0) { fila.scrollLeft = 0; return; } // al inicio se ve también "Ocultar u ordenar"
    if (!fila || !pill) return;
    fila.scrollTo({ left: pill.offsetLeft - fila.offsetLeft - fila.clientWidth / 2 + pill.offsetWidth / 2, behavior: "smooth" });
  }, [currentSectionIdx]);
  const goToSectionIdx = (i) => {
    const clamped = Math.max(0, Math.min(order.length - 1, i));
    saltoRef.current = Date.now();
    setCurrentSectionIdx(clamped);
    indexRefs.current[clamped]?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (isLeaderMe) liveSync.onUpdate({ sectionIdx: clamped, heartbeat: new Date().toISOString() });
  };
  const toggleAutoMode = () => {
    if (!porMiCuenta) return; // quien dirige o sigue no usa auto-avance: todo va a mano, en espejo
    const next = !autoMode;
    setAutoMode(next);
  };
  // Unirse a quien dirige: desde ahora este dispositivo refleja su canción y su sección.
  const unirme = () => {
    setAutoMode(false);
    liveSync.setUnido(true);
    if (liveSync.state?.songItemId && liveSync.state.songItemId !== liveSync.itemId) liveSync.onFollowItem(liveSync.state.songItemId);
    else setCurrentSectionIdx(liveSync.state?.sectionIdx || 0);
  };
  const irAMiRitmo = () => liveSync.setUnido(false);
  // Empezar a dirigir: solo si nadie más está dirigiendo ahora mismo. Los demás NO lo siguen solos,
  // les aparece "Unirme a <nombre>" y cada uno decide.
  const dirigir = () => {
    setAutoMode(false);
    liveSync.setUnido(false);
    liveSync.onUpdate({ liderId: liveSync.deviceId, liderNombre: liveSync.myName || null, songItemId: liveSync.itemId, sectionIdx: currentSectionIdx, heartbeat: new Date().toISOString() });
  };
  const dejarDeDirigir = () => liveSync.onUpdate({ liderId: null, liderNombre: null, heartbeat: null });
  const handleTap = () => {
    if (!porMiCuenta) return; // quien dirige o sigue va a mano, sin BPM
    const now = Date.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 3000).concat(now).slice(-8);
    tapTimesRef.current = recent;
    if (recent.length >= 2) {
      const intervals = recent.slice(1).map((t, i) => t - recent[i]);
      const avgMs = intervals.reduce((a, b) => a + b, 0) / intervals.length;
      const bpm = Math.round(60000 / avgMs);
      setLiveBpm(bpm);
    }
  };
  useEffect(() => {
    if (!autoMode || !song || !porMiCuenta) return; // quien dirige o sigue va a mano; los demás pueden usar su propio auto-avance
    const key = order[currentSectionIdx];
    const block = song.blocks[key];
    if (!block) return;
    const beatsPerBar = tiemposPorCompas(song.compas);
    const durationMs = Math.max(1500, ((block.bars || 8) * beatsPerBar / liveBpm) * 60000);
    const timer = setTimeout(() => {
      if (currentSectionIdx >= order.length - 1) { // se acabó la canción
        setAutoMode(false);
        alTerminar?.(); // repertorio en Modo Músico: pasa sola a la siguiente
        return;
      }
      goToSectionIdx(currentSectionIdx + 1);
    }, durationMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoMode, currentSectionIdx, liveBpm, order, song, porMiCuenta, alTerminar]);
  // Deslizar entre canciones (Pointer Events: mouse, dedo y lápiz igual). Desde 2026-12-15 el gesto se
  // escucha en TODA el área de la pantalla que hace scroll, no solo en la columna de la canción (máx.
  // 820 px): en una tablet acostada los costados vacíos y el espacio debajo de una canción corta no
  // respondían, y por ahí es justo donde se pasa el dedo (setlist y repertorio por igual).
  // setPointerCapture se pide recién cuando el arrastre horizontal ya se confirmó: pedirla en cualquier
  // toque le robaba el clic a los botones de adentro.
  const gestoRef = useRef({});
  gestoRef.current = { onPrev, onNext };
  const dragXRef = useRef(0);
  const phaseRef = useRef("idle");
  const moverA = (x) => { dragXRef.current = x; setDragX(x); };
  const ponerFase = (f) => { phaseRef.current = f; setPhase(f); };
  const puedeDeslizar = !!(onPrev || onNext);
  useEffect(() => {
    if (!puedeDeslizar) return undefined;
    let area = containerRef.current?.parentElement;
    while (area && area !== document.body) {
      const oy = getComputedStyle(area).overflowY;
      if (oy === "auto" || oy === "scroll") break;
      area = area.parentElement;
    }
    if (!area || area === document.body) area = document.documentElement;
    const touchAntes = area.style.touchAction;
    area.style.touchAction = "pan-y";
    const reiniciar = () => { pointerStartRef.current = null; draggingRef.current = false; };
    const down = (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      pointerStartRef.current = { x: e.clientX, y: e.clientY };
      draggingRef.current = false;
    };
    const move = (e) => {
      const start = pointerStartRef.current;
      if (!start || phaseRef.current === "exiting") return;
      const { onPrev: prev, onNext: next } = gestoRef.current;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!draggingRef.current) {
        if (Math.abs(dx) < 8) return; // todavía no se nota la intención del gesto
        if (Math.abs(dy) > Math.abs(dx)) { pointerStartRef.current = null; return; } // es scroll vertical
        draggingRef.current = true;
        ponerFase("dragging");
        try { area.setPointerCapture?.(e.pointerId); } catch { /* el dedo ya se soltó */ }
      }
      // Resistencia (se mueve, pero poco) si se arrastra hacia un lado sin canción a la que ir.
      moverA((dx < 0 && !next) || (dx > 0 && !prev) ? dx * 0.25 : dx);
    };
    const up = () => {
      const eraArrastre = draggingRef.current;
      reiniciar();
      if (!eraArrastre) return;
      const { onPrev: prev, onNext: next } = gestoRef.current;
      const x = dragXRef.current;
      const ancho = containerRef.current?.offsetWidth || 400;
      const ir = x <= -70 && next ? "next" : x >= 70 && prev ? "prev" : null;
      if (!ir) { ponerFase("idle"); moverA(0); return; }
      ponerFase("exiting");
      moverA(ir === "next" ? -ancho : ancho);
      setTimeout(() => { (ir === "next" ? next : prev)(); }, 200);
    };
    const cancel = () => { reiniciar(); if (phaseRef.current !== "exiting") { ponerFase("idle"); moverA(0); } };
    area.addEventListener("pointerdown", down);
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerup", up);
    area.addEventListener("pointercancel", cancel);
    return () => {
      area.style.touchAction = touchAntes;
      area.removeEventListener("pointerdown", down);
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerup", up);
      area.removeEventListener("pointercancel", cancel);
    };
  }, [puedeDeslizar]);
  if (!song) return null;
  const scrollTo = (key) => sectionRefs.current[key]?.scrollIntoView({ behavior: "smooth", block: "start" });
  // Modo "Anotar": UNA entrada por cada aparición en el orden (en el orden en que se canta), cada una con
  // sus etiquetas y su renglón. Las partes que no están en el orden van al final, una vez.
  const itemsAnotar = [
    ...clavesNota.filter((c) => song.blocks[c.parte]),
    ...blockKeys.filter((k) => !order.includes(k)).map((k) => ({ clave: k, parte: k, vez: 1 })),
  ];
  const campoNota = { width: "100%", boxSizing: "border-box", borderRadius: 12, border: "1.5px solid var(--wf-brand-accent)", background: "var(--wf-card)", color: "var(--wf-text)", padding: "9px 11px", fontSize: 15, fontFamily: "inherit", lineHeight: 1.35, outline: "none", resize: "none" };
  const terminarAnotar = () => { guardarPendientes(); setAnotando(false); };
  const panelAnotar = (
    <div>
      <div style={{ position: "sticky", top: 0, zIndex: 3, background: "var(--wf-bg)", padding: "6px 0 10px", display: "flex", alignItems: "center", gap: 8 }}>
        {notasCtx?.puedeEquipo ? (
          <div style={{ flex: 1, display: "flex", background: "var(--wf-hover)", borderRadius: 12, padding: 3 }}>
            {[["equipo", "Para todos"], ["mias", "Solo para mí"]].map(([v, t]) => (
              <button key={v} onClick={() => setCapa(v)} style={{ flex: 1, border: "none", borderRadius: 9, padding: "8px 4px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", background: capa === v ? "var(--wf-card)" : "transparent", color: capa === v ? (v === "equipo" ? "#B58500" : "#2F5FA8") : "var(--wf-faint)", boxShadow: capa === v ? "0 1px 4px rgba(0,0,0,0.12)" : "none" }}>{t}</button>
            ))}
          </div>
        ) : <span style={{ flex: 1, fontSize: 12.5, fontWeight: 700, color: "#2F5FA8" }}>Tus notas · solo las ves tú</span>}
        <span style={{ fontSize: 11, color: "var(--wf-faint)", whiteSpace: "nowrap" }}>{guardandoNotas > 0 ? "Guardando…" : "✓ Guardado"}</span>
        <button onClick={terminarAnotar} style={{ background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", border: "none", borderRadius: 12, padding: "9px 16px", fontWeight: 800, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>Listo</button>
      </div>
      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.5, color: "var(--wf-muted)", margin: "4px 0 6px" }}>NOTA DE TODA LA CANCIÓN</div>
      <div data-anotar="_cancion"><textarea rows={2} value={textoNota(capa, "_cancion")} onChange={(e) => escribirNota(capa, "_cancion", e.target.value)} placeholder="Ej.: intro 4 compases solo guitarra · terminamos en el coro" style={{ ...campoNota, marginBottom: 18 }} /></div>
      {itemsAnotar.map(({ clave, parte, vez }) => {
        const b = song.blocks[parte];
        const color = badgeColor(b.badge);
        const activas = etiquetasDe(capa, clave);
        return (
          <div key={clave} data-anotar={clave} style={{ marginBottom: 18 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: `${color}22`, borderRadius: 20, padding: "5px 12px", marginBottom: 8 }}>
              <span style={{ width: 22, height: 22, borderRadius: "50%", border: `1.5px solid ${color}`, color, fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{b.badge}</span>
              <span style={{ fontSize: 13, fontWeight: 700 }}>{vez > 1 ? `${b.label} · ${vez}.ª vez` : b.label}</span>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
              {ETIQUETAS_PARTE.map((et) => {
                const on = activas.includes(et);
                return (
                  <button key={et} onClick={() => alternarEtiqueta(capa, clave, et)}
                    style={{ border: `1.5px solid ${on ? (capa === "equipo" ? "var(--wf-brand-primary)" : "#2F5FA8") : "var(--wf-border)"}`, background: on ? (capa === "equipo" ? "var(--wf-brand-primary)" : "#2F5FA8") : "var(--wf-card)", color: on ? "#fff" : "var(--wf-text)", borderRadius: 14, padding: "7px 12px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>{et}</button>
                );
              })}
            </div>
            <textarea rows={1} value={textoNota(capa, clave)} onChange={(e) => escribirNota(capa, clave, e.target.value)} placeholder={vez > 1 ? `Nota para ${b.label} (${vez}.ª vez)…` : `Nota para ${b.label}…`} style={campoNota} />
          </div>
        );
      })}
      <button onClick={terminarAnotar} style={{ ...primaryBtn, minHeight: 46, marginBottom: 10 }}>Listo</button>
    </div>
  );
  const textoTono = `${inst.semitonos ? `${acordeEn(tonoQueLeo)} · ${inst.label}` : acordeEn(displayedKey)}${cejilla > 0 ? ` · cejilla ${cejilla}` : ""}`;
  const telefono = window.innerWidth < 768;
  const apretado = telefono && window.innerWidth / escalaPagina() < 360; // teléfono angosto o letra muy grande: Editar pasa a "⋯"
  const puedeMaterial = song.hasAttachment || notasCtx?.puedeEquipo;
  const ventanaTono = showTonalidadModal && (
    <TonalidadModal
      song={song}
      displayedKey={displayedKey}
      cejilla={cejilla}
      setCejilla={setCejilla}
      cejillaResultKey={cejillaResultKey}
      keyOriginal={keyOriginal}
      puedeCambiarPermanente={(mode === "biblioteca" || mode === "repertorio") && isAdminViewer}
      puedeCambiarLocal={mode === "setlist" || mode === "repertorio"}
      onClose={() => setShowTonalidadModal(false)}
      onGuardarPermanente={(nuevaTonalidad) => { onTranspose(song.id, nuevaTonalidad); setTonalidadLocal(null); setShowTonalidadModal(false); }}
      onGuardarLocal={(nuevaTonalidad) => { setTonalidadLocal(nuevaTonalidad === song.key ? null : nuevaTonalidad); setShowTonalidadModal(false); }}
    />
  );
  const ventanaMaterial = showAdjuntos && (
    <ConPlan funcion="material_cancion" onCerrar={() => setShowAdjuntos(false)}><AdjuntosModal song={song} iglesiaId={iglesiaId} puedeEditar={!!notasCtx?.puedeEquipo} onClose={() => setShowAdjuntos(false)} onCambio={(tiene) => onAdjuntosChange?.(song.id, tiene)} /></ConPlan>
  );
  const enterClass = enterDirection === "next" ? "song-slide-in-right" : enterDirection === "prev" ? "song-slide-in-left" : "screen-enter";

  return (
    <div
      ref={containerRef}
      className={enterClass}
      style={{
        padding: 20, paddingBottom: (onPrev || onNext) ? (nuevo ? 104 : 78) : 20, maxWidth: 820, width: "100%", minHeight: "70vh", margin: "0 auto", boxSizing: "border-box", position: "relative",
        transform: dragX ? `translateX(${dragX}px)` : undefined,
        transition: phase === "dragging" ? "none" : "transform 0.22s ease",
      }}
    >
      {nuevo ? (
        <>
          <div className="wf-cancion-fila">
            <button type="button" onClick={onBack} className="wf-redondo" data-blanco aria-label="Volver" title="Volver"><ArrowLeft size={22} /></button>
            <span style={{ flex: 1 }} />
            <button type="button" onClick={() => setShowTonalidadModal(true)} className="wf-pastilla" data-blanco title="Cambiar tonalidad">{textoTono} <ChevronDown size={17} color="var(--wf-muted)" /></button>
            {onAgregarCancion && !telefono && <button type="button" onClick={onAgregarCancion} className="wf-pastilla" data-blanco title="Agregar una canción sin salir de esta"><Plus size={18} /> Canción</button>}
            {puedeMaterial && (song.hasAttachment || !telefono) && (
              <button type="button" onClick={() => setShowAdjuntos(true)} className={telefono ? "wf-redondo" : "wf-pastilla"} data-blanco title="Material: videos, tutoriales y partituras" aria-label="Material" style={song.hasAttachment ? { color: "var(--wf-active-text)" } : undefined}><Paperclip size={19} />{telefono ? "" : " Material"}</button>
            )}
            {isAdminViewer && !apretado && <button type="button" onClick={onEdit} className={telefono ? "wf-redondo" : "wf-pastilla"} data-blanco aria-label="Editar" title="Editar la canción"><Pencil size={18} />{telefono ? "" : " Editar"}</button>}
            <MenuPuntos blanco opciones={[
              apretado && isAdminViewer && { texto: "Editar", Icon: Pencil, accion: onEdit },
              telefono && onAgregarCancion && { texto: "Agregar otra canción", Icon: Plus, accion: onAgregarCancion },
              telefono && puedeMaterial && !song.hasAttachment && { texto: "Agregar material", Icon: Paperclip, accion: () => setShowAdjuntos(true) },
              isAdminViewer && { texto: "Eliminar canción", Icon: Trash2, accion: () => onDelete(song), peligro: true },
            ]} />
          </div>
          <div data-pieza={`cancion-${piezaId ?? song.id}`} className="wf-cancion-titulo">
            <h2>{song.title}</h2>
            <div>{song.artist || "Unknown"} · {song.tempo} bpm{song.compas ? ` · ${song.compas}` : ""}{positionLabel && <b> · {positionLabel}{positionDonde ? ` ${positionDonde}` : ""}</b>}</div>
          </div>
          {ventanaTono}
          {ventanaMaterial}
        </>
      ) : (
        <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <button onClick={onBack} style={iconGhost}><ArrowLeft size={16} /></button>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            onClick={() => setShowTonalidadModal(true)}
            title="Cambiar tonalidad"
            className="hoverable"
            style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 10, padding: "5px 8px", color: "var(--wf-text-2)", cursor: "pointer" }}
          >
            {textoTono}
            <ChevronDown size={12} />
          </button>
          {ventanaTono}
          {/* "+ Canción" (2026-12-10): agregar al setlist / repertorio sin salir de la canción. */}
          {onAgregarCancion && (
            <button onClick={onAgregarCancion} title="Agregar una canción sin salir de esta" className="hoverable"
              style={{ display: "flex", alignItems: "center", gap: 4, height: 32, padding: "0 10px", background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 10, cursor: "pointer", color: "var(--wf-text-2)", fontSize: 12, fontWeight: 700, fontFamily: "inherit" }}>
              <Plus size={15} /> Canción
            </button>
          )}
          {(song.hasAttachment || notasCtx?.puedeEquipo) && (
            <button onClick={() => setShowAdjuntos(true)} title="Material: videos, tutoriales y partituras" className="hoverable"
              style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", gap: 5, height: 32, padding: "0 10px", background: song.hasAttachment ? "var(--wf-active-bg)" : "var(--wf-hover)", border: `1px solid ${song.hasAttachment ? "var(--wf-brand-accent)" : "var(--wf-border)"}`, borderRadius: 10, cursor: "pointer", color: song.hasAttachment ? "var(--wf-brand-accent)" : "var(--wf-text-2)", fontSize: 12, fontWeight: 700, fontFamily: "inherit" }}>
              <Paperclip size={15} /> Material
            </button>
          )}
          {ventanaMaterial}
          {isAdminViewer && (
            <button onClick={onEdit} style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "7px 12px", fontSize: 12, fontWeight: 700, color: "var(--wf-text)", cursor: "pointer" }}>
              <Pencil size={14} /> Editar
            </button>
          )}
          {isAdminViewer && (
            <button onClick={() => onDelete(song)} title="Eliminar canción" style={iconGhost}>
              <Trash2 size={14} color="#C23B32" />
            </button>
          )}
        </div>
      </div>

      <h2 style={{ fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: 24, fontWeight: 600, margin: "0 0 4px" }}>{song.title}</h2>
      <div style={{ fontSize: 13, color: "var(--wf-muted)", marginBottom: 16 }}>
        {song.artist || "Unknown"} · {song.tempo} bpm{song.compas ? ` · ${song.compas}` : ""}
        {positionLabel && <span style={{ marginLeft: 8, fontWeight: 700, color: "var(--wf-brand-accent)" }}>· {positionLabel}{positionDonde ? ` ${positionDonde}` : ""}</span>}
      </div>
        </>
      )}
      {inst.semitonos > 0 && (
        <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--wf-text-2)", background: "var(--wf-hover)", borderRadius: 12, padding: "7px 12px", margin: "-6px 0 14px" }}>
          Instrumento en {inst.label}: tú tocas en <b>{acordeEn(tonoQueLeo)}</b> · la banda suena en <b>{acordeEn(displayedKey)}</b>
        </div>
      )}

      <div className={nuevo ? "wf-herramientas" : undefined} style={{ display: "flex", alignItems: "center", gap: 8, background: (autoMode || isLeaderMe) ? "var(--wf-active-bg)" : "var(--wf-bg)", border: `1px solid ${(autoMode || isLeaderMe) ? "var(--wf-brand-accent)" : "var(--wf-divider)"}`, borderRadius: 16, padding: "8px 10px", marginBottom: 16, flexWrap: "wrap" }}>
        {/* Modo Músico es voluntario: alguien dirige, y cada músico decide si se une o va a su propio
            ritmo. Igual en vivo y en un ensayo/repertorio/canción suelta (cada ensayo con su canal).
            Plan Gratis: sin Modo Músico (auto-avance, dirigir, ensayar juntos) — se ven los acordes y se
            avanza a mano, y el candado abre la ventana de planes. */}
        {!modoMusicoPermitido ? (
          <button onClick={abrirPlanes} className="hoverable" title="Modo Músico es parte de los planes Ministerio e Iglesia" style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-card)", color: "var(--wf-muted)", border: "1px dashed var(--wf-border)", borderRadius: 12, padding: "6px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
            <Lock size={13} /> Modo Músico · Plan Ministerio
          </button>
        ) : isLeaderMe ? (
          <>
            <span style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", borderRadius: 12, padding: "6px 10px", fontSize: 12, fontWeight: 700 }}><Radio size={13} /> Estás dirigiendo</span>
            <button onClick={dejarDeDirigir} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-card)", color: "var(--wf-text)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "6px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Dejar de dirigir</button>
          </>
        ) : siguiendo ? (
          <>
            {wasFollowingStaleLeader ? (
              <span style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-hover)", color: "var(--wf-muted)", borderRadius: 12, padding: "6px 10px", fontSize: 12, fontWeight: 700 }}><Pause size={13} /> {leaderAway ? `${nombreLider} salió un momento` : `Pausado: ${nombreLider} se desconectó`}</span>
            ) : (
              <span style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", borderRadius: 12, padding: "6px 10px", fontSize: 12, fontWeight: 700 }}><Radio size={13} /> Siguiendo a {nombreLider}</span>
            )}
            <button onClick={irAMiRitmo} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-card)", color: "var(--wf-text)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "6px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Ir a mi ritmo</button>
          </>
        ) : (
          <>
            {isLive && otherLeaderFresh && (
              <button onClick={unirme} className="hoverable" style={{ ...{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-card)", color: "var(--wf-text)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "6px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", border: "none" }}><Users size={13} /> Unirme a {nombreLider}</button>
            )}
            {isLive && leaderAway && (
              <span style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-hover)", color: "var(--wf-muted)", borderRadius: 12, padding: "6px 10px", fontSize: 12, fontWeight: 700 }}><Pause size={13} /> {nombreLider} salió un momento</span>
            )}
            {isLive && !otherLeaderFresh && !leaderAway && (
              <button onClick={dirigir} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-card)", color: "var(--wf-text)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "6px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}><Radio size={13} /> Dirigir a los músicos</button>
            )}
            <button onClick={toggleAutoMode} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 6, background: autoMode ? "var(--wf-brand-accent)" : "var(--wf-card)", color: autoMode ? "var(--wf-on-brand-accent)" : "var(--wf-text)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "6px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              {autoMode ? <><Pause size={13} /> Auto-avance: ON</> : <><Play size={13} /> Auto-avance</>}
            </button>
          </>
        )}
        {notas.disponible && (
          <button onClick={() => setAnotando(true)} className="hoverable" style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-card)", color: "var(--wf-text)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "6px 10px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
            <PencilLine size={13} /> Anotar
          </button>
        )}
        <button onClick={() => goToSectionIdx(currentSectionIdx - 1)} disabled={currentSectionIdx === 0} style={{ ...iconGhost, opacity: currentSectionIdx === 0 ? 0.4 : 1 }}><ChevronLeft size={16} /></button>
        <button onClick={() => goToSectionIdx(currentSectionIdx + 1)} disabled={currentSectionIdx >= order.length - 1} style={{ ...iconGhost, opacity: currentSectionIdx >= order.length - 1 ? 0.4 : 1 }}><ChevronRight size={16} /></button>
        {/* Respaldo manual: si por lo que sea el líder queda pegado (perdió señal, cerró la app) y hay
            que esperar no es opción a mitad de un culto, cualquiera puede reiniciar Modo Músico de una —
            nadie queda de líder, el próximo que toque "Modo Músico" toma el mando limpio. OJO: tiene que
            seguir visible cuando el líder ya está "leaderStale" (no solo isFollowingNow, que exige
            frescura) — si no, este botón desaparecía justo cuando más hacía falta: apenas el líder se
            pone viejo/caído es cuando alguien necesita poder reiniciar, no antes. */}
        {isLive && (isLeaderMe || siguiendo || leaderStale) && (
          <button
            onClick={async () => {
              if (!(await confirmDialog("¿Reiniciar Modo Músico? Nadie va a quedar dirigiendo, y cualquiera podrá tocar \"Dirigir a los músicos\".", { textoConfirmar: "Reiniciar" }))) return;
              if (liveSync.ensayo) { liveSync.onReset?.(); return; }
              clearMusicoLive(iglesiaId).catch((e) => notifyError("No se pudo reiniciar Modo Músico", e));
            }}
            title="El líder se quedó pegado (perdió conexión, cerró la app) — esto reinicia Modo Músico para todos"
            className="hoverable" style={iconGhost}
          >
            <RefreshCw size={14} />
          </button>
        )}
        {!anotando && (
          <div title="Tamaño de la letra y los acordes (se guarda en este equipo)" style={{ display: "flex", alignItems: "center", border: "1px solid var(--wf-border)", borderRadius: 12, background: "var(--wf-card)", overflow: "hidden" }}>
            <button onClick={() => cambiarLetraCancion(-1)} disabled={letraCancion <= LETRA_CANCION_MIN} aria-label="Letra más pequeña" style={{ border: "none", background: "none", padding: "6px 10px", fontSize: 12, fontWeight: 800, color: "var(--wf-text)", cursor: "pointer", fontFamily: "inherit", opacity: letraCancion <= LETRA_CANCION_MIN ? 0.35 : 1 }}>A−</button>
            <span style={{ fontSize: 11, fontWeight: 700, color: "var(--wf-muted)", minWidth: 34, textAlign: "center" }}>{Math.round(letraCancion * 100)}%</span>
            <button onClick={() => cambiarLetraCancion(1)} disabled={letraCancion >= LETRA_CANCION_MAX} aria-label="Letra más grande" style={{ border: "none", background: "none", padding: "6px 10px", fontSize: 15, fontWeight: 800, color: "var(--wf-text)", cursor: "pointer", fontFamily: "inherit", opacity: letraCancion >= LETRA_CANCION_MAX ? 0.35 : 1 }}>A+</button>
          </div>
        )}
        {/* TAP tempo y el bpm ya no aplican en vivo — ahí no hay compases/BPM, solo el líder avanzando a
            mano y todos reflejándolo. */}
        {porMiCuenta && modoMusicoPermitido && (
          <>
            <button onClick={handleTap} className="hoverable" style={{ background: "var(--wf-card)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "6px 12px", fontSize: 12, fontWeight: 700, color: "var(--wf-text)", cursor: "pointer" }}>TAP</button>
            <span style={{ fontSize: 12, fontWeight: 700, color: "var(--wf-muted)" }}>{liveBpm} bpm</span>
          </>
        )}
      </div>

      {anotando ? panelAnotar : (<div style={{ "--wf-letra-cancion": letraCancion }}>
      {(["equipo", "mias"]).map((c) => textoNota(c, "_cancion").trim() && (
        <TiraNota key={c} tipo={c} etiqueta={c === "equipo" ? "NOTA DE LA CANCIÓN · LÍDER" : "NOTA DE LA CANCIÓN · MÍA"} texto={textoNota(c, "_cancion")}
          onAbrir={() => abrirAnotarEn(c, "_cancion")} onBorrar={puedeEditarCapa(c) ? () => borrarNota(c, "_cancion") : null} />
      ))}
      {/* Partes de la canción EN ORDEN (pedido de Eldin, 2026-10-14: con solo "V1"/"C" no se sabía qué
          parte era). Se lee el nombre completo, y la parte que suena queda resaltada; en celular la fila
          se desliza de lado y sigue sola a la parte actual. */}
      <div ref={filaPartesRef} className={nuevo ? "chordbar-scroll wf-partes" : "chordbar-scroll"} style={{ display: "flex", gap: 6, marginBottom: 20, overflowX: "auto", paddingBottom: 2 }}>
        {/* Ocultar o reordenar partes solo en este culto / repertorio, sin salir de la canción (2026-12-22). */}
        {onOrdenPartes && (
          <button onClick={onOrdenPartes} title="Ocultar o cambiar de lugar las partes, solo en esta lista" className="hoverable"
            style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 6, borderRadius: 18, border: "1.5px dashed #1F8A73", background: "transparent", color: "#1F8A73", fontSize: 12.5, fontWeight: 700, padding: "6px 12px 6px 10px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit" }}>
            <ListOrdered size={15} /> Ocultar u ordenar
          </button>
        )}
        {order.map((key, i) => {
          const b = song.blocks[key];
          if (!b) return null;
          const color = badgeColor(b.badge);
          const actual = (autoMode || isLive) && i === currentSectionIdx;
          return (
            <button key={`${key}-${i}`} data-pill={i}
              onClick={() => goToSectionIdx(i)} className="hoverable"
              style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: 6, borderRadius: 18, border: `1.5px solid ${color}`, background: actual ? color : "transparent", color: actual ? "#fff" : "var(--wf-text)", fontSize: 12.5, fontWeight: 700, padding: "6px 12px 6px 6px", cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit" }}>
              <span style={{ minWidth: 22, height: 22, borderRadius: 11, padding: "0 4px", boxSizing: "border-box", background: actual ? "rgba(255,255,255,0.25)" : `${color}22`, color: actual ? "#fff" : color, fontSize: 10, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{semitonosCambio(b) ? "↑" : b.badge}</span>
              {semitonosCambio(b) ? textoCambio(semitonosCambio(b), acordeEn(tonoMas(tonoQueLeo, cambios[i]))) : (b.label || b.badge)}
            </button>
          );
        })}
      </div>

      {order.map((key, i) => {
        const b = song.blocks[key];
        if (!b) return null;
        const color = badgeColor(b.badge);
        // Antes solo se resaltaba con el auto-avance por BPM (autoMode) — en vivo ya no hay auto-avance
        // (ver más arriba), pero la sección "actual" del líder/seguidor sigue siendo currentSectionIdx,
        // así que también cuenta para resaltar cuál es la que está sonando ahora.
        const isActive = (autoMode || isLive) && i === currentSectionIdx;
        return (
          // Tocar la TARJETA de la sección (letra+acordes, no los círculos de arriba) salta ahí mismo —
          // en vivo, si sos el líder, ese salto se refleja al instante en todos los demás músicos, como
          // pedido: cada parte de la canción funciona como un botón propio, no solo el badge de arriba.
          <div
            key={`${key}-${i}`}
            ref={(el) => { if (!sectionRefs.current[key]) sectionRefs.current[key] = el; indexRefs.current[i] = el; }}
            onClick={() => goToSectionIdx(i)}
            role="button"
            tabIndex={0}
            className="hoverable"
            style={{ marginBottom: nuevo ? 20 : 16, borderRadius: nuevo ? 20 : 14, outline: isActive ? "2px solid var(--wf-brand-accent)" : "none", outlineOffset: 3, cursor: "pointer" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 8, background: `${color}22`, borderRadius: 20, padding: "5px 12px", marginRight: 2 }}>
                <span style={{ width: 22, height: 22, borderRadius: "50%", border: `1.5px solid ${color}`, color, fontSize: 10, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{semitonosCambio(b) ? "↑" : b.badge}</span>
                <span style={{ fontSize: "calc(13px * var(--wf-letra-cancion, 1))", fontWeight: 700 }}>{b.label}</span>
              </div>
              {semitonosCambio(b) > 0 && (
                <span style={{ fontSize: 13, fontWeight: 800, color: "#fff", background: COLOR_CAMBIO, borderRadius: 20, padding: "5px 12px" }}>
                  {textoCambio(semitonosCambio(b), acordeEn(tonoMas(tonoQueLeo, cambios[i])))}
                </span>
              )}
              {etiquetasDe("equipo", clavesNota[i].clave).map((et) => <EtiquetaParte key={`e-${et}`} texto={et} />)}
              {etiquetasDe("mias", clavesNota[i].clave).map((et) => <EtiquetaParte key={`m-${et}`} texto={et} mia />)}
            </div>
            {textoNota("equipo", clavesNota[i].clave).trim() && <TiraNota tipo="equipo" etiqueta="LÍDER" texto={textoNota("equipo", clavesNota[i].clave)} onAbrir={() => abrirAnotarEn("equipo", clavesNota[i].clave)} onBorrar={puedeEditarCapa("equipo") ? () => borrarNota("equipo", clavesNota[i].clave) : null} />}
            {textoNota("mias", clavesNota[i].clave).trim() && <TiraNota tipo="mias" etiqueta="MI NOTA" texto={textoNota("mias", clavesNota[i].clave)} onAbrir={() => abrirAnotarEn("mias", clavesNota[i].clave)} onBorrar={() => borrarNota("mias", clavesNota[i].clave)} />}
            {/* Un "Sube de tono" sin acordes propios es solo el aviso de arriba. */}
            {(!semitonosCambio(b) || b.lines.some((l) => String(l).trim())) && (
            <div style={{ background: isActive ? "var(--wf-active-bg)" : nuevo ? "var(--wf-card)" : "var(--wf-hover)", borderRadius: nuevo ? 20 : 14, padding: 16, boxShadow: nuevo && !isActive ? "var(--wf-sombra)" : undefined }}>
              {/* Sin renglones vacíos dentro de una parte: el músico ve la estrofa corrida (2026-11-20).
                  Después de un "Sube de tono" los acordes salen en el tono nuevo (cambios[i]). */}
              {b.lines.filter((l) => String(l).trim()).map((l, i2) => <ChordsAboveLyrics key={i2} raw={l} semitones={semitonesDesdeOriginal + (cambios[i] || 0)} />)}
            </div>
            )}
          </div>
        );
      })}

      </div>)}

      {/* Fija abajo (como la barra de acordes del editor): para saber qué sigue en Modo Músico sin
          tener que bajar hasta el final de la canción actual ni cambiar de pantalla — antes esta
          pista solo aparecía como texto genérico ("Desliza para cambiar de canción") al final del
          todo del scroll, así que en la práctica había que llegar hasta ahí para verla. */}
      {(onPrev || onNext) && (
        <div className={nuevo ? "wf-antes-despues" : undefined} style={{ position: "fixed", left: 0, right: 0, bottom: "var(--bottom-nav-height, 78px)", background: "var(--wf-card)", borderTop: "1px solid var(--wf-divider)", boxShadow: "0 -4px 14px rgba(22,50,79,0.1)", padding: "8px 6px", zIndex: 40, display: "flex", alignItems: "stretch", gap: 6 }}>
          <button
            onClick={onPrev} disabled={!onPrev} className={onPrev ? "hoverable" : undefined}
            style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", borderRadius: 12, padding: "6px 10px", cursor: onPrev ? "pointer" : "default", opacity: onPrev ? 1 : 0.35, textAlign: "left" }}
          >
            <ChevronLeft size={16} color="var(--wf-faint)" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: "var(--wf-faint)", letterSpacing: nuevo ? 0 : 0.5 }}>{nuevo ? "Anterior" : "ANTERIOR"}</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--wf-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{prevTitle || "—"}</div>
            </div>
          </button>
          <div style={{ width: 1, background: "var(--wf-divider)", flexShrink: 0 }} />
          <button
            onClick={onNext} disabled={!onNext} className={onNext ? "hoverable" : undefined}
            style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 6, background: "none", border: "none", borderRadius: 12, padding: "6px 10px", cursor: onNext ? "pointer" : "default", opacity: onNext ? 1 : 0.35, textAlign: "right" }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: "var(--wf-faint)", letterSpacing: nuevo ? 0 : 0.5 }}>{nuevo ? "Siguiente" : "SIGUIENTE"}</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--wf-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nextTitle || "—"}</div>
            </div>
            <ChevronRight size={16} color="var(--wf-faint)" style={{ flexShrink: 0 }} />
          </button>
        </div>
      )}
    </div>
  );
}

// ---- Notas por parte (ver modo "Anotar" en SongView) ----
const ETIQUETAS_PARTE = ["x2", "Sube", "Baja", "Solo voz", "Solo piano", "Banda completa", "Corte", "Instrumental"];

function EtiquetaParte({ texto, mia }) {
  const naranja = /^x\d/i.test(texto);
  return (
    <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 0.3, textTransform: "uppercase", borderRadius: 9, padding: "3px 8px",
      background: mia ? "transparent" : naranja ? "var(--wf-brand-accent)" : "var(--wf-brand-primary)",
      color: mia ? "#2F5FA8" : naranja ? "var(--wf-on-brand-accent)" : "var(--wf-on-brand-primary)",
      border: mia ? "1.5px solid #2F5FA8" : "1.5px solid transparent" }}>{texto}</span>
  );
}

function TiraNota({ tipo, etiqueta, texto, onAbrir, onBorrar }) {
  const lider = tipo === "equipo";
  const parar = (e) => e.stopPropagation(); // no "saltar a esta parte" ni arrastrar de canción
  return (
    <div onClick={(e) => { parar(e); onAbrir?.(); }} onPointerDown={parar} role="button" title="Tocar para editar"
      style={{ display: "flex", gap: 8, alignItems: "flex-start", background: lider ? "#F6C94526" : "#2F5FA81F", borderLeft: `3px solid ${lider ? "#E0A800" : "#2F5FA8"}`, borderRadius: 10, padding: "8px 6px 8px 10px", marginBottom: 8, fontSize: "calc(13.5px * var(--wf-letra-cancion, 1))", lineHeight: 1.4, cursor: onAbrir ? "pointer" : "default" }}>
      <span style={{ flexShrink: 0, fontSize: 9.5, fontWeight: 800, letterSpacing: 0.4, color: lider ? "#B58500" : "#2F5FA8", background: lider ? "#F6C94540" : "#2F5FA826", borderRadius: 8, padding: "2px 6px", marginTop: 1 }}>{etiqueta}</span>
      <span style={{ whiteSpace: "pre-wrap", flex: 1 }}>{texto}</span>
      {onBorrar && (
        <button onClick={(e) => { parar(e); onBorrar(); }} onPointerDown={parar} aria-label="Borrar nota"
          style={{ flexShrink: 0, width: 28, height: 28, margin: "-4px 0", borderRadius: 14, border: "none", background: "transparent", color: "var(--wf-faint)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          <X size={15} />
        </button>
      )}
    </div>
  );
}

// ---------------- Editor de canciones: asistente por pasos ----------------
// Pedido de Eldin (2026-11-20): "Escribir" quedaba confuso. Ahora una canción nueva se arma en 4
// pasos (Datos → Estructura → Letra → Acordes) con Atrás/Siguiente; solo los Datos son obligatorios.
// Una canción que ya existe usa los mismos pasos como pestañas (más Animación) para ir directo a lo que
// se quiere corregir. La letra se escribe SOLO en Letra y los acordes se ponen SOLO en Acordes
// (tocando una palabra), así nadie cambia la letra sin querer al poner acordes.
const PASOS_CANCION = [["datos", "Datos"], ["estructura", "Estructura"], ["letra", "Letra"], ["acordes", "Acordes"]];

// tituloInicial: al crear una canción desde "Agregar canciones" del setlist, lo que se escribió en el
// buscador llega ya como título (se puede cambiar).
export function SongEditor({ song, isAdminViewer, onCancel, onSave, onDirtyChange, draftGetterRef, tituloInicial = "", iglesiaId = null }) {
  const canEditKey = isAdminViewer || !song;
  const nueva = !song;
  const initialSnapshotRef = useRef(song ? JSON.stringify(normalizarOrden(song)) : JSON.stringify({ ...blankSong(), title: String(tituloInicial || "").trim() }));
  const [draft, setDraft] = useState(() => JSON.parse(initialSnapshotRef.current));
  // La canción como estaba al abrirla, para que al guardar no se borre lo que otra persona cambió mientras tanto.
  const abiertaRef = useRef(Date.now());
  const alAbrir = () => (song ? { ...JSON.parse(initialSnapshotRef.current), desde: abiertaRef.current } : null);
  const [subTab, setSubTab] = useState("datos"); // datos | estructura | letra | acordes | animacion
  // Los acordes como estaban al abrir la canción y cada vez que se abre Letra, lo más nuevo primero: un renglón que se corta de
  // una parte y se pega en otra (aunque en medio se vaya a Estructura a crearla) se lleva los suyos.
  const acordesVistosRef = useRef([]);
  useEffect(() => {
    if (subTab !== "letra" && acordesVistosRef.current.length) return;
    acordesVistosRef.current = [Object.values(draft.blocks).map((b) => b.lines || []), ...acordesVistosRef.current].slice(0, 12);
  }, [subTab]);
  const [pegando, setPegando] = useState(false);
  const raizRef = useRef(null);
  const sinLetra = Object.values(draft.blocks).every((b) => !(b.lines || []).some((l) => String(l).trim())) && Object.values(draft.letra || {}).every((s) => !(s || []).some((x) => (x || []).some((l) => String(l).trim())));

  // En celular, el teclado tapa lo que está "fixed" abajo: hay que saber si está abierto y dónde empieza,
  // para pegar la barra de acordes justo encima (y esconder Atrás/Siguiente y la barra de la app).
  // Ojo (Eldin, 2026-12-06), hay que aguantar dos cosas:
  // - Unos Android achican toda la página al abrir el teclado y otros solo lo visible: se detecta con un
  //   cuadro de texto enfocado + que lo visible se achicó mucho frente a lo más alto visto.
  // - Con el tamaño de letra Grande/Muy grande hay zoom en <html>: los px de "top" se agrandan, por eso
  //   se divide entre el zoom (antes quedaba un hueco entre el teclado y la barra).
  const [keyboardInset, setKeyboardInset] = useState(0);
  const [topeTeclado, setTopeTeclado] = useState(null); // borde de arriba del teclado, en px de la página
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const masAlto = { ancho: window.innerWidth, alto: Math.max(window.innerHeight, vv.height) };
    const escribiendo = () => {
      const a = document.activeElement;
      if (!a) return false;
      if (a.tagName === "TEXTAREA" || a.isContentEditable) return true;
      return a.tagName === "INPUT" && !["checkbox", "radio", "button", "submit", "range", "color", "file"].includes(a.type);
    };
    const revisar = () => {
      if (window.innerWidth !== masAlto.ancho) { masAlto.ancho = window.innerWidth; masAlto.alto = 0; }
      const tapado = window.innerHeight - vv.height - vv.offsetTop; // teclado encima de la página
      const enfocado = escribiendo();
      if (!enfocado) masAlto.alto = Math.max(masAlto.alto, window.innerHeight, vv.height);
      const abierto = enfocado && (tapado > 100 || masAlto.alto - vv.height > 150);
      const zoom = parseFloat(document.documentElement.style.zoom) || 1;
      setKeyboardInset(abierto ? Math.max(tapado, 1) : 0);
      setTopeTeclado(abierto ? (vv.offsetTop + vv.height) / zoom : null);
      if (abierto) document.documentElement.dataset.teclado = "1"; else delete document.documentElement.dataset.teclado;
    };
    let t;
    const luego = () => { clearTimeout(t); t = setTimeout(revisar, 120); };
    vv.addEventListener("resize", revisar);
    vv.addEventListener("scroll", revisar);
    document.addEventListener("focusin", luego);
    document.addEventListener("focusout", luego);
    revisar();
    return () => {
      clearTimeout(t);
      vv.removeEventListener("resize", revisar); vv.removeEventListener("scroll", revisar);
      document.removeEventListener("focusin", luego); document.removeEventListener("focusout", luego);
      delete document.documentElement.dataset.teclado;
    };
  }, []);

  // Avisa al contenedor si hay cambios sin guardar y le deja a mano el borrador actual (ver la
  // confirmación de "atrás" en PrototipoWorshipFlow).
  useEffect(() => {
    if (draftGetterRef) { draftGetterRef.current = () => draft; draftGetterRef.current.alAbrir = alAbrir; }
    if (onDirtyChange) onDirtyChange(JSON.stringify(draft) !== initialSnapshotRef.current);
    return () => { if (onDirtyChange) onDirtyChange(false); if (draftGetterRef) draftGetterRef.current = null; };
  });

  // Solo título y tonalidad son obligatorios; sin artista se guarda como "Unknown" (la regla de siempre).
  const canSave = !!(draft.title.trim() && draft.key.trim());
  const faltan = [!draft.title.trim() && "el título", !draft.key.trim() && "la tonalidad"].filter(Boolean).join(" y ");
  const [isSaving, setIsSaving] = useState(false);
  const handleSaveClick = () => {
    if (isSaving || !canSave) return;
    setIsSaving(true);
    const final = draft.artist.trim() ? draft : { ...draft, artist: "Unknown" };
    Promise.resolve(onSave(final, alAbrir())).catch(() => {}).finally(() => setIsSaving(false));
  };

  const irA = (paso) => {
    setSubTab(paso);
    requestAnimationFrame(() => raizRef.current?.scrollIntoView?.({ block: "start" }));
  };
  const pasoIdx = PASOS_CANCION.findIndex(([v]) => v === subTab);
  // Canción nueva (asistente): atrás del teléfono regresa al paso anterior; desde Datos sale como siempre.
  useCerrarConAtras(nueva && pasoIdx > 0, () => irA(PASOS_CANCION[Math.max(0, pasoIdx - 1)][0]));
  const aplicarPegado = ({ blocks, letra, defaultStructure, key, title }) => {
    // Los renglones vacíos solo cortan diapositivas: a los músicos les queda la estrofa corrida.
    const corridos = Object.fromEntries(Object.entries(blocks).map(([k, b]) => { const l = (b.lines || []).filter((x) => String(x).trim()); return [k, { ...b, lines: l.length ? l : [""] }]; }));
    setDraft((d) => ({ ...d, blocks: corridos, letra, defaultStructure: defaultStructure?.length ? defaultStructure : Object.keys(blocks), key: d.key || key || "", title: d.title.trim() ? d.title : (title || ""), artist: d.artist.trim() ? d.artist : "Unknown" }));
    setPegando(false);
    // Si la letra pegada no traía título o tonalidad, se regresa a Datos para completarlos (antes se iba a Letra y el
    // botón Guardar quedaba apagado sin decir por qué).
    const faltaAlgo = !(draft.title.trim() || String(title || "").trim()) || !(draft.key || key);
    irA(faltaAlgo ? "datos" : "letra");
  };

  const altoNav = "var(--bottom-nav-height, 78px)";
  const conPie = nueva && keyboardInset === 0;
  const abajoAcordes = keyboardInset > 0 ? `${keyboardInset}px` : conPie ? `calc(${altoNav} + 68px)` : altoNav;
  const botonPie = { minHeight: 48, borderRadius: 14, fontWeight: 800, fontSize: 15, cursor: "pointer", fontFamily: "inherit", padding: "0 16px", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 };

  return (
    <div ref={raizRef} style={{ padding: 16, paddingBottom: nueva ? 110 : 24, maxWidth: 820, width: "100%", margin: "0 auto", boxSizing: "border-box", scrollMarginTop: 0 }}>
      <div style={{ position: "sticky", top: 0, zIndex: 5, background: "var(--wf-bg)", paddingBottom: 8, marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button onClick={onCancel} aria-label="Salir" style={{ ...iconGhost, width: 40, height: 40 }}><ArrowLeft size={18} /></button>
          <span style={{ flex: 1, minWidth: 0, fontFamily: "var(--wf-font-titulo)", letterSpacing: "-0.02em", fontSize: 19, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{nueva ? "Nueva canción" : (draft.title || "Editar canción")}</span>
          <button data-tour="cancion-guardar" disabled={!canSave || isSaving} onClick={handleSaveClick} style={{ ...primaryBtn, width: "auto", minHeight: 40, padding: "8px 18px", opacity: canSave && !isSaving ? 1 : 0.4, cursor: canSave && !isSaving ? "pointer" : "not-allowed" }}>{isSaving ? "Guardando…" : "Guardar"}</button>
        </div>
        {/* Los pasos: en una canción nueva marcan el avance (1 de 4…); en una que ya existe son pestañas. */}
        {/* Con el teclado abierto se esconden los pasos: se está escribiendo y así queda más letra a la vista. */}
        <div role="tablist" style={{ display: keyboardInset > 0 ? "none" : "flex", gap: 4, marginTop: 12 }}>
          {[...PASOS_CANCION, ...(nueva ? [] : [["animacion", "Animación"]])].map(([val, label], i) => {
            const activo = subTab === val;
            const hecho = nueva && i < pasoIdx && (i > 0 || canSave); // Datos solo lleva palomita si está completo
            const bloqueado = nueva && i > 0 && !canSave;
            return (
              <button key={val} role="tab" aria-selected={activo} data-tour={`cancion-${val}`} disabled={bloqueado} onClick={() => irA(val)}
                style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: "6px 2px 8px", border: "none", background: "none", cursor: bloqueado ? "not-allowed" : "pointer", opacity: bloqueado ? 0.45 : 1, fontFamily: "inherit", borderBottom: `3px solid ${activo ? "var(--wf-brand-accent)" : hecho ? "color-mix(in srgb, var(--wf-brand-accent) 40%, transparent)" : "var(--wf-divider)"}` }}>
                <span style={{ width: 26, height: 26, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12.5, fontWeight: 800, background: activo ? "var(--wf-brand-accent)" : hecho ? "color-mix(in srgb, var(--wf-brand-accent) 22%, transparent)" : "var(--wf-hover)", color: activo ? "var(--wf-on-brand-accent, #fff)" : "var(--wf-text)" }}>
                  {hecho ? <Check size={14} /> : val === "animacion" ? <Play size={12} /> : i + 1}
                </span>
                <span style={{ fontSize: 11.5, fontWeight: activo ? 800 : 600, color: activo ? "var(--wf-text)" : "var(--wf-muted)", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {subTab === "datos" && (
        <div style={{ maxWidth: 520 }}>
          {nueva && <h2 style={{ fontFamily: "var(--wf-font-titulo)", fontSize: 19, fontWeight: 700, letterSpacing: "-0.02em", margin: "4px 0 4px" }}>Datos de la canción</h2>}
          {nueva && <p style={{ fontSize: 13.5, color: "var(--wf-muted)", margin: "0 0 14px" }}>Solo el título y la tonalidad son obligatorios. Lo demás lo puedes llenar después.</p>}
          {sinLetra && (
            <button onClick={() => setPegando(true)} className="hoverable"
              style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", border: "1.5px dashed var(--wf-brand-accent)", background: "color-mix(in srgb, var(--wf-brand-accent) 8%, transparent)", borderRadius: 16, padding: "12px 14px", marginBottom: 18, cursor: "pointer", color: "var(--wf-text)", fontFamily: "inherit" }}>
              <span style={{ width: 40, height: 40, borderRadius: 12, background: "var(--wf-brand-accent)", color: "var(--wf-brand-primary)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><ClipboardPaste size={20} /></span>
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", fontWeight: 800, fontSize: 14.5 }}>Pegar canción completa</span>
                <span style={{ display: "block", fontSize: 12.5, color: "var(--wf-muted)" }}>¿La copiaste de internet? Pégala y se arma sola.</span>
              </span>
            </button>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Field label="Título" required><input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Nombre de la canción" style={{ ...inputStyle, fontSize: 16, minHeight: 44 }} /></Field>
            <Field label="Tonalidad" required>
              {canEditKey ? (
                <select value={draft.key} onChange={(e) => setDraft({ ...draft, key: e.target.value })} style={{ ...inputStyle, fontSize: 16, minHeight: 44 }}>
                  <option value="">Selecciona tonalidad</option>
                  {KEY_OPTIONS.map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              ) : (
                <div style={{ ...inputStyle, color: "var(--wf-muted)", background: "var(--wf-hover)" }}>
                  {draft.key || "Sin definir"}
                  <span style={{ display: "block", fontSize: 11, color: "var(--wf-faint)", marginTop: 4 }}>Solo un administrador puede cambiar la tonalidad definitiva de la canción.</span>
                </div>
              )}
            </Field>
            <Field label="Artista"><input value={draft.artist} onChange={(e) => setDraft({ ...draft, artist: e.target.value })} placeholder="Si no lo sabes, déjalo vacío" style={{ ...inputStyle, fontSize: 16, minHeight: 44 }} /></Field>
            <Field label="Tempo"><input value={draft.tempo} inputMode="numeric" onChange={(e) => setDraft({ ...draft, tempo: e.target.value })} placeholder="Ej.: 72" style={{ ...inputStyle, fontSize: 16, minHeight: 44 }} /></Field>
            <Field label="Compás">
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {COMPASES.map((c) => (
                  <button key={c} type="button" onClick={() => setDraft({ ...draft, compas: draft.compas === c ? "" : c })} style={{ fontSize: 13, fontWeight: 700, minHeight: 38, padding: "6px 14px", borderRadius: 20, border: "none", background: draft.compas === c ? "var(--wf-brand-accent)" : "var(--wf-hover)", color: draft.compas === c ? "var(--wf-on-brand-accent)" : "var(--wf-text)", cursor: "pointer", fontFamily: "'JetBrains Mono', monospace" }}>{c}</button>
                ))}
              </div>
              <span style={{ display: "block", fontSize: 11, color: "var(--wf-faint)", marginTop: 4 }}>Opcional. Toca el elegido otra vez para quitarlo.</span>
            </Field>
            <Field label="Temas"><input value={draft.themes} onChange={(e) => setDraft({ ...draft, themes: e.target.value })} placeholder="Ej. Adoración, Fe" style={{ ...inputStyle, fontSize: 16, minHeight: 44 }} /></Field>
            {iglesiaId && (
              <Field label="Pista (para cantar con pista)">
                <EditorPista iglesiaId={iglesiaId} pista={draft.pista} onChange={(pista) => setDraft((d) => ({ ...d, pista }))} />
              </Field>
            )}
            <Field label="Clasificación">
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {clasificacionesActuales.map(({ clave: key, nombre }) => (
                  <button key={key} type="button" onClick={() => setDraft({ ...draft, category: key })} style={{ fontSize: 13, fontWeight: 700, minHeight: 38, padding: "6px 14px", borderRadius: 20, border: "none", background: draft.category === key ? "var(--wf-brand-accent)" : "var(--wf-hover)", color: draft.category === key ? "var(--wf-brand-primary)" : "var(--wf-text)", cursor: "pointer" }}>{nombre}</button>
                ))}
              </div>
              <span style={{ display: "block", fontSize: 11, color: "var(--wf-faint)", marginTop: 4 }}>Define a qué bloque del Setlist se manda esta canción al agregarla{(() => { const b = clasificacionesActuales.find((c) => c.clave === draft.category)?.bloque; return b ? ` (esta va a "${b}")` : " (esta va al final)"; })()}.</span>
            </Field>
          </div>
        </div>
      )}

      {subTab === "estructura" && <PasoEstructura cancion={draft} setCancion={setDraft} colorDe={badgeColor} />}
      {subTab === "letra" && <PasoLetra cancion={draft} setCancion={setDraft} colorDe={badgeColor} onIrAEstructura={() => irA("estructura")} vistosRef={acordesVistosRef} />}
      {subTab === "acordes" && <PasoAcordes cancion={draft} setCancion={setDraft} colorDe={badgeColor} grupos={acordesDeTonalidad(draft.key)} abajo={abajoAcordes} tecladoAbierto={keyboardInset > 0} topeTeclado={topeTeclado} />}
      {subTab === "animacion" && <EditorAnimacionCancion draft={draft} setDraft={setDraft} />}

      {/* Atrás / Siguiente (solo canción nueva). Se esconde mientras el teclado está abierto. */}
      {conPie && (
        <div style={{ position: "fixed", left: 0, right: 0, bottom: altoNav, zIndex: 45, background: "var(--wf-bg)", borderTop: "1px solid var(--wf-divider)", padding: "10px 0" }}>
          <div style={{ maxWidth: 820, margin: "0 auto", padding: "0 16px", display: "flex", alignItems: "center", gap: 8 }}>
            {pasoIdx > 0 ? (
              <button type="button" onClick={() => irA(PASOS_CANCION[pasoIdx - 1][0])} style={{ ...botonPie, background: "var(--wf-hover)", border: "none", color: "var(--wf-text)" }}><ChevronLeft size={18} /> Atrás</button>
            ) : (
              <span style={{ flex: 1, fontSize: 12.5, color: "var(--wf-muted)" }}>{canSave ? "" : `Falta ${faltan}`}</span>
            )}
            {pasoIdx > 0 && (canSave ? <span style={{ flex: 1 }} /> : (
              <button type="button" onClick={() => irA("datos")} style={{ flex: 1, minWidth: 0, background: "none", border: "none", padding: 0, textAlign: "left", fontSize: 12.5, color: "#C23B32", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                Falta {faltan} · Completar
              </button>
            ))}
            {pasoIdx < PASOS_CANCION.length - 1 ? (
              <button type="button" disabled={!canSave} onClick={() => irA(PASOS_CANCION[pasoIdx + 1][0])} style={{ ...botonPie, border: "none", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent, #fff)", opacity: canSave ? 1 : 0.4, cursor: canSave ? "pointer" : "not-allowed" }}>
                Siguiente <ChevronRight size={18} />
              </button>
            ) : (
              <>
                {!tieneAcordes(draft) && <button type="button" onClick={handleSaveClick} disabled={isSaving} style={{ ...botonPie, background: "transparent", border: "1.5px solid var(--wf-border)", color: "var(--wf-text)" }}>Omitir</button>}
                <button type="button" onClick={handleSaveClick} disabled={isSaving} style={{ ...botonPie, border: "none", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent, #fff)" }}><Check size={18} /> {isSaving ? "Guardando…" : "Guardar"}</button>
              </>
            )}
          </div>
        </div>
      )}
      {pegando && <EditorTextoCancion cancion={draft} onAplicar={aplicarPegado} onCerrar={() => setPegando(false)} />}
    </div>
  );
}
