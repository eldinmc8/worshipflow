// Marca de agua "Modo práctica" (planes nuevos, Eldin 2026-12-28). Sale encima de la proyección cuando la transmisión
// es de práctica: el plan Gratis trae 2 días en vivo al mes y la práctica es libre, pero con esta marca, para que sirva
// en un ensayo y no en un culto. La pone la pantalla (fila.practica), no la consola: así se ve en todas las pantallas.
export default function MarcaPractica({ fija = true }) {
  return (
    <div data-testid="marca-practica" aria-label="Modo práctica" style={{
      position: fija ? "fixed" : "absolute", inset: 0, pointerEvents: "none", zIndex: 900, overflow: "hidden",
      display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <div style={{
        transform: "rotate(-24deg)", fontFamily: "var(--wf-font-ui, Inter, sans-serif)", fontWeight: 800,
        fontSize: "min(13vw, 22vh)", lineHeight: 1, whiteSpace: "nowrap", letterSpacing: "-0.02em",
        color: "rgba(255,255,255,0.22)", textShadow: "0 0 0.06em rgba(0,0,0,0.35)", textTransform: "uppercase",
      }}>
        Modo práctica
      </div>
      <div style={{
        position: "absolute", right: "2vw", bottom: "2vh", background: "rgba(232,130,30,0.92)", color: "#16324F",
        fontFamily: "var(--wf-font-ui, Inter, sans-serif)", fontWeight: 800, fontSize: "max(12px, 2.2vh)",
        padding: "0.6vh 1.4vh", borderRadius: "1vh",
      }}>
        Modo práctica · WorshipFlow
      </div>
    </div>
  );
}
