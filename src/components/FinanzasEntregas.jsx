import { useEffect, useState } from "react";
import { ArrowLeftRight, Check, ChevronRight, CircleAlert, Clock, HandCoins, HandHeart, Landmark, Paperclip } from "lucide-react";
import { ModalShell, inputStyle, primaryBtn, addBtnStyle } from "../pantallas/compartido.jsx";
import {
  formatoMonto, leerMonto, diaDe, fechaCorta, quienesReciben, personaPorNombre, subirBoleta, urlRecibo, cajasNombres,
  entregarTesorero, confirmarEntrega, pasarEntreCajas, entregarConteo, anularEntrega, sacadoAlCerrar,
} from "../lib/finanzas.js";
import { pdfReciboEntrega } from "../lib/finanzasPdf.js";
import { BotonesPdf, C, chip, ElegirPersona, faltaFirma, Firma, FirmasDeEntrega, SubirFoto, achicarFoto, useFirmas } from "./FinanzasPiezas.jsx";
import { AnularBoton, CampoMonto, Detalles, Pie, useEnvio } from "./FinanzasInversion.jsx";

// Entregar dinero (Eldin, 2026-12-23: "que no falte ningún flujo de entrega de dinero"). Base: 20261223000000_finanzas_sin_huecos.sql.
// Entregarle al tesorero NO saca el dinero de la caja: solo deja anotado quién lo tiene ahora. Se hace en la mano (firman los
// dos aquí, o quien recibe lo confirma después en su teléfono) o por el banco (con la boleta o su número).
// fin = lo que usan todas estas ventanas: { v2, moneda, iglesiaId, miId, miembros, cajas, saldos, pdfBase, tesorero, liderDe }.
// v2 = la base ya tiene el SQL de este cambio.

const card = { background: "var(--wf-card)", borderRadius: 16, boxShadow: "var(--wf-sombra)", padding: 14, marginBottom: 12 };
const etiqueta = { fontSize: 11, color: "var(--wf-muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 };
const lbl = { display: "block", fontSize: 12, color: "var(--wf-muted)", margin: "12px 0 5px", fontWeight: 600 };
const sub = { display: "block", color: "var(--wf-muted)", fontSize: 11.5, marginTop: 1, lineHeight: 1.45 };
const fila = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "10px 0", fontSize: 14, width: "100%", background: "none", border: "none", borderBottom: "1px solid var(--wf-divider)", textAlign: "left", fontFamily: "inherit", color: "inherit", cursor: "pointer" };
const ayuda = { fontSize: 12.5, color: "var(--wf-muted)", lineHeight: 1.5 };
const nota = { fontSize: 12.5, lineHeight: 1.5, padding: "9px 11px", borderRadius: 11, background: "color-mix(in srgb, var(--wf-brand-accent) 11%, var(--wf-card))", marginTop: 8 };
const cuerpo = { flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" };
const CUENTA = { id: null, nombre: "Cuenta de la iglesia", papel: "queda en el banco" };

const nombreEn = (fin, id) => (fin.miembros || []).find((m) => m.id === id)?.nombre || "";
const yoSoy = (fin) => ({ id: fin.miId, nombre: nombreEn(fin, fin.miId) });
const persona = (fin, nombre) => ({ nombre: nombre || "", id: personaPorNombre(fin.miembros, nombre)?.id || null });
const sinRepetir = (lista) => lista.filter((p) => p?.nombre).filter((p, i, l) => l.findIndex((x) => x.nombre === p.nombre) === i);
// ¿El dinero le llega a quien lleva la Caja general? (Si la iglesia no ha elegido tesorero, se toma que sí.)
export const vaALaIglesia = (fin, p) => !fin.tesorero || p?.id === fin.tesorero.id || p?.nombre === fin.tesorero.nombre || p?.nombre === CUENTA.nombre;
const nombreCaja = (fin, id) => (fin.cajas || []).find((c) => c.id === id)?.nombre || "";

// "De aquí sale el diezmo": va incluido en lo que se entrega y entra a la Caja general.
export function CasillaDiezmo({ incluye, onCambiar, diezmo, falta, quedan, caja, abierta = false, fm }) {
  return (
    <label style={{ ...nota, display: "flex", gap: 10, alignItems: "flex-start", marginTop: 14, cursor: "pointer" }}>
      <input type="checkbox" checked={incluye} onChange={(e) => onCambiar(e.target.checked)} style={{ width: 20, height: 20, flexShrink: 0 }} />
      <span>{incluye
        ? <><b>De aquí sale el diezmo: {fm(diezmo)}.</b> Entra a la Caja general, y quedan {fm(quedan)} de {caja?.nombre || "la caja de la venta"}.</>
        : <><b>Incluir el diezmo ({fm(falta)}).</b> {abierta ? "La venta sigue abierta: lo normal es pasarlo al terminar." : "Si no lo marcas, queda pendiente para pasarlo aparte al tesorero de la iglesia."}</>}</span>
    </label>
  );
}

// ---------- Entregarle el dinero al tesorero (de una venta o de una caja) ----------
// max = lo que hay por entregar; quien = quién lo tiene; diezmoFalta = lo que la venta todavía debe a la Caja general.
// max = lo que falta entregar; tope (en una venta) = todo lo que entró, por si las compras se pagaron con otro dinero.
export function VentanaEntregar({ venta = null, caja, max, tope = max, quien = "", diezmoFalta = 0, fin, onCerrar, onListo }) {
  const fm = (v) => formatoMonto(v, fin.moneda);
  const compras = venta && fin.v2 ? Math.max(0, Math.round((tope - max) * 100) / 100) : 0; // ya descontadas de max
  const yo = yoSoy(fin);
  const tiene = quien || yo.nombre;
  const entregan = sinRepetir([{ ...persona(fin, tiene), papel: quien && quien !== yo.nombre ? "tiene el dinero" : undefined }, yo]);
  const reciben = quienesReciben({ caja, tesorero: fin.tesorero, liderId: fin.liderDe(caja), miembros: fin.miembros });
  const recibeSiempre = reciben.find((p) => p.nombre !== tiene) || { id: null, nombre: "" };
  const [monto, setMonto] = useState(venta && (max || compras) > 0 ? String(max || compras) : "");
  // Si el tesorero de esta caja soy yo, lo que sigue es llevarlo al banco: a mí mismo no me lo entrego.
  const alBanco = fin.v2 && !venta && reciben[0]?.id === fin.miId;
  const [forma, setForma] = useState(alBanco ? "banco" : "mano");
  const [entrega, setEntrega] = useState((fin.v2 && entregan[0]) || yo); // antes del SQL, siempre entrega quien lo anota
  const [recibe, setRecibe] = useState(alBanco ? CUENTA : recibeSiempre);
  const [enTelefono, setEnTelefono] = useState(false);
  const [conDiezmo, setConDiezmo] = useState(null); // null = lo que se sugiere
  const [archivo, setArchivo] = useState(null);
  const [boleta, setBoleta] = useState("");
  const [detalles, setDetalles] = useState("");
  const { trabajando, error, enviar } = useEnvio();
  const f = useFirmas(entrega.nombre, recibe.nombre);
  const valor = leerMonto(monto) || 0;
  const banco = forma === "banco";
  // El diezmo va incluido si lo recibe quien lleva la Caja general. Si lo recibe el tesorero del grupo, se pasa aparte.
  const incluyeDiezmo = conDiezmo ?? (venta?.estado !== "abierta" && vaALaIglesia(fin, recibe));
  const diezmo = fin.v2 && venta && incluyeDiezmo && diezmoFalta > 0 ? Math.min(diezmoFalta, valor) : 0;
  // Quien recibe tiene la app y no soy yo: puede confirmarlo desde su teléfono.
  const puedeConfirmar = fin.v2 && !!recibe.id && recibe.id !== fin.miId && !f.misma;
  const confirma = puedeConfirmar && (banco || enTelefono);
  // Por el banco basta una firma: la de quien lo anota.
  const quienes = f.misma ? "ambos" : banco ? (recibe.id === fin.miId ? "recibe" : "entrega") : confirma ? "entrega" : "ambos";
  const elegirForma = (x) => {
    setForma(x);
    if (x === "mano" && recibe.nombre === CUENTA.nombre) setRecibe(recibeSiempre);
  };

  const guardar = () => enviar(
    () => !(valor > 0) ? "Escribe cuánto entregas"
      : valor > max + compras + 0.001 ? (venta ? `De esta venta solo hay ${fm(max + compras)} por entregar` : `En ${caja?.nombre} solo hay ${fm(max)}`)
      : !entrega.nombre.trim() ? "Elige quién entrega"
      : !recibe.nombre.trim() ? "Elige quién recibe"
      : banco && !archivo && !boleta.trim() ? "Pon la foto o el número de la boleta"
      : faltaFirma(f, quienes),
    async () => entregarTesorero({
      ventaId: venta?.id || null, cajaId: venta ? null : caja.id, monto, diezmo,
      entrega: fin.v2 ? entrega.nombre.trim() : null, recibe: recibe.nombre.trim(), paraUsuarioId: fin.v2 ? recibe.id : null,
      firma: quienes === "entrega" ? null : f.firmaRecibe, firma2: quienes === "recibe" ? null : f.firmaEntrega,
      nota: [banco && boleta.trim() && `Boleta ${boleta.trim()}`, detalles.trim()].filter(Boolean).join(" · "),
      forma: banco ? "banco" : null, comprobante: banco && archivo ? await subirBoleta(fin.iglesiaId, { ventaId: venta?.id || null, cajaId: caja?.id }, await achicarFoto(archivo)) : null,
    }), onListo);

  return (
    <ModalShell title={venta ? `Entregar: ${venta.nombre}` : `Entregar de ${caja?.nombre}`} icon={Landmark} color={C.azul} onClose={onCerrar} alto>
      <div style={cuerpo}>
        <div style={ayuda}>Hay <b style={{ color: "var(--wf-text)" }}>{fm(max)}</b>{venta ? " por entregar" : ` en ${caja?.nombre}`}. El dinero sigue siendo de {caja?.nombre}: queda anotado quién lo tiene.</div>
        <label style={lbl}>¿Cuánto entregas?</label>
        <CampoMonto moneda={fin.moneda} valor={monto} onCambiar={setMonto} />
        {compras > 0 && <div style={{ ...ayuda, fontSize: 12.5, marginTop: 6 }}>Ya descontamos {fm(compras)} de compras. Si se pagaron con otro dinero, puedes entregar hasta {fm(max + compras)}.</div>}

        {fin.v2 && (<>
          <label style={lbl}>¿Cómo?</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <button type="button" aria-pressed={!banco} onClick={() => elegirForma("mano")} style={chip(!banco)}>En la mano</button>
            <button type="button" aria-pressed={banco} onClick={() => elegirForma("banco")} style={chip(banco)}>Depósito o transferencia</button>
          </div>
        </>)}
        {banco && (<>
          <label style={lbl}>Foto de la boleta o de la transferencia</label>
          <SubirFoto archivo={archivo} onCambiar={setArchivo} />
          <input value={boleta} onChange={(e) => setBoleta(e.target.value.slice(0, 40))} placeholder="O escribe el número de la boleta" aria-label="Número de la boleta" style={{ ...inputStyle, marginTop: 6 }} />
        </>)}

        {fin.v2 && (<>
          <label style={lbl}>{banco ? "¿Quién lo depositó?" : "¿Quién lo entrega?"}</label>
          <ElegirPersona opciones={entregan} miembros={fin.miembros} miId={fin.miId} valor={entrega} onCambiar={setEntrega} etiquetaAria="Quién entrega" />
        </>)}
        <label style={lbl}>{banco ? "¿A quién le llega?" : "¿Quién lo recibe?"}</label>
        <ElegirPersona key={banco ? "banco" : "mano"} opciones={banco ? [CUENTA, ...reciben] : reciben} miembros={fin.miembros} miId={fin.miId} valor={recibe} onCambiar={(p) => { setRecibe(p); setEnTelefono(false); }} ejemplo="Nombre del tesorero" etiquetaAria="Quién recibe" />

        {puedeConfirmar && !banco && (<>
          <label style={lbl}>¿Está contigo ahora?</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <button type="button" aria-pressed={!enTelefono} onClick={() => setEnTelefono(false)} style={chip(!enTelefono)}>Sí, firma aquí</button>
            <button type="button" aria-pressed={enTelefono} onClick={() => setEnTelefono(true)} style={chip(enTelefono)}>No, que lo confirme en su teléfono</button>
          </div>
        </>)}
        {confirma && <div style={nota}>Le avisamos a <b>{recibe.nombre}</b> en la app para que confirme que lo recibió. Si dice que no, la entrega se anula y te avisamos.</div>}

        {fin.v2 && venta && diezmoFalta > 0 && <CasillaDiezmo incluye={incluyeDiezmo} onCambiar={setConDiezmo} diezmo={diezmo} falta={diezmoFalta} quedan={Math.max(0, valor - diezmo)} caja={caja} abierta={venta.estado === "abierta"} fm={fm} />}
        <Detalles valor={detalles} onCambiar={setDetalles} ejemplo="Ej.: Se entregó en un sobre cerrado" />
        <FirmasDeEntrega f={f} quienes={quienes} />
      </div>
      <Pie error={error} trabajando={trabajando} texto={`Guardar entrega${valor > 0 ? ` de ${fm(valor)}` : ""}`} onClick={guardar} />
    </ModalShell>
  );
}

// ---------- El recibo de una entrega ----------
const TITULO_RECIBO = { hermano: "Dinero recibido", mesa: "Mesa cerrada", tesorero: "Entrega anotada", diezmo: "Diezmo de la venta", traspaso: "Paso entre cajas", salida: "Dinero entregado" };
function FraseEntrega({ e, fm, cajaDe, cajaA, cierre }) {
  const de = <b>{e.de_nombre}</b>, cuanto = <b>{fm(e.monto)}</b>;
  if (e.tipo === "traspaso") return <>Pasaron {cuanto} de {cajaDe} a <b>{cajaA}</b>. Lo recibió {e.para_nombre}.</>;
  if (e.tipo === "mesa") {
    const sacado = sacadoAlCerrar(cierre), quien = e.de_nombre === e.para_nombre ? "guarda" : "recibió";
    return sacado > 0 ? <>Entraron {cuanto} de la venta: {fm(sacado)} se usaron en compras y {e.para_nombre} {quien} <b>{fm(cierre.hay)}</b>.</>
      : <>Entraron {cuanto} a la caja {cajaDe}. Lo {quien} {e.para_nombre}.</>;
  }
  if (e.tipo === "salida") return <>{de} le dio {cuanto} a <b>{e.para_nombre}</b>.</>;
  if (e.forma === "banco") return e.tipo === "hermano" ? <>{de} mandó {cuanto} por el banco.</> : <>{de} mandó {cuanto} por el banco a <b>{e.para_nombre}</b>.</>;
  if (e.de_nombre === e.para_nombre) return e.tipo === "hermano" ? <>{de} pasó {cuanto} a la caja.</> : <>{de} entrega y recibe {cuanto}.</>;
  return <>{de} entregó {cuanto} a <b>{e.para_nombre}</b>.</>;
}
// caja = solo cuando quien mira no ve esa caja (el tesorero de la iglesia con la entrega de un grupo).
export function VentanaReciboEntrega({ entrega: e, venta = null, caja: cajaAjena = null, fin, puedoAnular = false, onCerrar, onCambio }) {
  const fm = (v) => formatoMonto(v, fin.moneda);
  const caja = (fin.cajas || []).find((c) => c.id === e.caja_id) || cajaAjena;
  const titulo = e.tipo === "tesorero" && e.para_usuario_id === fin.miId && !e.por_confirmar ? "Dinero recibido" : TITULO_RECIBO[e.tipo] || "Recibo";
  const cajaA = e.origen_caja_id ? nombreCaja(fin, e.origen_caja_id) || (e.tipo === "traspaso" ? "otra caja" : "Caja general") : "";
  const [foto, setFoto] = useState(null);
  useEffect(() => { if (e.comprobante_path) urlRecibo(e.comprobante_path).then(setFoto).catch(() => setFoto(null)); }, [e.comprobante_path]);
  return (
    <ModalShell title={titulo} icon={e.por_confirmar ? Clock : Check} color={e.por_confirmar ? C.naranja : C.verde} onClose={onCerrar}>
      <p style={{ fontSize: 14, margin: "0 0 4px", lineHeight: 1.5 }}><FraseEntrega e={e} fm={fm} cajaDe={caja?.nombre || "la caja"} cajaA={cajaA} cierre={venta?.cierre} /></p>
      <p style={{ ...ayuda, margin: "0 0 10px" }}>Recibo No. {e.numero} · {fechaCorta(diaDe(e.creado_en))}{venta?.nombre && e.tipo === "tesorero" ? ` · ${venta.nombre}` : ""}{e.tipo === "hermano" ? ` · ya está en la caja ${caja?.nombre || ""}` : ""}{e.anulada_en ? " · ANULADO" : ""}</p>
      {e.anulada_en && <div style={{ ...nota, background: "#FCECEA", color: C.rojo }}>Anulado: {e.motivo_anulacion}</div>}
      {Number(e.diezmo) > 0 && <div style={nota}>Incluye <b>{fm(e.diezmo)}</b> de diezmo, que ya entró a la Caja general.</div>}
      {e.por_confirmar && !e.anulada_en && <div style={nota}><b>Falta que {e.para_nombre} lo confirme.</b> Ya le llegó el aviso a su campanita. Cuando confirme, su firma sale en este recibo.</div>}
      {e.nota && <p style={{ fontSize: 13, margin: "10px 0 0", fontStyle: "italic" }}>{e.nota}</p>}
      {foto && <FotoDeBoleta foto={foto} path={e.comprobante_path} />}
      <div style={{ marginTop: 14 }}><BotonesPdf nombre={`Recibo ${e.numero} - ${e.de_nombre}.pdf`} armar={() => pdfReciboEntrega({ ...fin.pdfBase, entrega: e, venta, caja, cajaDestino: cajaA })} /></div>
      {puedoAnular && !e.anulada_en && <AnularBoton texto="Anular este recibo" onAnular={async (motivo) => { await anularEntrega(e.id, motivo); onCambio?.(); onCerrar(); }} />}
      <button onClick={onCerrar} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 8 }}>Listo</button>
    </ModalShell>
  );
}
function FotoDeBoleta({ foto, path }) {
  return /\.pdf$/i.test(path)
    ? <a href={foto} target="_blank" rel="noreferrer" style={{ ...addBtnStyle, justifyContent: "center", marginTop: 12, textDecoration: "none" }}><Paperclip size={15} /> Ver la boleta (PDF)</a>
    : <a href={foto} target="_blank" rel="noreferrer"><img src={foto} alt="Foto de la boleta" style={{ width: "100%", borderRadius: 12, marginTop: 12, maxHeight: 260, objectFit: "contain", background: "var(--wf-hover)" }} /></a>;
}

function FilaRecibo({ e, nombre, detalle = "", fin, onVer }) {
  return (
    <button onClick={() => onVer(e)} style={{ ...fila, opacity: e.anulada_en ? 0.5 : 1 }}>
      <span style={{ minWidth: 0 }}>
        <span style={{ textDecoration: e.anulada_en ? "line-through" : "none" }}>{nombre}</span>
        <small style={sub}>No. {e.numero} · {fechaCorta(diaDe(e.creado_en))}{detalle ? ` · ${detalle}` : ""}{e.forma === "banco" ? " · por el banco" : ""}{Number(e.diezmo) > 0 ? " · con diezmo" : ""}{e.anulada_en ? ` · anulado: ${e.motivo_anulacion}` : e.por_confirmar ? <b style={{ color: "var(--wf-brand-accent)" }}> · falta que confirme</b> : ""}</small>
      </span>
      <span style={{ display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}><b>{formatoMonto(e.monto, fin.moneda)}</b><ChevronRight size={15} color="var(--wf-muted)" /></span>
    </button>
  );
}

// Las entregas del mes en la portada: el dinero que cambió de manos, para encontrar después su recibo. A quien recibe le dice
// cuánto le han entregado (el tesorero de la iglesia no ve las cajas de los grupos, pero sí lo que recibió).
const A_LA_VISTA = 4;
export function TarjetaEntregas({ entregas, mes, detalleDe, fin, onVer }) {
  const [todas, setTodas] = useState(false);
  if (!entregas.length) return null;
  const recibi = entregas.filter((e) => e.tipo === "tesorero" && e.para_usuario_id === fin.miId && !e.por_confirmar && !e.anulada_en).reduce((s, e) => s + Number(e.monto), 0);
  return (
    <div style={card}>
      <div style={etiqueta}>Entregas de {mes}</div>
      {recibi > 0 && <div style={{ ...ayuda, marginTop: 6 }}>En {mes} te entregaron <b style={{ color: "var(--wf-text)" }}>{formatoMonto(recibi, fin.moneda)}</b>.</div>}
      {(todas ? entregas : entregas.slice(0, A_LA_VISTA)).map((e) => <FilaRecibo key={e.id} e={e} nombre={e.de_nombre === e.para_nombre ? e.de_nombre : `${e.de_nombre} → ${e.para_nombre}`} detalle={detalleDe(e)} fin={fin} onVer={onVer} />)}
      {entregas.length > A_LA_VISTA && <button onClick={() => setTodas(!todas)} style={{ background: "none", border: "none", color: "var(--wf-brand-accent)", fontWeight: 700, fontSize: 13.5, padding: "12px 0 2px", cursor: "pointer", fontFamily: "inherit" }}>{todas ? "Ver menos" : `Ver las ${entregas.length}`}</button>}
    </div>
  );
}

// Los recibos de una venta: lo recibido, el cierre y lo entregado al tesorero. Tocar uno lo abre (PDF, boleta y anular).
export function ListaRecibos({ entregas, ventaId, fin, onVer }) {
  const lista = (entregas || []).filter((e) => e.venta_id === ventaId && ["hermano", "mesa", "tesorero"].includes(e.tipo)).sort((a, b) => (b.numero || 0) - (a.numero || 0));
  if (!lista.length) return null;
  const nombre = (e) => e.tipo === "tesorero" ? `${e.de_nombre} → ${e.para_nombre}` : e.tipo === "mesa" ? `Cierre de la mesa → ${e.para_nombre}` : e.de_nombre;
  return (<>
    <div style={{ ...etiqueta, marginTop: 16 }}>Recibos</div>
    {lista.map((e) => <FilaRecibo key={e.id} e={e} nombre={nombre(e)} fin={fin} onVer={onVer} />)}
  </>);
}

// ---------- "¿Recibiste este dinero?" (a quien le toca confirmar) ----------
const fraseConfirmar = (e, fm) => <><b>{e.de_nombre}</b> dice que {e.forma === "banco" ? "mandó por el banco" : "te entregó"} <b>{fm(e.monto)}</b> de {e.concepto} <span style={{ color: "var(--wf-muted)" }}>· {fechaCorta(diaDe(e.creado_en))}</span></>;
export function TarjetaConfirmar({ lista, fin, onConfirmar }) {
  if (!lista.length) return null;
  const fm = (v) => formatoMonto(v, fin.moneda);
  return (
    <div style={{ ...card, outline: "2px solid var(--wf-brand-accent)", outlineOffset: -2 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, fontWeight: 700, fontSize: 15 }}><CircleAlert size={18} color="var(--wf-brand-accent)" /> ¿Recibiste este dinero?</div>
      {lista.map((e) => (
        <div key={e.id} style={{ paddingTop: 10 }}>
          <div style={{ fontSize: 14, lineHeight: 1.5 }}>{fraseConfirmar(e, fm)}</div>
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button onClick={() => onConfirmar(e, true)} style={{ ...primaryBtn, background: C.verde, color: "#fff", padding: 11 }}>Sí, lo recibí</button>
            <button onClick={() => onConfirmar(e, false)} style={{ ...addBtnStyle, justifyContent: "center", color: C.rojo }}>No lo recibí</button>
          </div>
        </div>
      ))}
    </div>
  );
}
export function VentanaConfirmar({ item: e, si, fin, onCerrar, onListo }) {
  const fm = (v) => formatoMonto(v, fin.moneda);
  const [firma, setFirma] = useState(null);
  const [motivo, setMotivo] = useState("");
  const [foto, setFoto] = useState(null);
  const { trabajando, error, enviar } = useEnvio();
  useEffect(() => { if (e.comprobante_path) urlRecibo(e.comprobante_path).then(setFoto).catch(() => setFoto(null)); }, [e.comprobante_path]);
  return (
    <ModalShell title={si ? "Sí, lo recibí" : "No lo recibí"} icon={si ? Check : CircleAlert} color={si ? C.verde : C.rojo} onClose={onCerrar}>
      <p style={{ fontSize: 14, margin: 0, lineHeight: 1.5 }}>{fraseConfirmar(e, fm)}</p>
      {e.nota && <p style={{ fontSize: 13, margin: "6px 0 0", fontStyle: "italic" }}>{e.nota}</p>}
      {Number(e.diezmo) > 0 && <div style={nota}>De ahí, <b>{fm(e.diezmo)}</b> son el diezmo para la Caja general.</div>}
      {foto && <FotoDeBoleta foto={foto} path={e.comprobante_path} />}
      {si ? (<>
        <label style={lbl}>Tu firma: {e.para_nombre}</label>
        <Firma valor={firma} onCambiar={setFirma} etiquetaAria="Tu firma" />
      </>) : (<>
        <label style={lbl}>¿Qué pasó? Se lo decimos a {e.de_nombre} y el dinero vuelve a quedar por entregar.</label>
        <input value={motivo} onChange={(x) => setMotivo(x.target.value.slice(0, 150))} placeholder="Ej.: Todavía no me lo ha dado" aria-label="Qué pasó" style={inputStyle} />
      </>)}
      <Pie error={error} trabajando={trabajando} texto={si ? `Confirmar que recibí ${fm(e.monto)}` : "Avisar que no lo recibí"} onClick={() => enviar(
        () => si ? (firma ? null : "Falta tu firma") : (motivo.trim() ? null : "Escribe qué pasó"),
        () => confirmarEntrega(e.id, { recibido: si, firma, motivo: motivo.trim() }), onListo)} />
    </ModalShell>
  );
}

// ---------- Dinero por entregar: la portada y la lista de "Entregar dinero" ----------
function FilaPendiente({ p, fin, onEntregar, onVenta }) {
  const fm = (v) => formatoMonto(v, fin.moneda);
  const recoger = p.sinRecoger.reduce((s, x) => s + x.monto, 0);
  const lineas = [
    p.enManos > 0 && p.quien && `Lo tiene ${p.quien}`,
    recoger > 0 && `Falta recoger ${fm(recoger)} de ${p.sinRecoger.map((x) => x.nombre).join(", ")}`,
    p.diezmoFalta > 0 && !p.abierta && `Diezmo pendiente: ${fm(p.diezmoFalta)}`,
  ].filter(Boolean);
  return (
    <div style={{ ...fila, cursor: "default" }}>
      <button onClick={() => onVenta(p.venta)} style={{ background: "none", border: "none", padding: 0, textAlign: "left", fontFamily: "inherit", fontSize: 14, color: "inherit", cursor: "pointer", flex: 1, minWidth: 0 }}>
        {p.venta.nombre}{lineas.map((t) => <small key={t} style={sub}>{t}</small>)}
      </button>
      {p.enManos > 0
        ? <button onClick={() => onEntregar(p)} style={{ ...chip(true), whiteSpace: "nowrap" }}>Entregar {fm(p.enManos)}</button>
        : <button onClick={() => onVenta(p.venta)} style={{ ...chip(false), whiteSpace: "nowrap" }}>Abrir</button>}
    </div>
  );
}
// esperan = entregas que quien recibió todavía no confirma; conteos = ofrendas contadas sin decir quién se las llevó.
export function TarjetaPorEntregar({ pendientes, esperan, conteos, ventas = [], fin, onEntregar, onVenta, onRecibo, onConteo }) {
  if (!pendientes.length && !esperan.length && !conteos.length) return null;
  const fm = (v) => formatoMonto(v, fin.moneda);
  return (
    <div style={card}>
      <div style={etiqueta}>Dinero por entregar</div>
      {conteos.map((c) => (
        <div key={c.id} style={{ ...fila, cursor: "default" }}>
          <span style={{ minWidth: 0 }}>{c.titulo || "Ofrenda"} del {fechaCorta(c.fecha)}<small style={sub}>Falta anotar quién se llevó {fm(c.total)}</small></span>
          <button onClick={() => onConteo(c)} style={{ ...chip(true), whiteSpace: "nowrap" }}>Anotar</button>
        </div>
      ))}
      {pendientes.map((p) => <FilaPendiente key={p.venta.id} p={p} fin={fin} onEntregar={onEntregar} onVenta={onVenta} />)}
      {esperan.map((e) => (
        <button key={e.id} onClick={() => onRecibo(e)} style={fila}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}><Clock size={16} color="var(--wf-brand-accent)" style={{ flexShrink: 0 }} />
            <span>Falta que {e.para_nombre} confirme<small style={sub}>{ventas.find((v) => v.id === e.venta_id)?.nombre || nombreCaja(fin, e.caja_id)} · {fechaCorta(diaDe(e.creado_en))}</small></span></span>
          <span style={{ display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}><b>{fm(e.monto)}</b><ChevronRight size={15} color="var(--wf-muted)" /></span>
        </button>
      ))}
    </div>
  );
}

function Opcion({ icon: Icon, color, titulo, texto, onClick }) {
  return (
    <button onClick={onClick} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", padding: 12, borderRadius: 14, border: "1px solid var(--wf-divider)", background: "var(--wf-card)", marginTop: 8, cursor: "pointer", fontFamily: "inherit", color: "inherit" }}>
      <span style={{ width: 38, height: 38, borderRadius: 12, background: `color-mix(in srgb, ${color} 14%, transparent)`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon size={19} color={color} /></span>
      <span style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 14.5 }}>{titulo}</b><small style={sub}>{texto}</small></span>
      <ChevronRight size={16} color="var(--wf-muted)" />
    </button>
  );
}
// "Entregar dinero": todo en un solo lugar. Arriba lo de las ventas; abajo, de una caja: al tesorero, a otra caja o a una persona.
export function VentanaEntregarDinero({ pendientes, cajas, cajaInicial = null, entregas = [], fin, onEntregar, onVenta, onAlTesorero, onOtraCaja, onPersona, onCerrar }) {
  const fm = (v) => formatoMonto(v, fin.moneda);
  const [cajaId, setCajaId] = useState(cajaInicial || cajas[0]?.id || null);
  const caja = cajas.find((c) => c.id === cajaId) || cajas[0];
  const soyTesorero = !!caja && quienesReciben({ caja, tesorero: fin.tesorero, miembros: fin.miembros })[0]?.id === fin.miId;
  const ultima = caja && entregas.filter((e) => e.caja_id === caja.id && e.tipo === "tesorero" && !e.anulada_en).sort((a, b) => (b.numero || 0) - (a.numero || 0))[0];
  return (
    <ModalShell title="Entregar dinero" icon={HandCoins} color="var(--wf-brand-accent)" onClose={onCerrar}>
      {pendientes.length > 0 && <div style={etiqueta}>De una venta</div>}
      {pendientes.map((p) => <FilaPendiente key={p.venta.id} p={p} fin={fin} onEntregar={onEntregar} onVenta={onVenta} />)}
      {caja && (<>
        <div style={{ ...etiqueta, marginTop: pendientes.length ? 18 : 0 }}>De una caja</div>
        {cajas.length > 1 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>{cajas.map((c) => <button key={c.id} aria-pressed={c.id === caja.id} onClick={() => setCajaId(c.id)} style={chip(c.id === caja.id)}>{c.nombre}</button>)}</div>}
        <div style={{ ...ayuda, marginTop: 8 }}>En {caja.nombre} hay <b style={{ color: "var(--wf-text)" }}>{fm(fin.saldos[caja.id] || 0)}</b>.{ultima ? ` Última entrega: ${fm(ultima.monto)} a ${ultima.para_nombre}, el ${fechaCorta(diaDe(ultima.creado_en))}.` : ""}</div>
        <Opcion icon={Landmark} color={C.azul} titulo={soyTesorero ? "Al banco o a otra persona de tesorería" : "Al tesorero o al banco"} texto="Queda anotado quién lo tiene. El dinero sigue siendo de esta caja." onClick={() => onAlTesorero(caja)} />
        {caja.tipo !== "ayuda" && <Opcion icon={ArrowLeftRight} color="#5661B3" titulo="A otra caja" texto="Sale de esta caja y entra a la otra." onClick={() => onOtraCaja(caja)} />}
        <Opcion icon={HandHeart} color={C.verde} titulo="A una persona" texto="Una ayuda, un pago o una compra, con su firma. Es un gasto de esta caja." onClick={() => onPersona(caja)} />
      </>)}
    </ModalShell>
  );
}

// ---------- Pasar dinero de una caja a otra ----------
export function VentanaPasarCaja({ de, fin, onCerrar, onListo }) {
  const fm = (v) => formatoMonto(v, fin.moneda);
  const hay = Math.max(0, fin.saldos[de.id] || 0);
  const yo = yoSoy(fin);
  // Quien ve todo tiene todas las cajas; al líder o tesorero de una se le dan solo los nombres de las demás.
  const [otras, setOtras] = useState([]);
  useEffect(() => { cajasNombres().then(setOtras).catch(() => setOtras([])); }, []);
  const destinos = [...fin.cajas.filter((c) => !c.archivada), ...otras.filter((o) => !fin.cajas.some((c) => c.id === o.id))].filter((c) => c.id !== de.id)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }));
  const [aId, setAId] = useState(null);
  const a = destinos.find((c) => c.id === aId);
  const [monto, setMonto] = useState("");
  const [entrega, setEntrega] = useState(yo);
  const [recibe, setRecibe] = useState({ id: null, nombre: "" });
  const [detalles, setDetalles] = useState("");
  const { trabajando, error, enviar } = useEnvio();
  const f = useFirmas(entrega.nombre, recibe.nombre);
  const reciben = a ? sinRepetir([...quienesReciben({ caja: fin.cajas.find((c) => c.id === a.id) || a, tesorero: fin.tesorero, liderId: fin.liderDe(a), miembros: fin.miembros }), yo]) : [];
  const elegirDestino = (c) => { setAId(c.id); setRecibe({ id: null, nombre: "" }); };
  return (
    <ModalShell title={`De ${de.nombre} a otra caja`} icon={ArrowLeftRight} color="#5661B3" onClose={onCerrar} alto>
      <div style={cuerpo}>
        <div style={ayuda}>En {de.nombre} hay <b style={{ color: "var(--wf-text)" }}>{fm(hay)}</b>.</div>
        <label style={lbl}>¿A qué caja?</label>
        {destinos.length
          ? <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{destinos.map((c) => <button key={c.id} type="button" aria-pressed={c.id === aId} onClick={() => elegirDestino(c)} style={chip(c.id === aId)}>{c.nombre}</button>)}</div>
          : <div style={ayuda}>No hay otra caja todavía.</div>}
        <label style={lbl}>¿Cuánto pasa?</label>
        <CampoMonto moneda={fin.moneda} valor={monto} onCambiar={setMonto} />
        <label style={lbl}>¿Quién lo entrega?</label>
        <ElegirPersona opciones={[yo]} miembros={fin.miembros} miId={fin.miId} valor={entrega} onCambiar={setEntrega} etiquetaAria="Quién entrega" />
        {a && (<>
          <label style={lbl}>¿Quién lo recibe para {a.nombre}?</label>
          <ElegirPersona key={a.id} opciones={reciben} miembros={fin.miembros} miId={fin.miId} valor={recibe} onCambiar={setRecibe} etiquetaAria="Quién recibe" />
        </>)}
        <Detalles valor={detalles} onCambiar={setDetalles} ejemplo="Ej.: Aporte de los jóvenes para el terreno" />
        <FirmasDeEntrega f={f} />
      </div>
      <Pie error={error} trabajando={trabajando} texto={a && leerMonto(monto) > 0 ? `Pasar ${fm(leerMonto(monto))} a ${a.nombre}` : "Pasar a la otra caja"} onClick={() => enviar(
        () => !a ? "Elige a qué caja pasa" : !(leerMonto(monto) > 0) ? "Escribe cuánto pasa" : leerMonto(monto) > hay + 0.001 ? `En ${de.nombre} solo hay ${fm(hay)}`
          : !entrega.nombre.trim() ? "Elige quién entrega" : !recibe.nombre.trim() ? "Elige quién recibe" : faltaFirma(f),
        () => pasarEntreCajas({ deId: de.id, aId: a.id, monto, entrega: entrega.nombre.trim(), recibe: recibe.nombre.trim(), firma: f.firmaEntrega, firma2: f.firmaRecibe, nota: detalles.trim() }), onListo)} />
    </ModalShell>
  );
}

// ---------- ¿Quién se lleva la ofrenda ya contada? ----------
export function VentanaLlevaOfrenda({ conteo, fin, onCerrar, onListo }) {
  const [recibe, setRecibe] = useState(fin.tesorero ? { ...fin.tesorero, papel: "tesorero de la iglesia" } : { id: null, nombre: "" });
  const { trabajando, error, enviar } = useEnvio();
  const f = useFirmas("", recibe.nombre);
  const opciones = sinRepetir([fin.tesorero && { ...fin.tesorero, papel: "tesorero de la iglesia" }, { ...persona(fin, conteo.contador1), papel: "contó" }, { ...persona(fin, conteo.contador2), papel: "contó" }, yoSoy(fin)]);
  return (
    <ModalShell title="¿Quién se lleva el dinero?" icon={HandCoins} color="var(--wf-brand-accent)" onClose={onCerrar}>
      <p style={{ ...ayuda, margin: "0 0 8px" }}>{conteo.titulo || "Ofrenda"} del {fechaCorta(conteo.fecha)}: <b style={{ color: "var(--wf-text)" }}>{formatoMonto(conteo.total, fin.moneda)}</b>. Queda con su firma en el PDF del conteo.</p>
      <ElegirPersona opciones={opciones} miembros={fin.miembros} miId={fin.miId} valor={recibe} onCambiar={setRecibe} etiquetaAria="Quién se lleva el dinero" />
      <FirmasDeEntrega f={f} quienes="recibe" />
      <Pie error={error} trabajando={trabajando} texto="Guardar" onClick={() => enviar(
        () => !recibe.nombre.trim() ? "Elige quién se lleva el dinero" : faltaFirma(f, "recibe"),
        async () => { await entregarConteo(conteo.id, { recibe: recibe.nombre.trim(), firma: f.firmaRecibe }); return { ...conteo, lo_lleva: recibe.nombre.trim(), firma3: f.firmaRecibe, lleva_en: new Date().toISOString() }; }, onListo)} />
    </ModalShell>
  );
}
