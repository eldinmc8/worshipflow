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
  moverParte, quitarParte, repetirAqui, agregarAlFinal, resumenOrden, partesOcultas, mostrarParte,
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

  const guardar = () => {
    if (!visibles.length) return;
    const ordenFinal = esIgualAlOriginal(song, visibles) ? null : visibles;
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

      <div style={etiqueta}><ListMusic size={13} /> ASÍ SE VA A CANTAR</div>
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
              <div {...arrastre.filaProps(idx)} style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-card)", boxShadow: "0 1px 3px rgba(22,50,79,0.08)", borderRadius: 12, padding: "4px 4px 4px 8px", marginBottom: 6, minHeight: TOQUE + 4, ...arrastre.estiloFila(idx) }}>
                <span style={{ width: 16, fontSize: 11.5, color: "var(--wf-faint)", fontWeight: 700, textAlign: "right", flexShrink: 0 }}>{idx + 1}</span>
                <Distintivo b={b} />
                <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 600, lineHeight: 1.25, overflowWrap: "anywhere" }}>
                  {b.label}
                  {sube > 0 && tonoBase && <span style={{ display: "block", fontSize: 12, fontWeight: 700, color: COLOR_CAMBIO }}>{textoCambio(sube, acordeEn(tonoAl(cambios[idx])))}</span>}
                </span>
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
          {visibles.length > 1 && <div style={{ fontSize: 11.5, color: "var(--wf-faint)", marginTop: 2 }}>Usa las flechas o mantén presionada una parte y arrástrala.</div>}
        </div>
      )}

      {ocultas.length > 0 && (
        <>
          <div style={etiqueta}><EyeOff size={13} /> OCULTAS (NO SE CANTAN)</div>
          {ocultas.map((k) => (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 8, border: "1px dashed var(--wf-border)", borderRadius: 12, padding: "4px 6px 4px 10px", marginBottom: 6, minHeight: TOQUE }}>
              <span style={{ display: "inline-flex", opacity: 0.5 }}><Distintivo b={bloques[k]} /></span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 600, color: "var(--wf-muted)", overflowWrap: "anywhere" }}>{bloques[k].label}</span>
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
          <button key={k} type="button" onClick={() => setOrden((o) => agregarAlFinal(o, k))} className="hoverable" style={chip}>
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
              <button type="button" onClick={() => setOtraElegida(null)} style={{ display: "flex", alignItems: "center", gap: 4, background: "none", border: "none", padding: 0, marginBottom: 8, fontSize: 12, fontWeight: 700, color: "#2F5FA8", cursor: "pointer", fontFamily: "inherit" }}><ArrowLeft size={13} /> Otra canción</button>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 2 }}>{otraElegida.title}</div>
              <div style={{ fontSize: 11.5, color: "var(--wf-muted)", marginBottom: 8 }}>Toca la parte que quieres agregar al final.{otraElegida.key && song.key && otraElegida.key !== song.key ? ` Sus acordes pasan de ${acordeEn(otraElegida.key)} a ${acordeEn(song.key)}.` : ""}</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {Object.entries(otraElegida.blocks || {}).map(([k, b]) => (
                  <button key={k} type="button" onClick={() => { setOrden((o) => agregarAlFinal(o, claveDeOtra(otraElegida.id, k))); setOtraElegida(null); setBuscandoOtra(false); setQuery(""); }} className="hoverable" style={chip}>
                    <Distintivo b={b} /> {b.label}
                  </button>
                ))}
              </div>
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
                  <button key={s.id} type="button" onClick={() => setOtraElegida(s)} className="hoverable"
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

      <button type="button" onClick={guardar} disabled={!visibles.length} style={{ ...primaryBtn, width: "100%", marginTop: 16, opacity: visibles.length ? 1 : 0.5 }}>Guardar</button>
      {teniaEspecial && (
        <button type="button" onClick={() => onGuardar(null)} className="hoverable"
          style={{ width: "100%", marginTop: 8, minHeight: TOQUE, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 12, border: "none", background: "transparent", cursor: "pointer", fontSize: 13, fontWeight: 700, fontFamily: "inherit", color: "var(--wf-muted)" }}>
          <RotateCcw size={14} /> Volver al orden del cancionero
        </button>
      )}
    </ModalShell>
  );
}
