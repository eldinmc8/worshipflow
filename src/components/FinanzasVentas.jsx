import { useMemo, useState } from "react";
import { ShoppingBag, Check, HandCoins, Landmark, Plus, Ban, Lock, Unlock, ChevronRight } from "lucide-react";
import { ModalShell, inputStyle, primaryBtn, addBtnStyle } from "../pantallas/compartido.jsx";
import { confirmDialog } from "../lib/confirm.js";
import {
  formatoMonto, leerMonto, resumenVenta, crearVenta, agregarHermano, cerrarVenta, recibirDeHermano, entregarTesorero, anularEntrega,
} from "../lib/finanzas.js";
import { pdfReciboEntrega } from "../lib/finanzasPdf.js";
import { BotonesPdf, Firma, C } from "./FinanzasPiezas.jsx";

// Ventas de los grupos (Eldin, 2026-12-16). Ver "Ventas de grupos" en lib/finanzas.js.
// El hermano NO necesita la app: firma con el dedo en el teléfono del encargado y se le manda el recibo por WhatsApp.

const card = { background: "var(--wf-card)", borderRadius: 16, boxShadow: "0 1px 3px rgba(22,50,79,0.08)", padding: 14, marginBottom: 12 };
const etiqueta = { fontSize: 11, color: "var(--wf-muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 };
const lbl = { display: "block", fontSize: 12, color: "var(--wf-muted)", margin: "12px 0 5px", fontWeight: 600 };
const sub = { display: "block", color: "var(--wf-muted)", fontSize: 11.5, marginTop: 1 };
const pill = (on) => ({ border: "none", borderRadius: 999, padding: "7px 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", background: on ? "var(--wf-brand-accent)" : "var(--wf-hover)", color: on ? "var(--wf-on-brand-accent)" : "var(--wf-text)", fontFamily: "inherit" });
const fila = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "11px 0", fontSize: 14, width: "100%", background: "none", border: "none", borderBottom: "1px solid var(--wf-divider)", textAlign: "left", fontFamily: "inherit", color: "inherit", cursor: "pointer" };
const linkBtn = { background: "none", border: "none", color: "var(--wf-brand-accent)", fontWeight: 700, fontSize: 13.5, padding: "12px 0 2px", cursor: "pointer", fontFamily: "inherit" };
const ordenNombre = (a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es", { sensitivity: "base" });

function Barra({ valor, total, color = C.verde }) {
  const pct = total > 0 ? Math.min(100, (valor / total) * 100) : 0;
  return <div style={{ height: 8, borderRadius: 4, background: "var(--wf-hover)", overflow: "hidden", marginTop: 6 }}><div style={{ width: `${pct}%`, height: "100%", background: color }} /></div>;
}

// ---------- Tarjeta "Ventas" en la portada de Finanzas ----------
export function TarjetaVentas({ datos, cajas, moneda, puedoCrear, onAbrir, onNueva }) {
  const [verCerradas, setVerCerradas] = useState(false);
  const fm = (v) => formatoMonto(v, moneda);
  const nombreCaja = (id) => cajas.find((c) => c.id === id)?.nombre || "";
  const abiertas = datos.ventas.filter((v) => v.estado === "abierta");
  const cerradas = datos.ventas.filter((v) => v.estado !== "abierta");
  const filaVenta = (v) => {
    const r = resumenVenta(v, datos.hermanos, datos.entregas);
    return (
      <button key={v.id} onClick={() => onAbrir(v)} style={{ ...fila, display: "block", opacity: v.estado === "abierta" ? 1 : 0.6 }}>
        <span style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
          <span style={{ minWidth: 0 }}>{v.nombre}<small style={sub}>{nombreCaja(v.caja_id)}{r.hermanos.length ? ` · ${r.hermanos.length} ${r.hermanos.length === 1 ? "hermano" : "hermanos"}` : ""}{v.estado !== "abierta" ? " · cerrada" : ""}</small></span>
          <span style={{ textAlign: "right", whiteSpace: "nowrap" }}><b>{fm(r.juntado)}</b>{r.meta > 0 && <small style={sub}>de {fm(r.meta)}</small>}</span>
        </span>
        {r.meta > 0 && <Barra valor={r.juntado} total={r.meta} />}
      </button>
    );
  };
  return (
    <div style={card}>
      <div style={etiqueta}>Ventas de los grupos</div>
      {!datos.ventas.length && <div style={{ fontSize: 13, color: "var(--wf-muted)", padding: "10px 0 0", lineHeight: 1.5 }}>Por ejemplo, Alabanza vende tamales: a cada hermano le toca una cantidad y cuando entrega el dinero firma en tu teléfono y recibe su recibo.</div>}
      {abiertas.map(filaVenta)}
      {cerradas.length > 0 && (verCerradas ? cerradas.map(filaVenta)
        : <button onClick={() => setVerCerradas(true)} style={{ ...linkBtn, color: "var(--wf-muted)", fontWeight: 600 }}>Ver ventas cerradas ({cerradas.length})</button>)}
      {puedoCrear && <div><button onClick={onNueva} style={linkBtn}>+ Nueva venta</button></div>}
    </div>
  );
}

// ---------- Nueva venta ----------
export function VentanaNuevaVenta({ cajas, miembros, miId, onCerrar, onCreada }) {
  const [nombre, setNombre] = useState("");
  const [cajaId, setCajaId] = useState(cajas.find((c) => c.tipo === "grupo")?.id || cajas[0]?.id);
  const [precio, setPrecio] = useState("");
  const [encargadoId, setEncargadoId] = useState(miId || "");
  const [hermanos, setHermanos] = useState([{ nombre: "", cantidad: "" }]);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const gente = useMemo(() => [...miembros].filter((m) => m.nombre).sort(ordenNombre), [miembros]);
  const cambiar = (i, patch) => setHermanos((hs) => hs.map((h, j) => (j === i ? { ...h, ...patch } : h)));
  const crear = async () => {
    if (!nombre.trim()) { setError("Escribe qué se vende"); return; }
    if (!cajaId) { setError("Elige a qué caja va el dinero"); return; }
    setGuardando(true); setError(null);
    try {
      const lista = hermanos.filter((h) => h.nombre.trim()).map((h) => ({ ...h, usuarioId: gente.find((m) => m.nombre === h.nombre.trim())?.id || null }));
      onCreada(await crearVenta({ cajaId, nombre, precio, encargadoId, hermanos: lista }));
    } catch (e) { setError(e.message); setGuardando(false); }
  };
  return (
    <ModalShell title="Nueva venta" icon={ShoppingBag} color="var(--wf-brand-accent)" onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <label style={{ ...lbl, marginTop: 0 }}>¿Qué se vende?</label>
        <input value={nombre} onChange={(e) => setNombre(e.target.value.slice(0, 80))} placeholder="Ej.: Tamales para el terreno" style={inputStyle} />
        {cajas.length > 1 && (<>
          <label style={lbl}>El dinero va a</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{cajas.map((c) => <button key={c.id} onClick={() => setCajaId(c.id)} style={pill(c.id === cajaId)}>{c.nombre}</button>)}</div>
        </>)}
        <label style={lbl}>Precio de cada uno (opcional)</label>
        <input inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder="Ej.: 10" style={inputStyle} />
        <label style={lbl}>Encargado (recibe el dinero de los hermanos)</label>
        <select value={encargadoId} onChange={(e) => setEncargadoId(e.target.value)} style={inputStyle}>
          <option value="">Nadie por ahora</option>
          {gente.map((m) => <option key={m.id} value={m.id}>{m.nombre}{m.id === miId ? " (yo)" : ""}</option>)}
        </select>
        <label style={lbl}>¿Cuántos le tocan a cada hermano?</label>
        <datalist id="wf-ventas-miembros">{gente.map((m) => <option key={m.id} value={m.nombre} />)}</datalist>
        {hermanos.map((h, i) => (
          <div key={i} style={{ display: "flex", gap: 8, marginBottom: 6 }}>
            <input list="wf-ventas-miembros" value={h.nombre} onChange={(e) => cambiar(i, { nombre: e.target.value.slice(0, 80) })} placeholder="Nombre del hermano" aria-label={`Hermano ${i + 1}`} style={{ ...inputStyle, flex: 1 }} />
            <input inputMode="numeric" value={h.cantidad} onChange={(e) => cambiar(i, { cantidad: e.target.value.replace(/[^\d]/g, "").slice(0, 5) })} placeholder="Cant." aria-label={`Cantidad de ${h.nombre || `hermano ${i + 1}`}`} style={{ ...inputStyle, width: 74, textAlign: "center" }} />
          </div>
        ))}
        <button onClick={() => setHermanos((hs) => [...hs, { nombre: "", cantidad: "" }])} style={{ ...linkBtn, padding: "4px 0" }}>+ Otro hermano</button>
        <div style={{ fontSize: 11.5, color: "var(--wf-muted)", marginTop: 6 }}>Los hermanos no necesitan la app. También puedes agregarlos después.</div>
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      <button onClick={crear} disabled={guardando} style={{ ...primaryBtn, marginTop: 12, padding: 12, opacity: guardando ? 0.6 : 1 }}>{guardando ? "Creando…" : "Crear venta"}</button>
    </ModalShell>
  );
}

// ---------- Una venta: hermanos, recibir dinero, entregar al tesorero ----------
export function VentanaVenta({ venta, datos, caja, miembros, moneda, pdfBase, soyLider, onCerrar, onCambio }) {
  const [paso, setPaso] = useState(null); // { tipo: "recibir", hermano } | { tipo: "tesorero" } | { tipo: "recibo", entrega } | { tipo: "hermano" }
  const [error, setError] = useState(null);
  const [anulando, setAnulando] = useState(null); // id de la entrega
  const [motivo, setMotivo] = useState("");
  const fm = (v) => formatoMonto(v, moneda);
  const r = resumenVenta(venta, datos.hermanos, datos.entregas);
  const abierta = venta.estado === "abierta";
  const entregas = datos.entregas.filter((e) => e.venta_id === venta.id).sort((a, b) => (b.numero || 0) - (a.numero || 0));
  const encargado = miembros.find((m) => m.id === venta.encargado_id)?.nombre;
  const reciboPdf = (entrega) => pdfReciboEntrega({ ...pdfBase, entrega, venta, caja });
  const nombreRecibo = (e) => `Recibo ${e.numero} - ${e.de_nombre}.pdf`;

  const listo = (entrega) => { onCambio(); setPaso({ tipo: "recibo", entrega }); };

  if (paso?.tipo === "recibir") return <VentanaRecibir venta={venta} hermano={paso.hermano} moneda={moneda} onCerrar={() => setPaso(null)} onListo={listo} />;
  if (paso?.tipo === "tesorero") return <VentanaTesorero venta={venta} enManos={r.enManos} moneda={moneda} onCerrar={() => setPaso(null)} onListo={listo} />;
  if (paso?.tipo === "hermano") return <VentanaHermano venta={venta} miembros={miembros} onCerrar={() => setPaso(null)} onListo={() => { onCambio(); setPaso(null); }} />;
  if (paso?.tipo === "recibo") return (
    <ModalShell title={paso.entrega.tipo === "tesorero" ? "Entrega anotada" : "Dinero recibido"} icon={Check} color={C.verde} onClose={() => setPaso(null)}>
      <p style={{ fontSize: 14, margin: "0 0 4px" }}><b>{paso.entrega.de_nombre}</b> entregó <b>{fm(paso.entrega.monto)}</b> a {paso.entrega.para_nombre}.</p>
      <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "0 0 14px" }}>Recibo No. {paso.entrega.numero}{paso.entrega.tipo === "hermano" ? `. Ya está en la caja ${caja?.nombre || ""}.` : "."} Mándaselo por WhatsApp con "Compartir".</p>
      <BotonesPdf nombre={nombreRecibo(paso.entrega)} armar={() => reciboPdf(paso.entrega)} />
      <button onClick={() => setPaso(null)} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 8 }}>Listo</button>
    </ModalShell>
  );

  const anular = async (e) => {
    if (!motivo.trim()) { setError("Escribe por qué se anula"); return; }
    try { await anularEntrega(e.id, motivo.trim()); setAnulando(null); setMotivo(""); setError(null); onCambio(); } catch (x) { setError(x.message); }
  };
  const cambiarEstado = async () => {
    if (abierta && !(await confirmDialog("Ya no se podrá recibir dinero en esta venta. Se puede volver a abrir.", { titulo: "¿Cerrar la venta?", textoConfirmar: "Cerrar venta" }))) return;
    try { await cerrarVenta(venta.id, abierta); onCambio(); } catch (x) { setError(x.message); }
  };

  return (
    <ModalShell title={venta.nombre} icon={ShoppingBag} color="var(--wf-brand-accent)" onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>{caja?.nombre}{venta.precio ? ` · ${fm(venta.precio)} c/u` : ""}{encargado ? ` · Encargado: ${encargado}` : ""}{!abierta ? " · Cerrada" : ""}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 10 }}>
          <div><div style={etiqueta}>Juntado</div><b style={{ fontSize: 24, color: C.verde }}>{fm(r.juntado)}</b></div>
          {r.meta > 0 && <div style={{ textAlign: "right" }}><div style={etiqueta}>Meta</div><b style={{ fontSize: 16 }}>{fm(r.meta)}</b></div>}
        </div>
        {r.meta > 0 && <Barra valor={r.juntado} total={r.meta} />}
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginTop: 10, padding: "8px 10px", borderRadius: 10, background: "var(--wf-hover)" }}>
          <span>En manos del encargado</span><b>{fm(r.enManos)}</b>
        </div>
        {r.alTesorero > 0 && <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 4, textAlign: "right" }}>Ya entregado al tesorero: {fm(r.alTesorero)}</div>}

        <div style={{ ...etiqueta, marginTop: 16 }}>Hermanos {abierta && <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400 }}>· toca uno cuando te entregue</span>}</div>
        {!r.hermanos.length && <div style={{ fontSize: 13, color: "var(--wf-muted)", padding: "10px 0" }}>Todavía no hay hermanos en esta venta.</div>}
        {r.hermanos.map((h) => (
          <button key={h.id} disabled={!abierta} onClick={() => setPaso({ tipo: "recibir", hermano: h })} style={{ ...fila, cursor: abierta ? "pointer" : "default" }}>
            <span style={{ minWidth: 0 }}>{h.nombre}<small style={sub}>{Number(h.cantidad) ? `${Number(h.cantidad)} para vender` : "Sin cantidad"}{h.entrego > 0 ? ` · entregó ${fm(h.entrego)}` : ""}</small></span>
            <span style={{ display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap", fontSize: 13, fontWeight: 700, color: h.completo ? C.verde : h.meta ? "var(--wf-brand-accent)" : "var(--wf-muted)" }}>
              {h.completo ? <><Check size={15} /> Completo</> : h.meta ? `Falta ${fm(h.falta)}` : h.entrego ? fm(h.entrego) : ""}
              {abierta && <ChevronRight size={16} color="var(--wf-muted)" />}
            </span>
          </button>
        ))}
        {abierta && <button onClick={() => setPaso({ tipo: "hermano" })} style={linkBtn}>+ Agregar hermano</button>}

        {entregas.length > 0 && (<>
          <div style={{ ...etiqueta, marginTop: 16 }}>Recibos</div>
          {entregas.map((e) => (<div key={e.id}>
            <div style={{ ...fila, cursor: "default", opacity: e.anulada_en ? 0.5 : 1 }}>
              <span style={{ minWidth: 0 }}>
                <span style={{ textDecoration: e.anulada_en ? "line-through" : "none" }}>{e.tipo === "tesorero" ? `Al tesorero (${e.para_nombre})` : e.de_nombre}</span>
                <small style={sub}>No. {e.numero} · {(e.creado_en || "").slice(0, 10)}{e.anulada_en ? ` · anulado: ${e.motivo_anulacion}` : ""}</small>
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <b style={{ whiteSpace: "nowrap" }}>{fm(e.monto)}</b>
                <button onClick={() => setPaso({ tipo: "recibo", entrega: e })} aria-label={`Recibo ${e.numero}`} style={{ ...pill(false), padding: "5px 9px" }}>PDF</button>
                {soyLider && !e.anulada_en && <button onClick={() => { setAnulando(anulando === e.id ? null : e.id); setMotivo(""); }} aria-label={`Anular recibo ${e.numero}`} style={{ ...pill(false), padding: "5px 7px", color: C.rojo }}><Ban size={13} /></button>}
              </span>
            </div>
            {anulando === e.id && (
              <div style={{ padding: "8px 0" }}>
                <input value={motivo} onChange={(x) => setMotivo(x.target.value.slice(0, 200))} placeholder="¿Por qué se anula? Ej.: contó mal" autoFocus style={inputStyle} />
                <button onClick={() => anular(e)} style={{ ...primaryBtn, background: C.rojo, marginTop: 6, padding: 10 }}>Anular recibo No. {e.numero}</button>
              </div>
            )}
          </div>))}
        </>)}
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      {r.enManos > 0 && <button onClick={() => setPaso({ tipo: "tesorero" })} style={{ ...primaryBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 10, padding: 12 }}><Landmark size={15} /> Entregar al tesorero · {fm(r.enManos)}</button>}
      {soyLider && <button onClick={cambiarEstado} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 8 }}>{abierta ? <><Lock size={14} /> Cerrar venta</> : <><Unlock size={14} /> Volver a abrir</>}</button>}
    </ModalShell>
  );
}

function VentanaRecibir({ venta, hermano, moneda, onCerrar, onListo }) {
  const [monto, setMonto] = useState(hermano.falta ? String(hermano.falta) : "");
  const [firma, setFirma] = useState(null);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState(null);
  const guardar = async () => {
    if (!(leerMonto(monto) > 0)) { setError("Escribe cuánto entregó"); return; }
    if (!firma) { setError(`Falta la firma de ${hermano.nombre}`); return; }
    setTrabajando(true); setError(null);
    try { onListo(await recibirDeHermano({ ventaId: venta.id, hermanoId: hermano.id, monto, firma })); } catch (e) { setError(e.message); setTrabajando(false); }
  };
  return (
    <ModalShell title={`Recibir de ${hermano.nombre}`} icon={HandCoins} color={C.verde} onClose={onCerrar}>
      {hermano.meta > 0 && <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>Le tocaban {Number(hermano.cantidad)} · {formatoMonto(hermano.meta, moneda)}{hermano.entrego ? ` · ya entregó ${formatoMonto(hermano.entrego, moneda)}` : ""}</div>}
      <label style={lbl}>¿Cuánto te entrega?</label>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontWeight: 700, color: "var(--wf-muted)" }}>{moneda}</span>
        <input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0.00" autoFocus style={{ ...inputStyle, fontSize: 22, fontWeight: 800 }} />
      </div>
      <label style={lbl}>Firma de {hermano.nombre} (en tu teléfono)</label>
      <Firma valor={firma} onCambiar={setFirma} etiquetaAria={`Firma de ${hermano.nombre}`} />
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      <button onClick={guardar} disabled={trabajando} style={{ ...primaryBtn, marginTop: 14, padding: 12, background: C.verde, opacity: trabajando ? 0.6 : 1 }}>{trabajando ? "Guardando…" : "Guardar y dar recibo"}</button>
    </ModalShell>
  );
}

function VentanaTesorero({ venta, enManos, moneda, onCerrar, onListo }) {
  const [monto, setMonto] = useState(String(enManos || ""));
  const [recibe, setRecibe] = useState("");
  const [firma, setFirma] = useState(null);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState(null);
  const guardar = async () => {
    if (!(leerMonto(monto) > 0)) { setError("Escribe cuánto entregas"); return; }
    if (!recibe.trim()) { setError("Escribe quién recibe"); return; }
    if (!firma) { setError("Falta la firma de quien recibe"); return; }
    setTrabajando(true); setError(null);
    try { onListo(await entregarTesorero({ ventaId: venta.id, monto, recibe: recibe.trim(), firma })); } catch (e) { setError(e.message); setTrabajando(false); }
  };
  return (
    <ModalShell title="Entregar al tesorero" icon={Landmark} color={C.azul} onClose={onCerrar}>
      <div style={{ fontSize: 12.5, color: "var(--wf-muted)", lineHeight: 1.5 }}>El dinero sigue siendo de {venta.nombre}: solo queda anotado que ya lo tiene el tesorero.</div>
      <label style={lbl}>¿Cuánto entregas?</label>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontWeight: 700, color: "var(--wf-muted)" }}>{moneda}</span>
        <input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} style={{ ...inputStyle, fontSize: 22, fontWeight: 800 }} />
      </div>
      <label style={lbl}>¿Quién recibe?</label>
      <input value={recibe} onChange={(e) => setRecibe(e.target.value.slice(0, 80))} placeholder="Nombre del tesorero" style={inputStyle} />
      <label style={lbl}>Firma de quien recibe</label>
      <Firma valor={firma} onCambiar={setFirma} etiquetaAria="Firma de quien recibe" />
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      <button onClick={guardar} disabled={trabajando} style={{ ...primaryBtn, marginTop: 14, padding: 12, opacity: trabajando ? 0.6 : 1 }}>{trabajando ? "Guardando…" : "Guardar entrega"}</button>
    </ModalShell>
  );
}

function VentanaHermano({ venta, miembros, onCerrar, onListo }) {
  const [nombre, setNombre] = useState("");
  const [cantidad, setCantidad] = useState("");
  const [error, setError] = useState(null);
  const gente = useMemo(() => [...miembros].filter((m) => m.nombre).sort(ordenNombre), [miembros]);
  const guardar = async () => {
    if (!nombre.trim()) { setError("Escribe el nombre"); return; }
    try { await agregarHermano(venta.id, { nombre, cantidad, usuarioId: gente.find((m) => m.nombre === nombre.trim())?.id || null }); onListo(); } catch (e) { setError(e.message); }
  };
  return (
    <ModalShell title="Agregar hermano" icon={Plus} color="var(--wf-brand-accent)" onClose={onCerrar}>
      <datalist id="wf-ventas-miembros-2">{gente.map((m) => <option key={m.id} value={m.nombre} />)}</datalist>
      <label style={{ ...lbl, marginTop: 0 }}>Nombre</label>
      <input list="wf-ventas-miembros-2" value={nombre} onChange={(e) => setNombre(e.target.value.slice(0, 80))} placeholder="Nombre del hermano" autoFocus style={inputStyle} />
      <label style={lbl}>¿Cuántos le tocan?</label>
      <input inputMode="numeric" value={cantidad} onChange={(e) => setCantidad(e.target.value.replace(/[^\d]/g, "").slice(0, 5))} placeholder="Ej.: 20" style={inputStyle} />
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      <button onClick={guardar} style={{ ...primaryBtn, marginTop: 14, padding: 12 }}>Agregar</button>
    </ModalShell>
  );
}
