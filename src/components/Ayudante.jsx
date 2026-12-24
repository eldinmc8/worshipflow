// Ventana del asistente "¿Qué hago por ti?" (Eldin, 2026-12-24: "un asistente de coloca a tal persona en tal fecha, o crea
// este evento"). Se escribe o se dicta la orden, la IA la entiende (lib/ayudanteServidor.js), la app busca y arma lo que se
// va a hacer (lib/ayudante.js), se aprueba con "Hacerlo" y se puede deshacer (lib/ayudanteHacer.js).
// La sesión (lo pedido y en qué va) vive en PrototipoWorshipFlow: si se cierra la ventana o se cambia de pestaña no se
// pierde, y lo que estaba haciendo termina igual. Solo la descarga quien la usa.
//   sesion: { id, etapa, frase, rapida, pasos, elecciones, respondidas, quitados, uso, error, resumen, hecho, fallas, anterior }
//   etapa: inicio → pensando → revisar → haciendo → hecho → deshaciendo → deshecho
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpLeft, Check, Loader2, Mic, Sparkles, Square, Undo2 } from "lucide-react";
import { ModalShell, isWorshipBlock } from "../pantallas/compartido.jsx";
import { useAspectoNuevo } from "../lib/aspecto.js";
import { useConsulta } from "../lib/consulta.js";
import { apodosNuevos, resolver } from "../lib/ayudante.js";
import { ejemplosPara } from "../lib/ayudanteEjemplos.js";
import { unir } from "../lib/ayudanteEventos.js";
import { deshacer, hacer, juntarRegistros } from "../lib/ayudanteHacer.js";
import { PREGUNTAS_RAPIDAS } from "../lib/ayudanteRespuestas.js";
import { entenderFrase, leerApodos, recordarApodos } from "../lib/ayudanteServidor.js";
import { useDictado } from "../lib/dictado.js";
import { reportarError } from "../lib/monitoreo.js";
import { isoLocal } from "../lib/publicarVarias.js";
import { showToast } from "../lib/toast.js";
import { Aviso, Frase, Pregunta, Respuesta, Tarjeta } from "./AyudanteTarjetas.jsx";

const MAX_LETRAS = 1200; // lo que acepta la función
const gris = { fontSize: 14, lineHeight: 1.45, color: "var(--wf-muted)" };
const rotulo = { margin: "20px 0 8px", fontSize: 14, fontWeight: 700, color: "var(--wf-muted)" };
const boton = { display: "flex", alignItems: "center", justifyContent: "center", gap: 9, width: "100%", minHeight: 54, padding: "0 20px", border: "none", borderRadius: 18, fontFamily: "inherit", fontSize: 17, fontWeight: 700, cursor: "pointer" };
const naranja = { ...boton, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)" };
const suave = { ...boton, background: "var(--wf-hover)", color: "var(--wf-text)" };
const enlace = { display: "inline-flex", alignItems: "center", gap: 6, minHeight: 36, border: "none", background: "none", fontFamily: "inherit", fontSize: 14, fontWeight: 700, color: "var(--wf-active-text)", cursor: "pointer" };
const horaAhora = () => new Date().toTimeString().slice(0, 5);
const Girando = ({ alto = 20 }) => <Loader2 size={alto} style={{ animation: "spin 1s linear infinite", flexShrink: 0 }} aria-hidden="true" />;

export default function Ayudante({ eventos, personas, canciones, grupos, miId, iglesiaId, manos, sesion, setSesion, borrador, estaAbierta, onAbrir, onCerrar, onVer }) {
  const s = sesion || { etapa: "inicio" };
  const arriba = useRef(null);
  const apodos = useMemo(() => leerApodos(iglesiaId), [iglesiaId, s.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const datos = useMemo(() => ({
    hoy: isoLocal(new Date()), hora: horaAhora(), eventos: eventos.filter((e) => !e.esPlantilla), plantillas: eventos.filter((e) => e.esPlantilla),
    personas, canciones, grupos, miId, esAlabanza: isWorshipBlock, apodos,
  }), [eventos, personas, canciones, grupos, miId, apodos]);
  const plan = useMemo(() => (s.etapa === "revisar" ? resolver(s.pasos, { ...datos, frase: s.frase }, s.elecciones, s.quitados) : null), [s.etapa, s.pasos, s.frase, s.elecciones, s.quitados, datos]);

  // Cada paso empieza desde arriba.
  useEffect(() => {
    const caja = arriba.current?.closest("[data-cuerpo]") || arriba.current?.parentElement;
    if (caja) caja.scrollTop = 0;
  }, [s.etapa, plan?.pregunta?.clave]);

  // Cambia la sesión solo si sigue siendo la misma orden: una respuesta que llega tarde no pisa a la siguiente.
  const alSeguir = (id, cambios) => setSesion((x) => (x?.id === id ? { ...x, ...(typeof cambios === "function" ? cambios(x) : cambios) } : x));
  const empezar = (nueva) => {
    const id = crypto.randomUUID();
    setSesion((x) => ({ elecciones: {}, respondidas: [], quitados: [], uso: x?.uso, anterior: x?.hecho ? { frase: x.frase, registro: x.hecho.registro } : x?.anterior, ...nueva, id }));
    return id;
  };
  const alInicio = (texto = "") => { borrador.current = texto; empezar({ etapa: "inicio" }); };

  // Al cerrar: lo ya hecho o una respuesta leída no quedan "a medias"; la próxima vez se empieza de nuevo.
  const alSalir = useRef(null);
  useEffect(() => { alSalir.current = () => { if (["hecho", "deshecho"].includes(s.etapa) || (plan && !plan.pregunta && !plan.cambios.length)) alInicio(); }; });
  useEffect(() => () => alSalir.current(), []);

  const enviar = async (frase) => {
    const id = empezar({ etapa: "pensando", frase });
    try {
      const { pasos, uso } = await entenderFrase(frase, datos.hoy, iglesiaId);
      borrador.current = "";
      alSeguir(id, { etapa: "revisar", pasos, uso });
      if (!estaAbierta()) showToast("Ya tengo lo que pediste.", "info", { label: "Ver", onClick: onAbrir });
    } catch (e) {
      borrador.current = frase;
      alSeguir(id, (x) => ({ etapa: "inicio", error: e.message, uso: e.datos?.uso || x.uso }));
      if (!estaAbierta()) showToast(e.message, "error");
    }
  };

  const regresarTodo = async (id, registro) => {
    alSeguir(id, { etapa: "deshaciendo", error: null });
    let fallas;
    try { ({ fallas } = await deshacer(registro, manos)); } catch (e) { reportarError(e, { donde: "ayudante: deshacer" }); fallas = ["una parte. Revisa esos cultos en Eventos"]; }
    alSeguir(id, { etapa: "deshecho", fallas, hecho: null, anterior: null });
    if (!estaAbierta()) showToast(fallas.length ? `No pude regresar: ${unir(fallas)}.` : "Listo, lo regresé como estaba.", fallas.length ? "error" : "info");
  };
  const hacerlo = async () => {
    const { id, hecho: antes } = s;
    recordarApodos(iglesiaId, apodosNuevos(s.respondidas, s.elecciones));
    alSeguir(id, { etapa: "haciendo", resumen: plan.tarjetas.filter((t) => t.tipo !== "nota") });
    let hecho;
    try { hecho = await hacer(plan.cambios, manos); } catch (e) { reportarError(e, { donde: "ayudante: hacer" }); hecho = { hechos: 0, fallas: ["lo que pediste"], registro: { creados: [], cambiados: [] } }; }
    if (antes) hecho.registro = juntarRegistros(antes.registro, hecho.registro);
    alSeguir(id, { etapa: "hecho", hecho });
    if (!estaAbierta()) showToast(hecho.fallas.length ? `No pude guardar: ${unir(hecho.fallas)}.` : "Listo, ya quedó lo que pediste.", hecho.fallas.length ? "error" : "info", hecho.hechos ? { label: "Deshacer", onClick: () => regresarTodo(id, hecho.registro) } : null);
  };

  return (
    <ModalShell title="¿Qué hago por ti?" icon={Sparkles} color="var(--wf-brand-accent)" onClose={onCerrar}>
      <div ref={arriba} style={{ minHeight: 330 }}>
        {s.etapa === "inicio" && <Inicio key={s.id} s={s} datos={datos} borrador={borrador} onEnviar={enviar} onRapida={(p) => empezar({ etapa: "revisar", frase: p.texto, pasos: p.pasos, rapida: true })} onDeshacer={() => regresarTodo(s.id, s.anterior.registro)} />}
        {s.etapa === "pensando" && (
          <>
            <Frase>{s.frase}</Frase>
            <Espera>Entendiendo…</Espera>
          </>
        )}
        {s.etapa === "revisar" && <Revisar s={s} plan={plan} hoy={datos.hoy} alSeguir={(c) => alSeguir(s.id, c)} onHacer={hacerlo} onCambiar={() => alInicio(s.frase)} onOtra={() => alInicio()} onVer={onVer} />}
        {s.etapa === "haciendo" && (
          <>
            <Frase>{s.frase}</Frase>
            <Espera detalle="Puedes cerrar esta ventana: sigo y te aviso.">Haciéndolo…</Espera>
          </>
        )}
        {s.etapa === "deshaciendo" && <Espera>Dejándolo como estaba…</Espera>}
        {s.etapa === "hecho" && <Hecho s={s} onVer={onVer} onOtra={() => alInicio()} onReintentar={() => alSeguir(s.id, { etapa: "revisar", quitados: s.quitados })} onDeshacer={() => regresarTodo(s.id, s.hecho.registro)} />}
        {s.etapa === "deshecho" && (
          <>
            <Titulo bien>Listo, lo regresé como estaba</Titulo>
            {s.fallas.length > 0 && <Aviso tipo="mal">No pude regresar: {unir(s.fallas)}.</Aviso>}
            <button type="button" onClick={() => alInicio()} style={suave}>Pedir otra cosa</button>
          </>
        )}
      </div>
    </ModalShell>
  );
}

// ---------------- Pedir ----------------
function Inicio({ s, datos, borrador, onEnviar, onRapida, onDeshacer }) {
  const conRaton = useConsulta("(pointer: fine)");
  const [texto, setTexto] = useState(() => borrador.current);
  const cuadro = useRef(null);
  const antesDeHablar = useRef("");
  const dictado = useDictado((oido) => setTexto([antesDeHablar.current, oido].filter(Boolean).join(" ").slice(0, MAX_LETRAS)));
  const ejemplos = useMemo(() => ejemplosPara(datos), [datos]);
  const listo = texto.trim().length > 1;
  const quedan = s.uso ? Math.max(0, s.uso.limite - s.uso.usados) : null;

  useEffect(() => { borrador.current = texto; }, [texto, borrador]);
  // El cuadro crece con lo escrito. La barra para bajar sale solo cuando ya no cabe (un pelito de altura la hacía salir siempre).
  useEffect(() => { const c = cuadro.current; if (c) { c.style.height = "auto"; c.style.overflowY = c.scrollHeight > 200 ? "auto" : "hidden"; c.style.height = `${Math.min(c.scrollHeight, 200)}px`; } }, [texto]);
  // En la computadora se puede escribir de una vez; en el teléfono no, para que el teclado no tape los ejemplos.
  useEffect(() => { if (conRaton) cuadro.current?.focus(); }, [conRaton]);

  const enviar = () => { if (listo) { dictado.parar(); onEnviar(texto.trim()); } };
  const hablar = () => { if (dictado.oyendo) { dictado.parar(); return; } antesDeHablar.current = texto.trim(); dictado.empezar(); };
  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); enviar(); }} className="wf-ayudante-cuadro" style={{ border: "1.5px solid var(--wf-border)", borderRadius: 20, background: "var(--wf-card)", padding: "4px 6px 6px" }}>
        <textarea ref={cuadro} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={MAX_LETRAS} rows={2} aria-label="Escribe lo que necesitas" placeholder={`Ej. ${ejemplos[0]}`}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && conRaton && !e.nativeEvent.isComposing) { e.preventDefault(); enviar(); } }}
          style={{ display: "block", width: "100%", boxSizing: "border-box", minHeight: 76, padding: "11px 11px 6px", border: "none", outline: "none", resize: "none", background: "none", color: "var(--wf-text)", fontFamily: "inherit", fontSize: 17, lineHeight: 1.4 }} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8 }}>
          {dictado.hay && (
            <button type="button" onClick={hablar} aria-pressed={dictado.oyendo} style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 46, padding: "0 15px", border: "none", borderRadius: 16, fontFamily: "inherit", fontSize: 15.5, fontWeight: 700, cursor: "pointer", ...(dictado.oyendo ? { background: "#C23B32", color: "#fff" } : { background: "var(--wf-hover)", color: "var(--wf-text)" }) }}>
              {dictado.oyendo ? <><Square size={14} fill="currentColor" aria-hidden="true" /> Te escucho…</> : <><Mic size={18} aria-hidden="true" /> Dictar</>}
            </button>
          )}
          <button type="submit" disabled={!listo} style={{ height: 46, padding: "0 20px", border: "none", borderRadius: 16, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", fontFamily: "inherit", fontSize: 15.5, fontWeight: 700, cursor: listo ? "pointer" : "default", opacity: listo ? 1 : 0.45 }}>Enviar</button>
        </div>
      </form>
      <div style={{ ...gris, margin: "9px 4px 0" }}>{dictado.aviso || "Antes de hacer algo te lo muestro para que lo apruebes."}</div>
      {s.error && <div style={{ marginTop: 12 }}><Aviso tipo="mal">{s.error}</Aviso></div>}

      {s.anterior && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14, padding: "8px 8px 8px 14px", borderRadius: 16, background: "var(--wf-hover)" }}>
          <span style={{ ...gris, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Lo último: {s.anterior.frase}</span>
          <button type="button" onClick={onDeshacer} style={{ ...enlace, padding: "4px 8px", flexShrink: 0 }}><Undo2 size={16} aria-hidden="true" /> Deshacer</button>
        </div>
      )}

      <div role="heading" aria-level={3} style={rotulo}>Por ejemplo</div>
      <div style={{ borderRadius: 18, background: "var(--wf-hover)", overflow: "hidden" }}>
        {ejemplos.map((e, i) => (
          <button key={e} type="button" onClick={() => { setTexto(e); if (conRaton) cuadro.current?.focus(); }} className="hoverable"
            style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 48, boxSizing: "border-box", padding: "9px 14px", border: "none", borderTop: i ? "1px solid var(--wf-divider)" : "none", background: "none", color: "var(--wf-text)", fontFamily: "inherit", fontSize: 15.5, lineHeight: 1.35, textAlign: "left", cursor: "pointer" }}>
            <span style={{ flex: 1, minWidth: 0 }}>{e}</span>
            <ArrowUpLeft size={17} color="var(--wf-faint)" style={{ flexShrink: 0 }} aria-hidden="true" />
          </button>
        ))}
      </div>

      <div role="heading" aria-level={3} style={rotulo}>O pregunta con un toque</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {PREGUNTAS_RAPIDAS.map((p) => <button key={p.texto} type="button" onClick={() => onRapida(p)} style={{ minHeight: 44, padding: "9px 15px", border: "none", borderRadius: 22, background: "var(--wf-hover)", color: "var(--wf-text)", fontFamily: "inherit", fontSize: 15, fontWeight: 600, textAlign: "left", cursor: "pointer" }}>{p.texto}</button>)}
      </div>
      {quedan !== null && <div style={{ ...gris, marginTop: 16, textAlign: "center" }}>{!quedan ? "Hoy ya no quedan pedidos. Las preguntas de un toque sí funcionan." : quedan === 1 ? "Queda 1 pedido por hoy" : `Quedan ${quedan} de ${s.uso.limite} pedidos por hoy`}</div>}
    </>
  );
}

// ---------------- Revisar ----------------
function Revisar({ s, plan, hoy, alSeguir, onHacer, onCambiar, onOtra, onVer }) {
  const { pregunta, tarjetas, respuestas, avisar } = plan;
  const elegir = (valor) => alSeguir((x) => ({ elecciones: { ...x.elecciones, [pregunta.clave]: valor }, respondidas: [...x.respondidas.filter((r) => r.clave !== pregunta.clave), { clave: pregunta.clave, recuerda: pregunta.recuerda }] }));
  const regresar = () => alSeguir((x) => { const { [x.respondidas[x.respondidas.length - 1].clave]: _ya, ...elecciones } = x.elecciones; return { elecciones, respondidas: x.respondidas.slice(0, -1) }; });
  const hayQueHacer = plan.cambios.length > 0;
  const nada = !pregunta && !hayQueHacer && !respuestas.length;
  const total = tarjetas.reduce((n, t) => n + (t.tipo === "nota" ? 0 : Math.max(1, t.filas.length)), 0);
  return (
    <>
      <Frase onCambiar={s.rapida ? null : onCambiar}>{s.frase}</Frase>
      {plan.avisos.map((a) => <Aviso key={a}>{a}</Aviso>)}
      {pregunta && <Pregunta key={pregunta.clave} pregunta={pregunta} hoy={hoy} onElegir={elegir} onRegresar={s.respondidas.length ? regresar : null} />}
      {respuestas.map((r) => <Respuesta key={r.id} r={r} onVer={onVer} />)}
      {plan.noEntendi && <Aviso>{tarjetas.length || respuestas.length ? "Hay una parte que no entendí o que todavía no sé hacer." : "Eso no lo entendí o todavía no lo sé hacer."} Puedo poner o quitar gente de un culto, repetir a quienes sirvieron otro día u otro mes, crear cultos, cambiarles el día o la hora, agregar canciones y decirte qué falta.</Aviso>}
      {total > 0 && <div role="heading" aria-level={3} style={{ ...rotulo, marginTop: pregunta || respuestas.length ? 18 : 4 }}>{pregunta ? "Lo que llevo" : hayQueHacer ? "Esto es lo que haré" : "No hay nada que cambiar"}</div>}
      {tarjetas.map((t) => <Tarjeta key={t.id} t={t} onSacar={(f) => alSeguir((x) => ({ quitados: [...x.quitados, ...f.quita] }))} onCambiar={(clave, valor) => alSeguir((x) => ({ elecciones: { ...x.elecciones, [clave]: valor } }))} onVer={onVer} />)}
      {nada && !total && !plan.noEntendi && !tarjetas.length && <Aviso>No quedó nada por hacer.</Aviso>}
      {!pregunta && avisar.length > 0 && <div style={{ ...gris, margin: "2px 4px 4px" }}>{avisar.length === 1 ? `Le llegará un aviso a ${avisar[0]}.` : avisar.length <= 4 ? `Les llegará un aviso a ${unir(avisar)}.` : `Les llegará un aviso a ${avisar.length} personas.`}</div>}
      {pregunta ? null : plan.listo ? <Pie><button type="button" onClick={onHacer} style={naranja}><Check size={20} strokeWidth={2.6} aria-hidden="true" /> Hacerlo</button></Pie>
        : <button type="button" onClick={onOtra} style={{ ...suave, marginTop: 6 }}>Pedir otra cosa</button>}
    </>
  );
}

// ---------------- Ya está ----------------
function Hecho({ s, onVer, onOtra, onReintentar, onDeshacer }) {
  const { hechos, fallas, registro } = s.hecho;
  const ids = [...new Set([...registro.creados, ...registro.cambiados].map((x) => x.id))];
  return (
    <>
      <Titulo bien={!fallas.length}>{!fallas.length ? "Listo" : ids.length ? "Hice una parte" : "No se pudo guardar"}</Titulo>
      {fallas.length > 0 && <Aviso tipo="mal">No pude guardar: {unir(fallas)}. {hechos ? "Lo demás sí quedó." : "Revisa tu internet y toca de nuevo."}</Aviso>}
      {!fallas.length && s.resumen.map((t) => <Tarjeta key={t.id} t={t} hecha />)}
      <div style={{ display: "grid", gap: 9, marginTop: 12 }}>
        {fallas.length > 0 && <button type="button" onClick={onReintentar} style={naranja}>{ids.length ? "Intentar con lo que faltó" : "Intentar otra vez"}</button>}
        {!fallas.length && ids.length === 1 && <button type="button" onClick={() => onVer(ids[0])} style={naranja}>Ver el culto</button>}
        <button type="button" onClick={onOtra} style={suave}>Pedir otra cosa</button>
        {ids.length > 0 && <button type="button" onClick={onDeshacer} style={{ ...enlace, justifySelf: "center", minHeight: 44, padding: "4px 14px", fontSize: 15.5 }}><Undo2 size={17} aria-hidden="true" /> Deshacer</button>}
      </div>
    </>
  );
}

const Titulo = ({ bien = false, children }) => (
  <div role="status" style={{ display: "flex", alignItems: "center", gap: 11, margin: "2px 0 14px", fontSize: 21, fontWeight: 800, letterSpacing: "-.022em", lineHeight: 1.25, color: "var(--wf-heading)" }}>
    {bien && <span aria-hidden="true" className="wf-ayudante-listo" style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 38, height: 38, borderRadius: 19, background: "#1F8A73", flexShrink: 0 }}><Check size={21} color="#fff" strokeWidth={3} /></span>}
    {children}
  </div>
);
const Espera = ({ detalle = "", children }) => (
  <div role="status" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, minHeight: 210, textAlign: "center", color: "var(--wf-text)" }}>
    <span style={{ display: "flex", color: "var(--wf-brand-accent)" }}><Girando alto={30} /></span>
    <span style={{ fontSize: 17, fontWeight: 700 }}>{children}</span>
    {detalle && <span style={gris}>{detalle}</span>}
  </div>
);
// "Hacerlo" siempre a la vista, aunque la lista sea larga. Los márgenes son los del cuerpo de la ventana (VentanaNueva y ModalShell).
function Pie({ children }) {
  const nuevo = useAspectoNuevo();
  const telefono = useConsulta("(max-width: 767px)");
  const abajo = !nuevo ? "20px" : telefono ? "(22px + env(safe-area-inset-bottom))" : "24px";
  return (
    <div style={{ position: "sticky", bottom: `calc(-1 * ${abajo})`, zIndex: 1, margin: `0 -20px calc(-1 * ${abajo})`, padding: `16px 20px ${!nuevo ? "18px" : telefono ? "calc(16px + env(safe-area-inset-bottom))" : "20px"}`, background: "linear-gradient(to top, var(--wf-card) 82%, transparent)" }}>{children}</div>
  );
}
