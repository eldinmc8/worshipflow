import { useState } from "react";
import { Church } from "lucide-react";
import { ModalShell, inputStyle, primaryBtn } from "../pantallas/compartido.jsx";
import {
  formatoMonto, leerMonto, resumenInversion, diezmoDeVenta, textoModoDiezmo, ponerDiezmo, pagarDiezmo, ventaSinDiezmo, quienTiene, quienesReciben, personaPorNombre, porEntregarAlTesorero,
} from "../lib/finanzas.js";
import { C, chip, ElegirPersona, faltaFirma, FirmasDeEntrega, useFirmas } from "./FinanzasPiezas.jsx";
import { CampoMonto, Detalles, useEnvio, Pie } from "./FinanzasInversion.jsx";
import { VentanaReciboEntrega } from "./FinanzasEntregas.jsx";

// Diezmo de las ventas (Eldin, 2026-12-18; a la vista y con interruptor desde 2026-12-23). La iglesia lo activa una vez
// (tarjeta de Ventas o el engrane) y dice si es de la ganancia o de lo vendido. Cada venta muestra cuánto le toca y se pasa
// a la Caja general con dos firmas y recibo: aparte, o incluido al entregarle el dinero al tesorero (VentanaEntregar).

const etiqueta = { fontSize: 11, color: "var(--wf-muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 };
const lbl = { display: "block", fontSize: 12, color: "var(--wf-muted)", margin: "12px 0 5px", fontWeight: 600 };
const sub = { display: "block", color: "var(--wf-muted)", fontSize: 11.5, marginTop: 1 };
const fila = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "10px 0", fontSize: 14, width: "100%", background: "none", border: "none", borderBottom: "1px solid var(--wf-divider)", textAlign: "left", fontFamily: "inherit", color: "inherit", cursor: "pointer" };
const enlace = { background: "none", border: "none", padding: "8px 0 0", color: "var(--wf-brand-accent)", fontWeight: 700, fontSize: 12.5, cursor: "pointer", fontFamily: "inherit" };

// ---------- Activar o cambiar el diezmo de las ventas ----------
// terminadas = cuántas ventas ya terminaron sin dar diezmo (al activarlo se pregunta si también cuentan).
export function VentanaDiezmoVentas({ diezmo, terminadas = 0, moneda, v2, onCerrar, onListo }) {
  const activo = diezmo.modo !== "no";
  const [si, setSi] = useState(true);
  const [modo, setModo] = useState(activo ? diezmo.modo : "ganancia");
  const [pct, setPct] = useState(String(diezmo.pct || 10));
  const [anteriores, setAnteriores] = useState(false);
  const { trabajando, error, enviar } = useEnvio();
  const fm = (v) => formatoMonto(v, moneda);
  const p = Number(pct) || 0;
  const pregunta = !activo && si && terminadas > 0;
  return (
    <ModalShell title="Diezmo de las ventas" icon={Church} color={C.verde} onClose={onCerrar}>
      <label style={{ ...lbl, marginTop: 0 }}>¿La iglesia da diezmo de lo que vende?</label>
      <div style={{ display: "flex", gap: 6 }}>
        <button type="button" aria-pressed={si} onClick={() => setSi(true)} style={chip(si)}>Sí</button>
        <button type="button" aria-pressed={!si} onClick={() => setSi(false)} style={chip(!si)}>No</button>
      </div>
      {si && (<>
        <label style={lbl}>¿De qué se saca?</label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {[["ganancia", "De la ganancia"], ["vendido", "De todo lo vendido"]].map(([v, t]) => <button key={v} type="button" aria-pressed={modo === v} onClick={() => setModo(v)} style={chip(modo === v)}>{t}</button>)}
        </div>
        <label style={lbl}>¿Qué porcentaje?</label>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14 }}>
          <input inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value.replace(/[^0-9.]/g, "").slice(0, 5))} aria-label="Porcentaje del diezmo" style={{ ...inputStyle, width: 70, textAlign: "center", fontWeight: 700 }} /> %
        </div>
        <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 12, background: "var(--wf-hover)", fontSize: 13, lineHeight: 1.55 }}>
          Ejemplo: se vendieron {fm(500)} y se gastaron {fm(200)} en compras. El diezmo es <b>{fm(((modo === "vendido" ? 500 : 300) * p) / 100)}</b>.
        </div>
        <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "10px 0 0", lineHeight: 1.5 }}>Cada venta dice cuánto le toca. {v2 ? "Al entregarle el dinero al tesorero se incluye con un toque y entra" : "Desde ahí se pasa"} a la Caja general, con recibo.</p>
        {pregunta && (<>
          <label style={lbl}>{terminadas === 1 ? "Ya hay 1 venta terminada" : `Ya hay ${terminadas} ventas terminadas`} que no dieron diezmo. ¿También cuentan?</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <button type="button" aria-pressed={!anteriores} onClick={() => setAnteriores(false)} style={chip(!anteriores)}>No, solo de ahora en adelante</button>
            <button type="button" aria-pressed={anteriores} onClick={() => setAnteriores(true)} style={chip(anteriores)}>Sí, también esas</button>
          </div>
        </>)}
      </>)}
      {!si && activo && <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "10px 0 0", lineHeight: 1.5 }}>Las ventas dejan de pedir diezmo. Lo que ya se pasó a la Caja general se queda igual.</p>}
      <Pie error={error} trabajando={trabajando} texto={!si ? "Guardar" : activo ? "Guardar cambios" : "Activar diezmo de las ventas"} onClick={() => enviar(
        () => si && !(p > 0 && p <= 100) ? "El porcentaje debe ser entre 1 y 100" : null,
        () => ponerDiezmo(si ? modo : "no", si ? p : diezmo.pct || 10, { anteriores: pregunta ? anteriores : true }), onListo)} />
    </ModalShell>
  );
}

// ---------- El diezmo de una venta ----------
export function TarjetaDiezmo({ venta, datos, cobrado = 0, caja, diezmo, soyLider, fin, onCambio }) {
  const [ventana, setVentana] = useState(null); // { tipo: "pagar" } | { tipo: "recibo", entrega }
  const [error, setError] = useState(null);
  const fm = (v) => formatoMonto(v, fin.moneda);
  if (!diezmo || caja?.tipo === "general") return null;
  const inv = resumenInversion(venta, datos.entregas, datos.gastos, cobrado);
  const d = diezmoDeVenta(venta, datos.entregas, inv, diezmo);
  const cambiarSin = async (sin) => { setError(null); try { await ventaSinDiezmo(venta.id, sin); onCambio?.(); } catch (e) { setError(e.message); } };
  const puedoQuitar = fin.v2 && soyLider;
  const recibos = datos.entregas.filter((e) => e.venta_id === venta.id && e.tipo === "diezmo").sort((a, b) => (b.numero || 0) - (a.numero || 0));
  if (venta.sin_diezmo && diezmo.modo !== "no" && d.pagado <= 0) return (
    <div style={{ marginTop: 14, fontSize: 12.5, color: "var(--wf-muted)" }}>Esta venta no da diezmo.{puedoQuitar && <button onClick={() => cambiarSin(false)} style={{ ...enlace, padding: "0 0 0 6px" }}>Que sí dé</button>}
      {error && <div style={{ color: C.rojo }}>{error}</div>}</div>
  );
  if (!d.aplica || (d.base <= 0 && d.pagado <= 0)) return null;
  const listo = (entrega) => { onCambio?.(); setVentana(entrega ? { tipo: "recibo", entrega } : null); };

  return (
    <div style={{ marginTop: 16, padding: "12px 12px 10px", borderRadius: 14, border: "1px solid var(--wf-divider)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}><Church size={15} color={C.verde} /><span style={{ ...etiqueta, color: "var(--wf-text-2)" }}>Diezmo de la venta</span></div>
      {d.modo !== "no" && (
        <div style={{ marginTop: 8, padding: "9px 10px", borderRadius: 10, background: "var(--wf-hover)", fontSize: 13, lineHeight: 1.6 }}>
          {d.modo === "vendido" ? "Vendido" : "Ganancia"}: <b>{fm(d.base)}</b><br />
          Diezmo ({textoModoDiezmo(d)}): <b>{fm(d.toca)}</b>
          {d.pagado > 0 && <><br />Ya se pasó a la Caja general: <b style={{ color: C.verde }}>{fm(d.pagado)}</b></>}
          {d.falta > 0 ? <><br />Falta pasar: <b style={{ color: "var(--wf-brand-accent)" }}>{fm(d.falta)}</b></> : d.toca > 0 && <><br /><b style={{ color: C.verde }}>✓ Diezmo completo</b></>}
        </div>
      )}
      {venta.estado === "abierta" && d.falta > 0 && <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 6 }}>La venta sigue abierta: si entra más dinero o hay más gastos, el diezmo cambia.</div>}
      {recibos.map((e) => (
        <button key={e.id} onClick={() => setVentana({ tipo: "recibo", entrega: e })} style={{ ...fila, opacity: e.anulada_en ? 0.5 : 1 }}>
          <span><span style={{ textDecoration: e.anulada_en ? "line-through" : "none" }}>Diezmo a la Caja general</span><small style={sub}>No. {e.numero} · {e.de_nombre} → {e.para_nombre}{e.anulada_en ? " · anulado" : ""}</small></span>
          <b style={{ whiteSpace: "nowrap" }}>{fm(e.monto)}</b>
        </button>
      ))}
      {(soyLider || fin.v2) && d.falta > 0 && (
        <button onClick={() => setVentana({ tipo: "pagar" })} style={{ ...primaryBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 10, padding: 11, ...(fin.v2 ? { background: "var(--wf-hover)", color: "var(--wf-heading)" } : {}) }}>
          <Church size={15} /> <span>{fin.v2 ? "Pasarlo aparte" : "Pasar"} a la Caja general · <span style={{ whiteSpace: "nowrap" }}>{fm(d.falta)}</span></span>
        </button>
      )}
      {puedoQuitar && d.pagado <= 0 && d.falta > 0 && <button onClick={() => cambiarSin(true)} style={{ ...enlace, color: "var(--wf-muted)", fontWeight: 600 }}>Esta venta no da diezmo</button>}
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 6 }}>{error}</div>}

      {ventana?.tipo === "pagar" && <VentanaPagarDiezmo venta={venta} caja={caja} falta={d.falta} quien={quienTiene(venta, datos.entregas, { entregado: porEntregarAlTesorero(venta, datos.entregas, datos.gastos) < d.falta })} fin={fin} onCerrar={() => setVentana(null)} onListo={listo} />}
      {ventana?.tipo === "recibo" && <VentanaReciboEntrega entrega={ventana.entrega} venta={venta} fin={fin} puedoAnular={soyLider} onCerrar={() => setVentana(null)} onCambio={onCambio} />}
    </div>
  );
}

function VentanaPagarDiezmo({ venta, caja, falta, quien, fin, onCerrar, onListo }) {
  const yo = { id: fin.miId, nombre: fin.miembros.find((m) => m.id === fin.miId)?.nombre || "" };
  const entregan = [quien && quien !== yo.nombre && { id: personaPorNombre(fin.miembros, quien)?.id || null, nombre: quien, papel: "tiene el dinero" }, yo].filter((x) => x?.nombre);
  const reciben = quienesReciben({ caja: fin.cajas.find((c) => c.tipo === "general"), tesorero: fin.tesorero, miembros: fin.miembros });
  const [monto, setMonto] = useState(String(falta));
  const [entrega, setEntrega] = useState(fin.v2 ? entregan[0] || yo : yo);
  const [recibe, setRecibe] = useState(reciben[0] || { id: null, nombre: "" });
  const [nota, setNota] = useState("");
  const f = useFirmas(entrega.nombre, recibe.nombre);
  const { trabajando, error, enviar } = useEnvio();
  return (
    <ModalShell title="Pasar el diezmo" icon={Church} color={C.verde} onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <div style={{ fontSize: 13, color: "var(--wf-muted)", lineHeight: 1.5 }}>Sale de la caja {caja?.nombre || "de la venta"} y entra a la Caja general como "Diezmo de ventas".</div>
        <label style={lbl}>¿Cuánto es?</label>
        <CampoMonto moneda={fin.moneda} valor={monto} onCambiar={setMonto} />
        {fin.v2 && (<>
          <label style={lbl}>¿Quién lo entrega?</label>
          <ElegirPersona opciones={entregan} miembros={fin.miembros} miId={fin.miId} valor={entrega} onCambiar={setEntrega} etiquetaAria="Quién entrega el diezmo" />
        </>)}
        <label style={lbl}>¿Quién lo recibe?</label>
        <ElegirPersona opciones={reciben} miembros={fin.miembros} miId={fin.miId} valor={recibe} onCambiar={setRecibe} ejemplo="Ej.: el tesorero de la iglesia" etiquetaAria="Quién recibe el diezmo" />
        <Detalles valor={nota} onCambiar={setNota} ejemplo={`Ej.: Diezmo de ${venta.nombre}`} />
        <FirmasDeEntrega f={f} />
      </div>
      <Pie error={error} trabajando={trabajando} texto="Guardar y dar recibo" onClick={() => enviar(
        () => !(leerMonto(monto) > 0) ? "Escribe cuánto es el diezmo" : !entrega.nombre.trim() ? "Elige quién lo entrega" : !recibe.nombre.trim() ? "Elige quién lo recibe" : faltaFirma(f),
        () => pagarDiezmo({ ventaId: venta.id, monto, recibe: recibe.nombre.trim(), firma: f.firmaEntrega, firma2: f.firmaRecibe, nota: nota.trim(), entrega: fin.v2 ? entrega.nombre.trim() : null }), onListo)} />
    </ModalShell>
  );
}
