// Burbuja "¿Qué te parece WorshipFlow?" en Inicio (Eldin, 2026-12-10). Sale solo si puedo_opinar() (cuenta de 7 días
// o más, su iglesia ya proyectó, no ha opinado) y no la aplazó en este equipo. Ver lib/opiniones.js.
import { useEffect, useState } from "react";
import { Star, X, MessageCircle, Heart } from "lucide-react";
import { puedoOpinar, enviarOpinion, aplazar, esPositiva, MAX_TEXTO, WHATSAPP_SOPORTE } from "../lib/opiniones.js";
import { showToast } from "../lib/toast.js";

const NOMBRES = ["", "Muy mala", "Mala", "Regular", "Buena", "¡Excelente!"];

export function Estrellas({ valor, onElegir, tam = 34 }) {
  const [sobre, setSobre] = useState(0);
  const ver = sobre || valor;
  if (!onElegir) {
    return (
      <span role="img" aria-label={`${valor} de 5 estrellas`} style={{ display: "inline-flex", gap: 2 }}>
        {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={tam} color={n <= valor ? "#E8A21E" : "var(--wf-faint, #C5CCD6)"} fill={n <= valor ? "#F0B429" : "none"} strokeWidth={1.6} aria-hidden="true" />)}
      </span>
    );
  }
  return (
    <div role="radiogroup" aria-label="Calificación" style={{ display: "flex", gap: 4 }} onMouseLeave={() => setSobre(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={valor === n} aria-label={`${n} ${n === 1 ? "estrella" : "estrellas"}`}
          onClick={() => onElegir(n)} onMouseEnter={() => setSobre(n)}
          style={{ background: "none", border: "none", padding: 2, cursor: "pointer", display: "flex" }}>
          <Star size={tam} color={n <= ver ? "#E8A21E" : "var(--wf-faint)"} fill={n <= ver ? "#F0B429" : "none"} strokeWidth={1.6} />
        </button>
      ))}
    </div>
  );
}

export default function BurbujaOpinion({ miNombre = "", miIglesia = "" }) {
  const [visible, setVisible] = useState(false);
  const [estrellas, setEstrellas] = useState(0);
  const [texto, setTexto] = useState("");
  const [publicar, setPublicar] = useState(true);
  const [nombre, setNombre] = useState(miNombre);
  const [iglesia, setIglesia] = useState(miIglesia);
  const [enviando, setEnviando] = useState(false);
  const [gracias, setGracias] = useState(false);

  useEffect(() => { let vivo = true; puedoOpinar().then((si) => vivo && setVisible(si)); return () => { vivo = false; }; }, []);
  useEffect(() => { if (!nombre && miNombre) setNombre(miNombre); }, [miNombre]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!iglesia && miIglesia) setIglesia(miIglesia); }, [miIglesia]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!visible) return null;
  const positiva = esPositiva(estrellas);
  const tarjeta = { position: "relative", background: "var(--wf-card)", boxShadow: "0 1px 3px rgba(22,50,79,0.08)", borderRadius: 18, padding: "16px 16px 14px", marginBottom: 16, color: "var(--wf-text)" };
  const campo = { width: "100%", boxSizing: "border-box", background: "var(--wf-card)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "10px 12px", fontSize: 14, color: "var(--wf-text)", fontFamily: "inherit", outline: "none" };

  if (gracias) {
    return (
      <div role="status" style={{ ...tarjeta, display: "flex", alignItems: "center", gap: 12 }}>
        <Heart size={22} color="#E8821E" fill="#E8821E" style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, fontSize: 14, lineHeight: 1.4 }}>
          <b>¡Gracias por tu opinión!</b> {positiva ? "Nos anima mucho a seguir mejorando WorshipFlow." : "La vamos a leer para mejorar."}
        </span>
        <button onClick={() => setVisible(false)} aria-label="Cerrar" style={{ border: "none", background: "transparent", color: "var(--wf-muted)", cursor: "pointer", padding: 4, display: "flex" }}><X size={18} /></button>
      </div>
    );
  }

  const enviar = async () => {
    setEnviando(true);
    try {
      await enviarOpinion({ estrellas, texto, publicar, nombre, iglesia });
      setGracias(true);
    } catch {
      showToast("No se pudo enviar. Revisa tu internet e intenta otra vez.", "error");
    } finally { setEnviando(false); }
  };
  const ahoraNo = () => { aplazar(); setVisible(false); };

  return (
    <section aria-label="Califica WorshipFlow" style={tarjeta}>
      <button onClick={ahoraNo} aria-label="Ahora no" style={{ position: "absolute", top: 8, right: 8, border: "none", background: "transparent", color: "var(--wf-muted)", cursor: "pointer", padding: 6, display: "flex" }}><X size={18} /></button>
      <div style={{ fontFamily: "var(--wf-font-titulo)", fontSize: 16, fontWeight: 700, color: "var(--wf-heading)", paddingRight: 28 }}>¿Qué te parece WorshipFlow?</div>
      <div style={{ fontSize: 13, color: "var(--wf-muted)", marginTop: 2, marginBottom: 10 }}>Tu opinión nos ayuda a mejorar y a que otras iglesias nos conozcan.</div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <Estrellas valor={estrellas} onElegir={setEstrellas} />
        {estrellas > 0 && <span style={{ fontSize: 13, fontWeight: 700, color: "var(--wf-muted)" }}>{NOMBRES[estrellas]}</span>}
      </div>

      {estrellas > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
          <textarea value={texto} onChange={(e) => setTexto(e.target.value.slice(0, MAX_TEXTO))} rows={3}
            placeholder={positiva ? "¿Qué es lo que más te ayuda de WorshipFlow?" : "¿Qué podemos mejorar? Cuéntanos qué pasó."}
            aria-label="Tu opinión" style={{ ...campo, resize: "vertical", minHeight: 76 }} />
          {positiva ? (
            <>
              <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, lineHeight: 1.4, cursor: "pointer" }}>
                <input type="checkbox" checked={publicar} onChange={(e) => setPublicar(e.target.checked)} style={{ marginTop: 2, accentColor: "#E8821E" }} />
                <span>Se puede mostrar en la página web de WorshipFlow</span>
              </label>
              {publicar && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8 }}>
                  <input value={nombre} onChange={(e) => setNombre(e.target.value.slice(0, 80))} placeholder="Tu nombre" aria-label="Tu nombre" style={campo} />
                  <input value={iglesia} onChange={(e) => setIglesia(e.target.value.slice(0, 120))} placeholder="Tu iglesia" aria-label="Tu iglesia" style={campo} />
                </div>
              )}
            </>
          ) : (
            <a href={WHATSAPP_SOPORTE} target="_blank" rel="noopener" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 600, color: "#1F8A73", textDecoration: "none" }}>
              <MessageCircle size={16} /> ¿Necesitas ayuda ya? Escríbenos por WhatsApp
            </a>
          )}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button onClick={ahoraNo} style={{ border: "none", background: "var(--wf-hover)", color: "var(--wf-text)", borderRadius: 12, padding: "10px 14px", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>Ahora no</button>
            <button onClick={enviar} disabled={enviando || (positiva && publicar && !texto.trim())}
              style={{ border: "none", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", borderRadius: 12, padding: "10px 18px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", opacity: enviando || (positiva && publicar && !texto.trim()) ? 0.55 : 1 }}>
              {enviando ? "Enviando…" : "Enviar"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
