import { useMemo, useState } from "react";
import { ListMusic, ChevronUp, ChevronDown, X, Plus, Repeat, Search, ArrowLeft, RotateCcw, ArrowUp, History, Check, Eye, EyeOff } from "lucide-react";
import { ModalShell, primaryBtn, BorrarBusqueda } from "../pantallas/compartido.jsx";
import { badgeColor } from "../pantallas/canciones.jsx";
import { useArrastreLista } from "../lib/arrastreLista.js";
import { buscarCanciones } from "../lib/busqueda.js";
import { distintivoDe } from "../lib/textoCancion.js";
import { acordeEn } from "../lib/preferencias.js";
import {
  cancionParaElEvento, ordenInicial, ordenEventoDe, esIgualAlOriginal, claveDeOtra, leerClaveOtra,
  moverParte, quitarParte, repetirAqui, agregarAlFinal, resumenOrden, partesOcultas, mostrarParte, contenidoDeParte,
} from "../lib/ordenEvento.js";
import { fechaCorta } from "../lib/copiarCantos.js";
import { semitonosCambio, leerClaveCambio, claveCambioEvento, cambiosPorPosicion, tonoMas, textoCambio } from "../lib/cambioTono.js";
import { ElegirCambioTono, COLOR_CAMBIO } from "./CambioTono.jsx";

// "Orden para este culto" (2026-11-24, ver lib/ordenEvento.js): el director acomoda las partes de una
// canción como se ensayaron, y puede sumar una parte de otra canción (mezclas), sin tocar el cancionero.
// Sirve en el celular y en la computadora: solo se ordenan partes, no se editan diapositivas.

const TOQUE = 40;
const etiqueta = { fontSize: 11.5, fontWeight: 800, color: "var(--wf-muted)", letterSpacing: 0.5, margin: "16px 0 8px", display: "flex", alignItems: "center", gap: 6 };
const dist = (b) => b?.badge || distintivoDe(b?.label || "");

function Distintivo({ b }) {
  const sube = semitonosCambio(b) > 0;
  return <span style={{ minWidth: 28, height: 28, padding: "0 6px", boxSizing: "border-box", borderRadius: 14, background: badgeColor(dist(b)), color: "#fff", fontSize: 11, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{sube ? <ArrowUp size={14} strokeWidth={3} /> : dist(b)}</span>;
}

function BotonIcono({ etiqueta: et, onClick, disabled, color = "var(--wf-muted)", children }) {
  return (
    <button type="button" aria-label={et} title={et} onClick={onClick} disabled={disabled}
      style={{ width: 34, height: 34, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", border: "none", borderRadius: 10, background: "transparent", color, cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.25 : 1 }}>
      {children}
    </button>
  );
}

const renglonesDe = (song, k) => {
  const { lineas, soloAcordes } = contenidoDeParte(song, k);
  return soloAcordes ? lineas.map((a) => a.map((x) => acordeEn(x)).join("  ")) : lineas;
};

// Nombre de la parte con el primer renglón de su letra debajo (Eldin, 2026-12-26: con tres estrofas no se
// sabía cuál era cuál); abierta, muestra la letra completa.
function NombreYLetra({ nombre, renglones, abierta, apagada, children }) {
  return (
    <>
      <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, lineHeight: 1.25, overflowWrap: "anywhere", color: apagada ? "var(--wf-muted)" : "var(--wf-text)" }}>{nombre}</span>
      {children}
      {renglones.length > 0 && (abierta
        ? <span style={{ display: "block", marginTop: 3, paddingBottom: 4, fontSize: 12.5, lineHeight: 1.45, color: "var(--wf-text-2)", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{renglones.join("\n")}</span>
        : <span style={{ display: "block", fontSize: 12, lineHeight: 1.35, color: "var(--wf-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{renglones[0]}</span>)}
    </>
  );
}

// Zona que se toca para ver la letra. No es <button> para que la fila se siga pudiendo arrastrar desde aquí.
function TocarParaVer({ nombre, renglones, abierta, onTocar, apagada, children }) {
  const contenido = <NombreYLetra nombre={nombre} renglones={renglones} abierta={abierta} apagada={apagada}>{children}</NombreYLetra>;
  if (!renglones.length) return <div style={{ flex: 1, minWidth: 0 }}>{contenido}</div>;
  return (
    <div role="button" tabIndex={0} aria-expanded={abierta} aria-label={`${abierta ? "Cerrar" : "Ver"} letra de ${nombre}`} onClick={onTocar}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onTocar(); } }}
      style={{ flex: 1, minWidth: 0, minHeight: TOQUE, display: "flex", flexDirection: "column", justifyContent: "center", cursor: "pointer" }}>
      {contenido}
    </div>
  );
}

const enlace = { background: "none", border: "none", padding: "6px 0", fontSize: 12, fontWeight: 700, color: "#2F5FA8", cursor: "pointer", fontFamily: "inherit" };

const chip = { minHeight: 36, display: "inline-flex", alignItems: "center", gap: 6, padding: "0 12px 0 5px", borderRadius: 18, border: "1px solid var(--wf-divider)", background: "var(--wf-card)", cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--wf-text)", fontFamily: "inherit" };

// `donde` = "culto" (setlist de un evento) o "repertorio" (Canciones → Repertorios, 2026-12-06): lo mismo,
// solo cambian los textos.
// `anteriores` (Eldin, 2026-12-15): arreglos de esta canción en otros cultos (lib/copiarCantos.js,
// arreglosAnteriores). Tocar uno pone su orden y su tono; se puede ajustar antes de Guardar. Guardar
// llama onGuardar(orden, { keyOverride }) solo si se eligió uno de esos arreglos.
export default function OrdenCancionEvento({ song, item, library, onGuardar, onCerrar, donde = "culto", anteriores = [] }) {
  const [orden, setOrden] = useState(() => ordenInicial(song, item));
  // Índice del arreglo anterior que se usó (null = ninguno) y su tono.
  const [usado, setUsado] = useState(null);
  const tonoUsado = usado != null ? anteriores[usado]?.keyOverride || null : undefined;
  const [buscandoOtra, setBuscandoOtra] = useState(false);
  const [query, setQuery] = useState("");
  const [otraElegida, setOtraElegida] = useState(null);
  // Partes marcadas de la otra canción, en el orden en que se tocaron: se agregan todas juntas.
  const [marcadas, setMarcadas] = useState([]);
  // Partes con la letra completa a la vista ("V2#0" = la primera vez que sale V2).
  const [abiertas, setAbiertas] = useState(() => new Set());
  const alternar = (id) => setAbiertas((a) => { const n = new Set(a); if (!n.delete(id)) n.add(id); return n; });
  // La canción con el orden que se está armando: trae los nombres de las partes de otras canciones.
  const vista = useMemo(() => cancionParaElEvento(song, { ordenEvento: orden }, library), [song, orden, library]);
  const bloques = vista?.blocks || song.blocks || {};
  const visibles = orden.filter((k) => bloques[k]);
  // Los "Sube de tono" de la canción no salen como parte para agregar: para eso está el botón naranja.
  const propias = Object.keys(song.blocks || {}).filter((k) => !semitonosCambio(song.blocks[k]));
  // Partes del cancionero que aquí no se cantan: se ven aparte y vuelven a su lugar con un toque.
  const ocultas = partesOcultas(song, visibles).filter((k) => bloques[k]);
  const delCancionero = new Set(ordenInicial(song, null));
  // Partes de otras canciones que ya están en el orden: para volver a agregarlas con un toque.
  const prestadas = [...new Set(visibles.filter((k) => leerClaveOtra(k)))];
  const teniaEspecial = !!ordenEventoDe(item);
  // "Sube de tono" solo para este culto: null | { nuevo: true } | { idx } (cambiar uno puesto aquí).
  const [eligiendoTono, setEligiendoTono] = useState(null);
  const tonoBase = (tonoUsado !== undefined ? tonoUsado : item?.keyOverride) || song.key;
  const cambios = cambiosPorPosicion(visibles, bloques);
  const tonoAl = (n) => tonoMas(tonoBase, n);
  const arrastre = useArrastreLista({ habilitado: true, onReorder: (desde, destino) => setOrden((o) => moverParte(o, desde, destino)) });

  const otras = useMemo(() => {
    const lista = (library || []).filter((s) => s.id !== song.id && Object.keys(s.blocks || {}).length > 0)
      .sort((a, b) => (a.title || "").localeCompare(b.title || "", "es", { sensitivity: "base" }));
    return buscarCanciones(lista, query);
  }, [library, song.id, query]);

  const partesDeOtra = Object.keys(otraElegida?.blocks || {}).filter((k) => !semitonosCambio(otraElegida.blocks[k]));
  const clavesMarcadas = otraElegida ? marcadas.map((k) => claveDeOtra(otraElegida.id, k)) : [];
  const elegirOtra = (s) => { setOtraElegida(s); setMarcadas([]); };
  const marcar = (k) => setMarcadas((m) => (m.includes(k) ? m.filter((x) => x !== k) : [...m, k]));
  const agregarMarcadas = () => {
    setOrden((o) => [...o, ...clavesMarcadas]);
    elegirOtra(null); setBuscandoOtra(false); setQuery("");
  };
  const idsFilas = visibles.map((k, i) => `${k}#${visibles.slice(0, i).filter((x) => x === k).length}`);
  const conLetra = [...idsFilas, ...ocultas.map((k) => `${k}#oculta`)].filter((id) => renglonesDe(vista, id.slice(0, id.lastIndexOf("#"))).length);
  const todasAbiertas = conLetra.length > 0 && conLetra.every((id) => abiertas.has(id));

  // Lo marcado de otra canción también entra si se toca Guardar sin haber tocado "Agregar".
  const hayAlgo = visibles.length + clavesMarcadas.length > 0;
  const guardar = () => {
    if (!hayAlgo) return;
    const completo = [...visibles, ...clavesMarcadas];
    const ordenFinal = esIgualAlOriginal(song, completo) ? null : completo;
    if (tonoUsado !== undefined) onGuardar(ordenFinal, { keyOverride: tonoUsado && tonoUsado !== song.key ? tonoUsado : null });
    else onGuardar(ordenFinal);
  };
  const usarArreglo = (i) => {
    setEligiendoTono(null);
    setOrden([...anteriores[i].ordenEvento]);
    setUsado(i);
  };

  return (
    <ModalShell title={`Orden para este ${donde}`} icon={ListMusic} color="#1F8A73" onClose={onCerrar}>
      <div style={{ fontSize: 13, fontWeight: 700, color: "var(--wf-text)" }}>{song.title}</div>
      <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 2, lineHeight: 1.45 }}>
        {donde === "repertorio" ? "Solo para este repertorio: oculta, repite o cambia de lugar las partes. La canción del cancionero no cambia." : "Solo para este evento: oculta, repite o cambia de lugar las partes. La canción del cancionero no cambia."}
      </div>

      {anteriores.length > 0 && (
        <>
          <div style={etiqueta}><History size={13} /> USAR UN ARREGLO DE OTRO CULTO</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {anteriores.map((a, i) => {
              const activo = usado === i;
              const fecha = fechaCorta(a.fecha);
              const titulo = a.titulo && !a.titulo.includes(fecha.split(" ")[0] + " de") ? a.titulo : "";
              const tono = a.keyOverride || song.key;
              return (
                <button key={`${a.eventoId}-${i}`} type="button" onClick={() => usarArreglo(i)} className="hoverable" aria-pressed={activo}
                  style={{ width: "100%", textAlign: "left", display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", minHeight: TOQUE + 4, borderRadius: 12, border: activo ? "1.5px solid #1F8A73" : "1px solid var(--wf-divider)", background: activo ? "var(--wf-active-bg)" : "var(--wf-card)", cursor: "pointer", fontFamily: "inherit", color: "var(--wf-text)" }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 13, fontWeight: 700 }}>
                      {fecha || titulo || "Otro culto"}{fecha && titulo ? <span style={{ fontWeight: 600, color: "var(--wf-muted)" }}> · {titulo}</span> : null}
                      {tono && <span style={{ marginLeft: 6, color: "#1F8A73", fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>{acordeEn(tono)}</span>}
                    </span>
                    <span style={{ display: "block", fontSize: 11.5, color: "var(--wf-muted)", lineHeight: 1.35, overflowWrap: "anywhere" }}>{resumenOrden(song, a, library)}</span>
                  </span>
                  {activo ? <Check size={17} color="#1F8A73" style={{ flexShrink: 0 }} /> : <span style={{ fontSize: 12, fontWeight: 800, color: "#1F8A73", flexShrink: 0 }}>Usar</span>}
                </button>
              );
            })}
          </div>
          {usado != null && <div style={{ fontSize: 11.5, color: "var(--wf-muted)", marginTop: 6 }}>Listo: abajo puedes ajustarlo. Se guarda al tocar Guardar{tonoUsado && tonoUsado !== (item?.keyOverride || song.key) ? `, con el tono ${acordeEn(tonoUsado)}` : ""}.</div>}
        </>
      )}

      <div style={etiqueta}><ListMusic size={13} /> ASÍ SE VA A CANTAR
        {conLetra.length > 0 && <button type="button" onClick={() => setAbiertas(new Set(todasAbiertas ? [] : conLetra))} style={{ ...enlace, marginLeft: "auto", letterSpacing: 0 }}>{todasAbiertas ? "Cerrar las letras" : "Ver toda la letra"}</button>}
      </div>
      {visibles.length === 0 ? (
        <div style={{ textAlign: "center", color: "var(--wf-faint)", fontSize: 13, padding: "18px 10px", background: "var(--wf-hover)", borderRadius: 12 }}>No hay partes. Agrega al menos una abajo.</div>
      ) : (
        <div>
          {visibles.map((k, idx) => {
            const b = bloques[k];
            const sube = semitonosCambio(b);
            const delCulto = leerClaveCambio(k) > 0; // puesto aquí (se puede cambiar); los de la canción no
            // La última vez que sale una parte de la canción: quitarla es ocultarla (queda en "No se cantan").
            const seOculta = delCancionero.has(k) && visibles.indexOf(k) === visibles.lastIndexOf(k);
            const editandoEste = eligiendoTono && eligiendoTono.idx === idx;
            return (
              <div key={`${k}-${idx}`}>
              <div {...arrastre.filaProps(idx)} style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-card)", boxShadow: "var(--wf-sombra)", borderRadius: 12, padding: "4px 4px 4px 8px", marginBottom: 6, minHeight: TOQUE + 4, ...arrastre.estiloFila(idx) }}>
                <span style={{ width: 16, fontSize: 11.5, color: "var(--wf-faint)", fontWeight: 700, textAlign: "right", flexShrink: 0 }}>{idx + 1}</span>
                <Distintivo b={b} />
                <TocarParaVer nombre={b.label} renglones={renglonesDe(vista, k)} abierta={abiertas.has(idsFilas[idx])} onTocar={() => alternar(idsFilas[idx])}>
                  {sube > 0 && tonoBase && <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: COLOR_CAMBIO }}>{textoCambio(sube, acordeEn(tonoAl(cambios[idx])))}</span>}
                </TocarParaVer>
                {delCulto
                  ? <BotonIcono etiqueta="Cambiar a qué tono sube" onClick={() => setEligiendoTono(editandoEste ? null : { idx })} color={COLOR_CAMBIO}><ArrowUp size={15} /></BotonIcono>
                  : <BotonIcono etiqueta={`Repetir ${b.label}`} onClick={() => setOrden((o) => repetirAqui(o, idx))} color="#1F8A73"><Repeat size={15} /></BotonIcono>}
                <BotonIcono etiqueta={`Subir ${b.label}`} onClick={() => setOrden((o) => moverParte(o, idx, idx - 1))} disabled={idx === 0}><ChevronUp size={17} /></BotonIcono>
                <BotonIcono etiqueta={`Bajar ${b.label}`} onClick={() => setOrden((o) => moverParte(o, idx, idx + 1))} disabled={idx === visibles.length - 1}><ChevronDown size={17} /></BotonIcono>
                <BotonIcono etiqueta={`${seOculta ? "Ocultar" : "Quitar"} ${b.label}`} onClick={() => { setEligiendoTono(null); setOrden((o) => quitarParte(o, idx)); }} color="#C23B32">{seOculta ? <EyeOff size={16} /> : <X size={16} />}</BotonIcono>
              </div>
              {editandoEste && (
                <ElegirCambioTono desdeKey={tonoAl(cambios[idx] - sube)} actual={sube} onCancelar={() => setEligiendoTono(null)}
                  onElegir={(n) => { setOrden((o) => o.map((x, i) => (i === idx ? claveCambioEvento(n) : x))); setEligiendoTono(null); }} />
              )}
              </div>
            );
          })}
          {visibles.length > 1 && <div style={{ fontSize: 11.5, color: "var(--wf-faint)", marginTop: 2 }}>Toca una parte para ver su letra. Para moverla, usa las flechas o mantenla presionada y arrástrala.</div>}
        </div>
      )}

      {ocultas.length > 0 && (
        <>
          <div style={etiqueta}><EyeOff size={13} /> OCULTAS (NO SE CANTAN)</div>
          {ocultas.map((k) => (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 8, border: "1px dashed var(--wf-border)", borderRadius: 12, padding: "4px 6px 4px 10px", marginBottom: 6, minHeight: TOQUE }}>
              <span style={{ display: "inline-flex", opacity: 0.5 }}><Distintivo b={bloques[k]} /></span>
              <TocarParaVer nombre={bloques[k].label} renglones={renglonesDe(vista, k)} abierta={abiertas.has(`${k}#oculta`)} onTocar={() => alternar(`${k}#oculta`)} apagada />
              <button type="button" aria-label={`Mostrar ${bloques[k].label}`} onClick={() => { setEligiendoTono(null); setOrden(mostrarParte(song, visibles, k)); }} className="hoverable"
                style={{ minHeight: 34, display: "inline-flex", alignItems: "center", gap: 6, padding: "0 10px", border: "none", borderRadius: 10, background: "transparent", color: "#1F8A73", cursor: "pointer", fontSize: 13, fontWeight: 700, fontFamily: "inherit" }}>
                <Eye size={16} /> Mostrar
              </button>
            </div>
          ))}
        </>
      )}

      <div style={etiqueta}><Plus size={13} /> AGREGAR AL FINAL</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {[...propias, ...prestadas].map((k) => (
          <button key={k} type="button" onClick={() => setOrden((o) => agregarAlFinal(o, k))} title={renglonesDe(vista, k).join("\n") || undefined} className="hoverable" style={chip}>
            <Distintivo b={bloques[k]} /> {bloques[k].label}
          </button>
        ))}
        <button type="button" onClick={() => setEligiendoTono({ nuevo: true })} className="hoverable" style={{ ...chip, padding: "0 12px", borderColor: COLOR_CAMBIO, color: COLOR_CAMBIO, fontWeight: 700 }}>
          <ArrowUp size={15} /> Sube de tono
        </button>
      </div>
      {eligiendoTono?.nuevo && (
        <ElegirCambioTono desdeKey={tonoAl(cambios.length ? cambios[cambios.length - 1] : 0)} titulo="¿A qué tono sube al final?" onCancelar={() => setEligiendoTono(null)}
          onElegir={(n) => { setOrden((o) => agregarAlFinal(o, claveCambioEvento(n))); setEligiendoTono(null); }} />
      )}

      {!buscandoOtra ? (
        <button type="button" onClick={() => setBuscandoOtra(true)} className="hoverable"
          style={{ marginTop: 10, width: "100%", minHeight: TOQUE, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 12, border: "1.5px dashed var(--wf-border)", background: "transparent", cursor: "pointer", fontSize: 13.5, fontWeight: 700, fontFamily: "inherit", color: "var(--wf-text-2)" }}>
          <Plus size={15} /> Parte de otra canción
        </button>
      ) : (
        <div style={{ marginTop: 10, background: "var(--wf-hover)", borderRadius: 12, padding: 10 }}>
          {otraElegida ? (
            <>
              <button type="button" onClick={() => elegirOtra(null)} style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", padding: 0, marginBottom: 8, fontSize: 12, fontWeight: 700, color: "#2F5FA8", cursor: "pointer", fontFamily: "inherit" }}><ArrowLeft size={13} /> Otra canción</button>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 2 }}>{otraElegida.title}</div>
              <div style={{ fontSize: 11.5, color: "var(--wf-muted)", marginBottom: 8 }}>Marca las partes que quieres, en el orden en que se van a cantar.{otraElegida.key && song.key && otraElegida.key !== song.key ? ` Sus acordes pasan de ${acordeEn(otraElegida.key)} a ${acordeEn(song.key)}.` : ""}</div>
              {partesDeOtra.length > 1 && (
                <button type="button" onClick={() => setMarcadas(marcadas.length === partesDeOtra.length ? [] : partesDeOtra)} style={{ ...enlace, paddingTop: 0 }}>{marcadas.length === partesDeOtra.length ? "Quitar todas" : "Marcar todas"}</button>
              )}
              {partesDeOtra.map((k) => {
                const b = otraElegida.blocks[k];
                const n = marcadas.indexOf(k) + 1;
                const renglones = renglonesDe(otraElegida, k);
                const id = `otra:${otraElegida.id}:${k}`;
                const abierta = abiertas.has(id);
                return (
                  <div key={k} style={{ display: "flex", alignItems: "center", background: "var(--wf-card)", border: n ? "1.5px solid #1F8A73" : "1.5px solid transparent", borderRadius: 12, marginBottom: 6, paddingRight: 4 }}>
                    <button type="button" aria-pressed={n > 0} aria-label={b.label} onClick={() => marcar(k)}
                      style={{ flex: 1, minWidth: 0, minHeight: TOQUE + 4, display: "flex", alignItems: "center", gap: 8, padding: "5px 4px 5px 8px", border: "none", background: "transparent", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
                      <span style={{ width: 22, height: 22, boxSizing: "border-box", flexShrink: 0, borderRadius: 7, border: n ? "none" : "2px solid var(--wf-border)", background: n ? "#1F8A73" : "transparent", color: "#fff", fontSize: 12, fontWeight: 800, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{n || ""}</span>
                      <Distintivo b={b} />
                      <span style={{ flex: 1, minWidth: 0 }}><NombreYLetra nombre={b.label} renglones={renglones} abierta={abierta} /></span>
                    </button>
                    {renglones.length > 1 && <BotonIcono etiqueta={`${abierta ? "Cerrar" : "Ver"} letra de ${b.label}`} onClick={() => alternar(id)}>{abierta ? <EyeOff size={16} /> : <Eye size={16} />}</BotonIcono>}
                  </div>
                );
              })}
              <button type="button" onClick={agregarMarcadas} disabled={!marcadas.length}
                style={{ width: "100%", minHeight: TOQUE, marginTop: 4, border: "none", borderRadius: 12, background: "#1F8A73", color: "#fff", fontSize: 13.5, fontWeight: 700, fontFamily: "inherit", cursor: marcadas.length ? "pointer" : "default", opacity: marcadas.length ? 1 : 0.45 }}>
                {marcadas.length > 1 ? `Agregar ${marcadas.length} partes` : "Agregar"}
              </button>
            </>
          ) : (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-card)", border: "1px solid var(--wf-border)", borderRadius: 10, padding: "7px 10px", marginBottom: 8 }}>
                <Search size={13} color="var(--wf-faint)" />
                <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar canción..." aria-label="Buscar canción" style={{ background: "transparent", border: "none", outline: "none", color: "var(--wf-text)", fontSize: 16, width: "100%" }} />
                <BorrarBusqueda valor={query} onBorrar={() => setQuery("")} />
              </div>
              <div style={{ maxHeight: 200, overflowY: "auto" }}>
                {otras.length === 0 && <div style={{ fontSize: 12, color: "var(--wf-faint)", padding: 6 }}>No se encontró ninguna canción.</div>}
                {otras.slice(0, 60).map((s) => (
                  <button key={s.id} type="button" onClick={() => elegirOtra(s)} className="hoverable"
                    style={{ width: "100%", textAlign: "left", padding: "8px 10px", marginBottom: 4, borderRadius: 10, border: "none", background: "var(--wf-card)", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 600, color: "var(--wf-text)" }}>
                    {s.title}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => { setBuscandoOtra(false); setQuery(""); }} style={{ marginTop: 6, background: "none", border: "none", padding: 0, fontSize: 12, fontWeight: 700, color: "var(--wf-muted)", cursor: "pointer", fontFamily: "inherit" }}>Cancelar</button>
            </>
          )}
        </div>
      )}

      <button type="button" onClick={guardar} disabled={!hayAlgo} style={{ ...primaryBtn, width: "100%", marginTop: 16, opacity: hayAlgo ? 1 : 0.5 }}>Guardar</button>
      {teniaEspecial && (
        <button type="button" onClick={() => onGuardar(null)} className="hoverable"
          style={{ width: "100%", marginTop: 8, minHeight: TOQUE, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 12, border: "none", background: "transparent", cursor: "pointer", fontSize: 13, fontWeight: 700, fontFamily: "inherit", color: "var(--wf-muted)" }}>
          <RotateCcw size={14} /> Volver al orden del cancionero
        </button>
      )}
    </ModalShell>
  );
}
