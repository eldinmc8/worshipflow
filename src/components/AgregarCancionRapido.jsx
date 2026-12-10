import { useMemo, useState } from "react";
import { Music, Search, Plus } from "lucide-react";
import { ModalShell, BorrarBusqueda } from "../pantallas/compartido.jsx";
import { buscarCanciones } from "../lib/busqueda.js";
import { acordeEn } from "../lib/preferencias.js";
import { dondeGuardado, guardarDonde } from "../lib/agregarRapido.js";

// Ventana de "+ Canción" (ver lib/agregarRapido.js): eliges dónde va y tocas la canción; se agrega y se
// cierra, y sigues en la canción donde estabas.
export default function AgregarCancionRapido({ library, donde: lugar = "setlist", yaEstan = null, onElegir, onCerrar }) {
  const [query, setQuery] = useState("");
  const [donde, setDonde] = useState(dondeGuardado);
  const elegirDonde = (d) => { setDonde(d); guardarDonde(d); };
  const orden = useMemo(() => (library || []).slice().sort((a, b) => (a.title || "").localeCompare(b.title || "", "es", { sensitivity: "base", numeric: true })), [library]);
  const lista = useMemo(() => (query.trim() ? buscarCanciones(orden, query) : orden), [orden, query]);
  const opcion = (d, texto) => (
    <button key={d} onClick={() => elegirDonde(d)} aria-pressed={donde === d}
      style={{ flex: 1, padding: "9px 8px", borderRadius: 12, border: donde === d ? "none" : "1px solid var(--wf-border)", background: donde === d ? "var(--wf-brand-accent)" : "transparent", color: donde === d ? "var(--wf-on-brand-accent, #16324F)" : "var(--wf-text)", fontSize: 13, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>
      {texto}
    </button>
  );
  return (
    <ModalShell alto title="Agregar una canción" icon={Music} color="#1F8A73" onClose={onCerrar}>
      <div style={{ display: "flex", gap: 6, marginBottom: 10, flexShrink: 0 }}>
        {opcion("despues", "Después de esta")}
        {opcion("final", lugar === "repertorio" ? "Al final del repertorio" : "Al final del setlist")}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--wf-hover)", border: "1px solid var(--wf-border)", borderRadius: 12, padding: "7px 10px", marginBottom: 10, flexShrink: 0 }}>
        <Search size={13} color="var(--wf-faint)" />
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar canción..." style={{ background: "transparent", border: "none", outline: "none", color: "var(--wf-text)", fontSize: 13, width: "100%" }} />
        <BorrarBusqueda valor={query} onBorrar={() => setQuery("")} />
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain", margin: "0 -4px", padding: "0 4px" }}>
        {lista.map((s) => {
          const esta = !!yaEstan?.has(s.id);
          return (
            <button key={s.id} disabled={esta} onClick={() => onElegir(s.id, donde)} className={esta ? undefined : "hoverable"}
              style={{ width: "100%", textAlign: "left", padding: "10px", marginBottom: 6, borderRadius: 12, background: "transparent", border: "1px solid var(--wf-border)", cursor: esta ? "default" : "pointer", opacity: esta ? 0.5 : 1, display: "flex", alignItems: "center", gap: 10, color: "var(--wf-text)", fontFamily: "inherit" }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>{s.title}</span>
                <span style={{ display: "block", fontSize: 11.5, color: "#1F8A73", fontFamily: "'JetBrains Mono', monospace" }}>{acordeEn(s.key)} · {s.tempo} bpm{esta ? <span style={{ color: "var(--wf-muted)", fontFamily: "inherit" }}> · ya está en el repertorio</span> : null}</span>
              </span>
              {!esta && <Plus size={18} color="var(--wf-brand-accent)" />}
            </button>
          );
        })}
        {lista.length === 0 && <div style={{ color: "var(--wf-faint)", fontSize: 13, padding: "10px 2px" }}>Ninguna canción coincide.</div>}
      </div>
    </ModalShell>
  );
}
