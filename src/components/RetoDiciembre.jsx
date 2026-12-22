// Reto de diciembre (Eldin, 2026-12-16): barra arriba con lo que van logrando y la ventana con el paso a paso.
// La lógica (qué cuenta, quién entra) vive en la base; ver lib/retoDiciembre.js.
import { useState } from "react";
import { Trophy, Check, X, ChevronRight } from "lucide-react";
import { ModalShell, primaryBtn, addBtnStyle, CAPA_BARRAS } from "../pantallas/compartido.jsx";
import { usePlan, recargarPlan } from "../lib/planes.js";
import { retoVisible, pasosReto, avanceReto } from "../lib/retoDiciembre.js";
import { fechaBeneficio } from "../lib/beneficios.js";

const hoy = () => new Date().toLocaleDateString("en-CA");
const llaveCerrada = (ig) => `wf_reto_barra_${ig || ""}`;
const cerradaHoy = (ig) => { try { return localStorage.getItem(llaveCerrada(ig)) === hoy(); } catch { return false; } };

function BarraAvance({ fraccion, alto = 6, fondo = "rgba(255,255,255,0.22)" }) {
  return (
    <div style={{ height: alto, borderRadius: alto, background: fondo, overflow: "hidden" }}>
      <div style={{ width: `${Math.round(fraccion * 100)}%`, height: "100%", borderRadius: alto, background: "#E8821E", transition: "width 0.4s ease" }} />
    </div>
  );
}

// Barra fija arriba (todas las pestañas menos la consola, la proyección y una canción abierta). La X la cierra por hoy.
export function BarraReto({ onAbrir }) {
  const plan = usePlan();
  const r = plan?.reto;
  const [cerrada, setCerrada] = useState(() => cerradaHoy(plan?.iglesia_id));
  if (!retoVisible(r) || r.ganado || cerrada || cerradaHoy(plan?.iglesia_id)) return null;
  const { hechos, total, fraccion } = avanceReto(r);
  return (
    <div role="status" style={{ position: "sticky", top: 0, zIndex: CAPA_BARRAS, background: "#16324F", color: "#fff", padding: "calc(7px + env(safe-area-inset-top)) 6px 8px 14px", flexShrink: 0, display: "flex", alignItems: "center", gap: 10 }}>
      <Trophy size={17} color="#F0B86E" style={{ flexShrink: 0 }} />
      <button onClick={onAbrir} style={{ flex: 1, minWidth: 0, background: "none", border: "none", color: "#fff", textAlign: "left", padding: 0, cursor: "pointer", fontFamily: "inherit" }}>
        <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.3, marginBottom: 5 }}>
          {r.vista_previa ? "Vista previa · " : ""}Reto de diciembre: 3 meses a $9.99 · <span style={{ color: "#F0B86E" }}>{hechos} de {total}</span>
        </div>
        <BarraAvance fraccion={fraccion} />
      </button>
      <button onClick={onAbrir} style={{ background: "#E8821E", color: "#fff", border: "none", borderRadius: 12, padding: "6px 10px", fontSize: 12.5, fontWeight: 800, cursor: "pointer", flexShrink: 0, fontFamily: "inherit", display: "flex", alignItems: "center", gap: 2 }}>
        Ver pasos <ChevronRight size={14} />
      </button>
      <button aria-label="Cerrar por hoy" title="Cerrar por hoy" onClick={() => { try { localStorage.setItem(llaveCerrada(plan?.iglesia_id), hoy()); } catch { /* sin storage */ } setCerrada(true); }}
        style={{ background: "transparent", border: "none", color: "rgba(255,255,255,0.75)", padding: 4, cursor: "pointer", display: "flex", flexShrink: 0 }}>
        <X size={17} />
      </button>
    </div>
  );
}

// Ventana con el paso a paso. acciones: { canciones, invitar, grupos, eventos, transmitir } (null = no se muestra el botón).
export function VentanaReto({ onClose, acciones = {}, onActivar = null }) {
  const plan = usePlan();
  const r = plan?.reto;
  if (!r?.elegible) return null;
  const pasos = pasosReto(r);
  const { hechos, total, fraccion } = avanceReto(r);
  const botones = {
    canciones: acciones.canciones && { texto: "Ir a Canciones", fn: acciones.canciones },
    musicos: acciones.invitar ? { texto: "Invitar a mi equipo", fn: acciones.invitar } : acciones.canciones && { texto: "Abrir una canción", fn: acciones.canciones },
    grupos: acciones.grupos && { texto: "Ir a Grupos", fn: acciones.grupos },
    culto: acciones.eventos && { texto: "Ir a Eventos", fn: acciones.eventos },
    vivo: acciones.transmitir && { texto: "Ir a En vivo", fn: acciones.transmitir },
  };
  const ir = (fn) => { onClose(); fn(); };
  return (
    <ModalShell title="Reto de diciembre" icon={Trophy} color="#E8821E" onClose={onClose}>
      {r.vista_previa && (
        <div style={{ background: "rgba(47,95,168,0.1)", color: "#2F5FA8", borderRadius: 12, padding: "8px 12px", fontSize: 12.5, fontWeight: 600, lineHeight: 1.45, marginBottom: 12 }}>
          Vista previa (solo tú la ves): tu iglesia no participa. Así lo ven las iglesias en plan Gratis, con los números reales de tu iglesia.
        </div>
      )}
      {r.ganado ? (
        <div style={{ background: "rgba(31,138,115,0.1)", borderRadius: 12, padding: "12px 14px", marginBottom: 14 }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: "#1F8A73", marginBottom: 4 }}>¡Lo lograron! 🎉</div>
          <div style={{ fontSize: 13.5, lineHeight: 1.5, color: "var(--wf-text)" }}>
            Tu iglesia ganó <b>3 meses del plan Iglesia a $9.99 al mes</b>{r.plazo_hasta ? <> (actívalo antes del {fechaBeneficio(r.plazo_hasta)})</> : null}. Después sigue al precio normal ($29.99) y puedes cancelar cuando quieras.
          </div>
          {onActivar && <button onClick={() => ir(onActivar)} style={{ ...primaryBtn, marginTop: 10 }}>Activar mis 3 meses a $9.99</button>}
          {!onActivar && <div style={{ fontSize: 12, color: "var(--wf-text-2)", marginTop: 8 }}>Un administrador de la iglesia lo activa desde la app.</div>}
        </div>
      ) : (
        <p style={{ fontSize: 13.5, lineHeight: 1.55, color: "var(--wf-text-2)", margin: "0 0 12px" }}>
          Completa estos 5 pasos con un culto <b>de aquí al 31 de diciembre</b> (el día que tengan culto) y tu iglesia gana <b>3 meses del plan Iglesia a $9.99 al mes</b> (normal $29.99). Tu avance se guarda solo: puedes seguir después.
        </p>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
        <div style={{ flex: 1 }}><BarraAvance fraccion={fraccion} alto={8} fondo="var(--wf-hover)" /></div>
        <span style={{ fontSize: 13, fontWeight: 800, color: "var(--wf-text)" }}>{hechos} de {total}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {pasos.map((p, i) => {
          const b = !p.hecho && !r.ganado ? botones[p.clave] : null;
          return (
            <div key={p.clave} style={{ display: "flex", gap: 10, alignItems: "flex-start", background: p.hecho ? "rgba(31,138,115,0.08)" : "var(--wf-hover)", borderRadius: 12, padding: "10px 12px" }}>
              <div style={{ width: 24, height: 24, borderRadius: 12, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: p.hecho ? "#1F8A73" : "var(--wf-card)", border: p.hecho ? "none" : "2px solid var(--wf-border)", color: p.hecho ? "#fff" : "var(--wf-muted)", fontSize: 12, fontWeight: 800 }}>
                {p.hecho ? <Check size={15} /> : i + 1}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--wf-text)" }}>{p.label}</div>
                <div style={{ fontSize: 12.5, lineHeight: 1.45, color: "var(--wf-text-2)", marginTop: 2 }}>{p.detalle}</div>
                {p.avance != null && !p.hecho && <div style={{ marginTop: 6 }}><BarraAvance fraccion={p.avance} alto={5} fondo="var(--wf-card)" /></div>}
                {b && <button onClick={() => ir(b.fn)} style={{ ...addBtnStyle, width: "auto", marginTop: 8, padding: "7px 12px", color: "var(--wf-brand-accent)", fontWeight: 700 }}>{b.texto}</button>}
              </div>
            </div>
          );
        })}
      </div>
      <button onClick={() => { recargarPlan(); onClose(); }} style={{ ...primaryBtn, marginTop: 14, background: "var(--wf-hover)", color: "var(--wf-text)" }}>Completar después</button>
    </ModalShell>
  );
}
