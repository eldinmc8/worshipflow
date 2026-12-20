import { Monitor, Copy, MessageCircle, Mail } from "lucide-react";
import { ModalShell, primaryBtn } from "../pantallas/compartido.jsx";
import { showToast } from "../lib/toast.js";
import { enlaceParaComputadora, mensajeParaComputadora } from "../lib/guiaCultoDemo.js";

// "Ábrelo en la computadora de la iglesia" (Eldin, 2026-12-20). La proyección se maneja desde la computadora conectada
// al proyector o al televisor, pero 3 de cada 4 iglesias nuevas empiezan en el celular y casi ninguna pasa después a la
// computadora. Esta ventana les manda el enlace a sí mismos (copiar, WhatsApp o correo). La usan la guía del Culto de
// ejemplo y "Prepara tu próximo culto" en Inicio.
export default function AbrirEnComputadora({ onClose, correo = "", queAbrir = "" }) {
  const url = enlaceParaComputadora();
  const mensaje = mensajeParaComputadora(url);
  const boton = { width: "100%", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: 14, fontWeight: 700, padding: "11px 14px", borderRadius: 14, textDecoration: "none", fontFamily: "inherit", cursor: "pointer", background: "transparent" };
  return (
    <ModalShell title="Ábrelo en la computadora de la iglesia" icon={Monitor} color="var(--wf-brand-accent)" onClose={onClose}>
      <div style={{ fontSize: 14, color: "var(--wf-text-2)", lineHeight: 1.5 }}>
        Para que la letra salga en la pantalla, abre WorshipFlow en la <b>computadora conectada al proyector o al televisor</b> y entra con tu misma cuenta{queAbrir ? <>. Ahí abre <b>{queAbrir}</b></> : ""}.
      </div>
      <div style={{ fontSize: 13, color: "var(--wf-muted)", margin: "10px 0 14px" }}>Después, desde este celular puedes pasar las diapositivas como control remoto.</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <a href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noopener noreferrer" className="hoverable"
          style={{ ...boton, border: "1.5px solid #1F8A73", color: "#1F8A73" }}>
          <MessageCircle size={15} /> Mandármelo por WhatsApp
        </a>
        <a href={`mailto:${encodeURIComponent(correo)}?subject=${encodeURIComponent("Abrir WorshipFlow en la computadora")}&body=${encodeURIComponent(mensaje)}`} className="hoverable"
          style={{ ...boton, border: "1.5px solid var(--wf-border)", color: "var(--wf-text)" }}>
          <Mail size={15} /> Mandármelo por correo
        </a>
        <button className="hoverable" onClick={() => { navigator.clipboard?.writeText(url).then(() => showToast("Enlace copiado. Ábrelo en la computadora.", "info"), () => showToast(url, "info")); }}
          style={{ ...primaryBtn, width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <Copy size={15} /> Copiar el enlace
        </button>
      </div>
    </ModalShell>
  );
}
