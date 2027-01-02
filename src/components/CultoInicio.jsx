import { ChevronRight, Music, Play } from "lucide-react";
import MiniPantalla from "./MiniPantalla.jsx";
import { fechaConDia, horaDeEvento, parseIsoDateLocal, MONTH_NAMES_FULL } from "../lib/dates.js";
import { cuandoEs, cuandoSinRepetir } from "../lib/inicio.js";
import { quienDirigeAlabanza, textoEnsayo } from "../pantallas/compartido.jsx";

// La tarjeta principal de Inicio en el aspecto nuevo (Eldin, 2026-12-22): el próximo culto. Quien puede proyectar lo ve ya
// andando en una mini pantalla, con "Proyectar este culto" a un toque; los demás ven cuándo es y qué les toca. Tocar la
// tarjeta abre el culto (y la tarjeta crece hasta volverse esa pantalla: data-pieza).
// - onProyectar: solo si puede proyectar y no hay nada en vivo.
export default function CultoInicio({ evento, cargos = [], slides = [], liveStyle = null, quieta = false, onProyectar = null, onAbrir }) {
  const dia = parseIsoDateLocal(evento.date);
  const falta = cuandoEs(evento.date);
  const conPantalla = !!onProyectar && slides.length > 0;
  const deAlabanza = cargos.some((c) => c.tipo === "rol");
  const nota = deAlabanza ? (evento.notaAlabanza || "").trim() : "";
  const ensayo = deAlabanza ? textoEnsayo(evento) : null;
  // Sin la mini pantalla, el número y el mes ya van en el cuadrito: el renglón dice solo el día y la hora.
  const fecha = fechaConDia(evento.date);
  const cuando = cuandoSinRepetir([fecha ? (conPantalla ? fecha : fecha.split(" ")[0]) : "Sin fecha", horaDeEvento(evento)], evento.title);
  const abrir = () => onAbrir(evento.id);
  return (
    <section className="wf-culto" data-pieza={`evento-${evento.id}`} aria-label="Próximo culto">
      {conPantalla && <MiniPantalla slides={slides} liveStyle={liveStyle} quieta={quieta} radio={18} pista="" />}
      <button type="button" className="wf-culto-cuerpo" onClick={abrir} aria-label={`Ver el culto: ${evento.title}`}>
        {!conPantalla && (
          <span className="wf-dia" aria-hidden="true"><b>{dia?.getDate()}</b><small>{dia ? MONTH_NAMES_FULL[dia.getMonth()].slice(0, 3) : ""}</small></span>
        )}
        <span className="wf-culto-textos">
          {cuando && <span className="wf-culto-cuando">{cuando}</span>}
          <span className="wf-culto-titulo">{evento.title}{falta && <span className="wf-chispa">{falta[0].toUpperCase() + falta.slice(1)}</span>}</span>
          {cargos.length > 0
            ? <span className="wf-culto-toca">Te toca: <b>{cargos.map((c) => c.nombre).join(", ")}</b></span>
            : !conPantalla && <span className="wf-culto-toca">Esta vez no tienes servicio asignado</span>}
        </span>
        <ChevronRight size={21} color="var(--wf-faint)" style={{ flexShrink: 0, marginRight: -4 }} aria-hidden="true" />
      </button>
      {(ensayo || nota) && (
        <div className="wf-culto-nota">
          {ensayo && <div style={{ display: "flex", alignItems: "center", gap: 9 }}><Music size={18} color="#1F8A73" style={{ flexShrink: 0 }} aria-hidden="true" /><span>Ensayo: <b>{ensayo}</b></span></div>}
          {nota && (
            <div style={{ marginTop: ensayo ? 8 : 0, whiteSpace: "pre-line" }}>
              {nota}
              {quienDirigeAlabanza(evento) && <div style={{ fontSize: 13.5, color: "var(--wf-muted)", marginTop: 4 }}>— {quienDirigeAlabanza(evento).n}, dirige la alabanza</div>}
            </div>
          )}
        </div>
      )}
      {onProyectar && (
        <button type="button" className="wf-principal" onClick={() => onProyectar(evento.id)} style={{ width: "100%", minHeight: 56 }}>
          <Play size={19} fill="currentColor" aria-hidden="true" /> Proyectar este culto
        </button>
      )}
    </section>
  );
}

// Lo que está al aire ahora: arriba de todo, con el botón para tomar el control si esta persona puede.
export function EnVivoInicio({ evento, onVer, onControl = null, volver = false }) {
  return (
    <section className="wf-culto tarjeta-en-vivo" data-vivo data-pieza={evento.id ? `evento-${evento.id}` : undefined} aria-label={`En vivo ahora: ${evento.title}`}>
      <button type="button" className="wf-culto-cuerpo" onClick={onVer}>
        <span className="wf-vivo-punto" aria-hidden="true"><span className="live-dot" /></span>
        <span className="wf-culto-textos">
          <span className="wf-culto-cuando" style={{ color: "#C23B32", fontWeight: 700 }}>En vivo ahora</span>
          <span className="wf-culto-titulo">{evento.title}</span>
          {evento.location && <span className="wf-culto-toca">{evento.location}</span>}
        </span>
        <ChevronRight size={21} color="var(--wf-faint)" style={{ flexShrink: 0, marginRight: -4 }} aria-hidden="true" />
      </button>
      {onControl && (
        <button type="button" className="wf-principal" data-vivo onClick={onControl} style={{ width: "100%", minHeight: 56 }}>
          <Play size={19} fill="currentColor" aria-hidden="true" /> {volver ? "Volver al control" : "Controlar las diapositivas"}
        </button>
      )}
    </section>
  );
}
