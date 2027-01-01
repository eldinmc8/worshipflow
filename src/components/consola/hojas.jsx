// Ventanas de la consola de iglesias: cada acción se explica antes de hacerla.
import { useEffect, useRef, useState } from "react";
import { AtSign, CalendarPlus, Copy, Gift, KeyRound, Link2, Mail, MessageCircle, Ticket, Trash2, UserRound } from "lucide-react";
import { PLANES } from "../../lib/planesDatos.js";
import { enlaceWhatsApp, mostrarTelefono } from "../../lib/telefonoWhatsapp.js";
import { estadoCodigo } from "../../lib/codigosInvitacion.js";
import { enlaceDelCodigo } from "../../lib/consolaDatos.js";
import { DIA, alargar, beneficioDe, diasPara, dinero, enDias, enlaceDeCobro, estadoSuscripcion, fechaDia, fechaLarga, mensajeDeCobro, mensajesPara, planDe, planQueAlarga, plural, precioDelEnlace, primerNombre, queAlargar, tieneSuscripcion } from "../../lib/consolaIglesias.js";
import { ROL, copiar, correoPara, useConsola } from "./contexto.js";
import { descuentoCorto, sirvePara, textoPagos, useCupones } from "../../lib/cupones.js";
import { Cara, Escudo, Ventana } from "./piezas.jsx";

const Opciones = ({ lista, valor, onCambiar, etiqueta }) => (
  <div className="co-opciones" role="group" aria-label={etiqueta}>
    {lista.map((o) => <button key={o.id} type="button" className="wf-filtro" aria-pressed={valor === o.id} onClick={() => onCambiar(o.id)}>{o.nombre}</button>)}
  </div>
);

// Escribirle a alguien con un mensaje ya hecho, que se puede cambiar. `pago` = { plan, anual }: el mensaje lleva su enlace.
export function HojaMensaje({ r, persona, porCorreo, pago, onCerrar }) {
  const quien = persona || r.admin;
  const conTel = !!quien.telefono && !porCorreo;
  const nombre = primerNombre(quien.nombre);
  const lista = [...(pago ? [{ id: "pago", nombre: "Su enlace", asunto: "Tu plan de WorshipFlow", texto: (n, x) => mensajeDeCobro(n, x, pago) }] : []), ...mensajesPara(r)];
  const [cual, setCual] = useState(lista[0].id);
  const [texto, setTexto] = useState(() => lista[0].texto(nombre, r));
  const elegido = lista.find((m) => m.id === cual) || lista[0];
  // Se cierra un momento después del toque: cerrarla en el acto puede cancelar que se abra el correo.
  const cierre = useRef(0);
  useEffect(() => () => clearTimeout(cierre.current), []);
  return (
    <Ventana title={conTel ? "Escribir por WhatsApp" : "Escribir por correo"} icon={conTel ? MessageCircle : Mail} color={conTel ? "#1F8A73" : "#2F5FA8"} onClose={onCerrar}>
      <div className="co-para"><Cara nombre={quien.nombre} /><div><b>{quien.nombre}</b><small>{conTel ? mostrarTelefono(quien.telefono) : quien.correo}</small></div></div>
      <Opciones etiqueta="Mensaje" lista={lista} valor={cual} onCambiar={(id) => { setCual(id); setTexto(lista.find((m) => m.id === id).texto(nombre, r)); }} />
      <textarea aria-label="Mensaje" className="co-texto" rows={7} value={texto} onChange={(e) => setTexto(e.target.value)} />
      <a className="wf-principal co-ancho" data-verde={conTel ? "" : undefined} onClick={() => { clearTimeout(cierre.current); cierre.current = setTimeout(onCerrar, 600); }}
        {...(conTel ? { href: enlaceWhatsApp(quien.telefono, texto), target: "_blank", rel: "noopener noreferrer" } : { href: correoPara(quien.correo, elegido.asunto, texto) })}>
        {conTel ? <MessageCircle size={20} /> : <Mail size={20} />} {conTel ? "Abrir WhatsApp" : "Abrir mi correo"}
      </a>
    </Ventana>
  );
}

// Más días de prueba o de su plan. Con `prorroga`, más plazo para activar el beneficio que tiene guardado.
export function HojaDias({ r, prorroga = false, onCerrar }) {
  const { cambiar } = useConsola();
  const [dias, setDias] = useState(7);
  const { hasta, cambios } = alargar(r, dias, { prorroga });
  const e = estadoSuscripcion(r), esPrueba = queAlargar(r) === "prueba", plan = planDe(esPrueba ? "iglesia" : planQueAlarga(r)).nombre;
  const titulo = prorroga ? "Dar prórroga" : esPrueba ? "Dar días de prueba" : "Dar más días";
  const explica = prorroga ? `El plazo de ${r.nombre} para activar su beneficio ${beneficioDe(r) === "vencido" ? "venció" : "termina"} el ${fechaLarga(r.beneficio_plazo_hasta)}.`
    : e === "prueba" ? `La prueba de ${r.nombre} termina el ${fechaLarga(r.plan_vence)}.`
    : esPrueba ? `${r.nombre} vuelve a tener el plan Iglesia completo por unos días, sin pagar.`
    : e === "fallo" ? `Mientras arreglan el pago, ${r.nombre} tiene el plan ${plan}.`
    : `El plan ${plan} de ${r.nombre} termina el ${fechaLarga(r.plan_vence)}.`;
  return (
    <Ventana title={titulo} icon={CalendarPlus} color="#E8821E" onClose={onCerrar}>
      <p className="co-explica">{explica}</p>
      <div className="co-dias" role="group" aria-label="Cuántos días">
        {[3, 7, 14, 30].map((d) => <button key={d} type="button" aria-pressed={dias === d} onClick={() => setDias(d)}><b>+{d}</b><small>días</small></button>)}
      </div>
      <div className="co-resultado"><span>{prorroga ? "Podrá activarlo hasta el" : `Tendrá el plan ${plan} hasta el`}</span><b>{fechaDia(hasta)}</b></div>
      <button type="button" className="wf-principal co-ancho" onClick={() => { onCerrar(); cambiar(r, cambios, `${r.nombre}: ${dias} días más, hasta el ${fechaLarga(hasta)}.`); }}>Dar {dias} días más</button>
    </Ventana>
  );
}

// El enlace de cobro que le toca a esta iglesia: su plan (si ya tiene suscripción), su beneficio o un plan a elegir.
export function HojaPago({ r, onCerrar }) {
  const { abrirHoja } = useConsola();
  const [plan, setPlan] = useState(r.plan && r.plan !== "gratis" ? r.plan : "iglesia");
  const [anual, setAnual] = useState(false);
  const [cupon, setCupon] = useState(null);
  const conSuscripcion = tieneSuscripcion(r), conBeneficio = !conSuscripcion && beneficioDe(r) === "disponible";
  // Un cupón que no sirve para el plan o periodo elegido se suelta solo.
  const cuponVale = cupon && sirvePara(cupon, plan, anual ? "anual" : "mensual") ? cupon : null;
  const elegido = { plan, anual, cupon: cuponVale }, fallo = r.pago_estado === "past_due";
  return (
    <Ventana title={conSuscripcion ? (fallo ? "Enlace para arreglar su pago" : "Enlace a su plan") : conBeneficio ? "Enlace para activar su beneficio" : "Enlace de pago"} icon={Link2} color="#2F5FA8" onClose={onCerrar}>
      {conSuscripcion
        ? <p className="co-explica">Ya tiene una suscripción, así que este enlace abre «Tu plan» en la app: ahí {fallo ? "arregla el pago o cambia la tarjeta" : "cambia de plan o de tarjeta"}. Un enlace de pago nuevo le cobraría dos veces.</p>
        : <p className="co-explica">Es solo para {r.nombre}. Al tocarlo se abre el pago con {conBeneficio ? "su beneficio ya puesto" : "este plan ya elegido"}.</p>}
      {!conSuscripcion && !conBeneficio && (
        <>
          <div className="co-planes" role="group" aria-label="Plan">
            {PLANES.filter((x) => x.id !== "gratis").map((x) => (
              <button key={x.id} type="button" aria-pressed={plan === x.id} onClick={() => setPlan(x.id)}><b>{x.nombre}</b><span>{dinero(anual ? x.precioAnual : x.precio)}</span></button>
            ))}
          </div>
          <div className="wf-segmento co-segmento" style={{ "--n": 2, "--i": anual ? 1 : 0 }} role="tablist" aria-label="Cada cuánto paga">
            <button type="button" role="tab" aria-selected={!anual} onClick={() => setAnual(false)}>Cada mes</button>
            <button type="button" role="tab" aria-selected={anual} onClick={() => setAnual(true)}>Cada año</button>
          </div>
        </>
      )}
      {!conSuscripcion && !conBeneficio && <ElegirCupon plan={plan} periodo={anual ? "anual" : "mensual"} elegido={cuponVale} onElegir={setCupon} />}
      {!conSuscripcion && <div className="co-resultado"><span>Va a pagar</span><b>{precioDelEnlace(r, elegido)}</b></div>}
      <div className="co-dos">
        <button type="button" className="wf-principal" onClick={() => (r.admin ? abrirHoja({ tipo: "mensaje", r, pago: elegido, porCorreo: !r.admin.telefono }) : copiar(enlaceDeCobro(r, elegido), "Enlace copiado."))}>{r.admin?.telefono ? <MessageCircle size={19} /> : <Mail size={19} />} Mandarlo</button>
        <button type="button" className="wf-pastilla co-alta" onClick={() => { copiar(enlaceDeCobro(r, elegido), "Enlace copiado."); onCerrar(); }}><Copy size={18} /> Copiar</button>
      </div>
    </Ventana>
  );
}

// Un cupón de descuento en el enlace de pago (cupones.jsx). La lista se pide solo si se toca "Con cupón".
function ElegirCupon({ plan, periodo, elegido, onElegir }) {
  const [abierto, setAbierto] = useState(false);
  if (!abierto) return <button type="button" className="wf-pastilla co-ancho" style={{ marginTop: 12 }} onClick={() => setAbierto(true)}>Con cupón de descuento</button>;
  return <ListaCupones plan={plan} periodo={periodo} elegido={elegido} onElegir={onElegir} />;
}
function ListaCupones({ plan, periodo, elegido, onElegir }) {
  const { cupones, error } = useCupones();
  if (error) return <p className="co-resto" role="alert">{error}</p>;
  if (!cupones) return <p className="co-resto" role="status">Trayendo los cupones…</p>;
  const sirven = cupones.filter((c) => sirvePara(c, plan, periodo));
  if (!sirven.length) return <p className="co-resto">No hay cupones activos para este plan. Créalos en Más → Cupones de descuento.</p>;
  return (
    <>
      <div className="co-sub">Cupón</div>
      <Opciones etiqueta="Cupón" lista={[{ id: null, nombre: "Sin cupón" }, ...sirven.map((c) => ({ id: c.id, nombre: `${c.codigo} · ${descuentoCorto(c)}` }))]} valor={elegido?.id ?? null} onCambiar={(id) => onElegir(sirven.find((c) => c.id === id) || null)} />
      {elegido && <p className="co-resto">{descuentoCorto(elegido)} {textoPagos(elegido.pagos)}.</p>}
    </>
  );
}

const DURA = [{ id: 31, nombre: "1 mes" }, { id: 92, nombre: "3 meses" }, { id: 366, nombre: "1 año" }, { id: 0, nombre: "Sin fecha" }];
export function HojaPlan({ r, onCerrar }) {
  const { cambiarPlan } = useConsola();
  const [plan, setPlan] = useState(planDe(r.plan).id);
  const [dura, setDura] = useState(31);
  const [nota, setNota] = useState(r.plan_nota || "");
  const vence = plan === "gratis" || !dura ? null : new Date(Date.now() + dura * DIA).toISOString();
  return (
    <Ventana title="Cambiar el plan" icon={Gift} color="#5661B3" onClose={onCerrar}>
      <p className="co-explica">{tieneSuscripcion(r) ? "Esta iglesia paga con tarjeta. Si le cambias el plan aquí, el próximo cobro lo regresa al que paga." : "Se lo pones tú, sin que pague. Sirve para regalar meses o arreglar un caso."}</p>
      <div className="co-lista-planes" role="radiogroup" aria-label="Plan">
        {PLANES.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={plan === x.id} onClick={() => setPlan(x.id)} style={{ "--c": x.color }}>
            <i /><span><b>{x.nombre}</b><small>{x.resumen}</small></span>
          </button>
        ))}
      </div>
      {plan !== "gratis" && <Opciones etiqueta="Por cuánto tiempo" lista={DURA} valor={dura} onCambiar={setDura} />}
      <label className="co-campo">Nota (solo la ves tú)<input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. pagó por transferencia" autoComplete="off" /></label>
      <button type="button" className="wf-principal co-ancho" onClick={() => { onCerrar(); cambiarPlan(r, { plan, plan_vence: vence, plan_nota: nota.trim() || null }); }}>
        Poner plan {planDe(plan).nombre}
      </button>
    </Ventana>
  );
}

const Accion = ({ icono: Icono, titulo, detalle, onClick }) => (
  <button type="button" className="co-renglon" onClick={onClick}><span className="wf-icono" style={{ "--c": "#2F5FA8" }}><Icono size={19} /></span><span><b>{titulo}</b><small>{detalle}</small></span></button>
);
export function HojaPersona({ r, persona, onCerrar }) {
  const { abrirHoja, ponerPassword, corregirCorreo } = useConsola();
  return (
    <Ventana title={persona.nombre} icon={UserRound} color="#2F5FA8" onClose={onCerrar}>
      <p className="co-explica">{ROL[persona.rol] || persona.rol} de {r.nombre}{persona.activo ? "" : " (inactivo: no puede entrar)"}</p>
      <div className="co-renglones">
        {persona.telefono && <Accion icono={MessageCircle} titulo="Escribirle por WhatsApp" detalle={mostrarTelefono(persona.telefono)} onClick={() => abrirHoja({ tipo: "mensaje", r, persona })} />}
        {persona.correo && <Accion icono={Mail} titulo="Escribirle por correo" detalle={persona.correo} onClick={() => abrirHoja({ tipo: "mensaje", r, persona, porCorreo: true })} />}
        {persona.correo && <Accion icono={Copy} titulo="Copiar su correo" detalle="Para pegarlo donde quieras" onClick={() => { copiar(persona.correo, "Correo copiado."); onCerrar(); }} />}
        <Accion icono={KeyRound} titulo="Ponerle una contraseña nueva" detalle="Si no puede entrar" onClick={() => { onCerrar(); ponerPassword(persona); }} />
        <Accion icono={AtSign} titulo="Corregir su correo" detalle="Si lo escribió mal al crear la cuenta" onClick={() => { onCerrar(); corregirCorreo(r, persona); }} />
      </div>
    </Ventana>
  );
}

export function HojaBorrar({ r, onCerrar }) {
  const { borrar } = useConsola();
  const [t, setT] = useState("");
  const [borrando, setBorrando] = useState(false);
  const hay = [plural(r.usuarios ?? 0, "persona", "personas"), plural(r.canciones ?? 0, "canción", "canciones"), plural(r.eventos ?? 0, "culto", "cultos")].join(" · ");
  const hacer = async () => { setBorrando(true); if (!(await borrar(r, t.trim()))) setBorrando(false); };
  return (
    <Ventana title="Borrar la iglesia" icon={Trash2} color="#C23B32" onClose={() => !borrando && onCerrar()}>
      <div className="co-para"><Escudo r={r} punto={false} /><div><b>{r.nombre}</b><small>{hay}</small></div></div>
      <p className="co-explica">Se borran sus canciones, cultos, grupos, archivos y las cuentas de su gente. No se puede recuperar. Si solo quieres que dejen de entrar, mejor páusala.</p>
      {tieneSuscripcion(r) && <p className="co-explica"><b>Tiene una suscripción con tarjeta.</b> Al borrarla se cancela en Paddle de inmediato; si Paddle falla, no se borra nada.</p>}
      <label className="co-campo">Escribe el nombre completo para confirmar<input value={t} onChange={(e) => setT(e.target.value)} placeholder={r.nombre} autoComplete="off" /></label>
      <button type="button" className="wf-principal co-ancho" data-vivo="" disabled={borrando || t.trim() !== String(r.nombre || "").trim()} onClick={hacer}>{borrando ? "Borrando…" : "Borrar para siempre"}</button>
    </Ventana>
  );
}

// Un código de invitación completo: para quién es, cuándo vence y qué iglesia lo usó.
export function HojaCodigo({ c, onCerrar }) {
  const { iglesia, borrarCodigo } = useConsola();
  const usado = estadoCodigo(c) === "usado", suya = iglesia(c.iglesia_id);
  const correos = (suya?.equipo || []).filter((p) => p.rol === "admin" && p.correo).map((p) => p.correo);
  const datos = [
    ["Código", <span key="c" className="co-codigo">{c.codigo}</span>],
    ["Creado", fechaLarga(c.creado_at)],
    usado ? ["Usado", fechaLarga(c.usado_at)] : ["Vence", `${fechaLarga(c.vence_at)}, ${enDias(diasPara(c.vence_at))}`],
    usado && ["Iglesia", suya?.nombre || "Ya no existe (fue borrada)"],
    correos.length > 0 && [correos.length === 1 ? "Su administrador" : "Sus administradores", correos.join(", ")],
    c.plan_fundadora && ["Tipo", "Fundadora"],
  ].filter(Boolean);
  return (
    <Ventana title={c.nota || "Invitación sin nota"} icon={Ticket} color={usado ? "#5661B3" : "#1F8A73"} onClose={onCerrar}>
      <p className="co-explica">{usado ? "Ya se usó: con este enlace no se puede crear otra iglesia." : "Sirve para una sola iglesia. Mándale el enlace y al abrirlo crea su cuenta."}</p>
      <dl className="co-numeros">{datos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {!usado && (
        <div className="co-dos">
          <button type="button" className="wf-principal" onClick={() => { copiar(enlaceDelCodigo(c.codigo), "Enlace copiado."); onCerrar(); }}><Link2 size={19} /> Copiar enlace</button>
          <button type="button" className="wf-pastilla co-alta" onClick={() => { copiar(c.codigo, "Código copiado."); onCerrar(); }}><Copy size={18} /> Código</button>
        </div>
      )}
      <button type="button" className="wf-pastilla co-ancho co-borrar" onClick={() => borrarCodigo(c, onCerrar)}><Trash2 size={18} /> Borrar {usado ? "este registro" : "la invitación"}</button>
    </Ventana>
  );
}
