import { useEffect, useRef, useState } from "react";
import { Coins, Plus, Undo2, Receipt, Camera, Paperclip, Check, Ban, FileText } from "lucide-react";
import { ModalShell, inputStyle, primaryBtn, addBtnStyle } from "../pantallas/compartido.jsx";
import {
  formatoMonto, leerMonto, resumenInversion, cajasNombres, recibirInversion, devolverInversion, reembolsarInversion,
  anotarGastoVenta, anularGastoVenta, dividirGasto, urlRecibo, anularEntrega,
} from "../lib/finanzas.js";
import { pdfReciboEntrega, pdfResumenVenta } from "../lib/finanzasPdf.js";
import { BotonesPdf, Firma, C, achicarFoto } from "./FinanzasPiezas.jsx";

// Inversión de una venta (Eldin, 2026-12-18): el dinero para comprar lo que se vende.
// Pedir para invertir (de una caja o de la bolsa de un hermano) → gastos → devolver lo que sobró →
// devolverle al hermano lo que puso. Cada paso del dinero lleva dos firmas y recibo.

const etiqueta = { fontSize: 11, color: "var(--wf-muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 };
const lbl = { display: "block", fontSize: 12, color: "var(--wf-muted)", margin: "12px 0 5px", fontWeight: 600 };
const sub = { display: "block", color: "var(--wf-muted)", fontSize: 11.5, marginTop: 1 };
const fila = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "10px 0", fontSize: 14, width: "100%", background: "none", border: "none", borderBottom: "1px solid var(--wf-divider)", textAlign: "left", fontFamily: "inherit", color: "inherit", cursor: "pointer" };
const chip = (on) => ({ border: "none", borderRadius: 999, padding: "7px 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", background: on ? "var(--wf-brand-accent)" : "var(--wf-hover)", color: on ? "var(--wf-on-brand-accent)" : "var(--wf-text)", fontFamily: "inherit" });
const boton = { ...addBtnStyle, justifyContent: "center", marginTop: 8 };
const TITULO_RECIBO = { inversion: "Dinero para invertir", devolucion: "Devolución de lo que sobró", reembolso: "Devolución de inversión" };

export function TarjetaInversion({ venta, datos, cobrado = 0, caja, moneda, pdfBase, iglesiaId, soyLider, miId, miembros = [], onCambio }) {
  const [ventana, setVentana] = useState(null); // { tipo: "recibir" | "gasto" | "devolver" | "reembolso" | "recibo" | "gastoVer", ... }
  const [cajas, setCajas] = useState([]);
  const fm = (v) => formatoMonto(v, moneda);
  const r = resumenInversion(venta, datos.entregas, datos.gastos, cobrado);
  const nombreCaja = (id) => cajas.find((c) => c.id === id)?.nombre || (id === caja?.id ? caja?.nombre : "") || "Caja";
  useEffect(() => { cajasNombres().then(setCajas).catch(() => setCajas([])); }, []);
  const listo = (entrega) => { onCambio?.(); setVentana(entrega ? { tipo: "recibo", entrega } : null); };
  const hayAlgo = r.invertido > 0 || r.gastado > 0;
  const devolubles = r.origenes.filter((o) => o.cajaId ? o.puso - o.devuelto > 0 : o.puedeVolver > 0);

  return (
    <div style={{ marginTop: 16, padding: "12px 12px 10px", borderRadius: 14, border: "1px solid var(--wf-divider)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}><Coins size={15} color={C.azul} /><span style={{ ...etiqueta, color: "var(--wf-text-2)" }}>Gastos e inversión</span></div>
      {!hayAlgo ? (
        <div style={{ fontSize: 13, color: "var(--wf-muted)", margin: "6px 0 2px", lineHeight: 1.5 }}>¿Se compró algo para la venta? Anota el gasto y sale de lo que entró de la venta. Si pidieron dinero aparte para comprar, usa "Recibir dinero para invertir".</div>
      ) : (<>
        <div style={{ display: "grid", gridTemplateColumns: r.invertido > 0 ? "1fr 1fr 1fr" : "1fr", gap: 6, marginTop: 8 }}>
          {(r.invertido > 0 ? [["Recibido", fm(r.invertido), "var(--wf-heading)"], ["Gastado", fm(r.gastado), C.rojo], ["Sobra", fm(r.enManos), r.enManos > 0 ? C.verde : "var(--wf-muted)"]] : [["Gastado", fm(r.gastado), C.rojo]]).map(([k, v, col]) => (
            <div key={k} style={{ background: "var(--wf-hover)", borderRadius: 12, padding: "8px 9px" }}><div style={{ ...etiqueta, fontSize: 10 }}>{k}</div><b style={{ fontSize: 15, color: col }}>{v}</b></div>
          ))}
        </div>
        {r.origenes.map((o) => (
          <div key={o.clave} style={{ fontSize: 12.5, color: "var(--wf-muted)", marginTop: 6 }}>
            {o.cajaId ? `De ${nombreCaja(o.cajaId)}: ${fm(o.puso)}${o.devuelto ? ` · ya se devolvieron ${fm(o.devuelto)}` : ""}`
              : `Lo puso ${o.persona}: ${fm(o.puso)}${o.devuelto + o.reembolsado ? ` · ya se le devolvieron ${fm(o.devuelto + o.reembolsado)}` : ""}${o.puedeVolver > 0 ? ` · se le debe ${fm(o.puedeVolver)}` : ""}`}
          </div>
        ))}
        {r.gastos.length > 0 && <div style={{ ...etiqueta, marginTop: 12 }}>Gastos</div>}
        {r.gastos.map((g) => (
          <button key={g.id} onClick={() => setVentana({ tipo: "gastoVer", gasto: g })} style={fila}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>{g.recibo_path && <Paperclip size={13} color="var(--wf-muted)" />}<span style={{ overflowWrap: "anywhere" }}>{g.descripcion}<small style={sub}>{g.de_la_venta ? "De lo que entró de la venta" : "Del dinero para invertir"}</small></span></span>
            <b style={{ color: C.rojo, whiteSpace: "nowrap" }}>− {fm(g.monto)}</b>
          </button>
        ))}
        {r.movimientos.length > 0 && <div style={{ ...etiqueta, marginTop: 12 }}>Recibos</div>}
        {r.movimientos.slice().sort((a, b) => (b.numero || 0) - (a.numero || 0)).map((e) => (
          <button key={e.id} onClick={() => setVentana({ tipo: "recibo", entrega: e })} style={fila}>
            <span>{TITULO_RECIBO[e.tipo]}<small style={sub}>No. {e.numero} · {e.de_nombre} → {e.para_nombre}</small></span>
            <b style={{ whiteSpace: "nowrap" }}>{fm(e.monto)}</b>
          </button>
        ))}
        <div style={{ marginTop: 10, padding: "9px 10px", borderRadius: 10, background: "var(--wf-hover)", fontSize: 13, lineHeight: 1.6 }}>
          Entró de la venta: <b>{fm(r.entro)}</b><br />
          Gastado: <b>{fm(r.gastado + r.ingredientes)}</b><br />
          Ganancia: <b style={{ color: r.ganancia >= 0 ? C.verde : C.rojo }}>{fm(r.ganancia)}</b>
        </div>
      </>)}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
        <button onClick={() => setVentana({ tipo: "recibir" })} style={{ ...chip(false), display: "flex", alignItems: "center", gap: 4 }}><Plus size={13} /> {r.invertido > 0 ? "Recibir más para invertir" : "Recibir dinero para invertir"}</button>
        <button onClick={() => setVentana({ tipo: "gasto" })} style={{ ...chip(true), display: "flex", alignItems: "center", gap: 4 }}><Receipt size={13} /> Anotar gasto</button>
        {r.enManos > 0 && devolubles.length > 0 && <button onClick={() => setVentana({ tipo: "devolver" })} style={{ ...chip(false), display: "flex", alignItems: "center", gap: 4 }}><Undo2 size={13} /> Devolver lo que sobró</button>}
        {r.enManos === 0 && r.seDebe.map((o) => <button key={o.clave} onClick={() => setVentana({ tipo: "reembolso", origen: o })} style={{ ...chip(false), display: "flex", alignItems: "center", gap: 4 }}><Undo2 size={13} /> Devolverle a {o.persona} · {fm(o.puedeVolver)}</button>)}
      </div>
      {hayAlgo && <div style={{ marginTop: 10 }}><BotonesPdf nombre={`Resumen ${venta.nombre}.pdf`} armar={() => pdfResumenVenta({ ...pdfBase, venta, caja, resumen: r, nombreCaja })} /></div>}

      {ventana?.tipo === "recibir" && <VentanaRecibirInversion venta={venta} caja={caja} cajas={cajas} moneda={moneda} recibe={venta.encargado_id && venta.encargado_id !== miId ? miembros.find((m) => m.id === venta.encargado_id)?.nombre : null} onCerrar={() => setVentana(null)} onListo={listo} />}
      {ventana?.tipo === "gasto" && <VentanaGasto venta={venta} caja={caja} iglesiaId={iglesiaId} moneda={moneda} sobra={r.enManos} onCerrar={() => setVentana(null)} onListo={() => listo(null)} />}
      {ventana?.tipo === "devolver" && <VentanaDevolver venta={venta} origenes={devolubles} enManos={r.enManos} nombreCaja={nombreCaja} moneda={moneda} onCerrar={() => setVentana(null)} onListo={listo} />}
      {ventana?.tipo === "reembolso" && <VentanaReembolso venta={venta} caja={caja} origen={ventana.origen} moneda={moneda} onCerrar={() => setVentana(null)} onListo={listo} />}
      {ventana?.tipo === "gastoVer" && <VentanaVerGasto gasto={ventana.gasto} moneda={moneda} puedoAnular={soyLider || ventana.gasto.creado_por === miId} onCerrar={() => setVentana(null)} onListo={() => listo(null)} />}
      {ventana?.tipo === "recibo" && (
        <ModalShell title={TITULO_RECIBO[ventana.entrega.tipo]} icon={Check} color={C.verde} onClose={() => setVentana(null)}>
          <p style={{ fontSize: 14, margin: "0 0 4px" }}><b>{ventana.entrega.de_nombre}</b> entregó <b>{fm(ventana.entrega.monto)}</b> a <b>{ventana.entrega.para_nombre}</b>.</p>
          <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "0 0 14px" }}>Recibo No. {ventana.entrega.numero}{ventana.entrega.anulada_en ? " · ANULADO" : ""}</p>
          {ventana.entrega.nota && <p style={{ fontSize: 13, margin: "-8px 0 14px", fontStyle: "italic" }}>{ventana.entrega.nota}</p>}
          <BotonesPdf nombre={`Recibo ${ventana.entrega.numero}.pdf`} armar={() => pdfReciboEntrega({ ...pdfBase, entrega: ventana.entrega, venta, caja: ventana.entrega.origen_caja_id ? { nombre: nombreCaja(ventana.entrega.origen_caja_id) } : caja })} />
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

// Dos firmas: la de quien entrega y la de quien recibe.
export function DosFirmas({ entrega, recibe, firmaEntrega, firmaRecibe, setFirmaEntrega, setFirmaRecibe }) {
  return (<>
    <label style={lbl}>Firma de quien entrega{entrega ? `: ${entrega}` : ""}</label>
    <Firma valor={firmaEntrega} onCambiar={setFirmaEntrega} etiquetaAria="Firma de quien entrega" />
    <label style={lbl}>Firma de quien recibe{recibe ? `: ${recibe}` : ""}</label>
    <Firma valor={firmaRecibe} onCambiar={setFirmaRecibe} etiquetaAria="Firma de quien recibe" />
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

function VentanaRecibirInversion({ venta, caja, cajas, moneda, recibe, onCerrar, onListo }) {
  const [monto, setMonto] = useState("");
  // Solo las cajas que maneja quien anota (Eldin, 2026-12-18: nadie más le baja a la Caja general).
  const permitidas = cajas.filter((c) => c.puedo_sacar !== false);
  const [origen, setOrigen] = useState(permitidas.find((c) => c.id === caja?.id)?.id || permitidas[0]?.id || "persona"); // id de caja o "persona"
  const [de, setDe] = useState("");
  const [nota, setNota] = useState("");
  const [firma, setFirma] = useState(null);
  const [firma2, setFirma2] = useState(null);
  const { trabajando, error, enviar } = useEnvio();
  const opciones = permitidas;
  const persona = origen === "persona";
  return (
    <ModalShell title="Recibir dinero para invertir" icon={Coins} color={C.azul} onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <label style={lbl}>¿Cuánto te dan?</label>
        <CampoMonto moneda={moneda} valor={monto} onCambiar={setMonto} autoFocus />
        <label style={lbl}>¿De dónde sale?</label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {opciones.map((c) => <button key={c.id} onClick={() => setOrigen(c.id)} style={chip(origen === c.id)}>{c.nombre}</button>)}
          <button onClick={() => setOrigen("persona")} style={chip(persona)}>Lo pone un hermano</button>
        </div>
        <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 6, lineHeight: 1.5 }}>
          {persona ? "Lo que se gaste de su dinero se le devuelve después de la caja de la venta." : "Sale como gasto de esa caja. Lo que sobre se le devuelve."}
          {!permitidas.length && " Si el dinero sale de una caja de la iglesia, lo anota el tesorero desde su teléfono."}
        </div>
        <label style={lbl}>{persona ? "¿Quién lo pone?" : "¿Quién te lo entrega?"}</label>
        <input value={de} onChange={(e) => setDe(e.target.value.slice(0, 80))} placeholder={persona ? "Nombre del hermano" : "Nombre del tesorero"} style={inputStyle} />
        <Detalles valor={nota} onCambiar={setNota} ejemplo="Ej.: Para comprar pollo y arroz" />
        <DosFirmas entrega={de.trim()} recibe={recibe || "tú"} firmaEntrega={firma} firmaRecibe={firma2} setFirmaEntrega={setFirma} setFirmaRecibe={setFirma2} />
      </div>
      <Pie error={error} trabajando={trabajando} texto="Guardar y dar recibo" onClick={() => enviar(
        () => !(leerMonto(monto) > 0) ? "Escribe cuánto te dan" : !de.trim() ? (persona ? "Escribe quién lo pone" : "Escribe quién te lo entrega") : !firma ? "Falta la firma de quien entrega" : !firma2 ? (recibe ? `Falta la firma de ${recibe}` : "Falta tu firma (quien recibe)") : null,
        () => recibirInversion({ ventaId: venta.id, monto, cajaId: persona ? null : origen, de: de.trim(), firma, firma2, nota: nota.trim() }), onListo)} />
    </ModalShell>
  );
}

function VentanaGasto({ venta, caja, iglesiaId, moneda, sobra, onCerrar, onListo }) {
  // "inversion" | "venta" | "dos" (parte y parte: primero lo que sobra del dinero para invertir, el resto de la venta)
  const [con, setCon] = useState(sobra > 0 ? "inversion" : "venta");
  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [archivo, setArchivo] = useState(null);
  const fotoRef = useRef(null);
  const { trabajando, error, enviar } = useEnvio();
  const fm = (v) => formatoMonto(v, moneda);
  const cuanto = leerMonto(monto) || 0;
  const pasaSobra = con === "inversion" && cuanto > sobra;
  const partes = dividirGasto(cuanto, sobra);
  return (
    <ModalShell title="Anotar gasto de la venta" icon={Receipt} color={C.rojo} onClose={onCerrar}>
      <label style={lbl}>¿Qué se compró?</label>
      <input value={descripcion} onChange={(e) => setDescripcion(e.target.value.slice(0, 120))} placeholder="Ej.: Pollo, arroz y tortillas" style={inputStyle} autoFocus />
      <label style={lbl}>¿Cuánto costó?</label>
      <CampoMonto moneda={moneda} valor={monto} onCambiar={setMonto} />
      {sobra > 0 ? (<>
        <label style={lbl}>¿Con qué dinero se pagó?</label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <button onClick={() => setCon("inversion")} style={chip(con === "inversion")}>Del dinero para invertir · quedan {fm(sobra)}</button>
          <button onClick={() => setCon("venta")} style={chip(con === "venta")}>De lo que entró de la venta</button>
          <button onClick={() => setCon("dos")} style={chip(con === "dos")}>De los dos</button>
        </div>
      </>) : null}
      {con === "venta" && <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 6 }}>Sale como gasto de la caja {caja?.nombre || "de la venta"}.</div>}
      {con === "dos" && <div style={{ fontSize: 12.5, marginTop: 8, padding: "8px 10px", borderRadius: 10, background: "var(--wf-hover)", lineHeight: 1.6 }}>
        {cuanto > 0 ? <>Del dinero para invertir: <b>{fm(partes.deInversion)}</b><br />De lo que entró de la venta: <b>{fm(partes.deVenta)}</b> (gasto de la caja {caja?.nombre || "de la venta"})</> : `Primero se usa lo que sobra del dinero para invertir (${fm(sobra)}) y el resto sale de lo que entró de la venta.`}
      </div>}
      {pasaSobra && <div style={{ fontSize: 12.5, color: C.rojo, marginTop: 8 }}>Del dinero para invertir solo quedan {fm(sobra)}. <button onClick={() => setCon("dos")} style={{ background: "none", border: "none", padding: 0, color: "var(--wf-brand-accent)", fontWeight: 700, cursor: "pointer", fontFamily: "inherit", fontSize: 12.5 }}>Pagar con los dos</button></div>}
      <label style={lbl}>Foto de la factura (opcional)</label>
      <input ref={fotoRef} type="file" accept="image/*,application/pdf" capture="environment" style={{ display: "none" }} onChange={(e) => setArchivo(e.target.files?.[0] || null)} />
      <button onClick={() => fotoRef.current?.click()} style={{ ...addBtnStyle, justifyContent: "center", border: "2px dashed var(--wf-border)", boxShadow: "none", padding: 14 }}>
        {archivo ? <><Paperclip size={15} /> {archivo.name.slice(0, 30)}</> : <><Camera size={15} /> Tomar foto o subir</>}
      </button>
      <Pie error={error} trabajando={trabajando} texto="Guardar gasto" onClick={() => enviar(
        () => !descripcion.trim() ? "Escribe qué se compró" : !(cuanto > 0) ? "Escribe cuánto costó" : pasaSobra ? `Del dinero para invertir solo quedan ${fm(sobra)}. Elige "De los dos".` : null,
        async () => anotarGastoVenta({ iglesiaId, ventaId: venta.id, descripcion, monto, deLaVenta: con === "venta", sobraParaDividir: con === "dos" ? sobra : null, archivo: archivo ? await achicarFoto(archivo) : null }), onListo)} />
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

function VentanaDevolver({ venta, origenes, enManos, nombreCaja, moneda, onCerrar, onListo }) {
  const [clave, setClave] = useState(origenes[0]?.clave);
  const o = origenes.find((x) => x.clave === clave) || origenes[0];
  const maximo = (x) => Math.min(enManos, x.cajaId ? x.puso - x.devuelto : x.puedeVolver);
  const [monto, setMonto] = useState(String(maximo(o)));
  const [para, setPara] = useState(o?.persona || "");
  const [nota, setNota] = useState("");
  const [firma, setFirma] = useState(null);
  const [firma2, setFirma2] = useState(null);
  const { trabajando, error, enviar } = useEnvio();
  const elegir = (x) => { setClave(x.clave); setMonto(String(maximo(x))); setPara(x.persona || ""); };
  return (
    <ModalShell title="Devolver lo que sobró" icon={Undo2} color={C.verde} onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <div style={{ fontSize: 13, color: "var(--wf-muted)" }}>Sobran {formatoMonto(enManos, moneda)} del dinero para invertir.</div>
        {origenes.length > 1 && (<>
          <label style={lbl}>¿A quién se devuelve?</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{origenes.map((x) => <button key={x.clave} onClick={() => elegir(x)} style={chip(x.clave === o.clave)}>{x.cajaId ? nombreCaja(x.cajaId) : x.persona}</button>)}</div>
        </>)}
        <div style={{ fontSize: 12.5, marginTop: 8 }}>{o.cajaId ? <>Vuelve a <b>{nombreCaja(o.cajaId)}</b> como ingreso.</> : <>Se le devuelve a <b>{o.persona}</b>.</>}</div>
        <label style={lbl}>¿Cuánto devuelves?</label>
        <CampoMonto moneda={moneda} valor={monto} onCambiar={setMonto} />
        {o.cajaId && (<>
          <label style={lbl}>¿Quién recibe?</label>
          <input value={para} onChange={(e) => setPara(e.target.value.slice(0, 80))} placeholder="Nombre del tesorero" style={inputStyle} />
        </>)}
        <Detalles valor={nota} onCambiar={setNota} ejemplo="Ej.: Sobró del dinero para el mercado" />
        <DosFirmas entrega="tú" recibe={para.trim()} firmaEntrega={firma} firmaRecibe={firma2} setFirmaEntrega={setFirma} setFirmaRecibe={setFirma2} />
      </div>
      <Pie error={error} trabajando={trabajando} texto="Guardar y dar recibo" onClick={() => enviar(
        () => !(leerMonto(monto) > 0) ? "Escribe cuánto devuelves" : !para.trim() ? "Escribe quién recibe" : !firma ? "Falta tu firma (quien entrega)" : !firma2 ? "Falta la firma de quien recibe" : null,
        () => devolverInversion({ ventaId: venta.id, monto, cajaId: o.cajaId, para: para.trim(), firma, firma2, nota: nota.trim() }), onListo)} />
    </ModalShell>
  );
}

function VentanaReembolso({ venta, caja, origen, moneda, onCerrar, onListo }) {
  const [monto, setMonto] = useState(String(origen.puedeVolver));
  const [nota, setNota] = useState("");
  const [firma, setFirma] = useState(null);
  const [firma2, setFirma2] = useState(null);
  const { trabajando, error, enviar } = useEnvio();
  return (
    <ModalShell title={`Devolverle a ${origen.persona}`} icon={Undo2} color={C.verde} onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <div style={{ fontSize: 13, color: "var(--wf-muted)", lineHeight: 1.5 }}>{origen.persona} puso dinero de su bolsa y se le deben {formatoMonto(origen.puedeVolver, moneda)}. Sale de la caja {caja?.nombre || "de la venta"} (de lo que entró de la venta).</div>
        <label style={lbl}>¿Cuánto le devuelves?</label>
        <CampoMonto moneda={moneda} valor={monto} onCambiar={setMonto} />
        <Detalles valor={nota} onCambiar={setNota} ejemplo="Ej.: Lo que puso para las tortillas" />
        <DosFirmas entrega="tú" recibe={origen.persona} firmaEntrega={firma} firmaRecibe={firma2} setFirmaEntrega={setFirma} setFirmaRecibe={setFirma2} />
      </div>
      <Pie error={error} trabajando={trabajando} texto="Guardar y dar recibo" onClick={() => enviar(
        () => !(leerMonto(monto) > 0) ? "Escribe cuánto le devuelves" : !firma ? "Falta tu firma (quien entrega)" : !firma2 ? `Falta la firma de ${origen.persona}` : null,
        () => reembolsarInversion({ ventaId: venta.id, monto, para: origen.persona, firma, firma2, nota: nota.trim() }), onListo)} />
    </ModalShell>
  );
}
