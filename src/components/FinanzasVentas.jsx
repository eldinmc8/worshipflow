import { useMemo, useState } from "react";
import { Pencil, ShoppingBag, Check, Church, HandCoins, Landmark, Plus, Minus, Ban, Lock, Unlock, ChevronRight, Store, RotateCcw, ClipboardList, Truck, Send, UserPlus, UserRound } from "lucide-react";
import { ModalShell, inputStyle, primaryBtn, addBtnStyle } from "../pantallas/compartido.jsx";
import { confirmDialog } from "../lib/confirm.js";
import { callUsersFunction } from "../lib/supabaseClient.js";
import {
  formatoMonto, leerMonto, resumenVenta, diezmoDeVenta, textoModoDiezmo, resumenInversion, porEntregarAlTesorero, topePorEntregar, crearVenta, agregarHermano, cambiarCantidad, cambiarEncargado, cerrarVenta, recibirDeHermano,
  entregarTesorero, subirBoleta, quienTiene, quienesReciben,
  totalMesa, ultimaMesa, mesaSumar, cerrarMesa, cuentaDeMesa, sacadoAlCerrar, ponerVendedores, guardarProductos,
  resumenPedidos, textoPedido, textoWhatsAppPedidos, guardarPedido, marcarPedido, ponerAyudantes, personaDeVenta,
  estadoEtapas, pasoGuardado, guardarPaso, ESTADO_ETAPA,
} from "../lib/finanzas.js";
import { BarraEtapas, GuiaEtapa, PistaEtapa, VentaTerminada, useVistaEtapa } from "./FinanzasEtapas.jsx";
import { C, ElegirPersona, faltaFirma, Firma, FirmasDeEntrega, SubirFoto, achicarFoto, useFirmas } from "./FinanzasPiezas.jsx";
import { Pie, TarjetaInversion, useEnvio } from "./FinanzasInversion.jsx";
import { TarjetaDiezmo } from "./FinanzasDiezmo.jsx";
import { CasillaDiezmo, ListaRecibos, VentanaEntregar, VentanaReciboEntrega, vaALaIglesia } from "./FinanzasEntregas.jsx";

// Ventas de los grupos (Eldin, 2026-12-16). Ver "Ventas de grupos" en lib/finanzas.js.
// El hermano NO necesita la app: firma con el dedo en el teléfono del encargado y se le manda el recibo por WhatsApp.

const card = { background: "var(--wf-card)", borderRadius: 16, boxShadow: "var(--wf-sombra)", padding: 14, marginBottom: 12 };
const etiqueta = { fontSize: 12, color: "var(--wf-muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 };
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
export function TarjetaVentas({ datos, cajas, moneda, diezmo, puedoCrear, onAbrir, onNueva, onDiezmo = null }) {
  const [verCerradas, setVerCerradas] = useState(false);
  const fm = (v) => formatoMonto(v, moneda);
  const nombreCaja = (id) => cajas.find((c) => c.id === id)?.nombre || "";
  // Venta cerrada que todavía debe diezmo a la Caja general (Eldin, 2026-12-18).
  const diezmoPendiente = (v, cobrado = 0) => {
    if (v.estado === "abierta" || !diezmo || diezmo.modo === "no" || cajas.find((c) => c.id === v.caja_id)?.tipo === "general") return null;
    const d = diezmoDeVenta(v, datos.entregas, resumenInversion(v, datos.entregas, datos.gastos, cobrado), diezmo);
    return d.falta > 0 ? <small style={{ ...sub, color: "var(--wf-brand-accent)", fontWeight: 700 }}>Diezmo pendiente: {fm(d.falta)}</small> : null;
  };
  // En curso = todavía no se entrega todo a tesorería (aunque ya esté cerrada); terminadas abajo.
  const etapa = Object.fromEntries(datos.ventas.map((v) => [v.id, estadoEtapas({ venta: v, datos, diezmo, caja: cajas.find((c) => c.id === v.caja_id), paso: pasoGuardado(v.id) }).actual]));
  const abiertas = datos.ventas.filter((v) => etapa[v.id] !== "terminada");
  const cerradas = datos.ventas.filter((v) => etapa[v.id] === "terminada");
  const etiquetaEtapa = (v) => <span style={{ fontWeight: 700, color: etapa[v.id] === "terminada" ? C.verde : "var(--wf-brand-accent)" }}> · {ESTADO_ETAPA[etapa[v.id]]}</span>;
  const filaVenta = (v) => {
    if (v.modo === "mesa") {
      const t = totalMesa(v);
      return (
        <button key={v.id} onClick={() => onAbrir(v)} style={{ ...fila, opacity: etapa[v.id] !== "terminada" ? 1 : 0.6 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}><Store size={17} color="var(--wf-brand-accent)" />
            <span>{v.nombre}<small style={sub}>{nombreCaja(v.caja_id)} · Venta en mesa{etiquetaEtapa(v)}</small>{diezmoPendiente(v)}</span></span>
          <b style={{ whiteSpace: "nowrap" }}>{fm(v.cierre?.contado ?? t.total)}</b>
        </button>
      );
    }
    if (v.modo === "pedidos") {
      const rp = resumenPedidos(v, datos.pedidos, datos.hermanos, datos.entregas);
      return (
        <button key={v.id} onClick={() => onAbrir(v)} style={{ ...fila, display: "block", opacity: etapa[v.id] !== "terminada" ? 1 : 0.6 }}>
          <span style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}><ClipboardList size={17} color="var(--wf-brand-accent)" />
              <span>{v.nombre}<small style={sub}>{nombreCaja(v.caja_id)} · {rp.pedidos.length} {rp.pedidos.length === 1 ? "pedido" : "pedidos"}{rp.porCobrar > 0 ? ` · falta cobrar ${fm(rp.porCobrar)}` : ""}{etiquetaEtapa(v)}</small>{diezmoPendiente(v, rp.cobrado)}</span></span>
            <span style={{ textAlign: "right", whiteSpace: "nowrap" }}><b>{fm(rp.cobrado)}</b>{rp.total > 0 && <small style={sub}>de {fm(rp.total)}</small>}</span>
          </span>
          {rp.total > 0 && <Barra valor={rp.cobrado} total={rp.total} />}
        </button>
      );
    }
    const r = resumenVenta(v, datos.hermanos, datos.entregas, datos.gastos);
    return (
      <button key={v.id} onClick={() => onAbrir(v)} style={{ ...fila, display: "block", opacity: etapa[v.id] !== "terminada" ? 1 : 0.6 }}>
        <span style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
          <span style={{ minWidth: 0 }}>{v.nombre}<small style={sub}>{nombreCaja(v.caja_id)}{r.hermanos.length ? ` · ${r.hermanos.length} ${r.hermanos.length === 1 ? "hermano" : "hermanos"}` : ""}{etiquetaEtapa(v)}</small>{diezmoPendiente(v)}</span>
          <span style={{ textAlign: "right", whiteSpace: "nowrap" }}><b>{fm(r.juntado)}</b>{r.meta > 0 && <small style={sub}>de {fm(r.meta)}</small>}</span>
        </span>
        {r.meta > 0 && <Barra valor={r.juntado} total={r.meta} />}
      </button>
    );
  };
  return (
    <div style={card}>
      <div style={etiqueta}>Ventas de los grupos</div>
      {!datos.ventas.length && <div style={{ fontSize: 13, color: "var(--wf-muted)", padding: "10px 0 0", lineHeight: 1.5 }}>Cada venta va paso a paso: planificar, comprar, vender, cerrar y entregar a tesorería. Tres formas: <b>por pedidos</b> (almuerzos por encargo), <b>venta en mesa</b> (tostadas, atol) donde cobra una sola hermana con botones, o <b>cada hermano vende</b> su cantidad.</div>}
      {abiertas.map(filaVenta)}
      {cerradas.length > 0 && (verCerradas ? cerradas.map(filaVenta)
        : <button onClick={() => setVerCerradas(true)} style={{ ...linkBtn, color: "var(--wf-muted)", fontWeight: 600 }}>Ver ventas terminadas ({cerradas.length})</button>)}
      {puedoCrear && <div><button onClick={onNueva} style={linkBtn}>+ Nueva venta</button></div>}
      {/* El diezmo de las ventas, a la vista (Eldin, 2026-12-23: "un mecanismo que se pueda activar"). Solo lo cambia quien ve todo. */}
      {onDiezmo && (
        <button onClick={onDiezmo} style={{ ...fila, borderBottom: "none", borderTop: "1px solid var(--wf-divider)", marginTop: 10, padding: "11px 0 0", fontSize: 13 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 7 }}><Church size={16} color={diezmo?.modo === "no" ? "var(--wf-muted)" : C.verde} />{diezmo?.modo === "no" ? "Diezmo de las ventas: desactivado" : `Diezmo: ${textoModoDiezmo(diezmo)}`}</span>
          <span style={{ color: "var(--wf-brand-accent)", fontWeight: 700 }}>{diezmo?.modo === "no" ? "Activar" : "Cambiar"}</span>
        </button>
      )}
    </div>
  );
}

// ---------- Nueva venta ----------
export function VentanaNuevaVenta({ cajas, miembros, miId, ventas = [], onCerrar, onCreada }) {
  const [modo, setModo] = useState("pedidos");
  const [productos, setProductos] = useState([{ nombre: "", precio: "" }]);
  const [nombre, setNombre] = useState("");
  const [cajaId, setCajaId] = useState(cajas.find((c) => c.tipo === "grupo")?.id || cajas[0]?.id);
  const [precio, setPrecio] = useState("");
  const [encargadoId, setEncargadoId] = useState(miId || "");
  const [hermanos, setHermanos] = useState([{ nombre: "", cantidad: "" }]);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const gente = useMemo(() => [...miembros].filter((m) => m.nombre).sort(ordenNombre), [miembros]);
  const cambiar = (i, patch) => setHermanos((hs) => hs.map((h, j) => (j === i ? { ...h, ...patch } : h)));
  const mesa = modo === "mesa";
  const conProductos = modo !== "hermanos";
  const anterior = conProductos ? ultimaMesa(ventas, cajaId, modo) : null;
  const cambiarProducto = (i, patch) => setProductos((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const crear = async () => {
    if (!nombre.trim()) { setError(conProductos ? "Ponle nombre a la venta" : "Escribe qué se vende"); return; }
    if (!cajaId) { setError("Elige a qué caja va el dinero"); return; }
    if (conProductos && !productos.some((p) => p.nombre.trim() && leerMonto(p.precio) > 0)) { setError("Agrega al menos un producto con su precio"); return; }
    setGuardando(true); setError(null);
    try {
      const lista = hermanos.filter((h) => h.nombre.trim()).map((h) => ({ ...h, usuarioId: gente.find((m) => m.nombre === h.nombre.trim())?.id || null }));
      const v = await crearVenta({ cajaId, nombre, precio, encargadoId, hermanos: conProductos ? [] : lista, modo, productos });
      avisarVenta(encargadoId, miId, { nombre: v?.nombre || nombre.trim() }, "encargada");
      onCreada(v);
    } catch (e) { setError(e.message); setGuardando(false); }
  };
  return (
    <ModalShell title="Nueva venta" icon={ShoppingBag} color="var(--wf-brand-accent)" onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <label style={{ ...lbl, marginTop: 0 }}>¿Cómo se vende?</label>
        <div style={{ display: "grid", gap: 8 }}>
          {[["pedidos", "Por pedidos", "Se anotan pedidos (almuerzos, tamales) y se van a entregar"], ["mesa", "Venta en mesa", "Todo en una mesa, cobra una hermana"], ["hermanos", "Cada hermano vende", "Se lleva su cantidad y entrega el dinero"]].map(([k, t, d]) => (
            <button key={k} onClick={() => setModo(k)} style={{ textAlign: "left", borderRadius: 12, padding: "10px 11px", cursor: "pointer", fontFamily: "inherit", color: "var(--wf-text)",
              border: `2px solid ${modo === k ? "var(--wf-brand-accent)" : "var(--wf-border)"}`, background: modo === k ? "color-mix(in srgb, var(--wf-brand-accent) 8%, var(--wf-card))" : "var(--wf-card)" }}>
              <b style={{ fontSize: 13.5 }}>{t}</b><small style={sub}>{d}</small>
            </button>
          ))}
        </div>
        <label style={lbl}>{conProductos ? "Nombre de la venta" : "¿Qué se vende?"}</label>
        <input value={nombre} onChange={(e) => setNombre(e.target.value.slice(0, 80))} placeholder={mesa ? "Ej.: Ventas del miércoles" : conProductos ? "Ej.: Almuerzos para el terreno" : "Ej.: Tamales para el terreno"} style={inputStyle} />
        {cajas.length > 1 && (<>
          <label style={lbl}>El dinero va a</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{cajas.map((c) => <button key={c.id} onClick={() => setCajaId(c.id)} style={pill(c.id === cajaId)}>{c.nombre}</button>)}</div>
        </>)}
        {conProductos ? (<>
          <label style={lbl}>Productos y precio</label>
          {anterior && <button onClick={() => { setProductos(anterior.productos.map((p) => ({ nombre: p.nombre, precio: String(p.precio) }))); if (!nombre.trim()) setNombre(anterior.nombre); }}
            style={{ ...addBtnStyle, justifyContent: "center", marginBottom: 8 }}><RotateCcw size={14} /> Usar los de la última {mesa ? "mesa" : "venta"} ({anterior.productos.map((p) => p.nombre).slice(0, 3).join(", ")}{anterior.productos.length > 3 ? "…" : ""})</button>}
          {productos.map((p, i) => (
            <div key={i} style={{ display: "flex", gap: 8, marginBottom: 6 }}>
              <input value={p.nombre} onChange={(e) => cambiarProducto(i, { nombre: e.target.value.slice(0, 40) })} placeholder="Ej.: Tostada" aria-label={`Producto ${i + 1}`} style={{ ...inputStyle, flex: 1 }} />
              <input inputMode="decimal" value={p.precio} onChange={(e) => cambiarProducto(i, { precio: e.target.value })} placeholder="Precio" aria-label={`Precio de ${p.nombre || `producto ${i + 1}`}`} style={{ ...inputStyle, width: 86, textAlign: "center" }} />
            </div>
          ))}
          <button onClick={() => setProductos((ps) => [...ps, { nombre: "", precio: "" }])} style={{ ...linkBtn, padding: "4px 0" }}>+ Otro producto</button>
        </>) : (<>
          <label style={lbl}>Precio de cada uno (opcional)</label>
          <input inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder="Ej.: 10" style={inputStyle} />
        </>)}
        <label style={lbl}>{mesa ? "¿Quién cobra en la mesa?" : conProductos ? "Encargada (anota pedidos y recibe el dinero)" : "Encargado (recibe el dinero de los hermanos)"}</label>
        <select value={encargadoId} onChange={(e) => setEncargadoId(e.target.value)} style={inputStyle}>
          <option value="">Nadie por ahora</option>
          {gente.map((m) => <option key={m.id} value={m.id}>{m.nombre}{m.id === miId ? " (yo)" : ""}</option>)}
        </select>
        {!conProductos && (<>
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
        </>)}
        {mesa && <div style={{ fontSize: 11.5, color: "var(--wf-muted)", marginTop: 8 }}>Quien cobra ve solo esta mesa en su teléfono, con un botón grande por producto.</div>}
        {modo === "pedidos" && <div style={{ fontSize: 11.5, color: "var(--wf-muted)", marginTop: 8 }}>Solo la encargada necesita la app. Después puede sumar ayudantes que anoten pedidos.</div>}
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      <button onClick={crear} disabled={guardando} style={{ ...primaryBtn, marginTop: 12, padding: 12, opacity: guardando ? 0.6 : 1 }}>{guardando ? "Creando…" : mesa ? "Abrir la mesa" : "Crear venta"}</button>
    </ModalShell>
  );
}

// ---------- Una venta: hermanos, recibir dinero, entregar al tesorero ----------
export function VentanaVenta(props) {
  if (props.venta.modo === "mesa") return <VentanaMesa {...props} />;
  if (props.venta.modo === "pedidos") return <VentanaPedidos {...props} />;
  return <VentanaHermanos {...props} />;
}

// Lo que comparten las tres formas de vender (Eldin, 2026-12-23): entregar al tesorero, ver un recibo, cambiar la encargada.
// Devuelve la ventana abierta (o null). paso = { tipo: "tesorero" | "recibo" | "encargada", ... }.
function ventanaComun({ paso, setPaso, venta, caja, datos, max, diezmoFalta, soyLider, fin, onCambio }) {
  const cerrar = () => setPaso(null);
  if (paso?.tipo === "tesorero") return <VentanaEntregar venta={venta} caja={caja} max={max} tope={topePorEntregar(venta, datos.entregas)} quien={quienTiene(venta, datos.entregas) || nombrePorId(fin.miembros, venta.encargado_id)} diezmoFalta={diezmoFalta} fin={fin} onCerrar={cerrar}
    onListo={(entrega) => { onCambio(); setPaso({ tipo: "recibo", entrega }); }} />;
  if (paso?.tipo === "recibo") return <VentanaReciboEntrega entrega={paso.entrega} venta={paso.venta || venta} fin={fin} puedoAnular={soyLider || (paso.entrega.por_confirmar && paso.entrega.creado_por === fin.miId)} onCerrar={cerrar} onCambio={onCambio} />;
  if (paso?.tipo === "encargada") return <VentanaEncargada venta={venta} fin={fin} onCerrar={cerrar} onListo={() => { onCambio(); cerrar(); }} />;
  return null;
}
const nombrePorId = (miembros, id) => miembros.find((m) => m.id === id)?.nombre || "";
const cambiarBtn = { background: "none", border: "none", padding: "0 0 0 8px", color: "var(--wf-brand-accent)", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" };
// El botón de entregar y su pista. Con el SQL nuevo el diezmo va incluido; antes había que pasarlo primero.
function pistaEntregar(est, v2) {
  if (!(est.diezmoFalta > 0)) return "Al entregar todo, la venta queda Terminada.";
  return !v2 ? "Primero pasa el diezmo; así lo que entregas al tesorero ya va sin él." : est.alTesorero > 0 ? "Ahí mismo puedes incluir el diezmo." : "Falta pasar el diezmo a la Caja general.";
}

function VentanaHermanos({ venta, diezmo, datos, caja, miembros, moneda, pdfBase, iglesiaId, miId, soyLider, puedoCerrar = soyLider, fin, onCerrar, onCambio }) {
  const [paso, setPaso] = useState(null); // { tipo: "recibir" | "hermano" | "cantidad" } o una de ventanaComun
  const [error, setError] = useState(null);
  const fm = (v) => formatoMonto(v, moneda);
  const r = resumenVenta(venta, datos.hermanos, datos.entregas, datos.gastos);
  const abierta = venta.estado === "abierta";
  const encargado = nombrePorId(miembros, venta.encargado_id);
  const cierro = puedoCerrar || (fin.v2 && venta.encargado_id === miId); // la encargada también cierra
  const recibo = abierta || fin.v2; // dinero que llega tarde, con la venta ya cerrada
  const est = estadoEtapas({ venta, datos, diezmo, caja });
  const [vista, setVista] = useVistaEtapa(est.actual);
  const enLaActual = vista === est.actual || (vista === "entregar" && est.actual === "terminada");
  const inversion = (parte) => <TarjetaInversion parte={parte} venta={venta} datos={datos} caja={caja} moneda={moneda} pdfBase={pdfBase} iglesiaId={iglesiaId} soyLider={soyLider} miId={miId} miembros={miembros} fin={fin} onCambio={onCambio} />;

  const comun = ventanaComun({ paso, setPaso, venta, caja, datos, max: r.enManos, diezmoFalta: est.diezmoFalta, soyLider, fin, onCambio });
  if (comun) return comun;
  if (paso?.tipo === "recibir") return <VentanaRecibir venta={venta} hermano={paso.hermano} fin={fin} onCerrar={() => setPaso(null)} onListo={(entrega) => { onCambio(); setPaso({ tipo: "recibo", entrega }); }} />;
  if (paso?.tipo === "hermano") return <VentanaHermano venta={venta} miembros={miembros} onCerrar={() => setPaso(null)} onListo={() => { onCambio(); setPaso(null); }} />;
  if (paso?.tipo === "cantidad") return <VentanaCantidad hermano={paso.hermano} onCerrar={() => setPaso(null)} onListo={() => { onCambio(); setPaso(null); }} />;

  const cambiarEstado = async () => {
    if (abierta && !(await confirmDialog(fin.v2 ? "Si alguien entrega dinero más tarde, todavía lo puedes recibir." : "Ya no se podrá recibir dinero en esta venta. Se puede volver a abrir.", { titulo: "¿Cerrar la venta?", textoConfirmar: "Cerrar venta" }))) return;
    try { await cerrarVenta(venta.id, abierta, { nueva: fin.v2 }); onCambio(); } catch (x) { setError(x.message); }
  };

  return (
    <ModalShell title={venta.nombre} icon={ShoppingBag} color="var(--wf-brand-accent)" onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>{caja?.nombre}{venta.precio ? ` · ${fm(venta.precio)} c/u` : ""}{encargado ? ` · Encargado: ${encargado}` : ""} · {ESTADO_ETAPA[est.actual]}</div>
        <BarraEtapas etapas={est.etapas} actual={est.actual} vista={vista} onVer={setVista} />

        {vista === "planificar" && (<>
          <GuiaEtapa>Cada hermano se lleva su cantidad para vender y después entrega el dinero al encargado. Puedes agregar hermanos cuando quieras.</GuiaEtapa>
          <div style={{ fontSize: 13.5, lineHeight: 1.7 }}>Precio de cada uno: <b>{venta.precio ? fm(venta.precio) : "sin precio fijo"}</b><br />Encargado: <b>{encargado || "Nadie por ahora"}</b>{puedoCerrar && <button onClick={() => setPaso({ tipo: "encargada" })} style={cambiarBtn}>Cambiar</button>}</div>
          <div style={{ ...etiqueta, marginTop: 14 }}>Hermanos {abierta && r.hermanos.length > 0 && <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400 }}>· toca uno para cambiar su cantidad</span>}</div>
          {!r.hermanos.length && <div style={{ fontSize: 13, color: "var(--wf-muted)", padding: "10px 0" }}>Todavía no hay hermanos en esta venta.</div>}
          {r.hermanos.map((h) => <button key={h.id} disabled={!abierta} onClick={() => setPaso({ tipo: "cantidad", hermano: h })} style={{ ...fila, cursor: abierta ? "pointer" : "default" }}><span>{h.nombre}</span><span style={{ color: "var(--wf-muted)", fontSize: 13 }}>{Number(h.cantidad) ? `${Number(h.cantidad)} para vender` : "Sin cantidad"}</span></button>)}
          {abierta && <button onClick={() => setPaso({ tipo: "hermano" })} style={linkBtn}>+ Agregar hermano</button>}
          {!abierta && cierro && <button onClick={cambiarEstado} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 12 }}><Unlock size={14} /> Volver a abrir la venta</button>}
        </>)}

        {vista === "vender" && (<>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <div><div style={etiqueta}>Juntado</div><b style={{ fontSize: 24, color: C.verde }}>{fm(r.juntado)}</b></div>
          {r.meta > 0 && <div style={{ textAlign: "right" }}><div style={etiqueta}>Meta</div><b style={{ fontSize: 16 }}>{fm(r.meta)}</b></div>}
        </div>
        {r.meta > 0 && <Barra valor={r.juntado} total={r.meta} />}
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginTop: 10, padding: "8px 10px", borderRadius: 10, background: "var(--wf-hover)" }}>
          <span>En manos del encargado</span><b>{fm(r.enManos)}</b>
        </div>
        {r.alTesorero > 0 && <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 4, textAlign: "right" }}>Ya entregado al tesorero: {fm(r.alTesorero)}</div>}

        <div style={{ ...etiqueta, marginTop: 16 }}>Hermanos {recibo && <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400 }}>· toca uno cuando te entregue</span>}</div>
        {!r.hermanos.length && <div style={{ fontSize: 13, color: "var(--wf-muted)", padding: "10px 0" }}>Todavía no hay hermanos en esta venta.</div>}
        {r.hermanos.map((h) => (
          <button key={h.id} disabled={!recibo} onClick={() => setPaso({ tipo: "recibir", hermano: h })} style={{ ...fila, cursor: recibo ? "pointer" : "default" }}>
            <span style={{ minWidth: 0 }}>{h.nombre}<small style={sub}>{Number(h.cantidad) ? `${Number(h.cantidad)} para vender` : "Sin cantidad"}{h.entrego > 0 ? ` · entregó ${fm(h.entrego)}` : ""}</small></span>
            <span style={{ display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap", fontSize: 13, fontWeight: 700, color: h.completo ? C.verde : h.meta ? "var(--wf-brand-accent)" : "var(--wf-muted)" }}>
              {h.completo ? <><Check size={15} /> Completo</> : h.meta ? `Falta ${fm(h.falta)}` : h.entrego ? fm(h.entrego) : ""}
              {recibo && <ChevronRight size={16} color="var(--wf-muted)" />}
            </span>
          </button>
        ))}
        {abierta && <button onClick={() => setPaso({ tipo: "hermano" })} style={linkBtn}>+ Agregar hermano</button>}
        {/* También aquí hay compras (los ingredientes de los tamales): antes no había dónde anotarlas (2026-12-23). */}
        {abierta && inversion("comprar")}
        </>)}

        {vista === "entregar" && (<>
          {est.actual === "terminada" ? <VentaTerminada /> : <GuiaEtapa>Último paso: {est.diezmo?.falta > 0 ? "pasa el diezmo a la Caja general y entrega " : "entrega "}el dinero al tesorero, con las dos firmas.{abierta ? " (La venta sigue abierta: si ya tienes dinero puedes entregarlo.)" : ""}</GuiaEtapa>}
          <PorEntregar monto={r.enManos} titulo="En manos del encargado" venta={venta} datos={datos} fin={fin} onEntregar={() => setPaso({ tipo: "tesorero" })} />
          <TarjetaDiezmo venta={venta} datos={datos} caja={caja} diezmo={diezmo} soyLider={soyLider} fin={fin} onCambio={onCambio} />
          {(est.inv.invertido > 0 || est.inv.gastado > 0) && inversion("cerrar")}
          <ListaRecibos entregas={datos.entregas} ventaId={venta.id} fin={fin} onVer={(entrega) => setPaso({ tipo: "recibo", entrega })} />
        </>)}
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      {enLaActual && vista === "vender" && abierta && (cierro
        ? <><button onClick={cambiarEstado} style={botonSiguiente}><Lock size={15} /> Siguiente: ya terminamos de vender →</button>
            <PistaEtapa texto={r.hermanos.some((h) => h.meta && !h.completo) ? "Hay hermanos que todavía no entregan todo. Recíbeles antes de cerrar." : "Después solo falta entregar a tesorería."} /></>
        : <PistaEtapa texto="Cuando todos entreguen, el líder cierra la venta." />)}
      {vista === "entregar" && r.enManos > 0 && <button onClick={() => setPaso({ tipo: "tesorero" })} style={enLaActual && (fin.v2 || !(est.diezmoFalta > 0)) ? botonSiguiente : { ...addBtnStyle, justifyContent: "center", marginTop: 8 }}><Landmark size={15} /> Entregar al tesorero · {fm(r.enManos)}</button>}
      {enLaActual && vista === "entregar" && est.actual !== "terminada" && <PistaEtapa texto={pistaEntregar(est, fin.v2)} />}
      {!enLaActual && <PistaEtapa volverA={est.actual} onVolver={() => setVista(est.actual)} />}
    </ModalShell>
  );
}

function VentanaRecibir({ venta, hermano, fin, soyYo = false, onCerrar, onListo }) {
  const { moneda } = fin;
  const [monto, setMonto] = useState(hermano.falta ? String(hermano.falta) : "");
  const [nota, setNota] = useState("");
  const [banco, setBanco] = useState(false);
  const [archivo, setArchivo] = useState(null);
  const [boleta, setBoleta] = useState("");
  const [firma, setFirma] = useState(null);
  const [firma2, setFirma2] = useState(null);
  const { trabajando, error, enviar } = useEnvio();
  // Si el dinero lo cobró la misma encargada, ella entrega y recibe: una sola firma vale por las dos. Por el banco no hay
  // firma del hermano: queda la boleta y la firma de quien lo vio llegar.
  const guardar = () => enviar(
    () => !(leerMonto(monto) > 0) ? "Escribe cuánto entregó"
      : banco && !archivo && !boleta.trim() ? "Pon la foto o el número de la boleta"
      : banco ? (firma2 ? null : "Falta tu firma (quien recibe)")
      : !firma ? (soyYo ? "Falta tu firma" : `Falta la firma de ${hermano.nombre}`) : !soyYo && !firma2 ? "Falta tu firma (quien recibe)" : null,
    async () => recibirDeHermano({ ventaId: venta.id, hermanoId: hermano.id, monto, firma: banco ? null : firma, firma2: soyYo && !banco ? firma : firma2,
      nota: [banco && boleta.trim() && `Boleta ${boleta.trim()}`, nota.trim()].filter(Boolean).join(" · "), forma: banco ? "banco" : null,
      comprobante: banco && archivo ? await subirBoleta(fin.iglesiaId, { ventaId: venta.id }, await achicarFoto(archivo)) : null }), onListo);
  return (
    <ModalShell title={`Recibir de ${hermano.nombre}`} icon={HandCoins} color={C.verde} onClose={onCerrar}>
      {hermano.meta > 0 && <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>Le tocaban {Number(hermano.cantidad)} · {formatoMonto(hermano.meta, moneda)}{hermano.entrego ? ` · ya entregó ${formatoMonto(hermano.entrego, moneda)}` : ""}</div>}
      <label style={lbl}>¿Cuánto te entrega?</label>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontWeight: 700, color: "var(--wf-muted)" }}>{moneda}</span>
        <input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0.00" autoFocus style={{ ...inputStyle, fontSize: 22, fontWeight: 800 }} />
      </div>
      {fin.v2 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          <button type="button" aria-pressed={!banco} onClick={() => setBanco(false)} style={pill(!banco)}>En la mano</button>
          <button type="button" aria-pressed={banco} onClick={() => setBanco(true)} style={pill(banco)}>Depósito o transferencia</button>
        </div>
      )}
      {banco && (<>
        <label style={lbl}>Foto de la boleta o de la transferencia</label>
        <SubirFoto archivo={archivo} onCambiar={setArchivo} />
        <input value={boleta} onChange={(e) => setBoleta(e.target.value.slice(0, 40))} placeholder="O escribe el número de la boleta" aria-label="Número de la boleta" style={{ ...inputStyle, marginTop: 6 }} />
      </>)}
      <label style={lbl}>Detalles (opcional)</label>
      <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 300))} rows={2} placeholder="Ej.: Se llevó 10 tamales y solo vendió 5; devolvió los otros 5" style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }} />
      {soyYo && !banco ? (<>
        <label style={lbl}>Tu firma (pasas a la caja lo que tú cobraste)</label>
        <Firma valor={firma} onCambiar={setFirma} etiquetaAria="Tu firma" />
      </>) : (<>
        {!banco && (<>
          <label style={lbl}>Firma de quien entrega: {hermano.nombre}</label>
          <Firma valor={firma} onCambiar={setFirma} etiquetaAria={`Firma de ${hermano.nombre}`} />
        </>)}
        <label style={lbl}>Firma de quien recibe (tú)</label>
        <Firma valor={firma2} onCambiar={setFirma2} etiquetaAria="Firma de quien recibe" />
      </>)}
      <Pie error={error} trabajando={trabajando} texto="Guardar y dar recibo" onClick={guardar} />
    </ModalShell>
  );
}

// Cambiar quién cobra o recibe el dinero (se enfermó, no llegó…). La nueva persona recibe el aviso.
function VentanaEncargada({ venta, fin, onCerrar, onListo }) {
  const [id, setId] = useState(venta.encargado_id || "");
  const { trabajando, error, enviar } = useEnvio();
  const gente = [...fin.miembros].filter((m) => m.nombre).sort(ordenNombre);
  return (
    <ModalShell title="Cambiar la encargada" icon={UserRound} color="var(--wf-brand-accent)" onClose={onCerrar}>
      <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "0 0 10px", lineHeight: 1.5 }}>La persona que elijas ve esta venta en su teléfono y recibe el dinero. La de antes deja de verla. Los recibos ya hechos no cambian.</p>
      <select value={id} onChange={(e) => setId(e.target.value)} aria-label="Encargada" style={inputStyle}>
        <option value="">Nadie por ahora</option>
        {gente.map((m) => <option key={m.id} value={m.id}>{m.nombre}{m.id === fin.miId ? " (yo)" : ""}</option>)}
      </select>
      <Pie error={error} trabajando={trabajando} texto="Guardar" onClick={() => enviar(() => null, async () => {
        if (id === (venta.encargado_id || "")) return;
        await cambiarEncargado(venta.id, id || null);
        avisarVenta(id, fin.miId, venta, "encargada");
      }, onListo)} />
    </ModalShell>
  );
}

function VentanaCantidad({ hermano, onCerrar, onListo }) {
  const [cantidad, setCantidad] = useState(Number(hermano.cantidad) ? String(Number(hermano.cantidad)) : "");
  const { trabajando, error, enviar } = useEnvio();
  return (
    <ModalShell title={hermano.nombre} icon={Pencil} color="var(--wf-brand-accent)" onClose={onCerrar}>
      <label style={{ ...lbl, marginTop: 0 }}>¿Cuántos le tocan?</label>
      <input inputMode="numeric" value={cantidad} onChange={(e) => setCantidad(e.target.value.replace(/[^\d]/g, "").slice(0, 5))} placeholder="Ej.: 20" autoFocus style={{ ...inputStyle, fontSize: 20, fontWeight: 700 }} />
      <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 6 }}>Si devolvió lo que no vendió, pon solo lo que se quedó.</div>
      <Pie error={error} trabajando={trabajando} texto="Guardar" onClick={() => enviar(() => null, () => cambiarCantidad(hermano.id, cantidad), onListo)} />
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

// ---------- Venta en mesa: botones grandes, pedido actual, cerrar y cuadrar ----------
function VentanaMesa({ venta, diezmo, datos, caja, miembros, moneda, pdfBase, iglesiaId, miId, soyLider, puedoCerrar = soyLider, fin, onCerrar, onCambio }) {
  const [vendido, setVendido] = useState(venta.vendido || {});
  const [pedido, setPedido] = useState({}); // lo que lleva el cliente que está pagando (solo en este teléfono)
  const [paso, setPaso] = useState(null); // { tipo: "cerrar" | "productos" | "tarde" | "recibir" } o una de ventanaComun
  const [error, setError] = useState(null);
  const fm = (v) => formatoMonto(v, moneda);
  const abierta = venta.estado === "abierta";
  const t = totalMesa(venta, vendido);
  const totalPedido = (venta.productos || []).reduce((s, p) => s + (pedido[p.id] || 0) * Number(p.precio), 0);
  const cobra = nombrePorId(miembros, venta.encargado_id);
  const cierro = puedoCerrar || (fin.v2 && venta.encargado_id === miId);
  const alTesorero = abierta ? 0 : porEntregarAlTesorero(venta, datos.entregas, datos.gastos);
  const [pasoLocal, setPasoLocal] = useState(() => pasoGuardado(venta.id));
  const est = estadoEtapas({ venta: { ...venta, vendido }, datos, diezmo, caja, paso: pasoLocal });
  const [vista, setVista] = useVistaEtapa(est.actual);
  const enLaActual = vista === est.actual || (vista === "entregar" && est.actual === "terminada");

  const tocar = async (p, cuanto) => {
    if (!abierta) return;
    if (cuanto < 0 && !(Number(vendido[p.id]) > 0)) return;
    setError(null);
    setVendido((v) => ({ ...v, [p.id]: Math.max(0, (Number(v[p.id]) || 0) + cuanto) }));
    setPedido((x) => ({ ...x, [p.id]: Math.max(0, (x[p.id] || 0) + cuanto) }));
    try { setVendido(await mesaSumar(venta.id, p.id, cuanto)); } catch (e) { setError(e.message); setVendido((v) => ({ ...v, [p.id]: Math.max(0, (Number(v[p.id]) || 0) - cuanto) })); }
  };

  const comun = ventanaComun({ paso, setPaso, venta, caja, datos, max: alTesorero, diezmoFalta: est.diezmoFalta, soyLider, fin, onCambio });
  if (comun) return comun;
  if (paso?.tipo === "productos") return <VentanaProductos venta={venta} moneda={moneda} usados={new Set(Object.keys(vendido).filter((k) => Number(vendido[k]) > 0))}
    aviso="Lo que ya se vendió se cuenta con el precio nuevo." onCerrar={() => setPaso(null)} onListo={() => { onCambio(); setPaso(null); }} />;
  if (paso?.tipo === "cerrar") return <VentanaCerrarMesa venta={venta} total={t} caja={caja} datos={datos} diezmo={diezmo} fin={fin} onCerrar={() => setPaso(null)}
    onListo={(entrega, cierre) => { onCambio(); setPaso(entrega ? { tipo: "recibo", entrega, venta: { ...venta, vendido, cierre, estado: "cerrada" } } : null); }} />;
  if (paso?.tipo === "tarde") return <VentanaDineroTarde venta={venta} datos={datos} fin={fin} onCerrar={() => setPaso(null)} onListo={(hermano) => setPaso({ tipo: "recibir", hermano })} />;
  if (paso?.tipo === "recibir") return <VentanaRecibir venta={venta} hermano={paso.hermano} soyYo={paso.hermano.usuario_id === miId} fin={fin} onCerrar={() => setPaso(null)} onListo={(entrega) => { onCambio(); setPaso({ tipo: "recibo", entrega }); }} />;

  // Al volver a abrirla se anula el cierre: lo contado entra otra vez, una sola vez, al cerrarla de nuevo.
  const volverAAbrir = async () => {
    if (venta.cierre && !(await confirmDialog(`El cierre de ${fm(venta.cierre.contado)} se anula y la mesa vuelve a vender. Al terminar la cierras otra vez y se cuenta el dinero de nuevo.`, { titulo: "¿Volver a abrir la mesa?", textoConfirmar: "Volver a abrir" }))) return;
    try { await cerrarVenta(venta.id, false, { nueva: true }); onCambio(); } catch (e) { setError(e.message); }
  };
  const inversion = (parte) => <TarjetaInversion parte={parte} venta={venta} datos={datos} caja={caja} moneda={moneda} pdfBase={pdfBase} iglesiaId={iglesiaId} soyLider={soyLider} miId={miId} miembros={miembros} fin={fin} onCambio={onCambio} />;
  return (
    <ModalShell title={venta.nombre} icon={Store} color="var(--wf-brand-accent)" onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>{caja?.nombre} · Venta en mesa{cobra ? ` · Cobra: ${cobra}` : ""} · {ESTADO_ETAPA[est.actual]}</div>
        <BarraEtapas etapas={est.etapas} actual={est.actual} vista={vista} onVer={setVista} />

        {vista === "planificar" && (<>
          <GuiaEtapa>Esto se decidió al abrir la mesa. Los productos y precios se pueden cambiar mientras la mesa esté abierta.</GuiaEtapa>
          <div style={etiqueta}>Productos</div>
          {(venta.productos || []).map((p) => <div key={p.id} style={{ ...fila, cursor: "default" }}><span>{p.nombre}</span><b>{fm(p.precio)}</b></div>)}
          {abierta && puedoCerrar && <button onClick={() => setPaso({ tipo: "productos" })} style={botonEditarPrecios}><Pencil size={13} /> Editar productos y precios</button>}
          <div style={{ ...etiqueta, marginTop: 16 }}>Quién cobra</div>
          <div style={{ fontSize: 13.5, padding: "8px 0" }}>{cobra || "Nadie por ahora"}{puedoCerrar && <button onClick={() => setPaso({ tipo: "encargada" })} style={cambiarBtn}>Cambiar</button>}</div>
          {/* Antes del SQL del 2026-12-23, abrirla y cerrarla de nuevo metía el dinero dos veces: por eso no se ofrece. */}
          {!abierta && cierro && fin.v2 && <button onClick={volverAAbrir} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 12 }}><Unlock size={14} /> Volver a abrir la mesa</button>}
        </>)}

        {vista === "comprar" && (<>
          <GuiaEtapa>¿Compraron ingredientes o algo para la mesa? Anota cada compra con la foto de la factura. Si alguien les dio dinero para comprar, anótalo también.</GuiaEtapa>
          {inversion("comprar")}
        </>)}

        {vista === "vender" && (<>
        {abierta ? (<>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 0, padding: "10px 12px", borderRadius: 14, background: "var(--wf-brand-primary)", color: "var(--wf-on-brand-primary)" }}>
            <div><div style={{ fontSize: 12, opacity: 0.8, textTransform: "uppercase", letterSpacing: "0.05em" }}>Este cliente paga</div><b style={{ fontSize: 26 }}>{fm(totalPedido)}</b></div>
            <button onClick={() => setPedido({})} disabled={!totalPedido} style={{ border: "none", borderRadius: 10, padding: "9px 12px", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit",
              background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", opacity: totalPedido ? 1 : 0.5 }}>Siguiente cliente</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 8, marginTop: 10 }}>
            {(venta.productos || []).map((p) => (
              <div key={p.id} style={{ background: "var(--wf-card)", border: "1px solid var(--wf-divider)", boxShadow: "0 1px 3px rgba(22,50,79,0.12)", borderRadius: 16, padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                {/* Botón "+" grande y claro por producto (Eldin, 2026-12-16: antes no se veía dónde agregar). */}
                <div style={{ textAlign: "center", minHeight: 40 }}>
                  <b style={{ fontSize: 15.5, lineHeight: 1.2, display: "block", overflowWrap: "anywhere" }}>{p.nombre}</b>
                  <span style={{ fontSize: 13, color: "var(--wf-muted)" }}>{fm(p.precio)}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <button onClick={() => tocar(p, -1)} disabled={!(pedido[p.id] > 0) && !(Number(vendido[p.id]) > 0)} aria-label={`Quitar un ${p.nombre}`} style={{ width: 40, height: 48, borderRadius: 12, border: "none", background: "var(--wf-hover)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--wf-text)", flexShrink: 0, opacity: (pedido[p.id] > 0 || Number(vendido[p.id]) > 0) ? 1 : 0.4 }}><Minus size={18} /></button>
                  <button onClick={() => tocar(p, 1)} aria-label={`Vender ${p.nombre}`} style={{ flex: 1, height: 48, borderRadius: 12, border: "none", cursor: "pointer", fontFamily: "inherit", background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)", fontWeight: 800, fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}>
                    <Plus size={20} />{pedido[p.id] > 0 ? pedido[p.id] : ""}
                  </button>
                </div>
                <div style={{ fontSize: 11.5, color: "var(--wf-muted)", textAlign: "center" }}>Vendidos hoy: {Number(vendido[p.id]) || 0}</div>
              </div>
            ))}
          </div>
        </>) : null}
        <div style={{ ...etiqueta, marginTop: 16 }}>{abierta ? "Lo vendido hasta ahora" : "Lo que se vendió"}</div>
        {t.lineas.map((l) => (
          <div key={l.id} style={{ ...fila, cursor: "default" }}><span>{l.nombre} × {l.cantidad}</span><b>{fm(l.total)}</b></div>
        ))}
        <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", fontSize: 15 }}><b>Total vendido</b><b style={{ color: C.verde }}>{fm(t.total)}</b></div>
        {venta.cierre && (
          <div style={{ fontSize: 13, padding: "8px 10px", borderRadius: 10, background: "var(--wf-hover)", lineHeight: 1.6 }}>
            Dinero contado: <b>{fm(venta.cierre.hay ?? venta.cierre.contado)}</b>
            {sacadoAlCerrar(venta.cierre) > 0 && <> · en compras: <b>{fm(sacadoAlCerrar(venta.cierre))}</b></>}
            {Number(venta.cierre.contado) !== Number(venta.cierre.vendido) && <span style={{ color: C.rojo }}> · diferencia {fm(Number(venta.cierre.contado) - Number(venta.cierre.vendido))}</span>}
            {Number(venta.cierre.gasto) > 0 && <><br />Ingredientes: {fm(venta.cierre.gasto)} · Ganancia: <b>{fm(Number(venta.cierre.contado) - Number(venta.cierre.gasto))}</b></>}
          </div>
        )}
        </>)}

        {vista === "cerrar" && (<>
          <GuiaEtapa>{abierta ? "Cuando terminen de vender, se cierra la mesa: se cuenta el dinero y se firma." : "La mesa ya se cerró. Si sobró dinero para comprar o se le debe a alguien, devuélvelo aquí."}</GuiaEtapa>
          {!abierta && <div style={{ ...etiqueta }}>Lo que se vendió</div>}
          {!abierta && <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: 14 }}><span>Total vendido</span><b style={{ color: C.verde }}>{fm(t.total)}</b></div>}
          {venta.cierre && <div style={{ fontSize: 13, padding: "8px 10px", borderRadius: 10, background: "var(--wf-hover)" }}>Dinero contado: <b>{fm(venta.cierre.hay ?? venta.cierre.contado)}</b>{sacadoAlCerrar(venta.cierre) > 0 && <> · en compras: <b>{fm(sacadoAlCerrar(venta.cierre))}</b></>}</div>}
          {inversion("cerrar")}
        </>)}

        {vista === "entregar" && (<>
          {est.actual === "terminada" ? <VentaTerminada /> : <GuiaEtapa>Último paso: {est.diezmo?.falta > 0 ? "pasa el diezmo a la Caja general y entrega " : "entrega "}el dinero al tesorero, con las dos firmas.{abierta ? " Primero hay que cerrar la mesa." : ""}</GuiaEtapa>}
          {!abierta && <PorEntregar monto={alTesorero} quien={alTesorero > 0 ? quienTiene(venta, datos.entregas) : ""} venta={venta} datos={datos} fin={fin} onEntregar={() => setPaso({ tipo: "tesorero" })} />}
          <TarjetaDiezmo venta={venta} datos={datos} caja={caja} diezmo={diezmo} soyLider={soyLider} fin={fin} onCambio={onCambio} />
          {est.actual === "terminada" && inversion("cerrar")}
          <ListaRecibos entregas={datos.entregas} ventaId={venta.id} fin={fin} onVer={(entrega) => setPaso({ tipo: "recibo", entrega })} />
          {!abierta && fin.v2 && <button onClick={() => setPaso({ tipo: "tarde" })} style={linkBtn}>+ Recibir dinero que llegó después de cerrar</button>}
        </>)}
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      {enLaActual && vista === "comprar" && (<>
        <button onClick={() => { guardarPaso(venta.id, "vender"); setPasoLocal("vender"); }} style={botonSiguiente}>Siguiente: empezar a vender →</button>
        <PistaEtapa texto="¿No compraron nada? Igual toca Siguiente." />
      </>)}
      {est.actual === "vender" && (vista === "vender" || vista === "cerrar") && abierta && (<>
        <button onClick={() => setPaso({ tipo: "cerrar" })} style={botonSiguiente}><Lock size={15} /> Siguiente: cerrar la mesa y contar →</button>
        <PistaEtapa texto={fin.v2 ? "Se cuenta el dinero, se firma y entra a la caja." : "Se cuenta el dinero, firman las dos y entra a la caja."} />
      </>)}
      {enLaActual && vista === "cerrar" && <PistaEtapa texto="Termina lo de arriba para pasar a Entregar." />}
      {enLaActual && vista === "entregar" && alTesorero > 0 && <button onClick={() => setPaso({ tipo: "tesorero" })} style={!fin.v2 && est.diezmoFalta > 0 ? { ...addBtnStyle, justifyContent: "center", marginTop: 8 } : botonSiguiente}><Landmark size={15} /> Entregar al tesorero · {fm(alTesorero)} →</button>}
      {enLaActual && vista === "entregar" && est.actual !== "terminada" && <PistaEtapa texto={pistaEntregar(est, fin.v2)} />}
      {!enLaActual && <>
        {vista === "entregar" && alTesorero > 0 && <button onClick={() => setPaso({ tipo: "tesorero" })} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 8 }}><Landmark size={14} /> Entregar al tesorero · {fm(alTesorero)}</button>}
        <PistaEtapa volverA={est.actual} onVolver={() => setVista(est.actual)} />
      </>}
    </ModalShell>
  );
}

// Lo que falta entregar y quién lo tiene en este momento.
function PorEntregar({ monto, quien, titulo = "Por entregar al tesorero", venta, datos, fin, onEntregar }) {
  const fm = (v) => formatoMonto(v, fin.moneda);
  // Las compras gastaron todo lo que entró; pero si se pagaron con otro dinero, en la mano sí hay algo que entregar.
  const nadaEntregado = !datos.entregas.some((e) => e.venta_id === venta.id && e.tipo === "tesorero" && !e.anulada_en);
  const hay = fin.v2 && venta.estado === "cerrada" && !(monto > 0) && nadaEntregado ? topePorEntregar(venta, datos.entregas) : 0;
  return (<>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13.5, padding: "8px 10px", borderRadius: 10, background: "var(--wf-hover)" }}>
      <span>{titulo}{quien && <small style={sub}>Lo tiene {quien}</small>}</span><b>{fm(monto)}</b>
    </div>
    {hay > 0.001 && <div style={{ fontSize: 12.5, color: "var(--wf-muted)", lineHeight: 1.5, marginTop: 6 }}>Las compras gastaron todo lo que entró. ¿Se pagaron con otro dinero?<button onClick={onEntregar} style={cambiarBtn}>Entregar {fm(hay)}</button></div>}
  </>);
}

// Cerrar la mesa: se cuenta el dinero y se dice quién se queda con él. Con el SQL del 2026-12-23, la que cobró puede guardarlo
// ella misma (firma una vez) y, si lo recibe el tesorero, queda entregado de una vez con su recibo.
function VentanaCerrarMesa({ venta, total, caja, datos, diezmo, fin, onCerrar, onListo }) {
  const { v2, moneda } = fin;
  const fm = (v) => formatoMonto(v, moneda);
  const yo = { id: fin.miId, nombre: nombrePorId(fin.miembros, fin.miId) };
  const cobra = venta.encargado_id && venta.encargado_id !== fin.miId ? { id: venta.encargado_id, nombre: nombrePorId(fin.miembros, venta.encargado_id), papel: "cobró" } : null;
  const entregan = [cobra, yo].filter((x) => x?.nombre);
  const [contado, setContado] = useState(null); // null = lo que debe haber
  const [gasto, setGasto] = useState("");
  const [conEsteDinero, setConEsteDinero] = useState(true); // las compras se pagaron con el dinero de la mesa
  const [sinBotones, setSinBotones] = useState(false); // se vendió, pero no se marcó en los botones
  const [entrega, setEntrega] = useState((v2 && entregan[0]) || yo);
  const [recibe, setRecibe] = useState({ id: null, nombre: "" });
  const [conDiezmo, setConDiezmo] = useState(null); // null = lo que se sugiere
  const [nota, setNota] = useState("");
  const f = useFirmas(entrega.nombre, recibe.nombre);
  const { trabajando, error, enviar } = useEnvio();
  const compras = datos.gastos.filter((g) => g.venta_id === venta.id && !g.anulado_en && g.de_la_venta).reduce((s, g) => s + Number(g.monto), 0);
  const m = cuentaDeMesa({ total: total.total, compras, extra: leerMonto(gasto) || 0, conEsteDinero, hay: contado === null ? null : leerMonto(contado) || 0 });

  const tesoreros = quienesReciben({ caja, tesorero: fin.tesorero, liderId: fin.liderDe(caja), miembros: fin.miembros });
  const reciben = [v2 && entrega.nombre && { ...entrega, papel: "lo guarda" }, ...tesoreros].filter((x) => x?.nombre).filter((p, i, l) => l.findIndex((x) => x.nombre === p.nombre) === i);
  // Si lo recibe el tesorero (del grupo o de la iglesia), ya no hay que entregárselo después.
  const alTesorero = v2 && !f.misma && !!recibe.id && (recibe.id === caja?.tesorero_id || recibe.id === fin.tesorero?.id);
  const cierre = { vendido: total.piezas ? total.total : m.entro, contado: m.entro, hay: m.hay, gasto: leerMonto(gasto) || 0 };
  const cerrada = { ...venta, estado: "cerrada", cierre };
  const quedaria = estadoEtapas({ venta: cerrada, datos: { ...datos, entregas: [...datos.entregas, { tipo: "mesa", venta_id: venta.id, monto: m.entro }] }, diezmo, caja });
  const incluyeDiezmo = conDiezmo ?? vaALaIglesia(fin, recibe);
  const conDiez = alTesorero && incluyeDiezmo ? Math.min(quedaria.diezmoFalta, quedaria.alTesorero) : 0;

  const cerrar = async () => {
    const e = await cerrarMesa({ ventaId: venta.id, contado: m.entro, hay: v2 ? m.hay : null, recibe: recibe.nombre.trim(), firma: f.firmaRecibe, firma2: f.firmaEntrega, gasto, nota: nota.trim(), entrega: v2 ? entrega.nombre.trim() : null });
    // Si esta segunda anotación fallara (sin señal), la mesa ya quedó cerrada y sale en "Dinero por entregar".
    if (alTesorero && quedaria.alTesorero > 0) await entregarTesorero({ ventaId: venta.id, monto: quedaria.alTesorero, diezmo: conDiez, entrega: entrega.nombre.trim(), recibe: recibe.nombre.trim(), paraUsuarioId: recibe.id, firma: f.firmaRecibe, firma2: f.firmaEntrega, nota: "Al cerrar la mesa" }).catch(() => {});
    return e;
  };
  // Nada marcado: o no se vendió (se cierra sin dinero) o se les olvidó tocar los botones (se cuenta igual).
  if (v2 && !total.piezas && !sinBotones) return (
    <ModalShell title="Cerrar la mesa" icon={Lock} color="var(--wf-brand-accent)" onClose={onCerrar}>
      <p style={{ fontSize: 14, margin: 0, lineHeight: 1.5 }}>En esta mesa no hay nada marcado como vendido.</p>
      <Pie error={error} trabajando={trabajando} texto="No se vendió nada: cerrar la mesa" onClick={() => enviar(() => null, () => cerrarVenta(venta.id, true, { nueva: true }), () => onListo(null))} />
      <button onClick={() => setSinBotones(true)} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 8 }}>Sí entró dinero: contarlo</button>
    </ModalShell>
  );
  return (
    <ModalShell title="Cerrar la mesa" icon={Lock} color="var(--wf-brand-accent)" onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        {total.lineas.filter((l) => l.cantidad).map((l) => <div key={l.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, padding: "4px 0" }}><span>{l.nombre} × {l.cantidad}</span><span>{fm(l.total)}</span></div>)}
        {total.piezas > 0 && <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, padding: "8px 0", borderTop: "1px solid var(--wf-divider)", marginTop: 4 }}><b>Según los botones</b><b>{fm(total.total)}</b></div>}
        <label style={lbl}>¿Se gastó en ingredientes? (opcional, si no lo anotaste en "Anotar compra")</label>
        <input inputMode="decimal" value={gasto} onChange={(e) => setGasto(e.target.value)} placeholder="Ej.: 150" aria-label="Gasto en ingredientes" style={inputStyle} />
        {m.pagado > 0 && (<>
          <label style={lbl}>¿Las compras ({fm(m.pagado)}) se pagaron con el dinero de la mesa?</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <button type="button" aria-pressed={conEsteDinero} onClick={() => setConEsteDinero(true)} style={pill(conEsteDinero)}>Sí, ya se sacó de aquí</button>
            <button type="button" aria-pressed={!conEsteDinero} onClick={() => setConEsteDinero(false)} style={pill(!conEsteDinero)}>No, está completo</button>
          </div>
          <div style={{ fontSize: 12.5, color: "var(--wf-muted)", lineHeight: 1.5, marginTop: 7 }}>{conEsteDinero
            ? (total.piezas > 0 ? <>Se vendieron {fm(total.total)} y {fm(m.sacado)} se usaron para comprar: deben quedar <b style={{ color: "var(--wf-text)" }}>{fm(m.debe)}</b>.</> : <>Cuenta solo lo que queda: lo que se usó para comprar ya está anotado.</>)
            : <>Entonces {fm(Math.min(m.pagado, m.hay))} de este dinero son de quien pagó las compras: devuélveselos antes de entregar el resto.</>}</div>
        </>)}
        <label style={lbl}>Cuenta el dinero: ¿cuánto hay de verdad?</label>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontWeight: 700, color: "var(--wf-muted)" }}>{moneda}</span>
          <input inputMode="decimal" value={contado ?? String(m.debe || "")} onChange={(e) => setContado(e.target.value)} aria-label="Dinero contado" style={{ ...inputStyle, fontSize: 22, fontWeight: 800 }} />
        </div>
        {total.piezas > 0 && <div style={{ fontSize: 12.5, marginTop: 6, fontWeight: 700, color: m.diferencia === 0 ? C.verde : C.rojo }}>{m.diferencia === 0 ? "Cuadra exacto" : m.diferencia > 0 ? `Sobran ${fm(m.diferencia)}` : `Faltan ${fm(-m.diferencia)}`}</div>}
        {v2 && cobra && (<>
          <label style={lbl}>¿Quién lo entrega?</label>
          <ElegirPersona opciones={entregan} miembros={fin.miembros} miId={fin.miId} valor={entrega} onCambiar={setEntrega} etiquetaAria="Quién entrega" />
        </>)}
        <label style={lbl}>{v2 ? "¿Quién se queda con el dinero?" : "¿Quién recibe el dinero?"}</label>
        <ElegirPersona key={entrega.nombre} opciones={reciben} miembros={fin.miembros} miId={fin.miId} valor={recibe} onCambiar={setRecibe} ejemplo="La líder o el tesorero" etiquetaAria="Quién recibe" />
        {v2 && recibe.nombre.trim() && (
          <div style={{ fontSize: 12.5, lineHeight: 1.5, padding: "9px 11px", borderRadius: 11, background: "var(--wf-hover)", marginTop: 8 }}>
            {alTesorero ? <>Con esto ya queda <b>entregado al tesorero</b>. No hay que anotarlo otra vez.</>
              : <>Queda en "Dinero por entregar" hasta que {f.misma ? "se lo entregues" : `${recibe.nombre.trim()} se lo entregue`} al tesorero.</>}
          </div>
        )}
        {alTesorero && quedaria.diezmoFalta > 0 && <CasillaDiezmo incluye={incluyeDiezmo} onCambiar={setConDiezmo} diezmo={conDiez} falta={quedaria.diezmoFalta} quedan={quedaria.alTesorero - conDiez} caja={caja} fm={fm} />}
        <label style={lbl}>Detalles (opcional)</label>
        <textarea value={nota} onChange={(e) => setNota(e.target.value.slice(0, 300))} rows={2} placeholder="Ej.: Sobraron 6 tostadas; faltó cambio" style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }} />
        <FirmasDeEntrega f={f} />
      </div>
      <Pie error={error} trabajando={trabajando} texto="Cerrar y dar recibo" onClick={() => enviar(
        () => !(m.entro > 0) ? "Escribe cuánto dinero hay" : !entrega.nombre.trim() ? "Elige quién lo entrega" : !recibe.nombre.trim() ? (v2 ? "Elige quién se queda con el dinero" : "Elige quién recibe el dinero") : faltaFirma(f),
        cerrar, (e) => onListo(e, cierre))} />
    </ModalShell>
  );
}

// Dinero que llega con la mesa ya cerrada (alguien pagó después): primero quién lo entrega y luego lo de siempre.
function VentanaDineroTarde({ venta, datos, fin, onCerrar, onListo }) {
  const [quien, setQuien] = useState({ id: null, nombre: "" });
  const { trabajando, error, enviar } = useEnvio();
  const ya = datos.hermanos.filter((h) => h.venta_id === venta.id).sort(ordenNombre).map((h) => ({ id: h.usuario_id, nombre: h.nombre }));
  return (
    <ModalShell title="Dinero que llegó después" icon={HandCoins} color={C.verde} onClose={onCerrar}>
      <label style={{ ...lbl, marginTop: 0 }}>¿Quién lo entrega?</label>
      <ElegirPersona opciones={ya} miembros={fin.miembros} miId={fin.miId} valor={quien} onCambiar={setQuien} etiquetaAria="Quién lo entrega" />
      <Pie error={error} trabajando={trabajando} texto="Siguiente" onClick={() => enviar(() => quien.nombre.trim() ? null : "Elige quién lo entrega",
        async () => ({ ...(await personaDeVenta(venta.id, datos.hermanos, quien.nombre, quien.id)), falta: 0, meta: 0 }), onListo)} />
    </ModalShell>
  );
}

// ---------- Venta por pedidos ----------
function VentanaPedidos({ venta, diezmo, datos, caja, miembros, moneda, pdfBase, iglesiaId, soyLider, puedoCerrar = soyLider, miId, fin, onCerrar, onCambio }) {
  const [paso, setPaso] = useState(null); // { tipo: "pedido", pedido? } | { tipo: "recibir", hermano } | { tipo: "productos" | "ayudantes" } o una de ventanaComun
  const [filtro, setFiltro] = useState("todos");
  const [error, setError] = useState(null);
  const [copiado, setCopiado] = useState(false);
  const fm = (v) => formatoMonto(v, moneda);
  const r = resumenPedidos(venta, datos.pedidos, datos.hermanos, datos.entregas);
  const alTesorero = porEntregarAlTesorero(venta, datos.entregas, datos.gastos);
  const abierta = venta.estado === "abierta";
  const encargada = nombrePorId(miembros, venta.encargado_id);
  const cierro = puedoCerrar || (fin.v2 && venta.encargado_id === miId);
  const recibo = abierta || fin.v2; // también se recibe lo que llega con la venta ya cerrada
  const puedoAyudantes = soyLider || venta.encargado_id === miId || venta.creado_por === miId;
  const nombrePersona = Object.fromEntries(r.personas.map((h) => [h.id, h.nombre]));
  const lista = filtro === "entregar" ? r.sinEntregar : filtro === "pagar" ? r.sinPagar : r.pedidos;
  const listo = (entrega) => { onCambio(); setPaso({ tipo: "recibo", entrega }); };
  const yoNombre = miembros.find((m) => m.id === miId)?.nombre;
  const esYo = (h) => h.usuario_id === miId || (!!yoNombre && h.nombre === yoNombre);
  const [pasoLocal, setPasoLocal] = useState(() => pasoGuardado(venta.id));
  const est = estadoEtapas({ venta, datos, diezmo, caja, paso: pasoLocal });
  const [vista, setVista] = useVistaEtapa(est.actual);
  const avanzar = (p) => { guardarPaso(venta.id, p); setPasoLocal(p); };

  const mandarWhatsApp = async () => {
    const texto = textoWhatsAppPedidos(venta, r, moneda);
    if (navigator.share) { try { await navigator.share({ text: texto }); return; } catch (e) { if (e?.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank"); }
  };

  if (paso?.tipo === "pedido") return <VentanaPedido venta={venta} pedido={paso.pedido} personas={r.personas} hermanos={datos.hermanos} miembros={miembros} miId={miId} moneda={moneda} soyLider={soyLider}
    onCerrar={() => setPaso(null)} onGuardado={() => { onCambio(); setPaso(null); }} />;
  if (paso?.tipo === "recibir") return <VentanaRecibir venta={venta} hermano={paso.hermano} soyYo={esYo(paso.hermano)} fin={fin} onCerrar={() => setPaso(null)} onListo={listo} />;
  if (paso?.tipo === "productos") return <VentanaProductos venta={venta} moneda={moneda}
    usados={new Set(datos.pedidos.filter((x) => x.venta_id === venta.id && !x.anulado_en).flatMap((x) => Object.keys(x.lineas || {})))}
    aviso="Los pedidos que todavía no se pagan se actualizan al precio nuevo. Los que ya se pagaron se quedan con lo que se cobró." onCerrar={() => setPaso(null)} onListo={() => { onCambio(); setPaso(null); }} />;
  if (paso?.tipo === "ayudantes") return <VentanaAyudantes venta={venta} miembros={miembros} onCerrar={() => setPaso(null)} onListo={() => { onCambio(); setPaso(null); }} />;
  const comun = ventanaComun({ paso, setPaso, venta, caja, datos, max: alTesorero, diezmoFalta: est.diezmoFalta, soyLider, fin, onCambio });
  if (comun) return comun;

  const ayudantes = (venta.ayudantes || []).map((id) => miembros.find((m) => m.id === id)?.nombre).filter(Boolean).sort((a, b) => a.localeCompare(b, "es"));
  const porEntregar = r.personas.filter((h) => h.tiene > 0);

  const enLaActual = vista === est.actual || (vista === "entregar" && est.actual === "terminada");
  const cerrarLaVenta = async () => {
    const avisos = [];
    if (r.porCobrar > 0) avisos.push(`Faltan ${fm(r.porCobrar)} por cobrar (se pueden seguir marcando como pagados).`);
    if (porEntregar.length) avisos.push(`Todavía hay dinero por recoger de ${porEntregar.map((h) => h.nombre).join(", ")}: ${fin.v2 ? "lo puedes recibir también después de cerrar" : "después de cerrar ya no se puede recibir"}.`);
    if (!(await confirmDialog([...avisos, "Ya no se podrán anotar pedidos. Se puede volver a abrir."].join(" "), { titulo: "¿Cerrar la venta?", textoConfirmar: "Cerrar venta" }))) return;
    try { await cerrarVenta(venta.id, true, { nueva: fin.v2 }); onCambio(); } catch (e) { setError(e.message); }
  };
  const volverAAbrir = async () => { try { await cerrarVenta(venta.id, false, { nueva: fin.v2 }); onCambio(); } catch (e) { setError(e.message); } };
  const inversion = (parte) => <TarjetaInversion parte={parte} venta={venta} datos={datos} cobrado={r.cobrado} caja={caja} moneda={moneda} pdfBase={pdfBase} iglesiaId={iglesiaId} soyLider={soyLider} miId={miId} miembros={miembros} fin={fin} onCambio={onCambio} />;
  const totalPorRecoger = porEntregar.reduce((x, h) => x + h.tiene, 0);
  const listaPorRecoger = porEntregar.map((h) => (
    <div key={h.id} style={{ ...fila, cursor: "default" }}>
      <span>{h.nombre}<small style={sub}>Cobró {fm(h.cobro)}{h.entrego ? ` · ya entregó ${fm(h.entrego)}` : ""}</small></span>
      <button disabled={!recibo} onClick={() => setPaso({ tipo: "recibir", hermano: { ...h, falta: h.tiene, meta: 0 } })} style={{ ...pill(true), display: "flex", alignItems: "center", gap: 4, opacity: recibo ? 1 : 0.5 }}><HandCoins size={13} /> {esYo(h) ? "Pasar a la caja" : "Recibir"} {fm(h.tiene)}</button>
    </div>
  ));

  return (
    <ModalShell title={venta.nombre} icon={ClipboardList} color="var(--wf-brand-accent)" onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>{caja?.nombre} · Por pedidos{encargada ? ` · Encargada: ${encargada}` : ""} · {ESTADO_ETAPA[est.actual]}</div>
        <BarraEtapas etapas={est.etapas} actual={est.actual} vista={vista} onVer={setVista} />

        {vista === "planificar" && (<>
          <GuiaEtapa>Esto se decidió al crear la venta. Los productos y precios se pueden cambiar mientras la venta esté abierta.</GuiaEtapa>
          <div style={etiqueta}>Productos</div>
          {(venta.productos || []).map((p) => <div key={p.id} style={{ ...fila, cursor: "default" }}><span>{p.nombre}</span><b>{fm(p.precio)}</b></div>)}
          {abierta && puedoCerrar && <button onClick={() => setPaso({ tipo: "productos" })} style={botonEditarPrecios}><Pencil size={13} /> Editar productos y precios</button>}
          <div style={{ ...etiqueta, marginTop: 16 }}>Encargada</div>
          <div style={{ fontSize: 13.5, padding: "8px 0" }}>{encargada || "Nadie por ahora"}{puedoCerrar && <button onClick={() => setPaso({ tipo: "encargada" })} style={cambiarBtn}>Cambiar</button>}</div>
          <div style={{ ...etiqueta, marginTop: 8 }}>Ayudantes</div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 13, padding: "8px 0" }}>
            <span style={{ color: ayudantes.length ? "var(--wf-text)" : "var(--wf-muted)" }}>{ayudantes.length ? ayudantes.join(", ") : "Nadie más anota pedidos"}</span>
            {puedoAyudantes && <button onClick={() => setPaso({ tipo: "ayudantes" })} style={{ ...pill(false), display: "flex", alignItems: "center", gap: 4 }}><UserPlus size={13} /> Elegir</button>}
          </div>
          {!abierta && cierro && <button onClick={volverAAbrir} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 12 }}><Unlock size={14} /> Volver a abrir la venta</button>}
        </>)}

        {vista === "comprar" && (<>
          <GuiaEtapa>¿Compraron algo para la venta? Anota cada compra con la foto de la factura. Si alguien les dio dinero para comprar, anótalo también.</GuiaEtapa>
          {inversion("comprar")}
        </>)}

        {vista === "vender" && (<>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
            {[["Pedidos", r.pedidos.length, "var(--wf-heading)"], ["Cobrado", fm(r.cobrado), C.verde], ["Falta cobrar", fm(r.porCobrar), r.porCobrar > 0 ? C.rojo : "var(--wf-muted)"]].map(([k, v, col]) => (
              <div key={k} style={{ background: "var(--wf-hover)", borderRadius: 12, padding: "8px 9px" }}><div style={{ ...etiqueta, fontSize: 11.5 }}>{k}</div><b style={{ fontSize: 15, color: col }}>{v}</b></div>
            ))}
          </div>
          {r.preparar.length > 0 && (
            <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: 12, background: "color-mix(in srgb, var(--wf-brand-accent) 10%, var(--wf-card))" }}>
              <div style={{ ...etiqueta, color: "var(--wf-text-2)" }}>Hay que preparar</div>
              <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2 }}>{r.preparar.map((p) => `${p.cantidad} ${p.nombre}`).join(" · ")}</div>
            </div>
          )}
          {abierta && <button onClick={() => setPaso({ tipo: "pedido" })} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 10, padding: 12, fontWeight: 700 }}><Plus size={16} /> Anotar pedido</button>}
          <button onClick={mandarWhatsApp} disabled={!r.pedidos.length} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 8, opacity: r.pedidos.length ? 1 : 0.5 }}><Send size={14} /> {copiado ? "Lista copiada: pégala en WhatsApp" : "Mandar lista por WhatsApp"}</button>
          <div style={{ display: "flex", gap: 6, marginTop: 14, flexWrap: "wrap" }}>
            {[["todos", `Todos (${r.pedidos.length})`], ["entregar", `Por entregar (${r.sinEntregar.length})`], ["pagar", `Falta pagar (${r.sinPagar.length})`]].map(([k, t]) => <button key={k} onClick={() => setFiltro(k)} style={pill(filtro === k)}>{t}</button>)}
          </div>
          {!lista.length && <div style={{ fontSize: 13, color: "var(--wf-muted)", padding: "12px 0" }}>{r.pedidos.length ? "Nada aquí." : "Todavía no hay pedidos. Toca \"Anotar pedido\"."}</div>}
          {lista.map((p) => (
            <button key={p.id} onClick={() => setPaso({ tipo: "pedido", pedido: p })} style={{ ...fila, alignItems: "flex-start" }}>
              <span style={{ minWidth: 0 }}>
                <span style={{ fontWeight: 600 }}>{p.cliente}</span>
                <small style={sub}>{textoPedido(p, venta.productos)}{p.entrega_id && nombrePersona[p.entrega_id] ? ` · lo lleva ${nombrePersona[p.entrega_id]}` : ""}</small>
                <span style={{ display: "flex", gap: 5, marginTop: 5 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, padding: "2px 7px", borderRadius: 999, background: p.entregado_en ? "#E3F3EE" : "var(--wf-hover)", color: p.entregado_en ? C.verde : "var(--wf-muted)" }}>{p.entregado_en ? "✓ Entregado" : "Sin entregar"}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, padding: "2px 7px", borderRadius: 999, background: p.pagado_en ? "#E3F3EE" : "#FCECEA", color: p.pagado_en ? C.verde : C.rojo }}>{p.pagado_en ? `✓ Pagado${nombrePersona[p.cobro_id] ? ` a ${nombrePersona[p.cobro_id]}` : ""}` : "Falta pagar"}</span>
                </span>
              </span>
              <b style={{ whiteSpace: "nowrap" }}>{fm(p.total)}</b>
            </button>
          ))}
          {porEntregar.length > 0 && (<>
            <div style={{ ...etiqueta, marginTop: 16 }}>Dinero por entregar a la encargada</div>
            {listaPorRecoger}
          </>)}
        </>)}

        {vista === "cerrar" && (<>
          <GuiaEtapa>{abierta ? "Ya no se venden más. Recoge el dinero de quien cobró y, si sobró dinero para comprar, devuélvelo. Después cierra la venta." : porEntregar.length ? "La venta está cerrada, pero falta recoger el dinero de quien cobró." : "La venta está cerrada. Si sobró dinero para comprar o se le debe a alguien, devuélvelo aquí."}</GuiaEtapa>
          {r.porCobrar > 0 && <div style={{ fontSize: 13, color: C.rojo, marginBottom: 8 }}>Faltan {fm(r.porCobrar)} por cobrar ({r.sinPagar.length} {r.sinPagar.length === 1 ? "pedido" : "pedidos"}). Se marcan como pagados en Vender.</div>}
          <div style={etiqueta}>Dinero por recoger</div>
          {porEntregar.length ? listaPorRecoger : <div style={{ fontSize: 13, color: C.verde, padding: "8px 0", fontWeight: 600 }}>✓ Ya se recogió todo lo cobrado</div>}
          {!recibo && porEntregar.length > 0 && <div style={{ fontSize: 12.5, color: "var(--wf-muted)", marginTop: 6 }}>Para recibir este dinero hay que volver a abrir la venta.</div>}
          {!recibo && porEntregar.length > 0 && puedoCerrar && <button onClick={volverAAbrir} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 8 }}><Unlock size={14} /> Volver a abrir para recibirlo</button>}
          {inversion("cerrar")}
        </>)}

        {vista === "entregar" && (<>
          {est.actual === "terminada" ? <VentaTerminada /> : <GuiaEtapa>Último paso: {est.diezmo?.falta > 0 ? "pasa el diezmo a la Caja general y entrega " : "entrega "}el dinero al tesorero, con las dos firmas.{abierta ? " (La venta sigue abierta: lo normal es entregar al final, pero si ya tienes dinero puedes entregarlo.)" : ""}</GuiaEtapa>}
          <PorEntregar monto={alTesorero} quien={alTesorero > 0 ? quienTiene(venta, datos.entregas) || encargada : ""} venta={venta} datos={datos} fin={fin} onEntregar={() => setPaso({ tipo: "tesorero" })} />
          {/* Lo cobrado que nadie ha pasado a la caja: sin esto la etapa decía Q0.00 y no se entendía por qué (2026-12-23). */}
          {porEntregar.length > 0 && (
            <div style={{ fontSize: 13, lineHeight: 1.5, padding: "9px 11px", borderRadius: 11, background: "color-mix(in srgb, var(--wf-brand-accent) 11%, var(--wf-card))", marginTop: 8 }}>
              Antes falta recoger <b>{fm(totalPorRecoger)}</b> de quien cobró ({porEntregar.map((h) => h.nombre).join(", ")}).
              <button onClick={() => setVista("cerrar")} style={{ ...cambiarBtn, padding: "0 0 0 6px" }}>Recogerlo</button>
            </div>
          )}
          <TarjetaDiezmo venta={venta} datos={datos} cobrado={r.cobrado} caja={caja} diezmo={diezmo} soyLider={soyLider} fin={fin} onCambio={onCambio} />
          {est.actual === "terminada" && inversion("cerrar")}
          <ListaRecibos entregas={datos.entregas} ventaId={venta.id} fin={fin} onVer={(entrega) => setPaso({ tipo: "recibo", entrega })} />
        </>)}
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      {enLaActual && vista === "comprar" && (<>
        <button onClick={() => avanzar("vender")} style={botonSiguiente}>Siguiente: empezar a vender →</button>
        <PistaEtapa texto="¿No compraron nada? Igual toca Siguiente." />
      </>)}
      {enLaActual && vista === "vender" && (<>
        <button onClick={() => avanzar("cerrar")} style={botonSiguiente}>Siguiente: ya terminamos de vender →</button>
        <PistaEtapa texto={r.porCobrar > 0 ? `${r.sinPagar.length === 1 ? "Falta 1 pedido" : `Faltan ${r.sinPagar.length} pedidos`} por cobrar. Puedes seguir igual.` : null} />
      </>)}
      {/* "Ya terminamos de vender" se guarda en el teléfono de la encargada: desde otro también se puede cerrar aquí. */}
      {(enLaActual || est.actual === "vender") && vista === "cerrar" && abierta && (cierro
        ? <><button onClick={cerrarLaVenta} style={botonSiguiente}><Lock size={15} /> Listo: cerrar la venta →</button>
            <PistaEtapa texto={porEntregar.length || est.devolver || est.reembolsos.length ? "Primero termina lo de arriba." : "Después solo falta entregar a tesorería."} /></>
        : <PistaEtapa texto="Cuando esté todo recogido, la líder cierra la venta." />)}
      {enLaActual && vista === "entregar" && alTesorero > 0 && <button onClick={() => setPaso({ tipo: "tesorero" })} style={!fin.v2 && est.diezmoFalta > 0 ? { ...addBtnStyle, justifyContent: "center", marginTop: 8 } : botonSiguiente}><Landmark size={15} /> Entregar al tesorero · {fm(alTesorero)} →</button>}
      {enLaActual && vista === "entregar" && est.actual !== "terminada" && <PistaEtapa texto={pistaEntregar(est, fin.v2)} />}
      {!enLaActual && <>
        {vista === "entregar" && alTesorero > 0 && <button onClick={() => setPaso({ tipo: "tesorero" })} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 8 }}><Landmark size={14} /> Entregar al tesorero · {fm(alTesorero)}</button>}
        <PistaEtapa volverA={est.actual} onVolver={() => setVista(est.actual)} />
      </>}
    </ModalShell>
  );
}

function VentanaPedido({ venta, pedido, personas, hermanos, miembros, miId, moneda, soyLider, onCerrar, onGuardado }) {
  const [cliente, setCliente] = useState(pedido?.cliente || "");
  const [telefono, setTelefono] = useState(pedido?.telefono || "");
  const [lineas, setLineas] = useState(pedido?.lineas || {});
  const [entregaId, setEntregaId] = useState(pedido?.entrega_id || null);
  const [nota, setNota] = useState(pedido?.nota || "");
  const [cobrando, setCobrando] = useState(false);
  const [otraPersona, setOtraPersona] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState(null);
  const pagado = !!pedido?.pagado_en;
  const fm = (v) => formatoMonto(v, moneda);
  const total = (venta.productos || []).reduce((s, p) => s + (Number(lineas[p.id]) || 0) * Number(p.precio), 0);
  const yo = miembros.find((m) => m.id === miId)?.nombre;
  // De un toque: la encargada, sus ayudantes, quien anota y los que ya cobraron o llevaron algo en esta venta.
  const equipo = [venta.encargado_id, ...(venta.ayudantes || []), miId].map((id) => miembros.find((m) => m.id === id)).filter((m) => m?.nombre);
  const nombres = [...new Set([...(personas || []), ...equipo].map((h) => h.nombre))].sort((a, b) => a.localeCompare(b, "es"));
  const idDe = async (nombre) => (await personaDeVenta(venta.id, hermanos, nombre, equipo.find((m) => m.nombre === nombre)?.id || null)).id;
  const cambiar = (id, d) => setLineas((l) => ({ ...l, [id]: Math.max(0, (Number(l[id]) || 0) + d) }));
  const nombreEntrega = personas.find((h) => h.id === entregaId)?.nombre;

  const correr = async (fn) => { setTrabajando(true); setError(null); try { await fn(); onGuardado(); } catch (e) { setError(e.message); setTrabajando(false); } };
  const guardar = (extra) => correr(async () => {
    if (!cliente.trim()) throw new Error("Escribe el nombre del cliente");
    if (!total) throw new Error("Elige qué pide");
    const g = pagado ? pedido : await guardarPedido({ id: pedido?.id, ventaId: venta.id, cliente, telefono, lineas, entregaId, nota });
    if (pagado && (entregaId !== pedido.entrega_id || nota !== pedido.nota || cliente !== pedido.cliente || telefono !== pedido.telefono)) {
      await marcarPedido(pedido.id, { entrega_id: entregaId, nota: nota.slice(0, 200), cliente: cliente.trim().slice(0, 80), telefono: telefono.trim().slice(0, 30) });
    }
    if (extra) await marcarPedido(g.id, extra);
  });
  const pagar = (nombre) => correr(async () => {
    if (!cliente.trim()) throw new Error("Escribe el nombre del cliente");
    if (!total) throw new Error("Elige qué pide");
    const g = await guardarPedido({ id: pedido?.id, ventaId: venta.id, cliente, telefono, lineas, entregaId, nota });
    await marcarPedido(g.id, { pagado_en: new Date().toISOString(), cobro_id: await idDe(nombre) });
  });
  const elegirEntrega = async (nombre) => { try { setEntregaId(await idDe(nombre)); } catch (e) { setError(e.message); } };

  if (cobrando) return (
    <ModalShell title="¿Quién cobró?" icon={HandCoins} color={C.verde} onClose={() => setCobrando(false)}>
      <p style={{ fontSize: 13, color: "var(--wf-muted)", margin: "0 0 10px" }}>{cliente} pagó {fm(total)}. ¿Quién tiene ese dinero?</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{nombres.map((n) => <button key={n} disabled={trabajando} onClick={() => pagar(n)} style={pill(false)}>{n}{n === yo ? " (yo)" : ""}</button>)}</div>
      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
        <input value={otraPersona} onChange={(e) => setOtraPersona(e.target.value.slice(0, 80))} placeholder="Otra persona" style={{ ...inputStyle, flex: 1 }} />
        <button disabled={!otraPersona.trim() || trabajando} onClick={() => pagar(otraPersona.trim())} style={{ ...pill(true), opacity: otraPersona.trim() ? 1 : 0.5 }}>Listo</button>
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
    </ModalShell>
  );

  return (
    <ModalShell title={pedido ? "Pedido" : "Anotar pedido"} icon={ClipboardList} color="var(--wf-brand-accent)" onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <label style={{ ...lbl, marginTop: 0 }}>Cliente</label>
        <input value={cliente} onChange={(e) => setCliente(e.target.value.slice(0, 80))} placeholder="Ej.: Doña Marta" autoFocus={!pedido} style={inputStyle} />
        <input value={telefono} onChange={(e) => setTelefono(e.target.value.slice(0, 30))} inputMode="tel" placeholder="Teléfono (opcional)" style={{ ...inputStyle, marginTop: 6 }} />
        <label style={lbl}>¿Qué pide?</label>
        {(venta.productos || []).map((p) => (
          <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0", borderBottom: "1px solid var(--wf-divider)" }}>
            <span style={{ flex: 1, fontSize: 14 }}>{p.nombre}<small style={sub}>{fm(p.precio)}</small></span>
            <button disabled={pagado} onClick={() => cambiar(p.id, -1)} aria-label={`Menos ${p.nombre}`} style={{ ...pill(false), width: 36, height: 36, padding: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><Minus size={15} /></button>
            <b style={{ width: 28, textAlign: "center", fontSize: 17 }}>{Number(lineas[p.id]) || 0}</b>
            <button disabled={pagado} onClick={() => cambiar(p.id, 1)} aria-label={`Más ${p.nombre}`} style={{ ...pill(true), width: 36, height: 36, padding: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><Plus size={15} /></button>
          </div>
        ))}
        <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", fontSize: 16 }}><b>Total</b><b>{fm(total)}</b></div>
        <label style={lbl}>¿Quién lo lleva? (opcional)</label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <button onClick={() => setEntregaId(null)} style={pill(!entregaId)}>Nadie aún</button>
          {nombres.map((n) => <button key={n} onClick={() => elegirEntrega(n)} style={pill(nombreEntrega === n)}>{n}{n === yo ? " (yo)" : ""}</button>)}
        </div>
        <input value={nota} onChange={(e) => setNota(e.target.value.slice(0, 200))} placeholder="Nota (dirección, sin cebolla…)" style={{ ...inputStyle, marginTop: 10 }} />
        {pagado && <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 8 }}>Ya está pagado: lo que pidió no se cambia.</div>}
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
        <button disabled={trabajando} onClick={() => guardar(pedido?.entregado_en ? { entregado_en: null } : { entregado_en: new Date().toISOString() })}
          style={{ ...addBtnStyle, justifyContent: "center", background: pedido?.entregado_en ? "#E3F3EE" : undefined }}><Truck size={14} /> {pedido?.entregado_en ? "✓ Entregado" : "Entregado"}</button>
        {pagado
          ? <button disabled={trabajando || !soyLider} onClick={() => guardar({ pagado_en: null, cobro_id: null })} title={soyLider ? "" : "Solo el líder del grupo quita un pago"} style={{ ...addBtnStyle, justifyContent: "center", background: "#E3F3EE", color: C.verde }}>✓ Pagado</button>
          : <button disabled={trabajando} onClick={() => { if (!cliente.trim()) setError("Escribe el nombre del cliente"); else if (!total) setError("Elige qué pide"); else setCobrando(true); }} style={{ ...addBtnStyle, justifyContent: "center", color: C.verde }}><HandCoins size={14} /> Pagado</button>}
      </div>
      <button disabled={trabajando} onClick={() => guardar()} style={{ ...primaryBtn, marginTop: 8, padding: 12, opacity: trabajando ? 0.6 : 1 }}>{trabajando ? "Guardando…" : pedido ? "Guardar" : "Guardar pedido"}</button>
      {pedido && !pagado && <button disabled={trabajando} onClick={async () => {
        if (await confirmDialog("El pedido queda anotado como anulado.", { titulo: "¿Anular este pedido?", textoConfirmar: "Anular", danger: true })) correr(() => marcarPedido(pedido.id, { anulado_en: new Date().toISOString() }));
      }} style={{ background: "none", border: "none", color: C.rojo, fontSize: 13, fontWeight: 600, marginTop: 8, cursor: "pointer", fontFamily: "inherit" }}>Anular pedido</button>}
    </ModalShell>
  );
}

// Aviso (en la app y push si tiene el teléfono suscrito) a quien le toca cobrar o ayudar en una venta.
// Usa la misma función de las asignaciones; si falla, la venta queda igual.
function avisarVenta(usuarioId, miId, venta, papel) {
  if (!usuarioId || usuarioId === miId) return;
  const titulo = papel === "ayudante" ? `Te agregaron a la venta "${venta.nombre}"` : `Te toca cobrar en "${venta.nombre}"`;
  const cuerpo = papel === "ayudante" ? "Ya puedes anotar pedidos. Ábrela en Finanzas." : "Ábrela en la pestaña Finanzas para empezar a cobrar.";
  callUsersFunction("notificar-asignacion", { usuario_id: usuarioId, tipo: "asignacion", titulo, cuerpo }).catch(() => {});
}

function VentanaAyudantes({ venta, miembros, onCerrar, onListo }) {
  const [sel, setSel] = useState(new Set(venta.ayudantes || []));
  const [error, setError] = useState(null);
  const gente = useMemo(() => [...miembros].filter((m) => m.nombre && m.id !== venta.encargado_id).sort(ordenNombre), [miembros, venta.encargado_id]);
  const guardar = async () => {
    try {
      await ponerAyudantes(venta.id, [...sel]);
      [...sel].filter((id) => !(venta.ayudantes || []).includes(id)).forEach((id) => avisarVenta(id, null, venta, "ayudante"));
      onListo();
    } catch (e) { setError(e.message); }
  };
  return (
    <ModalShell title="Ayudantes" icon={UserPlus} color="var(--wf-brand-accent)" onClose={onCerrar} alto>
      <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "0 0 8px", lineHeight: 1.5 }}>Pueden anotar pedidos y marcarlos entregados o pagados en esta venta. No ven nada más de Finanzas.</p>
      <div style={{ flex: 1, overflowY: "auto" }}>
        {gente.map((m) => (
          <label key={m.id} style={{ ...fila, cursor: "pointer" }}>
            <span>{m.nombre}</span>
            <input type="checkbox" checked={sel.has(m.id)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })} style={{ width: 20, height: 20 }} />
          </label>
        ))}
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      <button onClick={guardar} style={{ ...primaryBtn, marginTop: 10, padding: 12 }}>Guardar</button>
    </ModalShell>
  );
}

// Quién puede crear ventas en una caja (Eldin, 2026-12-16): las encargadas de ventas del grupo.
export function VentanaVendedores({ caja, miembros, onCerrar, onListo }) {
  const [sel, setSel] = useState(new Set(caja.vendedores || []));
  const [error, setError] = useState(null);
  const gente = useMemo(() => [...miembros].filter((m) => m.nombre).sort(ordenNombre), [miembros]);
  const guardar = async () => {
    try {
      await ponerVendedores(caja.id, [...sel]);
      [...sel].filter((id) => !(caja.vendedores || []).includes(id)).forEach((id) =>
        callUsersFunction("notificar-asignacion", { usuario_id: id, tipo: "asignacion", titulo: `Ya puedes crear ventas para ${caja.nombre}`, cuerpo: "Ábrelo en la pestaña Finanzas → Nueva venta." }).catch(() => {}));
      onListo();
    } catch (e) { setError(e.message); }
  };
  return (
    <ModalShell title={`Ventas de ${caja.nombre}`} icon={UserPlus} color="var(--wf-brand-accent)" onClose={onCerrar} alto>
      <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "0 0 8px", lineHeight: 1.5 }}>Estas personas pueden crear y cerrar sus propias ventas para esta caja, dentro o fuera del culto. Ven solo sus ventas, no el dinero de la caja.</p>
      <div style={{ flex: 1, overflowY: "auto" }}>
        {gente.map((m) => (
          <label key={m.id} style={{ ...fila, cursor: "pointer" }}>
            <span>{m.nombre}</span>
            <input type="checkbox" checked={sel.has(m.id)} onChange={() => setSel((s) => { const n = new Set(s); if (n.has(m.id)) n.delete(m.id); else n.add(m.id); return n; })} style={{ width: 20, height: 20 }} />
          </label>
        ))}
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      <button onClick={guardar} style={{ ...primaryBtn, marginTop: 10, padding: 12 }}>Guardar</button>
    </ModalShell>
  );
}

const botonSiguiente = { ...primaryBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 10, padding: 13, fontSize: 15 };
const botonEditarPrecios = { display: "inline-flex", alignItems: "center", gap: 5, marginTop: 6, background: "none", border: "none", padding: 0, color: "var(--wf-brand-accent)", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" };

// Editar productos y precios de una venta abierta (Eldin, 2026-12-17). Un producto que ya se vendió o
// está en un pedido no se puede quitar (solo cambiarle nombre o precio).
function VentanaProductos({ venta, moneda, usados, aviso, onCerrar, onListo }) {
  const [lista, setLista] = useState(() => (venta.productos || []).map((p) => ({ ...p, precio: String(p.precio) })));
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const cambiar = (i, patch) => setLista((ls) => ls.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const guardar = async () => {
    const malo = lista.find((p) => p.id && usados.has(p.id) && !(p.nombre.trim() && leerMonto(p.precio) > 0));
    if (malo) { setError(`"${malo.nombre || "Un producto"}" ya tiene ventas: déjale nombre y precio`); return; }
    setGuardando(true); setError(null);
    try { await guardarProductos(venta.id, lista); onListo(); } catch (e) { setError(e.message); setGuardando(false); }
  };
  return (
    <ModalShell title="Productos y precios" icon={Pencil} color="var(--wf-brand-accent)" onClose={onCerrar} alto>
      <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "0 0 8px", lineHeight: 1.5 }}>{aviso}</p>
      <div style={{ flex: 1, overflowY: "auto" }}>
        {lista.map((p, i) => (
          <div key={p.id || i} style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
            <input value={p.nombre} onChange={(e) => cambiar(i, { nombre: e.target.value.slice(0, 40) })} placeholder="Producto" style={{ ...inputStyle, flex: 1 }} />
            <span style={{ fontWeight: 700, color: "var(--wf-muted)" }}>{moneda}</span>
            <input inputMode="decimal" value={p.precio} onChange={(e) => cambiar(i, { precio: e.target.value })} placeholder="0" style={{ ...inputStyle, width: 80 }} />
            {!(p.id && usados.has(p.id)) && <button onClick={() => setLista((ls) => ls.filter((_, j) => j !== i))} aria-label={`Quitar ${p.nombre || "producto"}`} style={{ ...pill(false), padding: "8px 10px", color: C.rojo }}><Ban size={14} /></button>}
          </div>
        ))}
        <button onClick={() => setLista((ls) => [...ls, { nombre: "", precio: "" }])} style={{ ...addBtnStyle, justifyContent: "center" }}><Plus size={14} /> Agregar producto</button>
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      <button onClick={guardar} disabled={guardando} style={{ ...primaryBtn, marginTop: 10, padding: 12, opacity: guardando ? 0.6 : 1 }}>{guardando ? "Guardando…" : "Guardar precios"}</button>
    </ModalShell>
  );
}
