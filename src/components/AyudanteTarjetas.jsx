// Piezas de la ventana del asistente (Ayudante.jsx): la pregunta con botones, las tarjetas de lo que se va a hacer y las
// respuestas. Lo que muestran viene ya armado de lib/ayudante.js.
import { useId, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarClock, CalendarDays, CalendarPlus, Check, ChevronRight, Info, Music, Pencil, Plus, Search, Trash2, TriangleAlert, UserMinus, Users, X } from "lucide-react";
import { inputStyle } from "../pantallas/compartido.jsx";
import { buscar } from "../lib/busqueda.js";
import { parseIsoDateLocal } from "../lib/dates.js";
import { acordeEn } from "../lib/preferencias.js";
import { DIAS_SEMANA } from "../lib/publicarVarias.js";

const VERDE = "#1F8A73", ROJO = "#C23B32", AZUL = "#2F5FA8";
const caja = { background: "var(--wf-hover)", borderRadius: 18, padding: "13px 14px", marginBottom: 10 };
const titulo = { fontSize: 16, fontWeight: 700, letterSpacing: "-.012em", lineHeight: 1.3, color: "var(--wf-heading)", overflowWrap: "anywhere" };
const chico = { fontSize: 14, lineHeight: 1.4, color: "var(--wf-muted)", overflowWrap: "anywhere" };
const enlace = { display: "inline-flex", alignItems: "center", gap: 6, minHeight: 36, padding: "4px 2px", border: "none", background: "none", fontFamily: "inherit", fontSize: 14, fontWeight: 700, color: "var(--wf-active-text)", cursor: "pointer" };
const junta = (t) => String(t ?? "").replace(/(\d) ([ap]m)\b/g, "$1\u00a0$2"); // "10:00 am" no se parte en dos renglones
const redondo = { display: "flex", alignItems: "center", justifyContent: "center", width: 38, height: 38, margin: "-8px -7px -8px 0", padding: 0, border: "none", borderRadius: 19, background: "none", color: "var(--wf-muted)", cursor: "pointer", flexShrink: 0 };

// Aviso corto: "nota" (algo que conviene ver) o "mal" (algo que falló).
export function Aviso({ tipo = "nota", children }) {
  const Icono = tipo === "mal" ? TriangleAlert : Info;
  return (
    <div role={tipo === "mal" ? "alert" : undefined} style={{ display: "flex", gap: 10, padding: "11px 13px", marginBottom: 10, borderRadius: 15, fontSize: 14.5, lineHeight: 1.45, ...(tipo === "mal" ? { background: "color-mix(in srgb, #C23B32 11%, var(--wf-card))", color: "var(--wf-text)" } : { background: "var(--wf-active-bg)", color: "var(--wf-active-text)" }) }}>
      <Icono size={18} color={tipo === "mal" ? "var(--wf-rojo)" : undefined} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
      <div style={{ minWidth: 0 }}>{children}</div>
    </div>
  );
}

function Cara({ nombre, foto, alto = 36 }) {
  if (foto) return <img src={foto} alt="" style={{ width: alto, height: alto, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />;
  const letras = (nombre || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  return <span aria-hidden="true" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: alto, height: alto, borderRadius: "50%", background: "color-mix(in srgb, #2F5FA8 15%, var(--wf-card))", color: "var(--wf-heading)", fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{letras}</span>;
}
const Icono = ({ de: Dibujo, color, alto = 36 }) => (
  <span aria-hidden="true" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: alto, height: alto, borderRadius: 12, background: `color-mix(in srgb, ${color} 14%, var(--wf-card))`, flexShrink: 0 }}><Dibujo size={18} color={color} /></span>
);

// ---------------- La pregunta ----------------
// Se contesta con un toque. Si las opciones son muchas (toda la gente, todas las canciones), hay un buscador debajo.
export function Pregunta({ pregunta: p, hoy, onElegir, onRegresar }) {
  const id = useId();
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState(p.hora?.valor || "");
  const [texto, setTexto] = useState("");
  const conFoto = p.opciones.some((o) => o.foto) || /^(persona|quien):/.test(p.clave);
  return (
    <section aria-labelledby={id} style={{ ...caja, background: "var(--wf-active-bg)", padding: "15px 14px 14px" }}>
      <div id={id} role="heading" aria-level={3} style={{ ...titulo, fontSize: 17, fontWeight: 800 }}>{p.titulo}</div>
      {p.detalle && <div style={{ ...chico, marginTop: 3 }}>{p.detalle}</div>}
      <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
        {p.opciones.map((o) => <Opcion key={o.valor} o={o} conFoto={conFoto} onElegir={onElegir} />)}
      </div>
      {p.fecha && <ConBoton etiqueta={p.fecha.etiqueta} listo={fecha >= hoy} onListo={() => onElegir(`d:${fecha}`)}><input type="date" min={hoy} value={fecha} onChange={(e) => setFecha(e.target.value)} aria-label={p.fecha.etiqueta} style={inputStyle} /></ConBoton>}
      {p.hora && <ConBoton etiqueta="Elige la hora" listo={!!hora} onListo={() => onElegir(`h:${hora}`)}><input type="time" value={hora} onChange={(e) => setHora(e.target.value)} aria-label="Elige la hora" style={inputStyle} /></ConBoton>}
      {p.texto && <ConBoton etiqueta={p.texto.etiqueta} listo={!!texto.trim()} onListo={() => onElegir(`t:${texto.trim()}`)}><input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={p.texto.ejemplo} aria-label={p.texto.etiqueta} maxLength={60} style={inputStyle} /></ConBoton>}
      {p.lista?.opciones.length > 0 && <Lista lista={p.lista} conFoto={conFoto} abierta={!p.opciones.length} onElegir={onElegir} />}
      {onRegresar && <button type="button" onClick={onRegresar} style={{ ...enlace, marginTop: 6 }}><ArrowLeft size={16} /> Volver a la pregunta anterior</button>}
    </section>
  );
}
function Opcion({ o, conFoto, onElegir }) {
  return (
    <button type="button" onClick={() => onElegir(o.valor)} className="hoverable"
      style={{ display: "flex", alignItems: "center", gap: 11, width: "100%", minHeight: 52, boxSizing: "border-box", padding: "8px 13px", border: "none", borderRadius: 15, background: "var(--wf-card)", boxShadow: "0 1px 3px rgba(22,50,79,.1)", color: "var(--wf-text)", fontFamily: "inherit", textAlign: "left", cursor: "pointer" }}>
      {conFoto && !o.crear && <Cara nombre={o.texto} foto={o.foto} alto={34} />}
      {o.crear && <Plus size={19} color="var(--wf-brand-accent)" style={{ flexShrink: 0 }} aria-hidden="true" />}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 15.5, fontWeight: 700, lineHeight: 1.3, overflowWrap: "anywhere" }}>{o.texto}</span>
        {o.detalle && <span style={{ ...chico, display: "block", fontSize: 13.5 }}>{o.detalle}</span>}
      </span>
      {o.tono && <Tono tono={o.tono} />}
    </button>
  );
}
function ConBoton({ etiqueta, listo, onListo, children }) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (listo) onListo(); }} style={{ marginTop: 12 }}>
      <div style={{ ...chico, marginBottom: 5 }}>{etiqueta}</div>
      <div style={{ display: "flex", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
        <button type="submit" disabled={!listo} style={{ padding: "0 18px", border: "none", borderRadius: "var(--wf-campo-radio, 12px)", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", fontFamily: "inherit", fontSize: 15, fontWeight: 700, cursor: listo ? "pointer" : "default", opacity: listo ? 1 : 0.45 }}>Listo</button>
      </div>
    </form>
  );
}
function Lista({ lista, conFoto, abierta: deUna, onElegir }) {
  const [abierta, setAbierta] = useState(deUna || lista.opciones.length <= 3);
  const [texto, setTexto] = useState("");
  const ven = texto.trim() ? buscar(lista.opciones, texto, (o) => o.texto) : lista.opciones;
  if (!abierta) return <button type="button" onClick={() => setAbierta(true)} style={{ ...enlace, marginTop: 8 }}><Search size={16} /> {lista.etiqueta}…</button>;
  return (
    <div style={{ marginTop: 12 }}>
      {lista.opciones.length > 6 ? (
        <div style={{ position: "relative", marginBottom: 8 }}>
          <Search size={17} color="var(--wf-faint)" style={{ position: "absolute", left: 13, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} aria-hidden="true" />
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={lista.etiqueta} aria-label={lista.etiqueta} style={{ ...inputStyle, paddingLeft: 38 }} />
        </div>
      ) : <div style={{ ...chico, marginBottom: 5 }}>{lista.etiqueta}</div>}
      <div style={{ display: "grid", gap: 7, maxHeight: 262, overflowY: "auto", overscrollBehavior: "contain", padding: "1px 1px 3px" }}>
        {ven.map((o) => <Opcion key={o.valor} o={o} conFoto={conFoto} onElegir={onElegir} />)}
        {!ven.length && <div style={{ ...chico, padding: "8px 2px" }}>No encontré "{texto.trim()}".</div>}
      </div>
    </div>
  );
}
const Tono = ({ tono }) => <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 14, fontWeight: 600, color: VERDE, flexShrink: 0 }}>{acordeEn(tono)}</span>;

// ---------------- Lo que se va a hacer ----------------
const plural = (dia) => (dia.endsWith("o") ? `${dia}s` : dia); // domingos, sábados; los demás no cambian
const DIBUJOS = { crear: [CalendarPlus, VERDE], culto: [CalendarDays, AZUL], rol: [Users, AZUL], quitar: [UserMinus, ROJO], cancion: [Music, VERDE], quitarCancion: [Music, ROJO], cambiar: [CalendarClock, "#E8821E"], borrar: [Trash2, ROJO] };
const QUE_ES = { crear: "Culto nuevo", cambiar: "Cambiar el culto", borrar: "Borrar el culto" };
const comoSeDice = (f) => (f.tipo === "quitar" ? `Quitar a ${f.titulo}` : f.tipo === "quitarCancion" ? `Quitar "${f.titulo}"` : f.titulo);

// hecha: ya se hizo (sin botones). onSacar(fila): la X. onCambiar(clave, valor): plantilla o apodo.
export function Tarjeta({ t, hecha = false, puedeSacar = true, onSacar, onCambiar, onVer }) {
  if (t.tipo === "nota") return t.notas.map((n) => <Aviso key={n}>{n}</Aviso>);
  const f = t.fila;
  const dibujo = DIBUJOS[t.tipo];
  const nombre = t.porCosa ? comoSeDice({ ...t, titulo: t.titulo }) : t.titulo;
  const deTodas = t.tipo === "crear" && t.filas.length > 1 ? (t.filas[0].avisos || []).filter((a) => t.filas.every((x) => x.avisos?.includes(a))) : []; // lo mismo en todas se dice una vez
  const plantillas = [...new Map((t.tipo === "crear" ? (t.filas.some((x) => x.plantilla) ? t.filas : [f]) : []).filter((x) => x.plantilla).map((x) => [x.plantilla.clave, x])).values()];
  return (
    <section style={caja}>
      <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
        {t.porCosa && t.tipo === "poner" ? <Cara nombre={t.titulo} foto={t.foto} /> : dibujo && <Icono de={dibujo[0]} color={dibujo[1]} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          {QUE_ES[t.tipo] && !/cultos nuevos$/.test(t.titulo) && <div style={{ fontSize: 13, fontWeight: 700, color: dibujo[1] }}>{QUE_ES[t.tipo]}</div>}
          <div style={titulo}>{junta(nombre)}</div>
          {t.detalle && <div style={chico}>{t.porCosa && t.tipo === "quitar" ? `De ${t.detalle}` : t.detalle}</div>}
        </div>
        {t.tono && t.porCosa && <Tono tono={t.tono} />}
        {f && !hecha && puedeSacar && !t.filas.some((x) => x.id === f.id) && f.cambio && <Sacar f={f} que={t.titulo} onSacar={onSacar} />}
      </div>

      {f?.lineas?.map((l) => (
        <div key={l.que} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 8px", marginTop: 9, fontSize: 15, lineHeight: 1.4 }}>
          <span style={{ ...chico, minWidth: 58 }}>{l.que}</span>
          <span style={{ color: "var(--wf-muted)", textDecoration: "line-through" }}>{l.antes}</span>
          <ArrowRight size={15} color="var(--wf-faint)" aria-label="pasa a" />
          <b>{l.despues}</b>
        </div>
      ))}
      {f?.detalles?.length > 0 && <div style={{ ...chico, marginTop: 7 }}>{f.detalles.join(" · ")}</div>}
      {!hecha && deTodas.map((a) => <div key={a} style={{ ...chico, marginTop: 4, color: "var(--wf-active-text)" }}>{a} en cada uno</div>)}
      {plantillas.map((x) => (
        <label key={x.plantilla.clave} style={{ display: "block", marginTop: 9 }}>
          <span style={{ ...chico, display: "block", marginBottom: 4 }}>{plantillas.length > 1 ? `Plantilla de los ${plural(DIAS_SEMANA[parseIsoDateLocal(x.evento.fecha).getDay()].toLowerCase())}` : "Plantilla"}</span>
          {hecha ? <span style={{ fontSize: 15, fontWeight: 600 }}>{x.conPlantilla || "En blanco"}</span> : (
            <select value={x.plantilla.valor} onChange={(e) => onCambiar(x.plantilla.clave, e.target.value)} style={{ ...inputStyle, cursor: "pointer" }}>
              {x.plantilla.opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
            </select>
          )}
        </label>
      ))}
      {f?.falta && <PorDefinir />}
      {!hecha && f && !t.filas.some((x) => x.id === f.id) && <Avisos f={f} />}
      {f?.abrir && onVer && <button type="button" onClick={() => onVer(f.abrir)} style={enlace}>Abrir el culto <ChevronRight size={16} /></button>}

      {t.filas.length > 0 && (
        <div style={{ marginTop: 9, borderTop: "1px solid var(--wf-divider)" }}>
          {t.filas.map((x, i) => <Renglon key={x.id} f={x} de={t} primero={i === 0} hecha={hecha} puedeSacar={puedeSacar} yaDicho={deTodas} onSacar={onSacar} onCambiar={onCambiar} />)}
        </div>
      )}
    </section>
  );
}
function Renglon({ f, de, primero, hecha, puedeSacar, yaDicho, onSacar, onCambiar }) {
  const [Dibujo, color] = DIBUJOS[f.tipo] || [];
  // Bajo un culto dice quién y en qué puesto; bajo una persona o una canción, en cuáles cultos; bajo un puesto, quién y cuándo.
  const cuando = junta(f.evento?.cuando || "Falta saber en cuál culto"), que = f.porCulto && !f.conQuien ? cuando : comoSeDice(f);
  const conX = !hecha && puedeSacar && !f.igual;
  const detalle = (f.conQuien ? [f.detalle] : f.porCulto
    ? [f.tipo === "crear" ? f.titulo !== "Culto nuevo" && f.titulo !== de.detalle && f.titulo : f.evento?.nombre, f.tipo !== "crear" && f.puesto && f.puesto !== de.detalle && f.puesto, f.detalle]
    : [f.tipo === "quitar" ? f.puesto && `De ${f.puesto}` : f.puesto && `${f.puesto}${f.puestoNuevo && !f.evento?.nuevo ? " (puesto nuevo)" : ""}`, f.detalle]
  ).filter(Boolean).join(" · ");
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 11, padding: "10px 0 9px", borderTop: primero ? "none" : "1px solid var(--wf-divider)" }}>
      {(!f.porCulto || f.conQuien) && <div style={{ opacity: f.igual ? 0.55 : 1 }}>{f.tipo === "poner" ? <Cara nombre={f.titulo} foto={f.foto} alto={34} /> : <Icono de={Dibujo} color={color} alto={34} />}</div>}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15.5, fontWeight: f.porCulto && !f.conQuien ? 600 : 700, lineHeight: 1.35, overflowWrap: "anywhere", color: f.igual ? "var(--wf-muted)" : "var(--wf-text)" }}>{que}</div>
        {f.conQuien && <div style={{ ...chico, ...(!f.igual && { color: "var(--wf-text)" }), marginRight: conX ? -42 : 0 }}>{cuando}</div>} {/* cabe entera: pasa por debajo de la X */}
        {detalle && <div style={chico}>{detalle}</div>}
        {f.falta && <PorDefinir />}
        {!hecha && f.apodo && <div style={{ ...chico, marginTop: 1 }}>{f.apodo.nota || `Así le dices a "${f.apodo.dicho}"`} · <button type="button" onClick={() => onCambiar(f.apodo.clave, "?")} style={{ ...enlace, minHeight: 28, padding: 0, textDecoration: "underline" }}>Cambiar</button></div>}
        {!hecha && <Avisos f={f} yaDicho={yaDicho} />}
      </div>
      {f.tipo === "cancion" && !f.porCulto && f.tono && (
        <span style={{ display: "flex", alignItems: "center", gap: 5, minHeight: 21 }}>
          {f.tonoAntes && <><span style={{ ...chico, fontFamily: "'JetBrains Mono', monospace" }}>{acordeEn(f.tonoAntes)}</span><ArrowRight size={13} color="var(--wf-faint)" aria-label="pasa a" /></>}
          <Tono tono={f.tono} />
        </span>
      )}
      {conX && <Sacar f={f} que={f.conQuien ? `${que} · ${cuando}` : que} onSacar={onSacar} />}
    </div>
  );
}
const Sacar = ({ f, que, onSacar }) => <button type="button" onClick={() => onSacar(f)} aria-label={`No hacer: ${que}`} title="No hacer esto" style={redondo}><X size={18} /></button>;
const PorDefinir = () => <div style={{ ...chico, color: "var(--wf-active-text)" }}>Falta tu respuesta</div>;
const Avisos = ({ f, yaDicho = [] }) => (f.avisos || []).filter((a) => !yaDicho.includes(a)).map((a) => <div key={a} style={{ ...chico, marginTop: 1, color: f.igual ? "var(--wf-muted)" : "var(--wf-active-text)" }}>{a}</div>);

// ---------------- Las respuestas ----------------
const ESTADOS = { pendiente: ["sin confirmar", "var(--wf-active-text)", "var(--wf-active-bg)"], rechazado: ["no puede", "var(--wf-rojo)", "color-mix(in srgb, #C23B32 12%, var(--wf-card))"] };
function Estado({ estado }) {
  if (estado === "confirmado") return <Check size={17} color={VERDE} strokeWidth={2.6} aria-label="confirmado" style={{ flexShrink: 0 }} />;
  const e = ESTADOS[estado];
  return e ? <span style={{ padding: "2px 8px", borderRadius: 9, background: e[2], color: e[1], fontSize: 12.5, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0 }}>{e[0]}</span> : null;
}
export function Respuesta({ r, onVer }) {
  return (
    <section style={caja}>
      <Tocable onClick={r.eventoId ? () => onVer(r.eventoId) : null} etiqueta={`Abrir ${r.titulo}`}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={titulo}>{junta(r.titulo)}</div>
          {r.detalle && <div style={chico}>{r.detalle}</div>}
        </div>
      </Tocable>
      {r.lineas.length ? (
        <div style={{ marginTop: 8, borderTop: "1px solid var(--wf-divider)" }}>
          {r.lineas.map((l, i) => (
            <Tocable key={`${l.texto}${i}`} onClick={l.eventoId ? () => onVer(l.eventoId) : null} style={{ padding: "8px 0", borderTop: i ? "1px solid var(--wf-divider)" : "none" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                {l.gente ? <>
                  <div style={chico}>{l.texto}</div>
                  {l.gente.length ? l.gente.map((g) => <div key={g.nombre} style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2, fontSize: 15.5, fontWeight: 600, lineHeight: 1.35 }}><span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{g.nombre}</span><Estado estado={g.estado} /></div>) : <div style={{ fontSize: 15, color: "var(--wf-faint)" }}>Nadie todavía</div>}
                </> : <>
                  <div style={{ fontSize: 15.5, fontWeight: l.suave ? 400 : 600, lineHeight: 1.4, color: l.suave ? "var(--wf-active-text)" : "var(--wf-text)", overflowWrap: "anywhere" }}>{l.texto}</div>
                  {l.detalle && <div style={chico}>{l.detalle}</div>}
                </>}
              </div>
              {l.tono && <Tono tono={l.tono} />}
              {l.estado && <Estado estado={l.estado} />}
            </Tocable>
          ))}
        </div>
      ) : <div style={{ ...chico, marginTop: 5, fontSize: 15 }}>{r.vacio}</div>}
    </section>
  );
}
// Un renglón que abre su culto (con flecha) o, si no hay culto, texto y nada más.
function Tocable({ onClick, etiqueta, style, children }) {
  const base = { display: "flex", alignItems: "center", gap: 9, width: "100%", boxSizing: "border-box", ...style };
  if (!onClick) return <div style={base}>{children}</div>;
  return <button type="button" onClick={onClick} aria-label={etiqueta} style={{ padding: 0, border: "none", background: "none", color: "var(--wf-text)", fontFamily: "inherit", textAlign: "left", cursor: "pointer", ...base }}>{children}<ChevronRight size={18} color="var(--wf-faint)" style={{ flexShrink: 0 }} aria-hidden="true" /></button>;
}

// Lo que se pidió, con "Cambiar" para corregirlo.
export function Frase({ children, onCambiar }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 12 }}>
      <div style={{ flex: 1, minWidth: 0, fontSize: 15.5, lineHeight: 1.45, color: "var(--wf-muted)", overflowWrap: "anywhere" }}>“{children}”</div>
      {onCambiar && <button type="button" onClick={onCambiar} style={{ ...enlace, minHeight: 24, padding: 0, flexShrink: 0 }}><Pencil size={14} /> Cambiar</button>}
    </div>
  );
}
