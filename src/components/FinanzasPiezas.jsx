import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Camera, FileText, Loader2, Paperclip, Share2 } from "lucide-react";
import { addBtnStyle, inputStyle, primaryBtn } from "../pantallas/compartido.jsx";
import { personaPorNombre } from "../lib/finanzas.js";
import { compartirODescargar } from "../lib/finanzasPdf.js";

// Piezas que comparten Finanzas y Ventas: botones del PDF, la firma con el dedo, elegir a una persona y subir una foto.
export const C = { verde: "#1F8A73", rojo: "#C23B32", azul: "#2F5FA8", naranja: "var(--wf-brand-accent)" };
const lbl = { display: "block", fontSize: 12, color: "var(--wf-muted)", margin: "12px 0 5px", fontWeight: 600 };
export const chip = (on) => ({ border: "none", borderRadius: 999, padding: "7px 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", background: on ? "var(--wf-brand-accent)" : "var(--wf-hover)", color: on ? "var(--wf-on-brand-accent)" : "var(--wf-text)", fontFamily: "inherit" });

export function BotonesPdf({ nombre, armar }) {
  const [haciendo, setHaciendo] = useState(null);
  const [error, setError] = useState(null);
  const ir = async (compartir) => {
    setHaciendo(compartir ? "compartir" : "bajar"); setError(null);
    try { await compartirODescargar(await armar(), nombre, { compartir }); } catch (e) { setError(e.message || "No se pudo hacer el PDF"); }
    setHaciendo(null);
  };
  const puedeCompartir = typeof navigator !== "undefined" && !!navigator.share;
  return (
    <div>
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={() => ir(false)} disabled={!!haciendo} style={{ ...primaryBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: 11 }}>
          {haciendo === "bajar" ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />} Descargar PDF
        </button>
        {puedeCompartir && (
          <button onClick={() => ir(true)} disabled={!!haciendo} style={{ ...primaryBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: 11, background: "var(--wf-card)", color: "var(--wf-heading)", border: "1px solid var(--wf-border)" }}>
            {haciendo === "compartir" ? <Loader2 size={15} className="animate-spin" /> : <Share2 size={15} />} Compartir
          </button>
        )}
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 6 }}>{error}</div>}
    </div>
  );
}

// ---------- Firma con el dedo ----------
export function Firma({ valor, onCambiar, etiquetaAria }) {
  const ref = useRef(null);
  const trazo = useRef(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const r = cv.getBoundingClientRect();
    cv.width = Math.max(300, Math.round(r.width * 2)); cv.height = Math.round(cv.width / 3);
    const ctx = cv.getContext("2d");
    ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#16324F";
    if (valor) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, cv.width, cv.height); img.src = valor; }
  }, []);
  const punto = (e) => { const r = ref.current.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * ref.current.width, ((e.clientY - r.top) / r.height) * ref.current.height]; };
  const abajo = (e) => { e.preventDefault(); ref.current.setPointerCapture?.(e.pointerId); trazo.current = punto(e); };
  const mover = (e) => {
    if (!trazo.current) return;
    const ctx = ref.current.getContext("2d"); const p = punto(e);
    ctx.beginPath(); ctx.moveTo(...trazo.current); ctx.lineTo(...p); ctx.stroke(); trazo.current = p;
  };
  const arriba = () => { if (!trazo.current) return; trazo.current = null; onCambiar(ref.current.toDataURL("image/png")); };
  const borrar = () => { const cv = ref.current; cv.getContext("2d").clearRect(0, 0, cv.width, cv.height); onCambiar(null); };
  return (
    <div style={{ position: "relative" }}>
      <canvas ref={ref} aria-label={etiquetaAria} onPointerDown={abajo} onPointerMove={mover} onPointerUp={arriba} onPointerLeave={arriba}
        style={{ width: "100%", aspectRatio: "3 / 1", background: "#fff", border: `1.5px solid ${valor ? C.verde : "var(--wf-border)"}`, borderRadius: 10, touchAction: "none", display: "block" }} />
      {!valor && <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#A0AABB", fontSize: 12.5, pointerEvents: "none" }}>Firme aquí con el dedo</span>}
      {valor && <button onClick={borrar} style={{ position: "absolute", top: 4, right: 4, background: "var(--wf-hover)", border: "none", borderRadius: 8, fontSize: 11, padding: "3px 8px", cursor: "pointer" }}>Borrar</button>}
    </div>
  );
}

// ---------- Las firmas de una entrega ----------
// Cada firma va con el nombre de quien la hizo: si se cambia la persona, su firma ya no vale. Cuando la misma persona
// entrega y recibe (la encargada es también la tesorera) firma una sola vez.
export function useFirmas(entrega, recibe) {
  const [hechas, setHechas] = useState({});
  const a = (entrega || "").trim(), b = (recibe || "").trim();
  const misma = !!a && a.toLocaleLowerCase("es") === b.toLocaleLowerCase("es");
  const claveA = `e:${a}`, claveB = misma ? claveA : `r:${b}`;
  return { a, b, misma, claveA, claveB, firmaEntrega: hechas[claveA] || null, firmaRecibe: hechas[claveB] || null,
    poner: (clave) => (v) => setHechas((h) => ({ ...h, [clave]: v })) };
}

// quienes: "ambos" | "entrega" | "recibe" (por el banco basta una, y a quien no está se le pide después).
export function FirmasDeEntrega({ f, quienes = "ambos" }) {
  return (<>
    {(quienes !== "recibe" || f.misma) && (<>
      <label style={lbl}>{f.misma ? `Firma de ${f.a} (entrega y recibe)` : `Firma de quien entrega${f.a ? `: ${f.a}` : ""}`}</label>
      <Firma key={f.claveA} valor={f.firmaEntrega} onCambiar={f.poner(f.claveA)} etiquetaAria="Firma de quien entrega" />
    </>)}
    {!f.misma && quienes !== "entrega" && (<>
      <label style={lbl}>Firma de quien recibe{f.b ? `: ${f.b}` : ""}</label>
      <Firma key={f.claveB} valor={f.firmaRecibe} onCambiar={f.poner(f.claveB)} etiquetaAria="Firma de quien recibe" />
    </>)}
  </>);
}
export function faltaFirma(f, quienes = "ambos") {
  if (quienes !== "recibe" && !f.firmaEntrega) return `Falta la firma de ${f.a || "quien entrega"}`;
  if (quienes !== "entrega" && !f.firmaRecibe) return `Falta la firma de ${f.b || "quien recibe"}`;
  return null;
}

// ---------- Elegir a una persona ----------
// Los de siempre de un toque (el tesorero, el líder, la encargada) y "Otra persona" para escribir el nombre. Si el nombre
// es de alguien que tiene la app, se guarda también quién es (para poder avisarle).
export function ElegirPersona({ opciones = [], miembros = [], miId, valor, onCambiar, ejemplo = "Nombre y apellido", etiquetaAria }) {
  const lista = useId();
  const esOpcion = opciones.some((o) => o.nombre === valor.nombre);
  const [escribir, setEscribir] = useState(!opciones.length || (!!valor.nombre && !esOpcion));
  const nombres = useMemo(() => [...new Set((miembros || []).map((m) => m.nombre).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" })), [miembros]);
  return (<>
    {opciones.length > 0 && (
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {opciones.map((o) => (
          <button key={o.id || o.nombre} type="button" aria-pressed={!escribir && valor.nombre === o.nombre} onClick={() => { setEscribir(false); onCambiar(o); }} style={{ ...chip(!escribir && valor.nombre === o.nombre), textAlign: "left", borderRadius: 14 }}>
            {o.nombre}{o.id && o.id === miId ? " (yo)" : ""}{o.papel && <span style={{ display: "block", fontWeight: 500, fontSize: 11, opacity: 0.85 }}>{o.papel}</span>}
          </button>
        ))}
        <button type="button" aria-pressed={escribir} onClick={() => { if (!escribir) { setEscribir(true); onCambiar({ id: null, nombre: "" }); } }} style={{ ...chip(escribir), borderRadius: 14 }}>Otra persona</button>
      </div>
    )}
    {escribir && (<>
      <datalist id={lista}>{nombres.map((n) => <option key={n} value={n} />)}</datalist>
      <input list={lista} value={valor.nombre} aria-label={etiquetaAria} placeholder={ejemplo} style={{ ...inputStyle, marginTop: opciones.length ? 8 : 0 }}
        onChange={(e) => { const nombre = e.target.value.slice(0, 80); onCambiar({ nombre, id: personaPorNombre(miembros, nombre)?.id || null }); }} />
    </>)}
  </>);
}

// Foto de un recibo o una boleta. Sin "capture": así el teléfono deja escoger entre la cámara y una foto ya guardada (el
// comprobante de una transferencia casi siempre es una captura de pantalla).
export function SubirFoto({ archivo, onCambiar, texto = "Tomar foto o subir" }) {
  const ref = useRef(null);
  return (<>
    <input ref={ref} type="file" accept="image/*,application/pdf" style={{ display: "none" }} onChange={(e) => onCambiar(e.target.files?.[0] || null)} />
    <button type="button" onClick={() => ref.current?.click()} style={{ ...addBtnStyle, justifyContent: "center", border: "2px dashed var(--wf-border)", boxShadow: "none", padding: 14 }}>
      {archivo ? <><Paperclip size={15} /> {archivo.name.slice(0, 30)}</> : <><Camera size={15} /> {texto}</>}
    </button>
  </>);
}

// Achica la foto del recibo antes de subirla (los teléfonos sacan fotos de 4-10 MB).
export async function achicarFoto(archivo) {
  if (!archivo?.type?.startsWith("image/") || /heic|heif/i.test(archivo.type)) return archivo;
  try {
    const bmp = await createImageBitmap(archivo);
    const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * escala); canvas.height = Math.round(bmp.height * escala);
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    return blob ? new File([blob], "recibo.jpg", { type: "image/jpeg" }) : archivo;
  } catch { return archivo; }
}
