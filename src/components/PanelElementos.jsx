// Panel "Elementos" del editor de diapositivas: buscador en español de elementos de un solo color (lib/elementos.js) y, al buscar,
// también los íconos de un solo color. Tocar uno lo pone al centro; arrastrarlo lo suelta donde se quiera.
import { useDeferredValue, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { buscarElementos, coincide, sinTildes } from "../lib/elementos.js";
import { ICONOS_DISENO } from "./iconosDiseno.js";

const IDEAS = ["navidad", "santa cena", "jóvenes", "mujeres", "niños", "oración"];
export const TIPO_ARRASTRE = "application/x-wf-elemento";

export default function PanelElementos({ onElegir, onIcono }) {
  const [q, setQ] = useState("");
  const buscado = useDeferredValue(q);
  const lista = useMemo(() => buscarElementos(buscado), [buscado]);
  const grupos = useMemo(() => [...new Set(lista.map((e) => e.grupo))], [lista]);
  const iconos = useMemo(() => (buscado.trim() ? ICONOS_DISENO.filter((i) => coincide(sinTildes(`${i.nombre} ${i.clave} ${i.grupo}`).split(/[\s()-]+/), buscado)) : []), [buscado]);
  const rejilla = { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 };
  const casilla = { aspectRatio: "1", border: "none", borderRadius: 14, background: "var(--wf-hover)", padding: 9, cursor: "grab", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--wf-text)", minWidth: 0 };
  const titulo = { fontSize: 14, fontWeight: 800, color: "var(--wf-heading)", margin: "6px 0 8px" };
  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div style={{ padding: "14px 14px 8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, height: 44, borderRadius: 14, background: "var(--wf-hover)", border: "1px solid var(--wf-border)", padding: "0 12px" }}>
          <Search size={17} color="var(--wf-muted)" style={{ flexShrink: 0 }} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca: cruz, guitarra, pan…" aria-label="Buscar elementos" style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", fontSize: 14.5, fontFamily: "inherit", color: "var(--wf-text)" }} />
          {q && <button type="button" onClick={() => setQ("")} aria-label="Borrar la búsqueda" style={{ border: "none", background: "transparent", display: "flex", padding: 4, cursor: "pointer", color: "var(--wf-muted)" }}><X size={16} /></button>}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          {IDEAS.map((i) => {
            const activa = sinTildes(q) === sinTildes(i);
            return <button key={i} type="button" aria-pressed={activa} onClick={() => setQ(activa ? "" : i)} style={{ border: "none", borderRadius: 16, padding: "7px 12px", fontSize: 13, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", background: activa ? "var(--wf-brand-accent)" : "var(--wf-hover)", color: activa ? "var(--wf-on-brand-accent)" : "var(--wf-text)" }}>{i[0].toUpperCase() + i.slice(1)}</button>;
          })}
        </div>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "4px 14px 20px" }}>
        {lista.length === 0 && iconos.length === 0 && <div style={{ fontSize: 14, color: "var(--wf-muted)", padding: "24px 4px", lineHeight: 1.5 }}>No hay elementos con “{q}”. Prueba con otra palabra, o sube tu propia imagen en <b>Imagen</b>.</div>}
        {grupos.map((g) => (
          <div key={g} style={{ marginBottom: 14 }}>
            <div style={titulo}>{g}</div>
            <div style={rejilla}>
              {lista.filter((e) => e.grupo === g).map((e) => (
                <button key={e.clave} type="button" draggable onDragStart={(ev) => { ev.dataTransfer.setData(TIPO_ARRASTRE, e.clave); ev.dataTransfer.effectAllowed = "copy"; }}
                  onClick={() => onElegir(e.clave)} title={e.nombre} data-elemento-panel={e.clave} aria-label={e.nombre}
                  style={casilla}>
                  <span style={{ width: "100%", height: "100%", background: "currentColor", WebkitMask: `url("${e.url}") center / contain no-repeat`, mask: `url("${e.url}") center / contain no-repeat` }} />
                </button>
              ))}
            </div>
          </div>
        ))}
        {iconos.length > 0 && (
          <div>
            <div style={titulo}>Íconos de un color</div>
            <div style={rejilla}>{iconos.map(({ clave, nombre, Icon }) => <button key={clave} type="button" onClick={() => onIcono(clave)} title={nombre} aria-label={`Ícono ${nombre}`} style={{ ...casilla, cursor: "pointer" }}><Icon size={26} strokeWidth={1.6} /></button>)}</div>
          </div>
        )}
      </div>
    </div>
  );
}
