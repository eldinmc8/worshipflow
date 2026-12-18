import { useEffect, useRef, useState } from "react";
import { FileText, Share2, Loader2 } from "lucide-react";
import { primaryBtn } from "../pantallas/compartido.jsx";
import { compartirODescargar } from "../lib/finanzasPdf.js";

// Piezas que comparten Finanzas y Ventas: botones del PDF y la firma con el dedo.
export const C = { verde: "#1F8A73", rojo: "#C23B32", azul: "#2F5FA8", naranja: "var(--wf-brand-accent)" };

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
