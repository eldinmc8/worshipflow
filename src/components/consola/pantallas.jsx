// Las cuatro pantallas de la consola de iglesias: Hoy (lo que hay que atender), Iglesias, Suscripciones y Más.
import { startTransition, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { ArrowUpDown, Check, ChevronRight, Copy, Mail, MessageCircle, Search, X } from "lucide-react";
import { Estrellas } from "../BurbujaOpinion.jsx";
import { codigoCoincide, estadoCodigo } from "../../lib/codigosInvitacion.js";
import { enlaceDelCodigo } from "../../lib/consolaDatos.js";
import { ESTADOS, FILTROS, ORDENES, cadaCuanto, cobrosPorMes, diasPara, dinero, enDias, estadoSuscripcion, fechaLarga, filtrar, filtroDe, finDelPeriodo, mesCorto, mesLargo, plural, porAprobar, precioEn, proyecto, razon } from "../../lib/consolaIglesias.js";
import { compararTexto } from "../../lib/orden.js";
import { haceCuanto, haceCuantoVivo } from "../../lib/saludIglesia.js";
import { copiar, useConsola } from "./contexto.js";
import { Cupones } from "./cupones.jsx";
import { Escudo, Fila, Nada } from "./piezas.jsx";

/* ---------------- Hoy ---------------- */
function BotonEscribir({ r }) {
  const { abrirHoja } = useConsola();
  if (!r.admin) return null;
  return r.admin.telefono
    ? <button type="button" className="wf-pastilla co-verde" onClick={() => abrirHoja({ tipo: "mensaje", r })}><MessageCircle size={18} /> WhatsApp</button>
    : <button type="button" className="wf-pastilla co-azul" onClick={() => abrirHoja({ tipo: "mensaje", r, porCorreo: true })}><Mail size={18} /> Correo</button>;
}
const comoSaldria = (o) => [o.nombre_publico, o.iglesia_publica].filter(Boolean).join(", ") || "sin nombre";

function Pendiente({ grupo, it }) {
  const { abrir, abrirHoja, listo, opinar } = useConsola();
  const { r, o } = it;
  if (o) return (
    <article className="co-pendiente">
      <div className="co-opinion-hoy"><Estrellas valor={o.estrellas} tam={17} />{o.texto && <p>{o.texto}</p>}<small>En la web saldría como {comoSaldria(o)}</small></div>
      <div className="co-botones">
        <button type="button" className="wf-pastilla co-verde" onClick={() => opinar(o, "aprobada")}>Aprobar</button>
        <button type="button" className="wf-pastilla" onClick={() => opinar(o, "oculta")}>Esconder</button>
      </div>
    </article>
  );
  const [a, b] = razon(grupo, r);
  return (
    <article className="co-pendiente">
      <button type="button" className="co-pendiente-quien" data-pieza={`ig-${r.id}`} onClick={() => abrir(r.id)}>
        <Escudo r={r} tam={46} /><span><b>{r.nombre}</b><small>{a}</small><small>{b}</small></span><ChevronRight size={19} aria-hidden="true" />
      </button>
      <div className="co-botones">
        <BotonEscribir r={r} />
        {(grupo === "fallo" || grupo === "beneficio") && <button type="button" className="wf-pastilla" onClick={() => abrirHoja({ tipo: "pago", r })}>Enlace de pago</button>}
        {grupo === "prueba" && <button type="button" className="wf-pastilla" onClick={() => abrirHoja({ tipo: "dias", r })}>Más días</button>}
        <button type="button" className="wf-redondo co-listo" aria-label={`Listo, ya atendí a ${r.nombre}`} title="Listo" onClick={() => listo(it.clave, r.nombre)}><Check size={20} /></button>
      </div>
    </article>
  );
}

function EnVivo() {
  const { lista, abrir } = useConsola();
  const vivas = lista.filter((r) => r.en_vivo).sort((a, b) => compararTexto(a.nombre, b.nombre));
  if (!vivas.length) return null;
  return (
    <section className="wf-tarjeta co-vivas" aria-label="En vivo ahora">
      <h2><i className="co-vivo" /> {plural(vivas.length, "iglesia en vivo", "iglesias en vivo")}</h2>
      {vivas.map((r) => (
        <button key={r.id} type="button" className="co-renglon" data-pieza={`ig-${r.id}`} onClick={() => abrir(r.id, vivas.map((x) => x.id))}>
          <Escudo r={r} tam={38} punto={false} /><span><b>{r.nombre}</b><small>{r.en_vivo.titulo}</small></span><em>{haceCuantoVivo(r.en_vivo.desde)}</em>
        </button>
      ))}
    </section>
  );
}

function Grupo({ g }) {
  const [todas, setTodas] = useState(false);
  const ver = todas ? g.items : g.items.slice(0, 3);
  return (
    <section aria-label={g.titulo}>
      <div className="wf-seccion"><h2>{g.titulo}</h2><span className="co-num">{g.items.length}</span></div>
      <div className="co-pila">{ver.map((it) => <Pendiente key={it.clave} grupo={g.id} it={it} />)}</div>
      {g.items.length > ver.length && <button type="button" className="wf-pastilla co-ver-mas" data-blanco="" onClick={() => setTodas(true)}>Ver las {g.items.length}</button>}
    </section>
  );
}

export function Hoy({ grupos }) {
  return (
    <>
      <EnVivo />
      {grupos.map((g) => <Grupo key={g.id} g={g} />)}
      {!grupos.length && <Nada icono={Check} titulo="Todo atendido" texto="Cuando una iglesia necesite algo, sale aquí." />}
    </>
  );
}

/* ---------------- Iglesias ---------------- */
// `regreso` = { y, id }: hasta dónde se iba en la lista y la última iglesia que se vio, para volver ahí mismo.
export function Iglesias({ vista, ponerVista, elegida, regreso }) {
  const { lista, abrir } = useConsola();
  const { filtro, busqueda, orden } = vista;
  const buscado = useDeferredValue(busqueda); // la letra que se escribe sale de una vez; la lista la alcanza
  const visibles = useMemo(() => filtrar(lista, { filtro, busqueda: buscado, orden }), [lista, filtro, buscado, orden]);
  const cuantas = useMemo(() => new Map(FILTROS.map((f) => [f.id, lista.filter(f.fn).length])), [lista]);
  // Lo que se toca en "Cómo están" puede no ser un filtro de los de siempre (Pausadas, Activadas a mano…).
  const chips = FILTROS.some((f) => f.id === filtro) ? FILTROS : [FILTROS[0], filtroDe(filtro), ...FILTROS.slice(1)];
  const alAbrir = useCallback((id) => abrir(id, visibles.map((x) => x.id)), [abrir, visibles]);
  // Son cientos: primero se pintan las que caben (o hasta donde se iba) y enseguida las demás, sin trabar el toque. Cada
  // fila mide más de 100 px con su espacio.
  const [completa, setCompleta] = useState(false);
  useEffect(() => { startTransition(() => setCompleta(true)); }, []);
  const filas = completa ? visibles : visibles.slice(0, Math.max(Math.ceil((regreso.y + window.innerHeight) / 100), visibles.findIndex((x) => x.id === regreso.id)) + 8);
  return (
    <>
      <div className="wf-buscar co-sobre">
        <Search size={20} color="var(--wf-faint)" aria-hidden="true" />
        <input type="search" enterKeyHint="search" aria-label="Buscar iglesia, persona, correo o teléfono" placeholder="Iglesia, persona o correo" value={busqueda} onChange={(e) => ponerVista({ busqueda: e.target.value })} autoComplete="off" />
        {busqueda && <button type="button" className="wf-redondo co-chico" aria-label="Borrar búsqueda" onClick={() => ponerVista({ busqueda: "" })}><X size={16} /></button>}
      </div>
      <div className="wf-filtros co-filtros" role="group" aria-label="Filtrar">
        {chips.map((f) => { const n = cuantas.get(f.id) ?? visibles.length; return n || f.id === filtro ? <button key={f.id} type="button" className="wf-filtro" aria-pressed={filtro === f.id} onClick={() => ponerVista({ filtro: f.id })}>{f.nombre} <span>{n}</span></button> : null; })}
      </div>
      <div className="co-orden">
        <span role="status">{plural(visibles.length, "iglesia", "iglesias")}</span>
        <label className="wf-filtro"><ArrowUpDown size={15} aria-hidden="true" /><select aria-label="Ordenar" value={orden} onChange={(e) => ponerVista({ orden: e.target.value })}>{ORDENES.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select></label>
      </div>
      <div className="co-filas">{filas.map((r) => <Fila key={r.id} r={r} elegida={elegida === r.id} onAbrir={alAbrir} />)}</div>
      {!visibles.length && <Nada titulo={buscado ? "No encontré ninguna" : "Ninguna por ahora"} texto={filtro !== "todas" ? "Prueba con otro nombre o toca «Todas»." : "Prueba con otro nombre o un correo."} />}
    </>
  );
}

/* ---------------- Suscripciones ---------------- */
export function Cobros() {
  const { lista } = useConsola();
  const meses = useMemo(() => cobrosPorMes(lista), [lista]);
  const [i, setI] = useState(() => (new Date().getDate() > 20 ? 1 : 0)); // a fin de mes interesa el que viene
  const tope = Math.max(...meses.map((m) => m.ya + m.nuevas), 1);
  const m = meses[i], total = m.ya + m.nuevas;
  return (
    <section className="wf-tarjeta co-cobros">
      <h2>Cobros que vienen</h2>
      <p>Si nadie cancela, antes de la comisión de Paddle.</p>
      <div className="co-barras" role="group" aria-label="Cobros por mes">
        {meses.map((x, k) => {
          const t = x.ya + x.nuevas;
          return (
            <button key={k} type="button" aria-pressed={i === k} aria-label={`${mesLargo(x.mes)}: ${dinero(t)} en ${plural(x.cobros.length, "cobro", "cobros")}`} onClick={() => setI(k)}>
              <b>{t ? `$${Math.round(t)}` : "–"}</b>
              <span className="co-barra">{x.nuevas > 0 && <i data-nuevas="" style={{ height: `${(x.nuevas / tope) * 100}%` }} />}{x.ya > 0 && <i style={{ height: `${(x.ya / tope) * 100}%` }} />}</span>
              <small>{mesCorto(x.mes)}</small>
            </button>
          );
        })}
      </div>
      <div className="co-mes" aria-live="polite">
        <b>{mesLargo(m.mes)}: {total ? `${dinero(total)} en ${plural(m.cobros.length, "cobro", "cobros")}` : "sin cobros"}</b>
        <span><i /> Ya pagan {dinero(m.ya)}</span><span><i data-nuevas="" /> Salen de sus meses gratis {dinero(m.nuevas)}</span>
      </div>
    </section>
  );
}

const LINEA = {
  paga: (r) => (finDelPeriodo(r) ? `Cobra el ${fechaLarga(finDelPeriodo(r))}` : "Sin fecha del próximo cobro"),
  meses: (r) => (finDelPeriodo(r) ? `Primer cobro el ${fechaLarga(finDelPeriodo(r))}` : "Tiene tarjeta"),
  seva: (r) => (finDelPeriodo(r) ? `Termina el ${fechaLarga(finDelPeriodo(r))}` : "Canceló"),
  fallo: (r) => `Falló ${haceCuanto(r.pago_evento_en)}`,
};
export function Suscritas() {
  const { lista, abrir } = useConsola();
  const grupos = Object.keys(LINEA).map((e) => [e, lista.filter((r) => estadoSuscripcion(r) === e).sort((a, b) => compararTexto(a.nombre, b.nombre))]).filter(([, filas]) => filas.length);
  if (!grupos.length) return <Nada titulo="Todavía no hay suscripciones" texto="Cuando una iglesia ponga su tarjeta, sale aquí." />;
  return grupos.map(([e, filas]) => (
    <section key={e} className="wf-tarjeta co-lista" aria-label={ESTADOS[e].varias}>
      <h2 className="co-con-num">{ESTADOS[e].varias}<span className="co-num">{filas.length}</span></h2>
      {filas.map((r) => (
        <button key={r.id} type="button" className="co-renglon" data-pieza={`ig-${r.id}`} onClick={() => abrir(r.id, filas.map((x) => x.id))}>
          <Escudo r={r} tam={42} /><span><b>{r.nombre}</b><small>{LINEA[e](r)}</small></span>
          {r.plan !== "gratis" && <em className="co-monto">{dinero(precioEn(r, (e === "meses" && finDelPeriodo(r)) || undefined))}<small>al {cadaCuanto(r)}</small></em>}
        </button>
      ))}
    </section>
  ));
}

export function Reparto() {
  const { lista, irA } = useConsola();
  const filas = Object.keys(ESTADOS).map((e) => [e, lista.filter((r) => estadoSuscripcion(r) === e).length]).filter(([, n]) => n);
  const tope = Math.max(...filas.map(([, n]) => n), 1);
  return (
    <section className="wf-tarjeta co-reparto">
      <h2>Cómo están las {lista.length}</h2>
      {filas.map(([e, n]) => (
        <button key={e} type="button" onClick={() => irA("iglesias", { filtro: e, busqueda: "" })} style={{ "--c": ESTADOS[e].color }}>
          <span>{ESTADOS[e].varias}</span><b>{n}</b><i><i style={{ width: `${(n / tope) * 100}%` }} /></i>
        </button>
      ))}
    </section>
  );
}

/* ---------------- Más ---------------- */
function Invitaciones() {
  const { codigos, crearCodigo, iglesia, abrirHoja } = useConsola();
  const [para, setPara] = useState("");
  const [creando, setCreando] = useState(false);
  const [usadas, setUsadas] = useState(false);
  const [q, setQ] = useState("");
  const crear = async () => { if (creando) return; setCreando(true); if (await crearCodigo(para)) setPara(""); setCreando(false); };
  // Las que vencieron sin usarse no se muestran, pero siguen en la base: quien abra ese enlace ve que ya expiró.
  const porUsar = codigos.filter((c) => estadoCodigo(c) === "disponible");
  const yaUsadas = codigos.filter((c) => estadoCodigo(c) === "usado");
  const donde = { nombreIglesia: (id) => iglesia(id)?.nombre || "", correosAdmin: (id) => (iglesia(id)?.equipo || []).filter((p) => p.rol === "admin").map((p) => p.correo) };
  const halladas = usadas ? yaUsadas.filter((c) => codigoCoincide(c, q, donde)) : [];
  const [tope, setTope] = useState(12);
  return (
    <section className="wf-tarjeta co-sobre co-notas co-lista" aria-label="Invitar iglesias">
      <h2>Invitar iglesias</h2>
      <p>Un enlace para una iglesia o una promoción. Vence en 30 días.</p>
      <div className="co-nota-nueva">
        <input aria-label="¿Para quién es?" placeholder="¿Para quién es?" value={para} onChange={(e) => setPara(e.target.value)} onKeyDown={(e) => e.key === "Enter" && crear()} autoComplete="off" />
        <button type="button" className="wf-pastilla co-naranja" disabled={creando} onClick={crear}>Crear</button>
      </div>
      {porUsar.map((c) => (
        <div key={c.codigo} className="co-renglon">
          <button type="button" className="co-abre" onClick={() => abrirHoja({ tipo: "codigo", c })}><b>{c.nota || "Sin nota"}</b><small>Sin usar, vence {enDias(diasPara(c.vence_at))}</small></button>
          <button type="button" className="co-copiar" aria-label={`Copiar el enlace de ${c.nota || c.codigo}`} onClick={() => copiar(enlaceDelCodigo(c.codigo), "Enlace copiado.")}><Copy size={17} /> Copiar</button>
        </div>
      ))}
      {yaUsadas.length > 0 && !usadas && <button type="button" className="co-renglon" onClick={() => setUsadas(true)}><span><b>Ver las usadas</b><small>{plural(yaUsadas.length, "iglesia entró", "iglesias entraron")} con una invitación</small></span><ChevronRight size={18} aria-hidden="true" /></button>}
      {usadas && (
        <>
          <div className="co-sub">Usadas ({yaUsadas.length})</div>
          <div className="co-nota-nueva"><input type="search" aria-label="Buscar invitación" placeholder="Código, nota, iglesia o correo" value={q} onChange={(e) => { setQ(e.target.value); setTope(12); }} autoComplete="off" /></div>
          {halladas.slice(0, tope).map((c) => (
            <button key={c.codigo} type="button" className="co-renglon" onClick={() => abrirHoja({ tipo: "codigo", c })}>
              <span><b>{iglesia(c.iglesia_id)?.nombre || "Iglesia borrada"}</b><small>{c.nota ? `${c.nota} · ` : ""}usada {haceCuanto(c.usado_at)}</small></span><ChevronRight size={18} aria-hidden="true" />
            </button>
          ))}
          {!halladas.length && <p className="co-resto">Ninguna con «{q}».</p>}
          {halladas.length > tope && <button type="button" className="wf-pastilla co-ver-mas" onClick={() => setTope(tope + 30)}>Ver más ({halladas.length - tope})</button>}
        </>
      )}
    </section>
  );
}

const PUBLICADA = { aprobada: ["En la página web", "#1F8A73"], oculta: ["Escondida", "#64707F"], pendiente: ["Por aprobar", "#E8821E"] };
function Opiniones() {
  const { opiniones, opinar, iglesia } = useConsola();
  const [todas, setTodas] = useState(false);
  if (!opiniones.length) return <Nada titulo="Todavía no hay opiniones" texto="Cuando alguien califique la app desde Inicio, sale aquí." />;
  const media = opiniones.reduce((s, o) => s + o.estrellas, 0) / opiniones.length;
  const orden = [...opiniones].sort((a, b) => porAprobar(b) - porAprobar(a) || new Date(b.creada_en) - new Date(a.creada_en));
  return (
    <section className="wf-tarjeta co-opiniones" aria-label="Opiniones">
      <h2>Opiniones</h2>
      <p>{media.toFixed(1)} de 5, {plural(opiniones.length, "persona", "personas")}</p>
      {(todas ? orden : orden.slice(0, 5)).map((o) => {
        const suya = iglesia(o.iglesia_id), quien = suya?.equipo.find((p) => p.id === o.usuario_id);
        const [estado, color] = o.permite_publicar ? PUBLICADA[o.estado] || PUBLICADA.pendiente : [o.estrellas >= 4 ? "No quiso que se publique" : "Para mejorar", "#64707F"];
        return (
          <div key={o.id} className="co-opinion">
            <div><Estrellas valor={o.estrellas} tam={17} /> <span className="co-estado" style={{ "--c": color }}>{estado}</span></div>
            {o.texto && <p>{o.texto}</p>}
            <small>{[quien?.nombre || "Usuario borrado", suya?.nombre, haceCuanto(o.creada_en)].filter(Boolean).join(" · ")}</small>
            {o.permite_publicar && (
              <>
                <small>En la web {o.estado === "aprobada" ? "sale" : "saldría"} como {comoSaldria(o)}</small>
                <div className="co-botones">
                  {o.estado !== "aprobada" && <button type="button" className="wf-pastilla co-verde" onClick={() => opinar(o, "aprobada")}>Aprobar</button>}
                  {o.estado !== "oculta" && <button type="button" className="wf-pastilla" onClick={() => opinar(o, "oculta")}>Esconder</button>}
                </div>
              </>
            )}
          </div>
        );
      })}
      {!todas && orden.length > 5 && <button type="button" className="wf-pastilla co-ver-mas" onClick={() => setTodas(true)}>Ver las {orden.length}</button>}
    </section>
  );
}

function Correos() {
  const { lista } = useConsola();
  const nuevas = lista.filter((r) => !proyecto(r) && estadoSuscripcion(r) === "prueba");
  const correos = [...new Set(nuevas.map((r) => r.admin?.correo).filter(Boolean))];
  if (!correos.length) return null;
  return (
    <section className="wf-tarjeta co-lista" aria-label="Correos">
      <h2>Correos</h2>
      <button type="button" className="co-renglon" onClick={() => copiar(correos.join(", "), `${plural(correos.length, "correo copiado", "correos copiados")}. Pégalos en «Cco» para que no se vean entre ellos.`)}>
        <span><b>Iglesias en prueba que no han proyectado</b><small>{plural(correos.length, "correo", "correos")} para escribirles de una vez</small></span><span className="co-copiar"><Copy size={17} /> Copiar</span>
      </button>
    </section>
  );
}

export const Mas = () => <><Invitaciones /><Cupones /><Opiniones /><Correos /></>;
