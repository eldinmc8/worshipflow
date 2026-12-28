// La consola de UNA iglesia: su suscripción, cómo la usan, su equipo, mis notas y lo que se puede hacer. Solo números y
// fechas, nunca el contenido (letras, setlists, mensajes).
import { useEffect, useState } from "react";
import { ArrowLeft, Bot, CalendarClock, CalendarDays, CalendarPlus, Check, ChevronDown, ChevronLeft, ChevronRight, Gift, Link2, Mail, MessageCircle, MonitorPlay, Music, Power, RadioTower, StickyNote, Trash2, Users, X } from "lucide-react";
import { ultimosIngresos } from "../../lib/consolaDatos.js";
import { DIAS_PRUEBA, ESTADOS, diasPara, estadoSuscripcion, fasesBeneficio, fechaLarga, laAbrio, planDe, plural, puedeProrroga, queAlargar, resumenSuscripcion, tieneSuscripcion, uso } from "../../lib/consolaIglesias.js";
import { haceCuanto, pasosArranque } from "../../lib/saludIglesia.js";
import { ROL, useConsola } from "./contexto.js";
import { Cara, Escudo } from "./piezas.jsx";

/* ---------------- Su suscripción ---------------- */
function Suscripcion({ r }) {
  const { abrirHoja } = useConsola();
  const e = estadoSuscripcion(r), [grande, linea] = resumenSuscripcion(r), fases = fasesBeneficio(r);
  const quedan = e === "prueba" && r.plan_vence ? diasPara(r.plan_vence) : null;
  const boton = (tipo, texto, principal) => <button type="button" className={`wf-pastilla ${principal ? "co-naranja" : ""}`} onClick={() => abrirHoja({ tipo, r })}>{texto}</button>;
  return (
    <section className="wf-tarjeta co-susc" aria-label="Su suscripción" style={{ "--c": ESTADOS[e].color }}>
      <div className="co-susc-plan"><span className="co-estado">{ESTADOS[e].nombre}</span>{!["gratis", "pausada", "mano"].includes(e) && <small>Plan {planDe(r.plan).nombre}</small>}</div>
      <h2>{grande}</h2>
      <p>{linea}</p>
      {quedan != null && <div className="co-dias-barra" role="img" aria-label={`Quedan ${quedan} días de prueba`}>{Array.from({ length: DIAS_PRUEBA }, (_, i) => <i key={i} data-usado={i < DIAS_PRUEBA - Math.min(quedan, DIAS_PRUEBA) ? "" : undefined} />)}</div>}
      {fases.length > 0 && <ol className="co-fases">{fases.map((f) => <li key={f.titulo} data-hecha={f.hecha ? "" : undefined} aria-current={f.actual ? "step" : undefined}><b>{f.titulo}</b><small>{f.detalle}</small></li>)}</ol>}
      {r.plan_nota && <p className="co-nota-plan">Nota del plan: {r.plan_nota}</p>}
      {e !== "pausada" && (
        <div className="co-botones">
          {e === "prueba" && boton("dias", "Dar más días", true)}
          {e === "beneficio" && boton("pago", "Enlace para activarlo", true)}
          {e === "fallo" && boton("pago", "Enlace para arreglarlo", true)}
          {e === "seva" && boton("pago", "Enlace a su plan", true)}
          {(e === "mano" || e === "gratis") && boton("pago", tieneSuscripcion(r) ? "Enlace a su plan" : "Mandar enlace de pago", true)}
          {e === "prueba" && boton("pago", "Enlace de pago")}
          {["paga", "meses", "mano"].includes(e) && boton("plan", "Cambiar el plan")}
          {e === "gratis" && boton("dias", "Dar días de prueba")}
        </div>
      )}
    </section>
  );
}

/* ---------------- Cómo la usan ---------------- */
const fechaEvento = (f) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString("es", { weekday: "short", day: "numeric", month: "short" }) : "ninguno");
const conNuevos = (n, nuevos) => `${n ?? 0}${nuevos ? ` (${nuevos} este mes)` : ""}`;
const numeros = (r) => [
  ["Proyectó por última vez", haceCuanto(r.ultima_transmision)],
  ["Próximo culto", r.proximo_evento ? `${r.proximo_evento.titulo}, ${fechaEvento(r.proximo_evento.fecha)}` : "ninguno"],
  ["Último culto del calendario", fechaEvento(r.ultimo_evento)],
  ["Cultos en total", conNuevos(r.eventos, r.eventos_creados_30d)],
  ["Canciones en total", conNuevos(r.canciones, r.canciones_nuevas_30d)],
  ["Última canción propia", haceCuanto(r.ultima_cancion)],
  ["Grupos", r.ministerios ?? 0],
  ["Plantillas", r.plantillas ?? 0],
  ["Bosquejos enviados en 30 días", r.bosquejos_30d ?? 0],
  ["Pedidos al asistente en 30 días", r.asistente_30d ?? 0],
  ["Personas nuevas en 30 días", r.usuarios_nuevos_30d ?? 0],
  ["Personas que nunca han entrado", r.nunca_entraron ?? 0],
];
function Uso({ r }) {
  const [todos, setTodos] = useState(false);
  const pasos = pasosArranque(r), listos = pasos.filter((p) => p.hecho).length;
  const dato = (Icono, c, n, t) => <div><span className="wf-icono" style={{ "--c": c }}><Icono size={20} /></span><p><b>{n}</b><small>{t}</small></p></div>;
  return (
    <section className="wf-tarjeta co-uso" aria-label="Cómo la usan">
      <h2>Cómo la usan</h2>
      <p>{uso(r)}</p>
      <div className="co-datos">
        {dato(MonitorPlay, "#E8821E", r.transmisiones_30d ?? 0, "cultos proyectados en 30 días")}
        {dato(Users, "#5661B3", `${r.ingresaron_7d ?? 0} de ${r.usuarios ?? 0}`, r.uso_real ? "la abrieron esta semana" : "entraron esta semana")}
        {dato(Music, "#1F8A73", r.canciones_propias ?? 0, "canciones propias")}
        {dato(CalendarDays, "#2F5FA8", r.eventos_proximos ?? 0, "cultos próximos")}
      </div>
      {listos < pasos.length && (
        <div className="co-pasos"><b>Primeros pasos: {listos} de {pasos.length}</b>
          <ul>{pasos.map((p) => <li key={p.clave} data-hecho={p.hecho ? "" : undefined}><i>{p.hecho && <Check size={13} aria-hidden="true" />}</i>{p.label}{p.hecho && <span className="co-oculto"> (hecho)</span>}</li>)}</ul>
        </div>
      )}
      <button type="button" className="co-abrir-mas" aria-expanded={todos} onClick={() => setTodos(!todos)}>{todos ? "Ver menos" : "Ver todos los números"} <ChevronDown size={18} aria-hidden="true" /></button>
      {todos && <dl className="co-numeros">{numeros(r).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    </section>
  );
}

/* ---------------- Su equipo ---------------- */
function Equipo({ r }) {
  const { abrirHoja } = useConsola();
  const [ingresos, setIngresos] = useState(null);
  const [todos, setTodos] = useState(false);
  useEffect(() => {
    let vivo = true;
    ultimosIngresos(r.id).then((i) => { if (vivo) setIngresos(i); }).catch(() => {}); // sin eso, la fila dice solo su rol
    return () => { vivo = false; };
  }, [r.id]);
  const ver = todos || r.equipo.length <= 7 ? r.equipo : r.equipo.slice(0, 6);
  const detalle = (p) => [ROL[p.rol] || p.rol, !p.activo ? "inactivo" : ingresos && laAbrio(r, ingresos[p.id] ? haceCuanto(ingresos[p.id]) : null)].filter(Boolean).join(", ");
  return (
    <section className="wf-tarjeta co-lista" aria-label="Equipo">
      <h2 className="co-con-num">Equipo<span className="co-num">{r.equipo.length}</span></h2>
      {ver.map((p) => (
        <button key={p.id} type="button" className="co-renglon" onClick={() => abrirHoja({ tipo: "persona", r, persona: p })}>
          <Cara nombre={p.nombre} /><span><b>{p.nombre}</b><small>{detalle(p)}</small></span><ChevronRight size={18} aria-hidden="true" />
        </button>
      ))}
      {ver.length < r.equipo.length && <button type="button" className="wf-pastilla co-ver-mas" onClick={() => setTodos(true)}>Ver a los {r.equipo.length}</button>}
      {!r.equipo.length && <p className="co-resto">No tiene a nadie.</p>}
    </section>
  );
}

/* ---------------- Mis notas ---------------- */
function Notas({ r }) {
  const { notas, anotar, quitarNota } = useConsola();
  const [t, setT] = useState("");
  const [guardando, setGuardando] = useState(false);
  if (!notas) return null; // falta el SQL de la consola
  const guardar = async () => { if (!t.trim() || guardando) return; setGuardando(true); if (await anotar(r, t.trim())) setT(""); setGuardando(false); };
  return (
    <section className="wf-tarjeta co-notas" aria-label="Mis notas">
      <h2><StickyNote size={18} aria-hidden="true" /> Mis notas</h2>
      <div className="co-nota-nueva">
        <input aria-label="Escribir una nota" placeholder="Solo las ves tú" value={t} maxLength={2000} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && guardar()} autoComplete="off" />
        <button type="button" className="wf-pastilla" onClick={guardar} disabled={!t.trim() || guardando}>Guardar</button>
      </div>
      {notas.filter((n) => n.iglesia_id === r.id).map((n) => (
        <div key={n.id} className="co-nota">
          <div><small>{haceCuanto(n.creada_en)}</small><p>{n.texto}</p></div>
          <button type="button" className="wf-redondo co-chico" aria-label="Borrar la nota" onClick={() => quitarNota(n)}><X size={16} /></button>
        </div>
      ))}
    </section>
  );
}

/* ---------------- Acciones ---------------- */
function Acciones({ r }) {
  const { abrirHoja, cerrarEnVivo, cambiarTope, pausar } = useConsola();
  const pausada = r.activa === false;
  const fila = (Icono, c, titulo, detalle, hacer, peligro) => (
    <button type="button" className="co-renglon" data-peligro={peligro ? "" : undefined} onClick={hacer}><span className="wf-icono" style={{ "--c": c }}><Icono size={20} /></span><span><b>{titulo}</b><small>{detalle}</small></span><ChevronRight size={18} aria-hidden="true" /></button>
  );
  return (
    <section className="wf-tarjeta co-lista" aria-label="Acciones">
      <h2>Acciones</h2>
      {r.en_vivo && fila(RadioTower, "#C23B32", "Cerrar lo que quedó en vivo", "Si se les olvidó terminar el culto", () => cerrarEnVivo(r))}
      {queAlargar(r) && fila(CalendarPlus, "#E8821E", queAlargar(r) === "prueba" ? "Dar días de prueba" : "Dar más días", "Con todo abierto, sin pagar", () => abrirHoja({ tipo: "dias", r }))}
      {puedeProrroga(r) && fila(CalendarClock, "#B15EA0", "Dar prórroga", "Más tiempo para activar su beneficio", () => abrirHoja({ tipo: "dias", r, prorroga: true }))}
      {fila(Gift, "#5661B3", "Cambiar el plan", "Regalar meses o corregir un caso", () => abrirHoja({ tipo: "plan", r }))}
      {fila(Bot, "#1F8A73", "Tope del asistente", `${plural(r.limite_asistente, "pedido", "pedidos")} al día`, () => cambiarTope(r))}
      {fila(Power, "#64707F", pausada ? "Volver a activar la iglesia" : "Pausar la iglesia", pausada ? "Vuelven a entrar como antes" : "Nadie entra, pero no se borra nada", () => pausar(r))}
      {fila(Trash2, "#C23B32", "Borrar la iglesia", "No se puede recuperar", () => abrirHoja({ tipo: "borrar", r }), true)}
    </section>
  );
}

// `secuencia` = las iglesias de la lista desde donde se abrió, para pasar a la de al lado sin volver.
export function Ficha({ r, secuencia, onCerrar, pc }) {
  const { abrirHoja, abrir } = useConsola();
  const i = secuencia.indexOf(r.id), otra = (k) => secuencia[(i + k + secuencia.length) % secuencia.length];
  return (
    <div className="co-ficha">
      <header className="co-cabeza co-cabeza-ficha wf-luz" data-pieza={`ig-${r.id}`}>
        <div className="co-cabeza-fila">
          <button type="button" className="wf-redondo" aria-label={pc ? "Cerrar" : "Volver"} onClick={onCerrar}>{pc ? <X size={20} /> : <ArrowLeft size={22} />}</button>
          {secuencia.length > 1 && i >= 0 && (
            <div className="co-pasar">
              <button type="button" className="wf-redondo" aria-label="Iglesia anterior" onClick={() => abrir(otra(-1), secuencia, "izq")}><ChevronLeft size={21} /></button>
              <span>{i + 1} de {secuencia.length}</span>
              <button type="button" className="wf-redondo" aria-label="Iglesia siguiente" onClick={() => abrir(otra(1), secuencia, "der")}><ChevronRight size={21} /></button>
            </div>
          )}
        </div>
        <div className="co-quien"><Escudo r={r} tam={62} /><div><h1>{r.nombre}</h1><p>{r.admin ? `${r.admin.nombre}, desde` : "Desde"} el {fechaLarga(r.creada)}</p></div></div>
        {r.admin && (
          <div className="co-rapidas">
            {r.admin.telefono && <button type="button" onClick={() => abrirHoja({ tipo: "mensaje", r })}><MessageCircle size={21} /> WhatsApp</button>}
            <button type="button" onClick={() => abrirHoja({ tipo: "mensaje", r, porCorreo: true })}><Mail size={21} /> Correo</button>
            <button type="button" onClick={() => abrirHoja({ tipo: "pago", r })}><Link2 size={21} /> {tieneSuscripcion(r) ? "Su plan" : "Enlace de pago"}</button>
          </div>
        )}
      </header>
      {pc
        ? <div className="co-tarjetas"><Suscripcion r={r} /><div className="co-col"><Uso r={r} /><Notas r={r} /></div><div className="co-col"><Equipo r={r} /><Acciones r={r} /></div></div>
        : <div className="co-tarjetas"><Suscripcion r={r} /><Uso r={r} /><Equipo r={r} /><Notas r={r} /><Acciones r={r} /></div>}
    </div>
  );
}
