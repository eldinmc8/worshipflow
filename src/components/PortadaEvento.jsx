import { ArrowLeft, Bell, CalendarRange, Check, Copy, Download, GraduationCap, MapPin, Pencil, Play, Trash2, Users } from "lucide-react";
import MenuPuntos from "./MenuPuntos.jsx";
import { fechaConDia, horaDeEvento, parseIsoDateLocal, todayLocal } from "../lib/dates.js";
import { cuandoEs, cuandoSinRepetir } from "../lib/inicio.js";
import { textoEnsayo } from "../pantallas/compartido.jsx";

// La portada de un evento en el aspecto nuevo (Eldin, 2026-12-22): el nombre, cuándo es y dónde, sobre la misma luz de las
// pestañas. A la mano queda lo del día del culto ("Proyectar este culto"); lo de vez en cuando va en "⋯". Las funciones
// son las mismas de antes: solo cambian de lugar.
export default function PortadaEvento({ event, telefono, admin, guardado, grupos, enVivo, solo = false, onVolver, onEditar, onAlertas, onDuplicar, onEliminar, iniciar, practicar }) {
  const plantilla = !!event.esPlantilla;
  const dia = parseIsoDateLocal(event.date);
  const falta = !plantilla && !enVivo && dia && dia >= todayLocal() ? cuandoEs(event.date) : null;
  const cuando = plantilla ? "Plantilla" : cuandoSinRepetir([fechaConDia(event.date) || "Sin fecha", horaDeEvento(event)], event.title);
  const pdf = () => window.print();
  const alertas = (event.reminders || []).length;
  const deQue = plantilla ? "plantilla" : "evento";
  return (
    <header className="wf-hero wf-luz wf-portada" data-solo={solo ? "" : undefined} data-pieza={`evento-${event.id}`} data-tour="evento-ajustes">
      <div className="wf-portada-fila">
        <button type="button" className="wf-redondo" onClick={onVolver} aria-label="Volver" title="Volver" style={{ marginLeft: telefono ? -8 : 0 }}><ArrowLeft size={22} /></button>
        <span style={{ flex: 1 }} />
        {guardado && <span role="status" className="wf-pastilla" style={{ background: "transparent" }}><Check size={16} /> Guardado</span>}
        {admin && !guardado && <button type="button" className="wf-pastilla" onClick={onEditar}><Pencil size={16} /> Editar</button>}
        {admin && !telefono && (
          <>
            <button type="button" className="wf-pastilla" data-tour="evento-alertas" onClick={onAlertas}><Bell size={16} /> Alertas{alertas > 0 && <b className="wf-cuenta">{alertas}</b>}</button>
            {onDuplicar && <button type="button" className="wf-pastilla" onClick={onDuplicar} title={`Duplicar ${deQue}`}><Copy size={16} /> Duplicar</button>}
            <button type="button" className="wf-pastilla" data-tour="evento-pdf" onClick={pdf} title="Exportar Setlist a PDF"><Download size={16} /> PDF</button>
            <button type="button" className="wf-redondo" onClick={onEliminar} aria-label={`Eliminar ${deQue}`} title={`Eliminar ${deQue}`}><Trash2 size={18} /></button>
          </>
        )}
        {admin && telefono && (
          <MenuPuntos dataTour="evento-pdf" opciones={[
            plantilla && { texto: "Alertas para el equipo", Icon: Bell, accion: onAlertas },
            { texto: "Exportar Setlist a PDF", Icon: Download, accion: pdf },
            onDuplicar && { texto: `Duplicar ${deQue}`, Icon: Copy, accion: onDuplicar },
            { texto: `Eliminar ${deQue}`, Icon: Trash2, accion: onEliminar, peligro: true },
          ]} />
        )}
        {!admin && <button type="button" className={telefono ? "wf-redondo" : "wf-pastilla"} data-tour="evento-pdf" onClick={pdf} aria-label="Exportar Setlist a PDF" title="Exportar Setlist a PDF"><Download size={telefono ? 19 : 16} />{!telefono && " PDF"}</button>}
      </div>
      <div className="wf-portada-cuerpo">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="wf-portada-cuando">
            {cuando}
            {enVivo && <span className="wf-chispa" data-vivo><span className="live-dot" /> En vivo</span>}
            {falta && <span className="wf-chispa">{falta[0].toUpperCase() + falta.slice(1)}</span>}
          </div>
          <h1>{event.title || "Sin nombre"}</h1>
          {!plantilla && (event.location || grupos) && (
            <div className="wf-hero-sub wf-portada-donde">
              {event.location && <span><MapPin size={16} aria-hidden="true" /> {event.location}</span>}
              {grupos && <span><Users size={16} aria-hidden="true" /> {grupos}</span>}
            </div>
          )}
        </div>
        {!telefono && (iniciar || practicar) && (
          <div className="wf-portada-botones">
            {practicar && <button type="button" className="wf-pastilla" data-tour="evento-practicar" onClick={practicar} title="Abre la consola con este culto para aprender a usarla. Nada sale en la pantalla de la iglesia."><GraduationCap size={18} /> Practicar sin proyectar</button>}
            {iniciar && <BotonProyectar {...iniciar} />}
          </div>
        )}
      </div>
    </header>
  );
}

export function BotonProyectar({ enVivo, accion, ancho = false }) {
  return (
    <button type="button" className="wf-principal" data-tour="evento-iniciar" data-vivo={enVivo ? "" : undefined} onClick={accion} style={ancho ? { width: "100%" } : undefined}>
      <Play size={19} fill="currentColor" aria-hidden="true" /> {enVivo ? "En vivo · Ir al control" : "Proyectar este culto"}
    </button>
  );
}

// Lo que se prepara antes del culto, en el teléfono: un toque a cada cosa.
export function AccesosEvento({ event, personas, onEnsayo, onEquipo, onAlertas }) {
  const alertas = (event.reminders || []).length;
  const cosas = [
    onEnsayo && ["Ensayo", textoEnsayo(event) || "Poner hora", CalendarRange, "#1F8A73", onEnsayo],
    onEquipo && ["Equipo", personas ? `${personas} ${personas === 1 ? "persona" : "personas"}` : "Sin asignar", Users, "#5661B3", onEquipo],
    onAlertas && ["Alertas", alertas ? `${alertas} ${alertas === 1 ? "puesta" : "puestas"}` : "Sin alertas", Bell, "var(--wf-brand-accent)", onAlertas],
  ].filter(Boolean);
  return (
    <div className="wf-accesos">
      {cosas.map(([titulo, detalle, Icon, color, accion]) => (
        <button key={titulo} type="button" onClick={accion} data-tour={titulo === "Alertas" ? "evento-alertas" : undefined}>
          <Icon size={21} color={color} aria-hidden="true" />
          <span><b>{titulo}</b><small>{detalle}</small></span>
        </button>
      ))}
    </div>
  );
}
