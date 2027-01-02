import { useEffect, useState } from "react";
import { Coins, Plus, Undo2, Receipt, Paperclip, Check, Ban, FileText } from "lucide-react";
import { ModalShell, inputStyle, primaryBtn, addBtnStyle } from "../pantallas/compartido.jsx";
import {
  formatoMonto, leerMonto, resumenInversion, cajasNombres, recibirInversion, devolverInversion, reembolsarInversion,
  anotarGastoVenta, anularGastoVenta, dividirGasto, urlRecibo, anularEntrega, quienesReciben,
} from "../lib/finanzas.js";
import { pdfReciboEntrega, pdfResumenVenta } from "../lib/finanzasPdf.js";
import { BotonesPdf, C, chip, ElegirPersona, faltaFirma, FirmasDeEntrega, SubirFoto, achicarFoto, useFirmas } from "./FinanzasPiezas.jsx";

// Inversión de una venta (Eldin, 2026-12-18): el dinero para comprar lo que se vende.
// Pedir para invertir (de una caja o de la bolsa de un hermano) → gastos → devolver lo que sobró →
// devolverle al hermano lo que puso. Cada paso del dinero lleva dos firmas y recibo.

const etiqueta = { fontSize: 12, color: "var(--wf-muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 };
const lbl = { display: "block", fontSize: 12, color: "var(--wf-muted)", margin: "12px 0 5px", fontWeight: 600 };
const sub = { display: "block", color: "var(--wf-muted)", fontSize: 11.5, marginTop: 1 };
const fila = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "10px 0", fontSize: 14, width: "100%", background: "none", border: "none", borderBottom: "1px solid var(--wf-divider)", textAlign: "left", fontFamily: "inherit", color: "inherit", cursor: "pointer" };
const boton = { ...addBtnStyle, justifyContent: "center", marginTop: 8 };
const TITULO_RECIBO = { inversion: "Dinero para invertir", devolucion: "Devolución de lo que sobró", reembolso: "Devolución de inversión" };

// parte (venta por etapas, 2026-12-18): "comprar" = anotar compras y dinero para comprar; "cerrar" = cuentas,
// devolver lo que sobró y devolverle al hermano. Sin parte se ve todo junto.
// fin: ver FinanzasEntregas.jsx (v2 = la base ya tiene el SQL del 2026-12-23).
export function TarjetaInversion({ venta, datos, cobrado = 0, caja, moneda, pdfBase, iglesiaId, soyLider, miId, miembros = [], fin, onCambio, parte = null }) {
  const [ventana, setVentana] = useState(null); // { tipo: "recibir" | "gasto" | "devolver" | "reembolso" | "recibo" | "gastoVer", ... }
  const [cajas, setCajas] = useState([]);
  const fm = (v) => formatoMonto(v, moneda);
  const r = resumenInversion(venta, datos.entregas, datos.gastos, cobrado);
  const nombreCaja = (id) => cajas.find((c) => c.id === id)?.nombre || (id === caja?.id ? caja?.nombre : "") || "Caja";
  useEffect(() => { cajasNombres().then(setCajas).catch(() => setCajas([])); }, []);
  const listo = (entrega) => { onCambio?.(); setVentana(entrega ? { tipo: "recibo", entrega } : null); };
  const hayAlgo = r.invertido > 0 || r.gastado > 0 || r.ingredientes > 0;
  const devolubles = r.origenes.filter((o) => o.puedeVolver > 0);
  const verCompras = parte !== "cerrar", verCuentas = parte !== "comprar";
  const hayDevolver = r.enManos > 0 && devolubles.length > 0;
  // Quién puede recibir el dinero que vuelve a una caja: su tesorero, el de la iglesia o el líder del grupo.
  const recibenEn = (cajaId) => {
    const c = (fin?.cajas || []).find((x) => x.id === cajaId);
    return quienesReciben({ caja: c, tesorero: fin?.tesorero, liderId: c ? fin.liderDe(c) : null, miembros });
  };
  const yo = { id: miId, nombre: miembros.find((m) => m.id === miId)?.nombre || "" };

  return (
    <div style={{ marginTop: 16, padding: "12px 12px 10px", borderRadius: 14, border: "1px solid var(--wf-divider)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}><Coins size={15} color={C.azul} /><span style={{ ...etiqueta, color: "var(--wf-text-2)" }}>{parte === "cerrar" ? "Cuentas de la venta" : parte === "comprar" ? "Compras" : "Gastos e inversión"}</span></div>
      {!hayAlgo ? (
        <div style={{ fontSize: 13, color: "var(--wf-muted)", margin: "6px 0 2px", lineHeight: 1.5 }}>{parte === "cerrar" ? <>No se anotó ninguna compra. Entró de la venta: <b>{fm(r.entro)}</b>.</> : "Todavía no hay compras anotadas."}</div>
      ) : (<>
        <div style={{ display: "grid", gridTemplateColumns: r.invertido > 0 ? "1fr 1fr 1fr" : "1fr", gap: 6, marginTop: 8 }}>
          {(r.invertido > 0 ? [["Recibido", fm(r.invertido), "var(--wf-heading)"], ["Gastado", fm(r.gastado + r.ingredientes), C.rojo], ["Sobra", fm(r.enManos), r.enManos > 0 ? C.verde : "var(--wf-muted)"]] : [["Gastado", fm(r.gastado + r.ingredientes), C.rojo]]).map(([k, v, col]) => (
            <div key={k} style={{ background: "var(--wf-hover)", borderRadius: 12, padding: "8px 9px" }}><div style={{ ...etiqueta, fontSize: 11.5 }}>{k}</div><b style={{ fontSize: 15, color: col }}>{v}</b></div>
          ))}
        </div>
        {r.origenes.map((o) => (
          <div key={o.clave} style={{ fontSize: 12.5, color: "var(--wf-muted)", marginTop: 6 }}>
            {o.cajaId ? `De ${nombreCaja(o.cajaId)}: ${fm(o.puso)}${o.devuelto + o.reembolsado ? ` · ya se devolvieron ${fm(o.devuelto + o.reembolsado)}` : ""}`
              : `Lo puso ${o.persona}: ${fm(o.puso)}${o.devuelto + o.reembolsado ? ` · ya se le devolvieron ${fm(o.devuelto + o.reembolsado)}` : ""}${o.puedeVolver > 0 ? ` · se le debe ${fm(o.puedeVolver)}` : ""}`}
          </div>
        ))}
        {(r.gastos.length > 0 || r.ingredientes > 0) && <div style={{ ...etiqueta, marginTop: 12 }}>Gastos</div>}
        {r.ingredientes > 0 && <div style={{ ...fila, cursor: "default" }}><span>Ingredientes<small style={sub}>Se anotó al cerrar la mesa</small></span><b style={{ color: C.rojo, whiteSpace: "nowrap" }}>− {fm(r.ingredientes)}</b></div>}
        {r.gastos.map((g) => (
          <button key={g.id} onClick={() => setVentana({ tipo: "gastoVer", gasto: g })} style={fila}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>{g.recibo_path && <Paperclip size={13} color="var(--wf-muted)" />}<span style={{ overflowWrap: "anywhere" }}>{g.descripcion}<small style={sub}>{g.de_la_venta ? "De lo que entró de la venta" : "Del dinero para invertir"}</small></span></span>
            <b style={{ color: C.rojo, whiteSpace: "nowrap" }}>− {fm(g.monto)}</b>
          </button>
        ))}
        {r.movimientos.length > 0 && <div style={{ ...etiqueta, marginTop: 12 }}>Recibos del dinero para comprar</div>}
        {r.movimientos.slice().sort((a, b) => (b.numero || 0) - (a.numero || 0)).map((e) => (
          <button key={e.id} onClick={() => setVentana({ tipo: "recibo", entrega: e })} style={fila}>
            <span>{TITULO_RECIBO[e.tipo]}<small style={sub}>No. {e.numero} · {e.de_nombre} → {e.para_nombre}</small></span>
            <b style={{ whiteSpace: "nowrap" }}>{fm(e.monto)}</b>
          </button>
        ))}
        {verCuentas && <div style={{ marginTop: 10, padding: "9px 10px", borderRadius: 10, background: "var(--wf-hover)", fontSize: 13, lineHeight: 1.6 }}>
          Entró de la venta: <b>{fm(r.entro)}</b><br />
          Gastado: <b>{fm(r.gastado + r.ingredientes)}</b><br />
          Ganancia: <b style={{ color: r.ganancia >= 0 ? C.verde : C.rojo }}>{fm(r.ganancia)}</b>
        </div>}
      </>)}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
        {verCompras && <button onClick={() => setVentana({ tipo: "gasto" })} style={{ ...chip(true), display: "flex", alignItems: "center", gap: 4 }}><Receipt size={13} /> {parte ? "Anotar compra" : "Anotar gasto"}</button>}
        {verCompras && <button onClick={() => setVentana({ tipo: "recibir" })} style={{ ...chip(false), display: "flex", alignItems: "center", gap: 4 }}><Plus size={13} /> {parte ? (r.invertido > 0 ? "Nos dieron más dinero para comprar" : "Nos dieron dinero para comprar") : r.invertido > 0 ? "Recibir más para invertir" : "Recibir dinero para invertir"}</button>}
        {verCuentas && hayDevolver && <button onClick={() => setVentana({ tipo: "devolver" })} style={{ ...chip(false), display: "flex", alignItems: "center", gap: 4 }}><Undo2 size={13} /> Devolver lo que sobró</button>}
        {verCuentas && r.enManos === 0 && r.seDebe.map((o) => <button key={o.clave} onClick={() => setVentana({ tipo: "reembolso", origen: o })} style={{ ...chip(false), display: "flex", alignItems: "center", gap: 4 }}><Undo2 size={13} /> Devolverle a {o.persona} · {fm(o.puedeVolver)}</button>)}
        {verCuentas && fin?.v2 && r.enManos === 0 && r.pusieronCajas.map((o) => <button key={o.clave} onClick={() => setVentana({ tipo: "reembolso", origen: o })} style={{ ...chip(false), display: "flex", alignItems: "center", gap: 4 }}><Undo2 size={13} /> Devolverle a {nombreCaja(o.cajaId)} · {fm(o.puedeVolver)}</button>)}
      </div>
      {verCuentas && fin?.v2 && r.enManos === 0 && r.pusieronCajas.length > 0 && <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 6, lineHeight: 1.45 }}>{r.pusieronCajas.map((o) => nombreCaja(o.cajaId)).join(" y ")} puso dinero para las compras. Devolvérselo es opcional: así lo decide la iglesia.</div>}
      {hayAlgo && verCuentas && <div style={{ marginTop: 10 }}><BotonesPdf nombre={`Resumen ${venta.nombre}.pdf`} armar={() => pdfResumenVenta({ ...pdfBase, venta, caja, resumen: r, nombreCaja })} /></div>}

      {ventana?.tipo === "recibir" && <VentanaRecibirInversion venta={venta} caja={caja} cajas={cajas} moneda={moneda} miembros={miembros} yo={yo} recibe={miembros.find((m) => m.id === venta.encargado_id)?.nombre || yo.nombre} recibenEn={recibenEn} onCerrar={() => setVentana(null)} onListo={listo} />}
      {ventana?.tipo === "gasto" && <VentanaGasto venta={venta} caja={caja} iglesiaId={iglesiaId} moneda={moneda} sobra={r.enManos} onCerrar={() => setVentana(null)} onListo={() => listo(null)} />}
      {ventana?.tipo === "devolver" && <VentanaDevolver venta={venta} origenes={devolubles} enManos={r.enManos} nombreCaja={nombreCaja} moneda={moneda} miembros={miembros} yo={yo} recibenEn={recibenEn} onCerrar={() => setVentana(null)} onListo={listo} />}
      {ventana?.tipo === "reembolso" && <VentanaReembolso venta={venta} caja={caja} origen={ventana.origen} nombreOrigen={ventana.origen.cajaId ? nombreCaja(ventana.origen.cajaId) : ventana.origen.persona} moneda={moneda} miembros={miembros} yo={yo} recibenEn={recibenEn} onCerrar={() => setVentana(null)} onListo={listo} />}
      {ventana?.tipo === "gastoVer" && <VentanaVerGasto gasto={ventana.gasto} moneda={moneda} puedoAnular={soyLider || ventana.gasto.creado_por === miId} onCerrar={() => setVentana(null)} onListo={() => listo(null)} />}
      {ventana?.tipo === "recibo" && (
        <ModalShell title={TITULO_RECIBO[ventana.entrega.tipo]} icon={Check} color={C.verde} onClose={() => setVentana(null)}>
          <p style={{ fontSize: 14, margin: "0 0 4px" }}><b>{ventana.entrega.de_nombre}</b> entregó <b>{fm(ventana.entrega.monto)}</b> a <b>{ventana.entrega.para_nombre}</b>.</p>
          <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "0 0 14px" }}>Recibo No. {ventana.entrega.numero}{ventana.entrega.anulada_en ? " · ANULADO" : ""}</p>
          {ventana.entrega.nota && <p style={{ fontSize: 13, margin: "-8px 0 14px", fontStyle: "italic" }}>{ventana.entrega.nota}</p>}
          <BotonesPdf nombre={`Recibo ${ventana.entrega.numero}.pdf`} armar={() => pdfReciboEntrega({ ...pdfBase, entrega: ventana.entrega, venta,
            // Un reembolso sale de la caja de la venta (y vuelve a la que prestó); lo demás se mueve en la caja de donde salió.
            caja: ventana.entrega.origen_caja_id && ventana.entrega.tipo !== "reembolso" ? { nombre: nombreCaja(ventana.entrega.origen_caja_id) } : caja,
            cajaDestino: ventana.entrega.tipo === "reembolso" && ventana.entrega.origen_caja_id ? nombreCaja(ventana.entrega.origen_caja_id) : "" })} />
          {soyLider && !ventana.entrega.anulada_en && <AnularBoton texto="Anular este recibo" onAnular={async (motivo) => { await anularEntrega(ventana.entrega.id, motivo); listo(null); }} />}
          <button onClick={() => setVentana(null)} style={boton}>Listo</button>
        </ModalShell>
      )}
    </div>
  );
}

export function AnularBoton({ texto, onAnular }) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState(null);
  if (!abierto) return <button onClick={() => setAbierto(true)} style={{ ...boton, color: C.rojo }}><Ban size={14} /> {texto}</button>;
  return (<>
    <label style={lbl}>¿Por qué se anula?</label>
    <input value={motivo} onChange={(e) => setMotivo(e.target.value.slice(0, 200))} placeholder="Ej.: Se anotó dos veces" style={inputStyle} autoFocus />
    {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
    <button onClick={async () => { if (!motivo.trim()) { setError("Escribe por qué se anula"); return; } try { await onAnular(motivo.trim()); } catch (e) { setError(e.message); } }} style={{ ...boton, color: C.rojo }}>Anular</button>
  </>);
}

export function CampoMonto({ moneda, valor, onCambiar, autoFocus }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span style={{ fontWeight: 700, color: "var(--wf-muted)" }}>{moneda}</span>
      <input inputMode="decimal" value={valor} onChange={(e) => onCambiar(e.target.value)} placeholder="0.00" autoFocus={autoFocus} style={{ ...inputStyle, fontSize: 22, fontWeight: 800 }} />
    </div>
  );
}

export function Detalles({ valor, onCambiar, ejemplo }) {
  return (<>
    <label style={lbl}>Detalles (opcional)</label>
    <textarea value={valor} onChange={(e) => onCambiar(e.target.value.slice(0, 300))} rows={2} placeholder={ejemplo} style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }} />
  </>);
}

export function useEnvio() {
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState(null);
  const enviar = async (validar, hacer, onListo) => {
    const falta = validar(); if (falta) { setError(falta); return; }
    setTrabajando(true); setError(null);
    try { onListo(await hacer()); } catch (e) { setError(e.message); setTrabajando(false); }
  };
  return { trabajando, error, enviar };
}

export function Pie({ error, trabajando, texto, onClick }) {
  return (<>
    {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
    <button onClick={onClick} disabled={trabajando} style={{ ...primaryBtn, marginTop: 14, padding: 12, opacity: trabajando ? 0.6 : 1 }}>{trabajando ? "Guardando…" : texto}</button>
  </>);
}

function VentanaRecibirInversion({ venta, caja, cajas, moneda, miembros, yo, recibe, recibenEn, onCerrar, onListo }) {
  const [monto, setMonto] = useState("");
  // Solo las cajas que maneja quien anota (Eldin, 2026-12-18: nadie más le baja a la Caja general).
  const permitidas = cajas.filter((c) => c.puedo_sacar !== false);
  const [origen, setOrigen] = useState(permitidas.find((c) => c.id === caja?.id)?.id || permitidas[0]?.id || "persona"); // id de caja o "persona"
  const [de, setDe] = useState({ id: null, nombre: "" });
  const [nota, setNota] = useState("");
  const f = useFirmas(de.nombre, recibe);
  const { trabajando, error, enviar } = useEnvio();
  const persona = origen === "persona";
  const entregan = persona ? [] : [...recibenEn(origen), yo].filter((p) => p.nombre).filter((p, i, l) => l.findIndex((x) => x.nombre === p.nombre) === i);
  const elegirOrigen = (x) => { setOrigen(x); setDe({ id: null, nombre: "" }); };
  return (
    <ModalShell title="Dinero para comprar" icon={Coins} color={C.azul} onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <label style={lbl}>¿Cuánto te dan?</label>
        <CampoMonto moneda={moneda} valor={monto} onCambiar={setMonto} autoFocus />
        <label style={lbl}>¿De dónde sale?</label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {permitidas.map((c) => <button key={c.id} onClick={() => elegirOrigen(c.id)} style={chip(origen === c.id)}>{c.nombre}</button>)}
          <button onClick={() => elegirOrigen("persona")} style={chip(persona)}>Lo pone un hermano</button>
        </div>
        <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 6, lineHeight: 1.5 }}>
          {persona ? "Lo que se gaste de su dinero se le devuelve después de la caja de la venta." : "Sale como gasto de esa caja. Lo que sobre se le devuelve."}
          {!permitidas.length && " Si el dinero sale de una caja de la iglesia, lo anota el tesorero desde su teléfono."}
        </div>
        <label style={lbl}>{persona ? "¿Quién lo pone?" : "¿Quién lo entrega?"}</label>
        <ElegirPersona key={origen} opciones={entregan} miembros={miembros} miId={yo.id} valor={de} onCambiar={setDe} ejemplo={persona ? "Nombre del hermano" : "Nombre del tesorero"} etiquetaAria="Quién lo entrega" />
        <Detalles valor={nota} onCambiar={setNota} ejemplo="Ej.: Para comprar pollo y arroz" />
        <FirmasDeEntrega f={f} />
      </div>
      <Pie error={error} trabajando={trabajando} texto="Guardar y dar recibo" onClick={() => enviar(
        () => !(leerMonto(monto) > 0) ? "Escribe cuánto te dan" : !de.nombre.trim() ? (persona ? "Escribe quién lo pone" : "Elige quién lo entrega") : faltaFirma(f),
        () => recibirInversion({ ventaId: venta.id, monto, cajaId: persona ? null : origen, de: de.nombre.trim(), firma: f.firmaEntrega, firma2: f.firmaRecibe, nota: nota.trim() }), onListo)} />
    </ModalShell>
  );
}

// Ya no se pregunta "¿Con qué dinero se pagó?" (Eldin, 2026-12-18): primero se usa lo que sobra del dinero para
// comprar y lo que falte sale de lo que entró de la venta (gasto de la caja de la venta).
function VentanaGasto({ venta, caja, iglesiaId, moneda, sobra, onCerrar, onListo }) {
  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [archivo, setArchivo] = useState(null);
  const { trabajando, error, enviar } = useEnvio();
  const fm = (v) => formatoMonto(v, moneda);
  const cuanto = leerMonto(monto) || 0;
  const partes = dividirGasto(cuanto, sobra);
  return (
    <ModalShell title="Anotar compra" icon={Receipt} color={C.rojo} onClose={onCerrar}>
      <label style={lbl}>¿Qué se compró?</label>
      <input value={descripcion} onChange={(e) => setDescripcion(e.target.value.slice(0, 120))} placeholder="Ej.: Pollo, arroz y tortillas" style={inputStyle} autoFocus />
      <label style={lbl}>¿Cuánto costó?</label>
      <CampoMonto moneda={moneda} valor={monto} onCambiar={setMonto} />
      <div style={{ fontSize: 12.5, color: "var(--wf-muted)", marginTop: 8, lineHeight: 1.6 }}>
        {sobra <= 0 ? <>Sale de lo que entró de la venta (caja {caja?.nombre || "de la venta"}).</>
          : !(cuanto > 0) ? <>Primero se usa el dinero que les dieron para comprar (quedan {fm(sobra)}).</>
          : partes.deVenta <= 0 ? <>Sale del dinero que les dieron para comprar (quedan {fm(sobra)}).</>
          : <>{fm(partes.deInversion)} del dinero para comprar y {fm(partes.deVenta)} de lo que entró de la venta.</>}
      </div>
      <label style={lbl}>Foto de la factura (opcional)</label>
      <SubirFoto archivo={archivo} onCambiar={setArchivo} />
      <Pie error={error} trabajando={trabajando} texto="Guardar gasto" onClick={() => enviar(
        () => !descripcion.trim() ? "Escribe qué se compró" : !(cuanto > 0) ? "Escribe cuánto costó" : null,
        async () => anotarGastoVenta({ iglesiaId, ventaId: venta.id, descripcion, monto, deLaVenta: !(sobra > 0), sobraParaDividir: sobra > 0 ? sobra : null, archivo: archivo ? await achicarFoto(archivo) : null }), onListo)} />
    </ModalShell>
  );
}

function VentanaVerGasto({ gasto, moneda, puedoAnular, onCerrar, onListo }) {
  const [foto, setFoto] = useState(null);
  useEffect(() => { if (gasto.recibo_path) urlRecibo(gasto.recibo_path).then(setFoto).catch(() => setFoto(null)); }, [gasto.recibo_path]);
  return (
    <ModalShell title={gasto.descripcion} icon={Receipt} color={C.rojo} onClose={onCerrar}>
      <div style={{ fontSize: 22, fontWeight: 800, color: C.rojo }}>− {formatoMonto(gasto.monto, moneda)}</div>
      <div style={{ fontSize: 12.5, color: "var(--wf-muted)", marginTop: 4 }}>{new Date(gasto.creado_en).toLocaleString("es")}</div>
      {foto && (/\.pdf$/i.test(gasto.recibo_path)
        ? <a href={foto} target="_blank" rel="noreferrer" style={{ ...boton, textDecoration: "none" }}><FileText size={15} /> Ver factura (PDF)</a>
        : <a href={foto} target="_blank" rel="noreferrer"><img src={foto} alt="Foto de la factura" style={{ width: "100%", borderRadius: 12, marginTop: 12, maxHeight: 260, objectFit: "contain", background: "var(--wf-hover)" }} /></a>)}
      {puedoAnular && <AnularBoton texto="Anular este gasto" onAnular={async (motivo) => { await anularGastoVenta(gasto.id, motivo); onListo(); }} />}
      <button onClick={onCerrar} style={boton}>Listo</button>
    </ModalShell>
  );
}

function VentanaDevolver({ venta, origenes, enManos, nombreCaja, moneda, miembros, yo, recibenEn, onCerrar, onListo }) {
  const [clave, setClave] = useState(origenes[0]?.clave);
  const o = origenes.find((x) => x.clave === clave) || origenes[0];
  const maximo = (x) => Math.min(enManos, x.puedeVolver);
  const aQuien = (x) => x?.cajaId ? recibenEn(x.cajaId)[0] || { id: null, nombre: "" } : { id: null, nombre: x?.persona || "" };
  const [monto, setMonto] = useState(String(maximo(o)));
  const [para, setPara] = useState(aQuien(o));
  const [nota, setNota] = useState("");
  const f = useFirmas(yo.nombre, para.nombre);
  const { trabajando, error, enviar } = useEnvio();
  const elegir = (x) => { setClave(x.clave); setMonto(String(maximo(x))); setPara(aQuien(x)); };
  return (
    <ModalShell title="Devolver lo que sobró" icon={Undo2} color={C.verde} onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <div style={{ fontSize: 13, color: "var(--wf-muted)" }}>Sobran {formatoMonto(enManos, moneda)} del dinero para comprar.</div>
        {origenes.length > 1 && (<>
          <label style={lbl}>¿A quién se devuelve?</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{origenes.map((x) => <button key={x.clave} onClick={() => elegir(x)} style={chip(x.clave === o.clave)}>{x.cajaId ? nombreCaja(x.cajaId) : x.persona}</button>)}</div>
        </>)}
        <div style={{ fontSize: 12.5, marginTop: 8 }}>{o.cajaId ? <>Vuelve a <b>{nombreCaja(o.cajaId)}</b> como ingreso.</> : <>Se le devuelve a <b>{o.persona}</b>.</>}</div>
        <label style={lbl}>¿Cuánto devuelves?</label>
        <CampoMonto moneda={moneda} valor={monto} onCambiar={setMonto} />
        {o.cajaId && (<>
          <label style={lbl}>¿Quién lo recibe?</label>
          <ElegirPersona key={o.clave} opciones={recibenEn(o.cajaId)} miembros={miembros} miId={yo.id} valor={para} onCambiar={setPara} ejemplo="Nombre del tesorero" etiquetaAria="Quién lo recibe" />
        </>)}
        <Detalles valor={nota} onCambiar={setNota} ejemplo="Ej.: Sobró del dinero para el mercado" />
        <FirmasDeEntrega f={f} />
      </div>
      <Pie error={error} trabajando={trabajando} texto="Guardar y dar recibo" onClick={() => enviar(
        () => !(leerMonto(monto) > 0) ? "Escribe cuánto devuelves" : !para.nombre.trim() ? "Elige quién lo recibe" : faltaFirma(f),
        () => devolverInversion({ ventaId: venta.id, monto, cajaId: o.cajaId, para: para.nombre.trim(), firma: f.firmaEntrega, firma2: f.firmaRecibe, nota: nota.trim() }), onListo)} />
    </ModalShell>
  );
}

// Devolver de lo que entró de la venta: al hermano que puso de su bolsa o a la otra caja que prestó para comprar.
function VentanaReembolso({ venta, caja, origen, nombreOrigen, moneda, miembros, yo, recibenEn, onCerrar, onListo }) {
  const aCaja = !!origen.cajaId;
  const reciben = aCaja ? recibenEn(origen.cajaId) : [];
  const [monto, setMonto] = useState(String(origen.puedeVolver));
  const [para, setPara] = useState(aCaja ? reciben[0] || { id: null, nombre: "" } : { id: null, nombre: origen.persona });
  const [nota, setNota] = useState("");
  const f = useFirmas(yo.nombre, para.nombre);
  const { trabajando, error, enviar } = useEnvio();
  return (
    <ModalShell title={`Devolverle a ${nombreOrigen}`} icon={Undo2} color={C.verde} onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <div style={{ fontSize: 13, color: "var(--wf-muted)", lineHeight: 1.5 }}>{aCaja
          ? <>{nombreOrigen} puso {formatoMonto(origen.puso, moneda)} para las compras. Lo que devuelvas sale de la caja {caja?.nombre || "de la venta"} y entra a {nombreOrigen}.</>
          : <>{origen.persona} puso dinero de su bolsa y se le deben {formatoMonto(origen.puedeVolver, moneda)}. Sale de la caja {caja?.nombre || "de la venta"} (de lo que entró de la venta).</>}</div>
        <label style={lbl}>¿Cuánto {aCaja ? "" : "le "}devuelves?</label>
        <CampoMonto moneda={moneda} valor={monto} onCambiar={setMonto} />
        {aCaja && (<>
          <label style={lbl}>¿Quién lo recibe?</label>
          <ElegirPersona opciones={reciben} miembros={miembros} miId={yo.id} valor={para} onCambiar={setPara} ejemplo="Nombre del tesorero" etiquetaAria="Quién lo recibe" />
        </>)}
        <Detalles valor={nota} onCambiar={setNota} ejemplo="Ej.: Lo que puso para las tortillas" />
        <FirmasDeEntrega f={f} />
      </div>
      <Pie error={error} trabajando={trabajando} texto="Guardar y dar recibo" onClick={() => enviar(
        () => !(leerMonto(monto) > 0) ? "Escribe cuánto devuelves" : !para.nombre.trim() ? "Elige quién lo recibe" : faltaFirma(f),
        () => reembolsarInversion({ ventaId: venta.id, monto, para: para.nombre.trim(), firma: f.firmaEntrega, firma2: f.firmaRecibe, nota: nota.trim(), cajaId: origen.cajaId || null }), onListo)} />
    </ModalShell>
  );
}
