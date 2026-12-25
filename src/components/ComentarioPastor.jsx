import { MessageSquareText, Check, Pencil, Trash2 } from "lucide-react";

// Un comentario del pastor sobre una parte del bosquejo (pedido de Eldin, 2026-12-25; ver lib/revisionBosquejo.js).
// Quien predica lo ve junto a esa parte: lo que dice el pastor y, si escribió cómo quedaría, la sugerencia con
// "Aplicar" (la cambia en su bosquejo; él mismo corrige). El pastor lo ve igual en su pantalla, con Editar y Quitar.
//   valorActual: el texto que tiene hoy esa parte (null = esa parte ya no existe).
//   aplicada: la parte ya dice lo mismo que la sugerencia.
export default function ComentarioPastor({ c, valorActual = "", aplicada = false, onAplicar = null, onEditar = null, onQuitar = null, quien = "El pastor", apagado = false }) {
  const yaNoEsta = valorActual === null;
  return (
    <div style={{ background: apagado ? "var(--wf-hover)" : "rgba(246,195,68,0.16)", borderLeft: `3px solid ${apagado ? "var(--wf-border)" : "#E0A800"}`, borderRadius: 12, padding: "9px 11px", marginTop: 8, opacity: apagado ? 0.85 : 1 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <MessageSquareText size={14} color={apagado ? "var(--wf-muted)" : "#B07D00"} style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, fontSize: 11.5, fontWeight: 700, color: apagado ? "var(--wf-muted)" : "#8A6300", letterSpacing: 0.3 }}>{quien.toUpperCase()}</span>
        {onEditar && <button type="button" onClick={onEditar} aria-label="Editar comentario" title="Editar" style={botonChico}><Pencil size={13} /></button>}
        {onQuitar && <button type="button" onClick={onQuitar} aria-label="Quitar comentario" title="Quitar" style={{ ...botonChico, color: "#C23B32" }}><Trash2 size={13} /></button>}
      </div>
      {c.texto && <div style={{ fontSize: 13.5, color: "var(--wf-text)", lineHeight: 1.45, marginTop: 4, whiteSpace: "pre-line" }}>{c.texto}</div>}
      {c.sugerencia && (
        <div style={{ marginTop: 6, background: "var(--wf-card)", borderRadius: 10, padding: "7px 9px" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--wf-muted)", letterSpacing: 0.3 }}>ASÍ QUEDARÍA</div>
          <div style={{ fontSize: 13.5, color: "var(--wf-text)", lineHeight: 1.45, marginTop: 2, whiteSpace: "pre-line" }}>{c.sugerencia}</div>
          {aplicada ? (
            <div style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 6, fontSize: 12, fontWeight: 700, color: "#1F8A73" }}><Check size={13} /> Aplicada</div>
          ) : yaNoEsta ? (
            <div style={{ marginTop: 6, fontSize: 12, color: "var(--wf-muted)" }}>Esta parte ya no está en el bosquejo.</div>
          ) : onAplicar ? (
            <button type="button" onClick={onAplicar} style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 7, background: "#1F8A73", color: "#fff", border: "none", borderRadius: 10, padding: "7px 12px", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
              <Check size={14} /> Aplicar este cambio
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

const botonChico = { background: "transparent", border: "none", color: "var(--wf-muted)", cursor: "pointer", width: 26, height: 26, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 8, padding: 0 };
