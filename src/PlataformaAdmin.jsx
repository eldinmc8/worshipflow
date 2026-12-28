// Consola de iglesias (Eldin, 2026-12-28: "la actual es muy vaga… algo más moderno, que sea funcional"). Solo para el
// super admin: qué hay que atender hoy, todas las iglesias, sus suscripciones y lo que se puede hacer con cada una.
// Aquí viven los datos y las acciones; las pantallas están en components/consola/, las cuentas en lib/consolaIglesias.js y
// lo que se lee y se cambia en la base en lib/consolaDatos.js.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Church, CreditCard, LayoutGrid, ListChecks, RefreshCw, WifiOff } from "lucide-react";
import "./components/consola/consola.css";
import BurbujaNav from "./components/BurbujaNav.jsx";
import { Consola, avisar, copiar, useMarco } from "./components/consola/contexto.js";
import { Ficha } from "./components/consola/ficha.jsx";
import { HojaBorrar, HojaCodigo, HojaDias, HojaMensaje, HojaPago, HojaPersona, HojaPlan } from "./components/consola/hojas.jsx";
import { Cobros, Hoy, Iglesias, Mas, Reparto, Suscritas } from "./components/consola/pantallas.jsx";
import { Cuenta, Nada } from "./components/consola/piezas.jsx";
import { cuandoListo, useCerrarConAtras, useSubpantalla } from "./lib/atras.js";
import { estadoCodigo } from "./lib/codigosInvitacion.js";
import { confirmDialog, promptDialog } from "./lib/confirm.js";
import * as base from "./lib/consolaDatos.js";
import { activa, alMes, dinero, estadoSuscripcion, fechaDia, fechaLarga, pendientes, planDe, plural, sinAtendidos } from "./lib/consolaIglesias.js";
import { useConsulta } from "./lib/consulta.js";
import { conMovimiento } from "./lib/movimiento.js";
import { revisarOpinion } from "./lib/opiniones.js";
import { ordenarPor } from "./lib/orden.js";
import { validarPassword } from "./lib/passwordSegura.js";
import { notifyError } from "./lib/toast.js";

const PESTANAS = [["hoy", "Hoy", ListChecks], ["iglesias", "Iglesias", Church], ["suscripciones", "Suscripciones", CreditCard], ["mas", "Más", LayoutGrid]];
const donde = (tab) => PESTANAS.findIndex((p) => p[0] === tab);
const VIEJO = 10 * 60000; // si se dejó abierta más de esto, al volver se pone al día sola
const alInicio = () => window.scrollTo(0, 0);
const aLaVista = (el) => { const l = el.getBoundingClientRect(); return l.bottom >= 0 && l.top <= window.innerHeight; };
const dineroCorto = (n) => (n >= 1000 ? `$${Math.round(n).toLocaleString("en-US")}` : dinero(n)); // sin centavos cuando ya no caben

export default function PlataformaAdmin({ onExit }) {
  const marco = useMarco();
  const pc = useConsulta("(min-width: 1000px)");
  const [datos, setDatos] = useState(null); // lo que devuelve cargarConsola()
  const [falla, setFalla] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [tab, setTab] = useSubpantalla("consola-iglesias", "hoy"); // atrás regresa a Hoy
  const [vista, setVista] = useState({ filtro: "todas", busqueda: "", orden: "nombre" });
  const [abierta, setAbierta] = useState(null); // { id, secuencia }: la iglesia que se está viendo
  const [hoja, setHoja] = useState(null); // la ventana abierta: { tipo, r, … }
  const regreso = useRef({ y: 0, id: null }); // hasta dónde se había bajado la lista y la última iglesia que se vio
  const turno = useRef(0); // para no pisar un cambio recién hecho con datos que se pidieron antes
  const ultima = useRef(0);

  /* ---------------- Cargar ---------------- */
  const cargar = useCallback(async (aMano = false) => {
    const mio = ++turno.current;
    setCargando(true);
    try {
      const d = await base.cargarConsola();
      if (mio !== turno.current) return;
      setDatos(d); setFalla(false);
      ultima.current = Date.now();
      if (aMano) avisar("Datos al día.");
    } catch (e) {
      if (mio !== turno.current) return;
      setFalla(true);
      if (aMano) notifyError("No se pudieron traer las iglesias", e); else console.error("Consola de iglesias", e);
    } finally { setCargando(false); }
  }, []);
  useEffect(() => {
    cargar();
    const alVolver = () => { if (document.visibilityState === "visible" && ultima.current && Date.now() - ultima.current > VIEJO) cargar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [cargar]);

  const lista = useMemo(() => datos?.iglesias || [], [datos]);
  const orden = useMemo(() => ordenarPor(lista, (r) => r.nombre).map((r) => r.id), [lista]);
  const porId = useMemo(() => new Map(lista.map((r) => [r.id, r])), [lista]);
  const r = abierta && porId.get(abierta.id);

  /* ---------------- Moverse ---------------- */
  const irA = (t, v) => conMovimiento(() => { regreso.current = { y: 0, id: null }; setTab(t); if (v) setVista((x) => ({ ...x, ...v })); if (!pc) setAbierta(null); }, { entrada: donde(t) > donde(tab) ? "der" : "izq", despues: alInicio });
  // Al abrir una iglesia desde el teléfono su tarjeta crece hasta ser la pantalla; `lado` = pasar a la de al lado.
  const abrirRef = useRef(null);
  abrirRef.current = (id, secuencia = orden, lado) => {
    const poner = () => setAbierta({ id, secuencia: secuencia.includes(id) ? secuencia : orden });
    if (pc) { poner(); return; }
    regreso.current = { y: abierta ? regreso.current.y : window.scrollY, id };
    conMovimiento(poner, { entrada: lado || "sube", pieza: lado ? null : `ig-${id}`, despues: alInicio });
  };
  const abrir = useCallback((...a) => abrirRef.current(...a), []);
  const cerrar = () => {
    if (pc || !abierta) { setAbierta(null); return; }
    // La lista regresa a donde iba; si con las flechas se pasó a otra iglesia que quedó lejos, a esa.
    conMovimiento(() => setAbierta(null), { entrada: "no", pieza: `ig-${abierta.id}`, despues: () => {
      window.scrollTo(0, regreso.current.y);
      const filas = [...document.querySelectorAll(`[data-pieza="ig-${abierta.id}"]`)];
      if (!filas.some(aLaVista)) filas[0]?.scrollIntoView({ block: "center" });
    } });
  };
  useCerrarConAtras(!!r, cerrar);
  // La flecha de arriba sale de la consola aunque se esté en otra pestaña (cada pestaña es una capa de "atrás").
  const salir = () => { setTab("hoy"); setTimeout(() => cuandoListo(onExit), 0); };

  /* ---------------- Cambiar algo ---------------- */
  const ponerDatos = (cambio) => { turno.current++; setDatos((d) => d && { ...d, ...cambio(d) }); };
  const ponerIglesia = (id, cambios) => ponerDatos((d) => ({ iglesias: d.iglesias.map((x) => (x.id === id ? { ...x, ...cambios } : x)) }));
  // Se ve al momento; si la base no lo acepta, regresa como estaba. "Deshacer" pone lo de antes.
  const cambiar = async (de, cambios, texto, { guardar = base.cambiarIglesia, regresar = guardar } = {}) => {
    const antes = Object.fromEntries(Object.keys(cambios).map((k) => [k, de[k] ?? null]));
    ponerIglesia(de.id, cambios);
    try { await guardar(de.id, cambios); } catch (e) { ponerIglesia(de.id, antes); notifyError("No se pudo guardar el cambio", e); return; }
    avisar(texto, "info", { label: "Deshacer", onClick: async () => {
      ponerIglesia(de.id, antes);
      try { await regresar(de.id, antes); } catch (e) { ponerIglesia(de.id, cambios); notifyError("No se pudo deshacer", e); }
    } });
  };
  const cambiarPlan = (de, nuevo) => cambiar(de, { ...nuevo, en_prueba: false }, `${de.nombre} quedó en el plan ${planDe(nuevo.plan).nombre}${nuevo.plan_vence ? ` hasta el ${fechaLarga(nuevo.plan_vence)}` : ""}.`,
    { guardar: (id, c) => base.cambiarPlan(id, { plan: c.plan, vence: c.plan_vence, nota: c.plan_nota }), regresar: base.cambiarIglesia });
  const cambiarTope = async (de) => {
    const v = await promptDialog(`¿Cuántos pedidos al día puede hacerle «${de.nombre}» al asistente? Ahora son ${de.limite_asistente}.`, { titulo: "Tope del asistente", textoConfirmar: "Guardar", valorInicial: String(de.limite_asistente) });
    if (v == null || v.trim() === "") return;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > 1000) { avisar("Escribe un número entre 0 y 1000.", "error"); return; }
    if (n !== de.limite_asistente) cambiar(de, { limite_asistente: n }, `${de.nombre} puede hacer ${plural(n, "pedido", "pedidos")} al día.`, { guardar: (id, c) => base.cambiarLimite(id, c.limite_asistente) });
  };
  const pausar = async (de) => {
    const pausada = de.activa === false;
    if (!pausada && !(await confirmDialog(`¿Pausar «${de.nombre}»? No se borra nada: nadie de esa iglesia podrá entrar hasta que la actives otra vez.`, { textoConfirmar: "Pausar" }))) return;
    cambiar(de, { activa: pausada }, pausada ? `${de.nombre} está activa otra vez.` : `${de.nombre} quedó pausada.`);
  };
  const cerrarEnVivo = async (de) => {
    if (!(await confirmDialog(`¿Cerrar lo que «${de.nombre}» tiene en vivo? Su pantalla se queda sin letra. Úsalo solo si ellos no pudieron terminarlo.`, { textoConfirmar: "Cerrar" }))) return;
    try { await base.cerrarEnVivo(de.id); ponerIglesia(de.id, { en_vivo: null, en_vivo_ahora: false }); avisar(`${de.nombre} ya no está en vivo.`); } catch (e) { notifyError("No se pudo cerrar", e); }
  };
  // Devuelve true si se borró (la ventana se cierra sola al irse la iglesia).
  const borrar = async (de, confirmacion) => {
    try {
      const res = await base.borrarIglesia(de.id, confirmacion);
      setHoja(null); setAbierta(null);
      ponerDatos((d) => ({ iglesias: d.iglesias.filter((x) => x.id !== de.id) }));
      avisar(`Se borró «${res.nombre}»${res.usuarios ? ` junto con ${plural(res.usuarios, "cuenta", "cuentas")}` : ""}.`);
      return true;
    } catch (e) { avisar(e.message, "error"); return false; }
  };

  /* ---------------- Personas ---------------- */
  const ponerPassword = async (p) => {
    const password = await promptDialog(`Nueva contraseña para ${p.nombre} (mínimo 8 caracteres, con letras y números):`, { esPassword: true, textoConfirmar: "Guardar" });
    if (!password) return;
    const mal = validarPassword(password);
    if (mal) { avisar(mal, "error"); return; }
    try { await base.ponerPassword(p.id, password); avisar(`Contraseña de ${p.nombre} cambiada. Pásasela por un medio seguro.`); } catch (e) { avisar(e.message, "error"); }
  };
  const corregirCorreo = async (de, p) => {
    const escrito = await promptDialog(`Correo nuevo para ${p.nombre}. Hoy es ${p.correo}. Desde que lo guardes, solo podrá entrar con el correo nuevo y su misma contraseña.`, { textoConfirmar: "Cambiar correo" });
    const correo = (escrito || "").trim().toLowerCase();
    if (!correo) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) { avisar("Ese correo no parece válido.", "error"); return; }
    try {
      await base.corregirCorreo(p.id, correo);
      const con = (x) => (x?.id === p.id ? { ...x, correo } : x);
      ponerIglesia(de.id, { equipo: de.equipo.map(con), admin: con(de.admin) });
      avisar(`El correo de ${p.nombre} ahora es ${correo}.`);
    } catch (e) { avisar(e.message, "error"); }
  };

  /* ---------------- Hoy, notas, opiniones e invitaciones ---------------- */
  const listo = (clave, nombre) => {
    const poner = (en) => {
      ponerDatos((d) => { const a = { ...d.atendidos }; if (en) a[clave] = en; else delete a[clave]; return { atendidos: a }; });
      base.marcarListo(clave, en).catch((e) => notifyError("No se pudo guardar", e));
    };
    poner(Date.now());
    avisar(`Listo con ${nombre}.`, "info", { label: "Deshacer", onClick: () => poner(null) });
  };
  const opinar = async (o, estado) => {
    const poner = async (nuevo, antes) => {
      const ver = (e) => ponerDatos((d) => ({ opiniones: d.opiniones.map((x) => (x.id === o.id ? { ...x, estado: e } : x)) }));
      ver(nuevo);
      try { await revisarOpinion(o.id, nuevo); return true; } catch (e) { ver(antes); notifyError("No se pudo cambiar la opinión", e); return false; }
    };
    if (await poner(estado, o.estado)) avisar(estado === "aprobada" ? "Ya sale en la página web." : "Escondida: no sale en la página web.", "info", { label: "Deshacer", onClick: () => poner(o.estado, estado) });
  };
  const anotar = async (de, texto) => {
    try { const n = await base.guardarNota(de.id, texto); ponerDatos((d) => ({ notas: [n, ...(d.notas || [])] })); return true; } catch (e) { notifyError("No se pudo guardar la nota", e); return false; }
  };
  const quitarNota = async (n) => {
    try { await base.borrarNota(n.id); } catch (e) { notifyError("No se pudo borrar la nota", e); return; }
    ponerDatos((d) => ({ notas: d.notas.filter((x) => x.id !== n.id) }));
    avisar("Nota borrada.", "info", { label: "Deshacer", onClick: async () => {
      try { const otra = await base.guardarNota(n.iglesia_id, n.texto, n.creada_en); ponerDatos((d) => ({ notas: [...d.notas, otra].sort((a, b) => new Date(b.creada_en) - new Date(a.creada_en)) })); } catch (e) { notifyError("No se pudo deshacer", e); }
    } });
  };
  const crearCodigo = async (nota) => {
    try {
      const c = await base.crearCodigo(nota);
      ponerDatos((d) => ({ codigos: [c, ...d.codigos] }));
      copiar(base.enlaceDelCodigo(c.codigo), "Invitación lista, ya copié el enlace.", "Invitación lista. Toca «Copiar» para llevarte el enlace.");
      return true;
    } catch (e) { notifyError("No se pudo crear la invitación", e); return false; }
  };
  const borrarCodigo = async (c, alBorrar) => {
    const usado = estadoCodigo(c) === "usado";
    if (!(await confirmDialog(usado
      ? `¿Borrar este registro? «${porId.get(c.iglesia_id)?.nombre || "La iglesia"}» sigue igual: solo se borra que entró con el código ${c.codigo}.`
      : `¿Borrar la invitación ${c.nota ? `de «${c.nota}»` : c.codigo}? Su enlace dejará de funcionar.`, { textoConfirmar: "Borrar", danger: true }))) return;
    try { await base.borrarCodigo(c.codigo); } catch (e) { notifyError("No se pudo borrar", e); return; }
    ponerDatos((d) => ({ codigos: d.codigos.filter((x) => x.codigo !== c.codigo) }));
    alBorrar(); avisar("Invitación borrada.");
  };

  /* ---------------- Lo que se ve ---------------- */
  const grupos = useMemo(() => (datos ? sinAtendidos(pendientes(datos.iglesias, datos.opiniones), datos.atendidos) : []), [datos]);
  const porAtender = grupos.reduce((s, g) => s + g.items.length, 0);
  const cuentas = useMemo(() => ({ activas: lista.filter((x) => activa(x)).length, mes: alMes(lista), prueba: lista.filter((x) => estadoSuscripcion(x) === "prueba").length, semana: lista.filter((x) => x.ingresaron_7d > 0).length, real: lista.some((x) => x.uso_real) }), [lista]);
  const hoy = fechaDia(Date.now()).replace(/^./, (c) => c.toUpperCase());
  const titulo = !datos ? [falla ? "Sin conexión" : "Consola", hoy] : {
    hoy: [porAtender ? <><Cuenta valor={porAtender} /> por atender</> : "Todo al día", hoy],
    iglesias: [plural(lista.length, "iglesia", "iglesias"), `${cuentas.semana} ${cuentas.real ? "la abrieron" : "entraron"} esta semana`],
    suscripciones: pc ? ["Suscripciones", "Quién paga, cuánto y cuándo"] : [<><Cuenta valor={cuentas.activas} /> {cuentas.activas === 1 ? "suscripción activa" : "suscripciones activas"}</>, `Entran ${dinero(cuentas.mes)} al mes`],
    mas: ["Más", "Invitaciones, cupones, opiniones y correos"],
  }[tab];

  const cerrarHoja = () => setHoja(null);
  const hr = hoja?.r && (porId.get(hoja.r.id) || null); // siempre con lo último que se guardó
  const valor = {
    lista, notas: datos?.notas, opiniones: datos?.opiniones || [], codigos: datos?.codigos || [], iglesia: (id) => porId.get(id),
    abrir, irA, abrirHoja: setHoja, cambiar, cambiarPlan, cambiarTope, pausar, cerrarEnVivo, borrar, ponerPassword, corregirCorreo, listo, opinar, anotar, quitarNota, crearCodigo, borrarCodigo,
  };

  const cuerpo = !datos ? (
    falla
      ? <Nada icono={WifiOff} titulo="No se pudieron traer las iglesias" texto="Revisa tu internet y vuelve a intentarlo."><button type="button" className="wf-pastilla co-naranja" onClick={() => { setFalla(false); cargar(); }}>Intentar de nuevo</button></Nada>
      : <div className="co-huesos" role="status" aria-label="Cargando"><i /><i /><i /><i /></div>
  ) : (
    <div className="co-pantalla" key={tab}>
      {tab === "hoy" && <Hoy grupos={grupos} />}
      {tab === "iglesias" && <Iglesias vista={vista} ponerVista={(v) => setVista((x) => ({ ...x, ...v }))} elegida={r ? abierta.id : null} regreso={regreso.current} />}
      {tab === "suscripciones" && <>{!pc && <Cobros />}<Suscritas />{!pc && <Reparto />}</>}
      {tab === "mas" && <Mas />}
    </div>
  );

  return (
    <Consola.Provider value={valor}>
      <div className="co-app" {...marco}>
        {!pc && r ? <Ficha key={r.id} r={r} secuencia={abierta.secuencia} onCerrar={cerrar} /> : (
          <>
            <header className="co-cabeza wf-luz">
              <div className="co-cabeza-fila">
                <button type="button" className="wf-redondo" aria-label="Salir de la consola" onClick={salir}><ArrowLeft size={22} /></button>
                <span>Consola de iglesias</span>
                <button type="button" className="wf-redondo" aria-label="Actualizar" aria-busy={cargando} disabled={cargando} onClick={() => cargar(true)}><RefreshCw size={19} className={cargando ? "co-gira" : undefined} /></button>
              </div>
              <div className="co-cabeza-cuerpo">
                <div key={tab} className="co-titulo"><h1>{titulo[0]}</h1><p>{titulo[1]}</p></div>
                {datos && (tab === "hoy" || pc) && (
                  <div className="co-cifras">
                    <button type="button" onClick={() => irA("iglesias", { filtro: "activas", busqueda: "" })}><b><Cuenta valor={cuentas.activas} /></b><small>{cuentas.activas === 1 ? "suscripción activa" : "suscripciones activas"}</small></button>
                    <button type="button" onClick={() => irA("suscripciones")}><b><Cuenta valor={cuentas.mes} formato={dineroCorto} /></b><small>entran al mes</small></button>
                    <button type="button" onClick={() => irA("iglesias", { filtro: "prueba", busqueda: "" })}><b><Cuenta valor={cuentas.prueba} /></b><small>en prueba</small></button>
                  </div>
                )}
              </div>
            </header>
            <div className="co-cuerpo">
              <main className="co-izq">
                {pc && <div className="wf-segmento co-tabs" role="tablist" aria-label="Partes de la consola" style={{ "--n": PESTANAS.length, "--i": donde(tab) }}>{PESTANAS.map(([v, t]) => <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => irA(v)}>{t}</button>)}</div>}
                {cuerpo}
              </main>
              {pc && datos && <aside className="co-der">{r ? <Ficha key={r.id} r={r} secuencia={abierta.secuencia} onCerrar={cerrar} pc /> : <><Cobros /><Reparto /></>}</aside>}
            </div>
          </>
        )}
        {!pc && !r && (
          <nav className="co-nav wf-nav-inferior" aria-label="Consola">
            <div className="wf-isla">
              <BurbujaNav activa={tab} />
              {PESTANAS.map(([v, t, Icono]) => (
                <button key={v} type="button" className="navitem" aria-current={tab === v ? "page" : undefined} onClick={() => irA(v)}><Icono size={20} aria-hidden="true" /><span>{t}</span>{v === "hoy" && porAtender > 0 && tab !== "hoy" && <em aria-label={`${porAtender} por atender`}>{porAtender}</em>}</button>
              ))}
            </div>
          </nav>
        )}
        {hr && hoja.tipo === "mensaje" && <HojaMensaje key={`${hoja.persona?.id}${hoja.porCorreo}`} r={hr} persona={hoja.persona} porCorreo={hoja.porCorreo} pago={hoja.pago} onCerrar={cerrarHoja} />}
        {hr && hoja.tipo === "dias" && <HojaDias r={hr} prorroga={hoja.prorroga} onCerrar={cerrarHoja} />}
        {hr && hoja.tipo === "pago" && <HojaPago r={hr} onCerrar={cerrarHoja} />}
        {hr && hoja.tipo === "plan" && <HojaPlan r={hr} onCerrar={cerrarHoja} />}
        {hr && hoja.tipo === "persona" && <HojaPersona r={hr} persona={hoja.persona} onCerrar={cerrarHoja} />}
        {hr && hoja.tipo === "borrar" && <HojaBorrar r={hr} onCerrar={cerrarHoja} />}
        {hoja?.tipo === "codigo" && <HojaCodigo c={hoja.c} onCerrar={cerrarHoja} />}
      </div>
    </Consola.Provider>
  );
}
