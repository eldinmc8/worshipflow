import { useState } from "react";
import { Church, Check } from "lucide-react";
import { ModalShell, inputStyle, addBtnStyle, primaryBtn } from "../pantallas/compartido.jsx";
import { formatoMonto, leerMonto, resumenInversion, diezmoDeVenta, pagarDiezmo, anularEntrega } from "../lib/finanzas.js";
import { pdfReciboEntrega } from "../lib/finanzasPdf.js";
import { BotonesPdf, C } from "./FinanzasPiezas.jsx";
import { AnularBoton, CampoMonto, Detalles, DosFirmas, useEnvio, Pie } from "./FinanzasInversion.jsx";

// Diezmo de una venta (Eldin, 2026-12-18): la iglesia dice en el engrane de Finanzas si da diezmo de las ventas
// (de la ganancia o de lo vendido). Aquí se ve cuánto le toca a esta venta y quien maneja la caja lo pasa a la
// Caja general con dos firmas y recibo (sale de la caja del grupo y entra a la Caja general).

const etiqueta = { fontSize: 11, color: "var(--wf-muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 };
const lbl = { display: "block", fontSize: 12, color: "var(--wf-muted)", margin: "12px 0 5px", fontWeight: 600 };
const sub = { display: "block", color: "var(--wf-muted)", fontSize: 11.5, marginTop: 1 };
const fila = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "10px 0", fontSize: 14, width: "100%", background: "none", border: "none", borderBottom: "1px solid var(--wf-divider)", textAlign: "left", fontFamily: "inherit", color: "inherit", cursor: "pointer" };

export const textoModoDiezmo = (d) => `${d.pct} % ${d.modo === "vendido" ? "de lo vendido" : "de la ganancia"}`;

export function TarjetaDiezmo({ venta, datos, cobrado = 0, caja, moneda, pdfBase, diezmo, soyLider, onCambio }) {
  const [ventana, setVentana] = useState(null); // { tipo: "pagar" } | { tipo: "recibo", entrega }
  const fm = (v) => formatoMonto(v, moneda);
  if (!diezmo || caja?.tipo === "general") return null;
  const inv = resumenInversion(venta, datos.entregas, datos.gastos, cobrado);
  const d = diezmoDeVenta(venta, datos.entregas, inv, diezmo);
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
      {d.pagos.length > 0 && <div style={{ ...etiqueta, marginTop: 12 }}>Recibos</div>}
      {datos.entregas.filter((e) => e.venta_id === venta.id && e.tipo === "diezmo").sort((a, b) => (b.numero || 0) - (a.numero || 0)).map((e) => (
        <button key={e.id} onClick={() => setVentana({ tipo: "recibo", entrega: e })} style={{ ...fila, opacity: e.anulada_en ? 0.5 : 1 }}>
          <span><span style={{ textDecoration: e.anulada_en ? "line-through" : "none" }}>Diezmo a la Caja general</span><small style={sub}>No. {e.numero} · {e.de_nombre} → {e.para_nombre}{e.anulada_en ? " · anulado" : ""}</small></span>
          <b style={{ whiteSpace: "nowrap" }}>{fm(e.monto)}</b>
        </button>
      ))}
      {soyLider && d.falta > 0 && (
        <button onClick={() => setVentana({ tipo: "pagar" })} style={{ ...primaryBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 10, padding: 11 }}>
          <Church size={15} /> Pasar a la Caja general · {fm(d.falta)}
        </button>
      )}

      {ventana?.tipo === "pagar" && <VentanaPagarDiezmo venta={venta} caja={caja} falta={d.falta} moneda={moneda} onCerrar={() => setVentana(null)} onListo={listo} />}
      {ventana?.tipo === "recibo" && (
        <ModalShell title="Diezmo de la venta" icon={Check} color={C.verde} onClose={() => setVentana(null)}>
          <p style={{ fontSize: 14, margin: "0 0 4px" }}><b>{ventana.entrega.de_nombre}</b> entregó <b>{fm(ventana.entrega.monto)}</b> a <b>{ventana.entrega.para_nombre}</b> para la Caja general.</p>
          <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "0 0 14px" }}>Recibo No. {ventana.entrega.numero}{ventana.entrega.anulada_en ? " · ANULADO" : ""}</p>
          {ventana.entrega.nota && <p style={{ fontSize: 13, margin: "-8px 0 14px", fontStyle: "italic" }}>{ventana.entrega.nota}</p>}
          <BotonesPdf nombre={`Recibo ${ventana.entrega.numero} - Diezmo.pdf`} armar={() => pdfReciboEntrega({ ...pdfBase, entrega: ventana.entrega, venta, caja })} />
          {soyLider && !ventana.entrega.anulada_en && <AnularBoton texto="Anular este recibo" onAnular={async (motivo) => { await anularEntrega(ventana.entrega.id, motivo); listo(null); }} />}
          <button onClick={() => setVentana(null)} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 8 }}>Listo</button>
        </ModalShell>
      )}
    </div>
  );
}

function VentanaPagarDiezmo({ venta, caja, falta, moneda, onCerrar, onListo }) {
  const [monto, setMonto] = useState(String(falta));
  const [recibe, setRecibe] = useState("");
  const [nota, setNota] = useState("");
  const [firma, setFirma] = useState(null);
  const [firma2, setFirma2] = useState(null);
  const { trabajando, error, enviar } = useEnvio();
  return (
    <ModalShell title="Pasar el diezmo" icon={Church} color={C.verde} onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <div style={{ fontSize: 13, color: "var(--wf-muted)", lineHeight: 1.5 }}>Sale de la caja {caja?.nombre || "de la venta"} y entra a la Caja general como "Diezmo de ventas".</div>
        <label style={lbl}>¿Cuánto es?</label>
        <CampoMonto moneda={moneda} valor={monto} onCambiar={setMonto} />
        <label style={lbl}>¿Quién lo recibe?</label>
        <input value={recibe} onChange={(e) => setRecibe(e.target.value.slice(0, 80))} placeholder="Ej.: el tesorero de la iglesia" style={inputStyle} />
        <Detalles valor={nota} onCambiar={setNota} ejemplo={`Ej.: Diezmo de ${venta.nombre}`} />
        <DosFirmas entrega="tú" recibe={recibe.trim()} firmaEntrega={firma} firmaRecibe={firma2} setFirmaEntrega={setFirma} setFirmaRecibe={setFirma2} />
      </div>
      <Pie error={error} trabajando={trabajando} texto="Guardar y dar recibo" onClick={() => enviar(
        () => !(leerMonto(monto) > 0) ? "Escribe cuánto es el diezmo" : !recibe.trim() ? "Escribe quién lo recibe" : !firma ? "Falta tu firma (quien entrega)" : !firma2 ? "Falta la firma de quien recibe" : null,
        () => pagarDiezmo({ ventaId: venta.id, monto, recibe: recibe.trim(), firma, firma2, nota: nota.trim() }), onListo)} />
    </ModalShell>
  );
}
