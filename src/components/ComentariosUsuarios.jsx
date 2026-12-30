// Comentarios reales de usuarios (de TikTok, ver COMENTARIOS en lib/sitioWebDatos.js). Eldin, 2026-12-08: que
// quien llega a registrarse los vea sin navegar. Se usa en la portada de la página web y en Crear mi iglesia.
// `compacto`: versión angosta para debajo del formulario (usa los colores de la app, también en modo oscuro).
// Desde 2026-12-10 también salen primero las opiniones de la burbuja de la app que Eldin aprobó (con sus estrellas).
import { useEffect, useState } from "react";
import { Quote } from "lucide-react";
import { COMENTARIOS, FUENTE_COMENTARIOS, fechaComentario } from "../lib/sitioWebDatos.js";
import { opinionesPublicas, mesDe } from "../lib/opiniones.js";
import { Estrellas } from "./BurbujaOpinion.jsx";

const TIKTOK = FUENTE_COMENTARIOS.url;

export default function ComentariosUsuarios({ compacto = false, titulo = "Lo que dicen las iglesias que ya la usan" }) {
  const c = compacto
    ? { tinta: "var(--wf-heading)", texto: "var(--wf-text)", suave: "var(--wf-muted)", fondo: "var(--wf-card)", borde: "var(--wf-border)" }
    : { tinta: "#0E1726", texto: "#16233A", suave: "#5A6678", fondo: "#fff", borde: "#E3E7EE" };
  const [deLaApp, setDeLaApp] = useState([]);
  useEffect(() => { let vivo = true; opinionesPublicas().then((d) => vivo && setDeLaApp(d)); return () => { vivo = false; }; }, []);
  const todas = [
    ...deLaApp.filter((o) => String(o.texto || "").trim().length >= 3).slice(0, compacto ? 3 : 12).map((o, i) => ({ clave: `app-${i}`, texto: o.texto, autor: [o.nombre, o.iglesia].filter(Boolean).join(", ") || "Usuario de WorshipFlow", fuente: "En la app", fecha: mesDe(o.fecha), estrellas: o.estrellas })),
    ...COMENTARIOS.map((m) => ({ clave: m.autor, texto: m.texto, autor: m.autor, fuente: "TikTok", fecha: fechaComentario(m.fecha) })),
  ];
  return (
    <section aria-label={titulo} style={{ display: "flex", flexDirection: "column", gap: compacto ? 10 : 20 }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: "4px 16px" }}>
        <h2 style={compacto
          ? { margin: 0, fontSize: 14, fontWeight: 700, color: c.tinta, fontFamily: "var(--wf-font-titulo)" }
          : { margin: 0, fontSize: "clamp(24px, 3.2vw, 32px)", lineHeight: 1.15, fontWeight: 700, letterSpacing: "-0.03em", color: c.tinta }}>{titulo}</h2>
        <a href={TIKTOK} target="_blank" rel="noopener" style={{ fontSize: compacto ? 12 : 14, color: c.suave, textDecoration: "underline" }}>Comentarios reales en TikTok</a>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: compacto ? "1fr" : "repeat(auto-fit, minmax(240px, 1fr))", gap: compacto ? 8 : 14 }}>
        {todas.map((m) => (
          <figure key={m.clave} style={{ margin: 0, background: c.fondo, border: `1px solid ${c.borde}`, borderRadius: compacto ? 12 : 14, padding: compacto ? "10px 12px" : 22, display: "flex", flexDirection: "column", gap: compacto ? 4 : 12 }}>
            {m.estrellas ? <Estrellas valor={m.estrellas} tam={compacto ? 13 : 17} /> : !compacto && <Quote size={20} color="#E8821E" strokeWidth={2} aria-hidden="true" />}
            <blockquote style={{ margin: 0, fontSize: compacto ? 13 : 15.5, lineHeight: 1.5, color: c.texto }}>“{m.texto}”</blockquote>
            <figcaption style={{ fontSize: compacto ? 11.5 : 13, color: c.suave, marginTop: compacto ? 0 : "auto" }}>
              <strong style={{ color: c.tinta, fontWeight: 600 }}>{m.autor}</strong> · {m.fuente}{m.fecha ? ` · ${m.fecha}` : ""}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
