import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, ChevronLeft, ChevronRight, Plus, Minus, FileText, Paperclip, Settings, Loader2, Check, Ban, Banknote, Church, HandCoins, Wallet, HeartHandshake, Lock, Trash2, Users } from "lucide-react";
import { useCerrarConAtras } from "../lib/atras.js";
import { ModalShell, inputStyle, primaryBtn, addBtnStyle, EncabezadoPestana } from "../pantallas/compartido.jsx";
import { todayLocal } from "../lib/dates.js";
import { confirmDialog } from "../lib/confirm.js";
import {
  formatoMonto, leerMonto, rangoMes, nombreMes, resumenPeriodo, saldosPorCaja, ordenarCajas, categoriasPara, categoriasUsadas,
  lineasIniciales, totalConteo, faltaParaCerrar, cargarFinanzas, subirRecibo, urlRecibo, guardarMovimiento, anularMovimiento,
  guardarConteo, cerrarConteo, borrarConteo, darAcceso, quitarAcceso, cambiarMoneda, crearCaja, cargarVentas, cargarDiezmo, textoModoDiezmo,
  fechaCorta, meEntregaron, entregasDelMes, dineroPendiente, conteosSinEntregar, ventasTerminadasSinDiezmo, darDinero,
} from "../lib/finanzas.js";
import { VentanaElegirTesorero } from "./TesoreroGrupo.jsx";
import { pdfInforme, pdfComprobante, fechaLarga, pdfTodasLasFinanzas, nombreArchivoExportar } from "../lib/finanzasPdf.js";
import { BotonesPdf, ElegirPersona, faltaFirma, Firma, FirmasDeEntrega, SubirFoto, achicarFoto, useFirmas } from "./FinanzasPiezas.jsx";
import { TarjetaVentas, VentanaNuevaVenta, VentanaVenta, VentanaVendedores } from "./FinanzasVentas.jsx";
import { VentanaDiezmoVentas } from "./FinanzasDiezmo.jsx";
import {
  TarjetaConfirmar, TarjetaEntregas, TarjetaPorEntregar, VentanaConfirmar, VentanaEntregar, VentanaEntregarDinero, VentanaLlevaOfrenda, VentanaPasarCaja, VentanaReciboEntrega,
} from "./FinanzasEntregas.jsx";

// Finanzas de la iglesia (Eldin, 2026-12-16). Ver lib/finanzas.js. Pantalla completa que se abre desde la
// tarjeta de Inicio; solo la ven el fundador y quienes él designe (lo revisa la base, no solo la pantalla).
// Palabras de iglesia, no de contador: "Entró", "Salió", "En caja".

const C = { verde: "#1F8A73", rojo: "#C23B32", azul: "#2F5FA8", naranja: "var(--wf-brand-accent)" };
const card = { background: "var(--wf-card)", borderRadius: 16, boxShadow: "var(--wf-sombra)", padding: 14, marginBottom: 12 };
const etiqueta = { fontSize: 11, color: "var(--wf-muted)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 };
const pill = (on) => ({ border: "none", borderRadius: 999, padding: "7px 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", background: on ? "var(--wf-brand-accent)" : "var(--wf-hover)", color: on ? "var(--wf-on-brand-accent)" : "var(--wf-text)", fontFamily: "inherit" });
const GUIA_KEY = "wf_finanzas_guia_vista";

const hoyIso = () => { const d = todayLocal(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// embebido (Eldin, 2026-12-16): es una pestaña de la barra de abajo, no una capa encima.
// avisos = cuántos avisos de dinero me han llegado (campanita): al llegar uno se vuelve a leer todo.
export default function Finanzas({ estado, iglesiaId, iglesiaNombre, logoUrl, miembros = [], grupos = [], miId, onCerrar, embebido = false, avisos = 0 }) {
  useCerrarConAtras(!embebido, onCerrar);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [moneda, setMoneda] = useState(estado?.moneda || "Q");
  const hoy = todayLocal();
  const [mes, setMes] = useState({ anio: hoy.getFullYear(), mes: hoy.getMonth() });
  const [ventana, setVentana] = useState(null); // { tipo: "movimiento"|"detalle"|"conteo"|"reporte"|"ajustes", ... }
  const [guiaVista, setGuiaVista] = useState(() => { try { return localStorage.getItem(GUIA_KEY) === "1"; } catch { return true; } });

  // completo = el fundador o alguien designado. Si no, es líder de un grupo (solo su caja) o encargado de una venta.
  const completo = !!estado?.veo;
  const [ventas, setVentas] = useState({ ventas: [], hermanos: [], entregas: [], pedidos: [], gastos: [] });
  const [diezmo, setDiezmo] = useState({ modo: "no", pct: 10 }); // cómo da diezmo la iglesia de sus ventas
  // v2: la base ya tiene el SQL "Finanzas sin huecos" (2026-12-23). Sin él, todo sigue como estaba.
  const v2 = (estado?.version || 1) >= 2;
  const [recibidas, setRecibidas] = useState([]); // lo que me entregaron: por confirmar y ya recibido
  const recargar = () => Promise.all([cargarFinanzas({ completo }), cargarVentas().catch(() => ({ ventas: [], hermanos: [], entregas: [], pedidos: [], gastos: [] })), cargarDiezmo(), v2 ? meEntregaron() : []])
    .then(([d, v, z, c]) => { setDatos(d); setVentas(v); setDiezmo(z); setRecibidas(c); }).catch((e) => setError(e.message));
  const recargarRef = useRef(recargar);
  recargarRef.current = recargar;
  useEffect(() => { recargarRef.current(); }, [avisos, v2, completo]);
  // Al volver a la app (estaba en el bolsillo) se ve lo que anotaron los demás mientras tanto.
  useEffect(() => {
    let desde = null;
    const alCambiar = () => {
      if (document.visibilityState !== "visible") { desde = Date.now(); return; }
      if (desde && Date.now() - desde > 20000) recargarRef.current();
      desde = null;
    };
    document.addEventListener("visibilitychange", alCambiar);
    return () => document.removeEventListener("visibilitychange", alCambiar);
  }, []);

  const cajas = useMemo(() => ordenarCajas(datos?.cajas), [datos]);
  const nombreCaja = useMemo(() => Object.fromEntries((datos?.cajas || []).map((c) => [c.id, c.nombre])), [datos]);
  const saldos = useMemo(() => saldosPorCaja(datos?.movimientos), [datos]);
  // Detalle de una caja (Eldin, 2026-12-18): al tocar una caja, todo lo de abajo (entró, salió, por tipo, movimientos) es solo de ella.
  const [cajaVer, setCajaVer] = useState(null);
  const cajaVista = cajaVer ? cajas.find((c) => c.id === cajaVer) : null;
  const deLaCaja = (m) => !cajaVista || m.caja_id === cajaVista.id;
  const totalCajas = cajaVista ? (saldos[cajaVista.id] || 0) : cajas.reduce((s, c) => s + (saldos[c.id] || 0), 0);
  const rango = rangoMes(mes.anio, mes.mes);
  const resumen = useMemo(() => resumenPeriodo(datos?.movimientos, { ...rangoMes(mes.anio, mes.mes), cajaIds: cajaVer ? [cajaVer] : null }), [datos, mes, cajaVer]);
  const nombreDe = (id) => miembros.find((m) => m.id === id)?.nombre || "";
  const conteoAbierto = (datos?.conteos || []).find((c) => c.estado === "abierto");
  const fm = (v) => formatoMonto(v, moneda);

  const moverMes = (d) => setMes(({ anio, mes: m }) => { const n = new Date(anio, m + d, 1); return { anio: n.getFullYear(), mes: n.getMonth() }; });
  const esMesActual = mes.anio === hoy.getFullYear() && mes.mes === hoy.getMonth();
  const maxIngreso = Math.max(1, ...resumen.ingresos.map((x) => x.total));

  const pdfBase = { iglesia: iglesiaNombre, logoUrl, moneda };
  // Maneja la caja: quien ve todo, el líder del grupo de la caja o su tesorero (Eldin, 2026-12-18).
  const liderDe = (c) => (c?.ministerio_id ? grupos.find((g) => g.id === c.ministerio_id)?.leaderId : null);
  const lideroCaja = (c) => completo || (!!c && (c.tesorero_id === miId || (!!c.ministerio_id && liderDe(c) === miId)));
  const misCajas = cajas.filter(lideroCaja);
  const soloVentas = !completo && misCajas.length === 0; // encargado de una venta, sin caja propia
  const llevoLaGeneral = !completo && misCajas.some((c) => c.tipo === "general"); // el tesorero de la iglesia
  // Encargadas de ventas: están en la lista "Pueden crear ventas" de una caja (no ven su dinero).
  const vendoEn = (c) => !!c && !c.archivada && (c.vendedores || []).includes(miId);
  const cajasCrear = cajas.filter((c) => c.tipo !== "ayuda" && !c.archivada && (lideroCaja(c) || vendoEn(c)));
  const nombresDe = (ids) => (ids || []).map((id) => miembros.find((m) => m.id === id)?.nombre).filter(Boolean).sort((a, b) => a.localeCompare(b, "es")).join(", ");
  const ventaAbierta = ventana?.tipo === "venta" ? ventas.ventas.find((v) => v.id === ventana.id) : null;

  // ---- Entregar dinero sin huecos (Eldin, 2026-12-23; FinanzasEntregas.jsx)
  // El tesorero de la iglesia es el de la Caja general; a quien no ve esa caja, la base le dice solo quién es.
  const general = cajas.find((c) => c.tipo === "general");
  const idTesorero = general ? general.tesorero_id : estado?.tesorero_id;
  const tesorero = idTesorero ? { id: idTesorero, nombre: nombreDe(idTesorero) || estado?.tesorero_nombre || "" } : null;
  const fin = { v2, moneda, iglesiaId, miId, miembros, cajas, saldos, pdfBase, tesorero, liderDe };
  const pendientes = v2 ? dineroPendiente({ datos: ventas, cajas, diezmo, miembros, liderDe }) : [];
  const esperan = ventas.entregas.filter((e) => e.por_confirmar && !e.anulada_en && e.para_usuario_id !== miId);
  const conteosPendientes = v2 && completo ? conteosSinEntregar(datos?.conteos, hoyIso()) : [];
  const cerrarVentana = () => setVentana(null);
  const verVenta = (v) => setVentana({ tipo: "venta", id: v.id });
  const entregarVenta = (p) => setVentana({ tipo: "entregar", venta: p.venta, caja: p.caja, max: p.enManos, tope: p.tope, quien: p.quien, diezmoFalta: p.diezmoFalta });
  const conRecibo = (entrega) => { recargar(); setVentana({ tipo: "reciboEntrega", entrega }); };
  // El nombre de la venta y de la caja de una entrega que me hicieron, aunque yo no las vea.
  const recibida = (e) => recibidas.find((x) => x.id === e.id);
  const ventaDe = (e) => ventas.ventas.find((v) => v.id === e.venta_id) || (e.venta_id && recibida(e) ? { nombre: recibida(e).concepto } : null);
  const cajaAjena = (e) => (recibida(e) ? { nombre: recibida(e).caja } : null);
  const detalleDe = (e) => e.tipo === "traspaso" ? [nombreCaja[e.caja_id], nombreCaja[e.origen_caja_id]].filter(Boolean).join(" → ")
    : `${e.tipo === "diezmo" ? "Diezmo de " : ""}${ventaDe(e)?.nombre || nombreCaja[e.caja_id] || cajaAjena(e)?.nombre || ""}`;
  const mesCorto = nombreMes(mes.anio, mes.mes).split(" ")[0].toLowerCase();
  const puedoAnular = (e) => lideroCaja(cajas.find((c) => c.id === e.caja_id)) || (e.por_confirmar && e.creado_por === miId);

  const pantalla = (
    <div role={embebido ? "region" : "dialog"} aria-label="Finanzas" style={embebido
      ? { color: "var(--wf-text)" }
      : { position: "fixed", inset: 0, zIndex: 45, background: "var(--wf-bg)", color: "var(--wf-text)", display: "flex", flexDirection: "column" }}>
      {embebido ? (
        // Mismo encabezado que las demás pestañas (EncabezadoPestana), con el mes y el engrane.
        <div style={{ maxWidth: 720, margin: "0 auto", padding: "20px 14px 0" }}>
          <EncabezadoPestana titulo="Finanzas" style={{ marginBottom: 0 }} subtitulo={<div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button onClick={() => moverMes(-1)} aria-label="Mes anterior" style={flechaMes}><ChevronLeft size={16} /></button>
            <span>{nombreMes(mes.anio, mes.mes)}</span>
            <button onClick={() => moverMes(1)} aria-label="Mes siguiente" disabled={esMesActual} style={{ ...flechaMes, opacity: esMesActual ? 0.3 : 1 }}><ChevronRight size={16} /></button>
          </div>}
            acciones={completo && <button onClick={() => setVentana({ tipo: "ajustes" })} aria-label="Ajustes de Finanzas" style={{ ...botonHeader, background: "var(--wf-hover)", color: "var(--wf-heading)" }}><Settings size={18} /></button>} />
        </div>
      ) : (
      <div style={{ background: "var(--wf-brand-primary)", color: "var(--wf-on-brand-primary)", padding: "calc(14px + env(safe-area-inset-top)) 16px 22px", borderRadius: "0 0 26px 26px", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, maxWidth: 720, margin: "0 auto" }}>
          <button onClick={onCerrar} aria-label="Cerrar Finanzas" style={botonHeader}><X size={18} /></button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: "var(--wf-font-titulo)", fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em" }}>Finanzas</div>
            <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12.5, opacity: 0.85 }}>
              <button onClick={() => moverMes(-1)} aria-label="Mes anterior" style={flechaMes}><ChevronLeft size={16} /></button>
              <span>{nombreMes(mes.anio, mes.mes)}</span>
              <button onClick={() => moverMes(1)} aria-label="Mes siguiente" disabled={esMesActual} style={{ ...flechaMes, opacity: esMesActual ? 0.3 : 1 }}><ChevronRight size={16} /></button>
            </div>
          </div>
          {completo && <button onClick={() => setVentana({ tipo: "ajustes" })} aria-label="Ajustes de Finanzas" style={botonHeader}><Settings size={18} /></button>}
        </div>
      </div>
      )}

      <div style={embebido ? { padding: "14px 14px 30px" } : { flex: 1, overflowY: "auto", padding: "14px 14px calc(30px + env(safe-area-inset-bottom))" }}>
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          {error && <div style={{ ...card, color: C.rojo, fontSize: 13 }}>{error}</div>}
          {!datos && !error && <div style={{ display: "flex", justifyContent: "center", padding: 40 }}><Loader2 className="animate-spin" size={26} color="var(--wf-muted)" /></div>}
          {datos && (<>
            <TarjetaConfirmar lista={recibidas.filter((e) => e.por_confirmar)} fin={fin} onConfirmar={(item, si) => setVentana({ tipo: "confirmar", item, si })} />

            {!guiaVista && completo && (
              <div style={{ ...card, background: "color-mix(in srgb, var(--wf-brand-accent) 10%, var(--wf-card))" }}>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>Así funciona</div>
                <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, lineHeight: 1.6, color: "var(--wf-text-2)", listStyle: "decimal" }}>
                  <li><b>Contar ofrenda</b> el domingo: dos personas cuentan y firman con el dedo.</li>
                  <li><b>+ Gasto</b> cuando se paga algo, con la foto del recibo.</li>
                  <li><b>Reporte</b> arma el PDF del mes para presentarlo a la iglesia.</li>
                </ol>
                <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 8 }}>Solo tú y quienes tú elijas ven esto. Nada se borra: si algo se anotó mal, se anula y queda el registro.</div>
                <button onClick={() => { setGuiaVista(true); try { localStorage.setItem(GUIA_KEY, "1"); } catch { /* sin almacenamiento */ } }} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 10 }}>Entendido</button>
              </div>
            )}

            {!completo && !guiaVista && (misCajas.length > 0 || cajasCrear.length > 0 || ventas.ventas.length > 0) && (
              <div style={{ ...card, background: "color-mix(in srgb, var(--wf-brand-accent) 10%, var(--wf-card))" }}>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>{soloVentas ? (cajasCrear.length ? "Eres encargada de ventas" : "Eres encargado de una venta") : llevoLaGeneral ? "Llevas la Caja general" : "La caja de tu grupo"}</div>
                <div style={{ fontSize: 13, lineHeight: 1.6, color: "var(--wf-text-2)" }}>{soloVentas && cajasCrear.length
                  ? `Puedes crear ventas para ${cajasCrear.map((c) => c.nombre).join(", ")} cuando haya (en el culto o fuera de él): toca "Nueva venta". El dinero entra a la caja con recibo.`
                  : soloVentas
                  ? "Toca la venta para anotar lo que se vende y lo que te entregan. El dinero que tengas en tus manos sale en \"Dinero por entregar\": de ahí se lo entregas al tesorero, con recibo."
                  : llevoLaGeneral
                  ? "Eres el tesorero de la iglesia. Anota lo que entra y lo que sale. Cuando alguien te entregue dinero de una venta, aquí te sale para que lo confirmes con tu firma."
                  : "Aquí ves solo el dinero de tu grupo. Crea una venta, asigna a cada hermano cuántos le tocan y cuando te entreguen, que firmen en tu teléfono."}</div>
                <button onClick={() => { setGuiaVista(true); try { localStorage.setItem(GUIA_KEY, "1"); } catch { /* sin almacenamiento */ } }} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 10 }}>Entendido</button>
              </div>
            )}

            <TarjetaPorEntregar pendientes={cajaVista ? pendientes.filter((p) => p.caja?.id === cajaVista.id) : pendientes} esperan={esperan.filter((e) => !cajaVista || e.caja_id === cajaVista.id)}
              conteos={cajaVista ? [] : conteosPendientes} ventas={ventas.ventas} fin={fin} onEntregar={entregarVenta} onVenta={verVenta}
              onRecibo={(entrega) => setVentana({ tipo: "reciboEntrega", entrega })} onConteo={(conteo) => setVentana({ tipo: "llevaOfrenda", conteo })} />

            {!soloVentas && (<>
            {cajaVista && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <span style={{ flex: 1, fontSize: 13.5, fontWeight: 700 }}>Viendo solo: {cajaVista.nombre}</span>
                <button onClick={() => setCajaVer(null)} style={{ ...pill(false), display: "flex", alignItems: "center", gap: 4 }}><X size={13} /> Ver todas las cajas</button>
              </div>
            )}
            <div style={card}>
              <div style={etiqueta}>{cajaVista ? `En ${cajaVista.nombre}` : "En caja"}</div>
              <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-0.02em" }}>{fm(totalCajas)}</div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}>
                <div><div style={etiqueta}>Entró en {mesCorto}</div><b style={{ color: C.verde, fontSize: 16 }}>+ {fm(resumen.entro)}</b></div>
                <div style={{ textAlign: "right" }}><div style={etiqueta}>Salió</div><b style={{ color: C.rojo, fontSize: 16 }}>− {fm(resumen.salio)}</b></div>
              </div>
              {resumen.entreCajas > 0 && <div style={{ fontSize: 12, color: "var(--wf-muted)", marginTop: 8 }}>Además, {fm(resumen.entreCajas)} pasaron de una caja a otra: no se cuentan como que entraron ni salieron.</div>}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
              <button onClick={() => setVentana({ tipo: "movimiento", mov: "ingreso" })} style={{ ...botonAccion, background: C.verde }}><Plus size={17} /> Ingreso</button>
              <button onClick={() => setVentana({ tipo: "movimiento", mov: "gasto" })} style={{ ...botonAccion, background: C.rojo }}><Minus size={17} /> Gasto</button>
              {completo && <button onClick={() => setVentana({ tipo: "conteo", conteo: conteoAbierto || null })} style={{ ...botonAccion, background: "var(--wf-brand-accent)", color: "var(--wf-on-brand-accent)" }}><HandCoins size={17} /> {conteoAbierto ? "Seguir conteo" : "Contar ofrenda"}</button>}
              {v2 && <button onClick={() => setVentana({ tipo: "entregarDinero" })} style={{ ...botonAccion, background: C.azul }}><Banknote size={17} /> Entregar dinero</button>}
              <button onClick={() => setVentana({ tipo: "reporte" })} style={{ ...botonAccion, background: "var(--wf-card)", color: "var(--wf-heading)", boxShadow: "0 1px 3px rgba(22,50,79,0.12)", gridColumn: completo !== v2 ? "auto" : "1 / -1" }}><FileText size={17} /> Reporte</button>
            </div>

            <div style={card}>
              <div style={etiqueta}>Cajas <span style={{ textTransform: "none", letterSpacing: 0, fontWeight: 400 }}>· toca una para ver su detalle</span></div>
              {cajas.map((c) => (
                <div key={c.id} role="button" tabIndex={0} aria-label={`Ver solo ${c.nombre}`} aria-pressed={cajaVer === c.id}
                  onClick={() => { setCajaVer(cajaVer === c.id ? null : c.id); window.scrollTo?.({ top: 0, behavior: "smooth" }); }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setCajaVer(cajaVer === c.id ? null : c.id); } }}
                  style={{ ...filaLista, cursor: "pointer", background: cajaVer === c.id ? "color-mix(in srgb, var(--wf-brand-accent) 10%, transparent)" : "none", borderRadius: cajaVer === c.id ? 10 : 0 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {c.tipo === "ayuda" ? <HeartHandshake size={17} color={C.azul} /> : c.tipo === "grupo" ? <Users size={17} color="#5661B3" /> : <Wallet size={17} color={C.verde} />}
                    <span>{c.nombre}<small style={sub}>{c.tipo === "ayuda" ? "Ofrenda de amor para quien lo necesita" : c.tipo === "general" ? "Diezmos y ofrendas" : c.ministerio_id ? `Grupo ${grupos.find((g) => g.id === c.ministerio_id)?.name || ""}` : ""}</small></span>
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 4 }}><b>{fm(saldos[c.id] || 0)}</b><ChevronRight size={15} color="var(--wf-muted)" /></span>
                </div>
              )).flatMap((fila, i) => {
                const c = cajas[i];
                if (c.tipo === "ayuda" || !lideroCaja(c)) return [fila];
                const elijoTesorero = completo || (!!c.ministerio_id && liderDe(c) === miId);
                return [fila, ...(c.ministerio_id || v2 ? [(
                  <button key={`${c.id}-t`} disabled={!elijoTesorero} onClick={() => setVentana({ tipo: "tesoreroCaja", id: c.id })} style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: "none", padding: "0 0 4px 25px", fontSize: 12, color: "var(--wf-muted)", cursor: elijoTesorero ? "pointer" : "default", fontFamily: "inherit" }}>
                    {c.ministerio_id && <>Líder: <b style={{ color: "var(--wf-text)" }}>{nombreDe(liderDe(c)) || "sin líder"}</b> · </>}{c.tipo === "general" ? "Tesorero de la iglesia" : "Tesorero"}: <b style={{ color: "var(--wf-text)" }}>{nombreDe(c.tesorero_id) || "no hay"}</b>{elijoTesorero && <> · <span style={{ color: "var(--wf-brand-accent)", fontWeight: 700 }}>{c.tesorero_id ? "Cambiar" : "Elegir"}</span></>}
                  </button>
                )] : []), (
                  <button key={`${c.id}-v`} onClick={() => setVentana({ tipo: "vendedores", id: c.id })} style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: "none", padding: "0 0 10px 25px", fontSize: 12, color: "var(--wf-muted)", cursor: "pointer", fontFamily: "inherit" }}>
                    Pueden crear ventas: <b style={{ color: "var(--wf-text)" }}>{nombresDe(c.vendedores) || (c.ministerio_id ? "solo el líder" : "nadie más")}</b> · <span style={{ color: "var(--wf-brand-accent)", fontWeight: 700 }}>{c.vendedores?.length ? "Cambiar" : "Elegir"}</span>
                  </button>
                )];
              })}
              {completo && <button onClick={() => setVentana({ tipo: "caja" })} style={{ background: "none", border: "none", color: "var(--wf-brand-accent)", fontWeight: 700, fontSize: 13.5, padding: "12px 0 2px", cursor: "pointer", fontFamily: "inherit" }}>+ Nueva caja</button>}
            </div>
            </>)}

            {!ventas.sinVentas && (completo || misCajas.length > 0 || cajasCrear.length > 0 || ventas.ventas.length > 0) && (
              <TarjetaVentas datos={ventas} cajas={cajas} moneda={moneda} diezmo={diezmo} puedoCrear={cajasCrear.length > 0}
                onAbrir={verVenta} onNueva={() => setVentana({ tipo: "nuevaVenta" })} onDiezmo={completo ? () => setVentana({ tipo: "diezmo" }) : null} />
            )}

            <TarjetaEntregas entregas={entregasDelMes(ventas.entregas, { ...rango, cajaId: cajaVista?.id })} mes={mesCorto} detalleDe={detalleDe} fin={fin} onVer={(entrega) => setVentana({ tipo: "reciboEntrega", entrega })} />

            {!soloVentas && (<>

            {cajaVista && resumen.gastos.length > 0 && (
              <div style={card}>
                <div style={etiqueta}>Lo que salió, por tipo</div>
                {resumen.gastos.map((x) => (
                  <div key={x.categoria} style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, marginTop: 10 }}><span>{x.categoria}</span><b style={{ color: C.rojo }}>{fm(x.total)}</b></div>
                ))}
              </div>
            )}

            {resumen.ingresos.length > 0 && (
              <div style={card}>
                <div style={etiqueta}>Lo que entró, por tipo</div>
                {resumen.ingresos.map((x) => (
                  <div key={x.categoria} style={{ marginTop: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5 }}><span>{x.categoria}</span><b>{fm(x.total)}</b></div>
                    <div style={{ height: 8, borderRadius: 4, background: "var(--wf-hover)", overflow: "hidden", marginTop: 4 }}><div style={{ width: `${(x.total / maxIngreso) * 100}%`, height: "100%", background: C.verde }} /></div>
                  </div>
                ))}
              </div>
            )}

            <div style={card}>
              <div style={etiqueta}>Movimientos de {mesCorto}{cajaVista ? ` · ${cajaVista.nombre}` : ""}</div>
              {!resumen.movimientos.length && !datos.movimientos.some((m) => m.anulado_en && deLaCaja(m) && m.fecha >= rango.desde && m.fecha <= rango.hasta) && (
                <div style={{ fontSize: 13, color: "var(--wf-muted)", padding: "12px 0" }}>Todavía no hay nada anotado este mes.</div>
              )}
              {datos.movimientos.filter((m) => deLaCaja(m) && m.fecha >= rango.desde && m.fecha <= rango.hasta).sort((a, b) => (a.fecha !== b.fecha ? (a.fecha < b.fecha ? 1 : -1) : (b.numero || 0) - (a.numero || 0))).map((m) => (
                <button key={m.id} onClick={() => setVentana({ tipo: "detalle", mov: m })} style={{ ...filaLista, width: "100%", background: "none", border: "none", borderBottom: "1px solid var(--wf-divider)", cursor: "pointer", textAlign: "left", fontFamily: "inherit", color: "inherit", opacity: m.anulado_en ? 0.5 : 1 }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ textDecoration: m.anulado_en ? "line-through" : "none" }}>{m.categoria || (m.tipo === "ingreso" ? "Ingreso" : "Gasto")}</span>
                    <small style={sub}>{fechaCorta(m.fecha)}{cajas.length > 1 && !cajaVista ? ` · ${nombreCaja[m.caja_id] || ""}` : ""}{m.conteo_id ? " · contada por 2" : ""}{m.recibo_path ? " · recibo" : ""}{m.anulado_en ? " · anulado" : ""}</small>
                  </span>
                  <b style={{ color: m.tipo === "ingreso" ? C.verde : C.rojo, whiteSpace: "nowrap" }}>{m.tipo === "ingreso" ? "+" : "−"} {fm(m.monto)}</b>
                </button>
              ))}
            </div>
            </>)}
          </>)}
        </div>
      </div>

      {ventana?.tipo === "movimiento" && datos && (
        <VentanaMovimiento tipoInicial={ventana.mov} cajaInicial={ventana.cajaId || cajaVer} conFirma={ventana.conFirma} cajas={misCajas} movimientos={datos.movimientos} ventas={datos.ventas} completo={completo} fin={fin}
          onCerrar={cerrarVentana} onGuardado={(entrega) => { if (entrega) conRecibo(entrega); else { cerrarVentana(); recargar(); } }} />
      )}
      {ventana?.tipo === "detalle" && (
        <VentanaDetalle mov={ventana.mov} caja={(datos?.cajas || []).find((c) => c.id === ventana.mov.caja_id)} nombreCaja={nombreCaja} conteo={(datos?.conteos || []).find((c) => c.id === ventana.mov.conteo_id)} entrega={ventas.entregas.find((e) => e.movimiento_id === ventana.mov.id || e.movimiento2_id === ventana.mov.id)}
          onLleva={v2 && completo ? (conteo) => setVentana({ tipo: "llevaOfrenda", conteo }) : null}
          moneda={moneda} pdfBase={pdfBase} nombreDe={nombreDe} onCerrar={() => setVentana(null)} onAnulado={() => { setVentana(null); recargar(); }} />
      )}
      {ventana?.tipo === "conteo" && datos && (
        <VentanaConteo inicial={ventana.conteo} cajas={cajas} miembros={miembros} moneda={moneda}
          onCerrar={() => { setVentana(null); recargar(); }} onCerrado={(c) => { recargar(); setVentana({ tipo: "conteoListo", conteo: c }); }} />
      )}
      {ventana?.tipo === "conteoListo" && (
        <ModalShell title="Conteo cerrado" icon={Check} color={C.verde} onClose={() => setVentana(null)}>
          <p style={{ fontSize: 14, margin: "0 0 4px" }}>Entraron <b>{fm(ventana.conteo.total)}</b> a Ingresos.</p>
          <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "0 0 14px" }}>Contaron {ventana.conteo.contador1} y {ventana.conteo.contador2}. Ya no se puede cambiar.{ventana.conteo.lo_lleva ? <> Se llevó el dinero <b>{ventana.conteo.lo_lleva}</b>.</> : ""}</p>
          {v2 && !ventana.conteo.lleva_en && (<>
            <button onClick={() => setVentana({ tipo: "llevaOfrenda", conteo: ventana.conteo })} style={{ ...primaryBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: 12, marginBottom: 6, background: C.azul, color: "#fff" }}><Banknote size={16} /> Anotar quién se lleva el dinero</button>
            <p style={{ fontSize: 12, color: "var(--wf-muted)", margin: "0 0 14px", lineHeight: 1.45 }}>Firma quien se lo lleva y sale en el PDF. También puedes anotarlo después.</p>
          </>)}
          <BotonesPdf nombre={`Conteo ${ventana.conteo.fecha}.pdf`} armar={() => pdfComprobante({ ...pdfBase, conteo: ventana.conteo, caja: nombreCaja })} />
        </ModalShell>
      )}
      {ventana?.tipo === "reporte" && datos && (
        <VentanaReporte movimientos={datos.movimientos} cajas={cajas} moneda={moneda} pdfBase={pdfBase} mesInicial={mes} cajaInicial={cajaVer} onCerrar={() => setVentana(null)} />
      )}
      {ventana?.tipo === "nuevaVenta" && (
        <VentanaNuevaVenta cajas={cajasCrear} miembros={miembros} miId={miId} ventas={ventas.ventas}
          onCerrar={() => setVentana(null)} onCreada={(v) => { recargar(); setVentana({ tipo: "venta", id: v.id }); }} />
      )}
      {ventana?.tipo === "entregarDinero" && (
        <VentanaEntregarDinero pendientes={pendientes} cajas={misCajas} cajaInicial={cajaVer} entregas={ventas.entregas} fin={fin} onEntregar={entregarVenta} onVenta={verVenta} onCerrar={cerrarVentana}
          onAlTesorero={(caja) => setVentana({ tipo: "entregar", caja, max: Math.max(0, saldos[caja.id] || 0) })} onOtraCaja={(caja) => setVentana({ tipo: "pasarCaja", caja })}
          onPersona={(caja) => setVentana({ tipo: "movimiento", mov: "gasto", cajaId: caja.id, conFirma: true })} />
      )}
      {ventana?.tipo === "entregar" && <VentanaEntregar venta={ventana.venta} caja={ventana.caja} max={ventana.max} tope={ventana.tope} quien={ventana.quien} diezmoFalta={ventana.diezmoFalta} fin={fin} onCerrar={cerrarVentana} onListo={conRecibo} />}
      {ventana?.tipo === "pasarCaja" && <VentanaPasarCaja de={ventana.caja} fin={fin} onCerrar={cerrarVentana} onListo={conRecibo} />}
      {ventana?.tipo === "reciboEntrega" && (
        <VentanaReciboEntrega entrega={ventana.entrega} venta={ventaDe(ventana.entrega)} caja={cajaAjena(ventana.entrega)} fin={fin} puedoAnular={puedoAnular(ventana.entrega)} onCerrar={cerrarVentana} onCambio={recargar} />
      )}
      {ventana?.tipo === "confirmar" && <VentanaConfirmar item={ventana.item} si={ventana.si} fin={fin} onCerrar={cerrarVentana} onListo={(entrega) => { if (ventana.si && entrega) conRecibo(entrega); else { cerrarVentana(); recargar(); } }} />}
      {ventana?.tipo === "llevaOfrenda" && <VentanaLlevaOfrenda conteo={ventana.conteo} fin={fin} onCerrar={cerrarVentana} onListo={(conteo) => { recargar(); setVentana({ tipo: "conteoListo", conteo }); }} />}
      {ventana?.tipo === "diezmo" && (
        <VentanaDiezmoVentas diezmo={diezmo} v2={v2} terminadas={v2 ? ventasTerminadasSinDiezmo(ventas, cajas).length : 0} moneda={moneda} onCerrar={cerrarVentana} onListo={() => { cerrarVentana(); recargar(); }} />
      )}
      {ventana?.tipo === "vendedores" && cajas.find((c) => c.id === ventana.id) && (
        <VentanaVendedores caja={cajas.find((c) => c.id === ventana.id)} miembros={miembros} onCerrar={() => setVentana(null)} onListo={() => { setVentana(null); recargar(); }} />
      )}
      {ventana?.tipo === "tesoreroCaja" && cajas.find((c) => c.id === ventana.id) && (
        <VentanaElegirTesorero caja={cajas.find((c) => c.id === ventana.id)} miembros={miembros} liderId={liderDe(cajas.find((c) => c.id === ventana.id))}
          onCerrar={() => setVentana(null)} onListo={() => { setVentana(null); recargar(); }} />
      )}
      {ventaAbierta && (
        <VentanaVenta venta={ventaAbierta} diezmo={diezmo} datos={ventas} iglesiaId={iglesiaId} caja={cajas.find((c) => c.id === ventaAbierta.caja_id)} miembros={miembros} moneda={moneda} pdfBase={pdfBase}
          soyLider={lideroCaja(cajas.find((c) => c.id === ventaAbierta.caja_id))}
          puedoCerrar={lideroCaja(cajas.find((c) => c.id === ventaAbierta.caja_id)) || (ventaAbierta.creado_por === miId && vendoEn(cajas.find((c) => c.id === ventaAbierta.caja_id)))} miId={miId} fin={fin} onCerrar={() => setVentana(null)} onCambio={recargar} />
      )}
      {ventana?.tipo === "caja" && (
        <VentanaCaja grupos={grupos} cajas={cajas} onCerrar={() => setVentana(null)} onCreada={() => { setVentana(null); recargar(); }} />
      )}
      {ventana?.tipo === "ajustes" && (
        <VentanaAjustes estado={estado} miembros={miembros} acceso={datos?.acceso || []} moneda={moneda} diezmo={diezmo} onDiezmo={() => setVentana({ tipo: "diezmo" })}
          exportar={completo && datos ? { nombre: nombreArchivoExportar(iglesiaNombre), armar: () => pdfTodasLasFinanzas({ ...pdfBase, cajas: datos.cajas, movimientos: datos.movimientos, entregas: ventas.entregas, ventas: ventas.ventas }) } : null}
          onMoneda={async (m) => { await cambiarMoneda(m); setMoneda(m); }} onCambioAcceso={recargar} onCerrar={() => setVentana(null)} />
      )}
    </div>
  );
  return embebido ? pantalla : createPortal(pantalla, document.body);
}

const botonHeader = { background: "rgba(255,255,255,0.14)", border: "none", borderRadius: 12, width: 38, height: 38, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "inherit", flexShrink: 0 };
const flechaMes = { background: "none", border: "none", color: "inherit", cursor: "pointer", padding: 2, display: "flex" };
const botonAccion = { display: "flex", alignItems: "center", justifyContent: "center", gap: 6, border: "none", borderRadius: 14, padding: "13px 10px", fontSize: 14, fontWeight: 700, color: "#fff", cursor: "pointer", fontFamily: "inherit" };
const filaLista = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "10px 0", borderBottom: "1px solid var(--wf-divider)", fontSize: 14 };
const sub = { display: "block", color: "var(--wf-muted)", fontSize: 11.5, marginTop: 1 };

// ---------- Anotar ingreso o gasto ----------
// conFirma: el dinero se le da a una persona y ella firma (queda también un recibo de entrega con las dos firmas).
function VentanaMovimiento({ tipoInicial, cajaInicial = null, conFirma = false, cajas, movimientos, ventas = [], completo, fin, onCerrar, onGuardado }) {
  const { moneda, iglesiaId, miId, v2 } = fin;
  const [tipo, setTipo] = useState(tipoInicial || "ingreso");
  const [cajaId, setCajaId] = useState((cajas.find((c) => c.id === cajaInicial) || cajas.find((c) => c.tipo === "general") || cajas[0])?.id);
  const caja = cajas.find((c) => c.id === cajaId);
  const [monto, setMonto] = useState("");
  const [categoria, setCategoria] = useState("");
  const [otra, setOtra] = useState(false);
  const [fecha, setFecha] = useState(hoyIso());
  const [nota, setNota] = useState("");
  const [archivo, setArchivo] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const [pideFirma, setPideFirma] = useState(!!conFirma);
  const [para, setPara] = useState({ id: null, nombre: "" });
  const yo = fin.miembros.find((m) => m.id === miId)?.nombre || "";
  const f = useFirmas(yo, para.nombre);
  const aPersona = tipo === "gasto" && v2 && pideFirma;
  const opciones = [...categoriasPara(tipo, caja), ...categoriasUsadas(movimientos, tipo, ventas)];
  const valor = leerMonto(monto);
  const hay = fin.saldos[cajaId] || 0;
  // Una caja no queda en negativo (Eldin, 2027-01-02). La base también lo revisa (wf_revisar_saldo).
  const sinFondos = tipo === "gasto" && valor > hay + 0.001;
  // El líder o tesorero de una caja sube la foto a la carpeta de su caja (la base lo permite desde el SQL del 2026-12-23).
  const conFoto = completo || v2;

  const guardar = async () => {
    if (!valor) { setError("Escribe el monto"); return; }
    if (!categoria.trim()) { setError("Elige para qué es"); return; }
    if (sinFondos) { setError(`En ${caja?.nombre || "esa caja"} solo hay ${formatoMonto(hay, moneda)}`); return; }
    if (aPersona && !para.nombre.trim()) { setError("Escribe a quién se lo das"); return; }
    if (aPersona && faltaFirma(f)) { setError(faltaFirma(f)); return; }
    setGuardando(true); setError(null);
    try {
      const recibo_path = archivo ? await subirRecibo(iglesiaId, await achicarFoto(archivo), { cajaId: completo ? null : cajaId }) : null;
      if (aPersona) {
        onGuardado(await darDinero({ cajaId, monto: valor, categoria: categoria.trim(), para: para.nombre.trim(), firma: f.firmaEntrega, firma2: f.firmaRecibe, nota: nota.trim(), fecha, reciboPath: recibo_path }));
        return;
      }
      await guardarMovimiento({ caja_id: cajaId, tipo, monto: valor, categoria: categoria.trim(), fecha, nota: nota.trim(), recibo_path, creado_por: miId });
      onGuardado();
    } catch (e) { setError(e.message); setGuardando(false); }
  };

  return (
    <ModalShell title={tipo === "ingreso" ? "Anotar ingreso" : aPersona ? "Darle dinero a una persona" : "Anotar gasto"} icon={tipo === "ingreso" ? Plus : Minus} color={tipo === "ingreso" ? C.verde : C.rojo} onClose={onCerrar}>
      <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
        <button onClick={() => { setTipo("ingreso"); setCategoria(""); }} style={pill(tipo === "ingreso")}>Entró dinero</button>
        <button onClick={() => { setTipo("gasto"); setCategoria(""); }} style={pill(tipo === "gasto")}>Salió dinero</button>
      </div>
      <label style={lbl}>Monto</label>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 20, fontWeight: 700, color: "var(--wf-muted)" }}>{moneda}</span>
        <input inputMode="decimal" autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0.00" aria-label="Monto" style={{ ...inputStyle, fontSize: 22, fontWeight: 700, padding: "10px 12px" }} />
      </div>
      {sinFondos && <div style={{ fontSize: 12.5, color: C.rojo, marginTop: 6, lineHeight: 1.45 }}>En {caja?.nombre} hay {formatoMonto(hay, moneda)}. Una caja no puede quedar en negativo: si falta anotar algo que entró, anótalo primero.</div>}
      {cajas.length > 1 && (<>
        <label style={lbl}>{tipo === "ingreso" ? "¿A qué caja?" : "¿De qué caja?"}</label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{cajas.map((c) => <button key={c.id} onClick={() => { setCajaId(c.id); setCategoria(""); }} style={pill(c.id === cajaId)}>{c.nombre}</button>)}</div>
      </>)}
      <label style={lbl}>¿Para qué es?</label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {opciones.map((o) => <button key={o} onClick={() => { setCategoria(o); setOtra(false); }} style={pill(!otra && categoria === o)}>{o}</button>)}
        <button onClick={() => { setOtra(true); setCategoria(""); }} style={pill(otra)}>+ Otra</button>
      </div>
      {otra && <input value={categoria} onChange={(e) => setCategoria(e.target.value.slice(0, 60))} placeholder="Ej.: Sonido, Transporte…" aria-label="Otra categoría" style={{ ...inputStyle, marginTop: 8 }} />}
      <label style={lbl}>Fecha</label>
      <input type="date" value={fecha} max={hoyIso()} onChange={(e) => setFecha(e.target.value || hoyIso())} style={inputStyle} />
      <label style={lbl}>Nota (opcional)</label>
      <input value={nota} onChange={(e) => setNota(e.target.value.slice(0, 300))} placeholder={tipo === "gasto" ? "Ej.: Recibo de luz de noviembre" : "Ej.: Donación de la familia Pérez"} style={inputStyle} />
      {conFoto && (<>
        <label style={lbl}>Foto del recibo (opcional)</label>
        <SubirFoto archivo={archivo} onCambiar={setArchivo} />
      </>)}
      {tipo === "gasto" && v2 && (
        <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13.5, marginTop: 14, cursor: "pointer" }}>
          <input type="checkbox" checked={pideFirma} onChange={(e) => setPideFirma(e.target.checked)} style={{ width: 20, height: 20, flexShrink: 0 }} />
          <span>Se le da a una persona y firma que lo recibió<small style={sub}>Una ayuda, un pago o dinero para una compra</small></span>
        </label>
      )}
      {aPersona && (<>
        <label style={lbl}>¿A quién se lo das?</label>
        <ElegirPersona miembros={fin.miembros} miId={miId} valor={para} onCambiar={setPara} etiquetaAria="A quién se lo das" />
        <FirmasDeEntrega f={f} />
      </>)}
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 10 }}>{error}</div>}
      <button onClick={guardar} disabled={guardando || sinFondos} style={{ ...primaryBtn, marginTop: 14, padding: 12, fontSize: 14, opacity: guardando || sinFondos ? 0.6 : 1 }}>
        {guardando ? "Guardando…" : `Guardar ${tipo === "ingreso" ? "ingreso" : "gasto"}${valor ? ` de ${formatoMonto(valor, moneda)}` : ""}`}
      </button>
    </ModalShell>
  );
}
const lbl = { display: "block", fontSize: 12, color: "var(--wf-muted)", margin: "12px 0 5px", fontWeight: 600 };

// ---------- Ver un movimiento: comprobante, recibo, anular ----------
function VentanaDetalle({ mov, caja, nombreCaja, conteo, entrega, moneda, pdfBase, nombreDe, onLleva = null, onCerrar, onAnulado }) {
  const [foto, setFoto] = useState(null);
  const [anulando, setAnulando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState(null);
  useEffect(() => { if (mov.recibo_path) urlRecibo(mov.recibo_path).then(setFoto).catch(() => setFoto(null)); }, [mov.recibo_path]);
  const ingreso = mov.tipo === "ingreso";
  const filas = [["Fecha", fechaLarga(mov.fecha)], ["Caja", caja?.nombre], ["Para qué", mov.categoria], ["Nota", mov.nota],
    ["Entregó", entrega?.de_nombre], ["Recibió", entrega?.para_nombre], ["Se llevó el dinero", conteo?.lo_lleva], ["Anotó", nombreDe(mov.creado_por)], ["Comprobante", `No. ${mov.numero}`]];
  const anular = async () => {
    if (!motivo.trim()) { setError("Escribe por qué se anula"); return; }
    try { await anularMovimiento(mov.id, motivo.trim()); onAnulado(); } catch (e) { setError(e.message); }
  };
  return (
    <ModalShell title={ingreso ? "Ingreso" : "Gasto"} icon={ingreso ? Plus : Minus} color={ingreso ? C.verde : C.rojo} onClose={onCerrar}>
      <div style={{ fontSize: 26, fontWeight: 800, color: ingreso ? C.verde : C.rojo, textDecoration: mov.anulado_en ? "line-through" : "none" }}>{ingreso ? "+" : "−"} {formatoMonto(mov.monto, moneda)}</div>
      {mov.anulado_en && <div style={{ background: "#FCECEA", color: C.rojo, borderRadius: 10, padding: "8px 10px", fontSize: 12.5, marginTop: 8 }}>Anulado por {nombreDe(mov.anulado_por) || "alguien"}: {mov.motivo_anulacion}</div>}
      <div style={{ marginTop: 10 }}>
        {filas.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "7px 0", borderBottom: "1px solid var(--wf-divider)", fontSize: 13 }}>
            <span style={{ color: "var(--wf-muted)" }}>{k}</span><span style={{ textAlign: "right" }}>{v}</span>
          </div>
        ))}
      </div>
      {foto && (/\.pdf$/i.test(mov.recibo_path)
        ? <a href={foto} target="_blank" rel="noreferrer" style={{ ...addBtnStyle, justifyContent: "center", marginTop: 12, textDecoration: "none" }}><Paperclip size={15} /> Ver recibo (PDF)</a>
        : <a href={foto} target="_blank" rel="noreferrer"><img src={foto} alt="Foto del recibo" style={{ width: "100%", borderRadius: 12, marginTop: 12, maxHeight: 260, objectFit: "contain", background: "var(--wf-hover)" }} /></a>)}
      <div style={{ marginTop: 14 }}>
        <BotonesPdf nombre={conteo ? `Conteo ${conteo.fecha}.pdf` : `Comprobante ${mov.numero}.pdf`}
          armar={() => (conteo ? pdfComprobante({ ...pdfBase, conteo, caja: nombreCaja }) : pdfComprobante({ ...pdfBase, movimiento: mov, caja, anotadoPor: nombreDe(mov.creado_por), entrega }))} />
      </div>
      {onLleva && conteo?.estado === "cerrado" && !conteo.lleva_en && <button onClick={() => onLleva(conteo)} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 8 }}><Banknote size={15} /> Anotar quién se llevó el dinero</button>}
      {!mov.anulado_en && !mov.conteo_id && (!anulando
        ? <button onClick={() => setAnulando(true)} style={{ ...addBtnStyle, justifyContent: "center", marginTop: 8, color: C.rojo }}><Ban size={15} /> Anular (se anotó mal)</button>
        : <div style={{ marginTop: 12 }}>
            <label style={lbl}>¿Por qué se anula? Queda anotado quién y cuándo.{entrega ? ` Se anula el recibo No. ${entrega.numero} completo.` : ""}</label>
            <input value={motivo} onChange={(e) => setMotivo(e.target.value.slice(0, 200))} placeholder="Ej.: El monto era Q 640, no Q 460" style={inputStyle} autoFocus />
            <button onClick={anular} style={{ ...primaryBtn, background: C.rojo, marginTop: 8 }}>Anular este movimiento</button>
          </div>)}
      {mov.conteo_id && !mov.anulado_en && <div style={{ fontSize: 11.5, color: "var(--wf-muted)", marginTop: 10 }}>Viene de un conteo firmado por dos personas: no se anula.</div>}
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
    </ModalShell>
  );
}

// ---------- Conteo de la ofrenda ----------
function VentanaConteo({ inicial, cajas, miembros, moneda, onCerrar, onCerrado }) {
  const [c, setC] = useState(() => inicial
    ? { ...inicial, lineas: (inicial.lineas || []).map((l) => ({ ...l, monto: l.monto ? String(l.monto) : "" })) }
    : { fecha: hoyIso(), titulo: "", lineas: lineasIniciales(cajas), contador1: "", firma1: null, contador2: "", firma2: null });
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState(null);
  const total = totalConteo(c.lineas);
  const falta = faltaParaCerrar(c);
  const cambiarLinea = (i, patch) => setC((x) => ({ ...x, lineas: x.lineas.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  const nombreCaja = (id) => cajas.find((k) => k.id === id)?.nombre || "";

  const guardarDespues = async () => {
    setTrabajando(true); setError(null);
    try { await guardarConteo(c); onCerrar(); } catch (e) { setError(e.message); setTrabajando(false); }
  };
  const cerrar = async () => {
    if (falta) { setError(falta); return; }
    const ok = await confirmDialog(`Entran ${formatoMonto(total, moneda)} a Ingresos. Después ya no se puede cambiar.`, { titulo: "¿Cerrar el conteo?", textoConfirmar: "Cerrar conteo" });
    if (!ok) return;
    setTrabajando(true); setError(null);
    try {
      const guardado = await guardarConteo(c);
      const t = await cerrarConteo(guardado.id);
      onCerrado({ ...guardado, total: Number(t), estado: "cerrado" });
    } catch (e) { setError(e.message); setTrabajando(false); }
  };
  const descartar = async () => {
    if (!(await confirmDialog("Se borra lo que llevas anotado en este conteo.", { titulo: "¿Descartar este conteo?", textoConfirmar: "Descartar", danger: true }))) return;
    try { if (c.id) await borrarConteo(c.id); onCerrar(); } catch (e) { setError(e.message); }
  };
  const nombres = miembros.map((m) => m.nombre).filter(Boolean);

  return (
    <ModalShell title="Conteo de la ofrenda" icon={HandCoins} color="var(--wf-brand-accent)" onClose={onCerrar} alto>
      <div style={{ flex: 1, overflowY: "auto", margin: "0 -4px", padding: "0 4px" }}>
        <div style={{ display: "flex", gap: 8 }}>
          <div style={{ flex: 1 }}><label style={{ ...lbl, marginTop: 0 }}>Fecha</label><input type="date" value={c.fecha} max={hoyIso()} onChange={(e) => setC({ ...c, fecha: e.target.value || hoyIso() })} style={inputStyle} /></div>
          <div style={{ flex: 1.4 }}><label style={{ ...lbl, marginTop: 0 }}>Culto (opcional)</label><input value={c.titulo} onChange={(e) => setC({ ...c, titulo: e.target.value.slice(0, 120) })} placeholder="Culto de domingo" style={inputStyle} /></div>
        </div>
        <label style={lbl}>¿Cuánto se contó?</label>
        {c.lineas.map((l, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: "1px solid var(--wf-divider)" }}>
            <span style={{ flex: 1, fontSize: 13.5, minWidth: 0 }}>{l.categoria}{cajas.length > 1 && <small style={sub}>{nombreCaja(l.caja_id)}</small>}</span>
            <span style={{ color: "var(--wf-muted)", fontSize: 13 }}>{moneda}</span>
            <input inputMode="decimal" value={l.monto} onChange={(e) => cambiarLinea(i, { monto: e.target.value })} placeholder="0.00" aria-label={`Monto de ${l.categoria}`} style={{ ...inputStyle, width: 110, textAlign: "right", fontWeight: 700 }} />
          </div>
        ))}
        <AgregarLinea cajas={cajas} onAgregar={(l) => setC({ ...c, lineas: [...c.lineas, l] })} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "10px 0" }}>
          <b>Total contado</b><b style={{ fontSize: 22 }}>{formatoMonto(total, moneda)}</b>
        </div>
        <datalist id="wf-finanzas-miembros">{nombres.map((n) => <option key={n} value={n} />)}</datalist>
        {[1, 2].map((n) => (
          <div key={n} style={{ marginTop: 8 }}>
            <label style={lbl}>Contó ({n})</label>
            <input list="wf-finanzas-miembros" value={c[`contador${n}`]} onChange={(e) => setC({ ...c, [`contador${n}`]: e.target.value.slice(0, 80) })} placeholder="Nombre" style={{ ...inputStyle, marginBottom: 6 }} />
            <Firma valor={c[`firma${n}`]} onCambiar={(f) => setC((x) => ({ ...x, [`firma${n}`]: f }))} etiquetaAria={`Firma de quien contó ${n}`} />
          </div>
        ))}
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      <button onClick={cerrar} disabled={trabajando} style={{ ...primaryBtn, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 10, padding: 12, fontSize: 14, opacity: trabajando || falta ? 0.65 : 1 }}>
        <Lock size={14} />{trabajando ? "Cerrando…" : `Cerrar conteo${total > 0 ? ` · ${formatoMonto(total, moneda)}` : ""}`}
      </button>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button onClick={guardarDespues} disabled={trabajando} style={{ ...addBtnStyle, justifyContent: "center", flex: 1 }}>Seguir después</button>
        <button onClick={descartar} disabled={trabajando} style={{ ...addBtnStyle, justifyContent: "center", flex: 1, color: C.rojo }}><Trash2 size={14} /> Descartar</button>
      </div>
    </ModalShell>
  );
}

function AgregarLinea({ cajas, onAgregar }) {
  const [abierto, setAbierto] = useState(false);
  const [cajaId, setCajaId] = useState(cajas[0]?.id);
  const [cat, setCat] = useState("");
  if (!abierto) return <button onClick={() => setAbierto(true)} style={{ background: "none", border: "none", color: "var(--wf-brand-accent)", fontWeight: 700, fontSize: 13, padding: "10px 0", cursor: "pointer" }}>+ Agregar otra cosa contada</button>;
  const caja = cajas.find((k) => k.id === cajaId);
  return (
    <div style={{ background: "var(--wf-hover)", borderRadius: 12, padding: 10, marginTop: 8 }}>
      {cajas.length > 1 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>{cajas.map((k) => <button key={k.id} onClick={() => setCajaId(k.id)} style={pill(k.id === cajaId)}>{k.nombre}</button>)}</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{categoriasPara("ingreso", caja).filter((x) => x !== "Otro").map((x) => <button key={x} onClick={() => setCat(x)} style={pill(cat === x)}>{x}</button>)}</div>
      <input value={cat} onChange={(e) => setCat(e.target.value.slice(0, 60))} placeholder="O escribe: Primicias, Pro templo…" style={{ ...inputStyle, marginTop: 8 }} />
      <button disabled={!cat.trim()} onClick={() => { onAgregar({ caja_id: cajaId, categoria: cat.trim(), monto: "" }); setCat(""); setAbierto(false); }} style={{ ...primaryBtn, marginTop: 8, opacity: cat.trim() ? 1 : 0.5 }}>Agregar</button>
    </div>
  );
}

// ---------- Reporte PDF ----------
function VentanaReporte({ movimientos, cajas, moneda, pdfBase, mesInicial, cajaInicial = null, onCerrar }) {
  const hoy = todayLocal();
  const [periodo, setPeriodo] = useState("mes");
  const [desde, setDesde] = useState(rangoMes(mesInicial.anio, mesInicial.mes).desde);
  const [hasta, setHasta] = useState(hoyIso());
  const [cajaId, setCajaId] = useState(cajaInicial || "todas");
  const [detalle, setDetalle] = useState(true);
  const anterior = new Date(mesInicial.anio, mesInicial.mes - 1, 1);
  const opciones = {
    mes: { etq: nombreMes(mesInicial.anio, mesInicial.mes), ...rangoMes(mesInicial.anio, mesInicial.mes) },
    anterior: { etq: nombreMes(anterior.getFullYear(), anterior.getMonth()), ...rangoMes(anterior.getFullYear(), anterior.getMonth()) },
    anio: { etq: `Año ${hoy.getFullYear()}`, desde: `${hoy.getFullYear()}-01-01`, hasta: `${hoy.getFullYear()}-12-31` },
    otro: { etq: "Otras fechas", desde, hasta },
  };
  const elegido = opciones[periodo];
  const cajasReporte = cajaId === "todas" ? cajas : cajas.filter((c) => c.id === cajaId);
  const resumen = resumenPeriodo(movimientos, { desde: elegido.desde, hasta: elegido.hasta, cajaIds: cajaId === "todas" ? null : [cajaId] });
  const textoPeriodo = periodo === "otro" ? `${fechaLarga(desde)} al ${fechaLarga(hasta)}` : elegido.etq;
  const titulo = cajaId === "todas" ? "Informe financiero" : `Informe · ${cajasReporte[0]?.nombre || ""}`;
  return (
    <ModalShell title="Reporte" icon={FileText} color={C.azul} onClose={onCerrar}>
      <label style={{ ...lbl, marginTop: 0 }}>¿De cuándo?</label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{Object.entries(opciones).map(([k, o]) => <button key={k} onClick={() => setPeriodo(k)} style={pill(periodo === k)}>{o.etq}</button>)}</div>
      {periodo === "otro" && (
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} aria-label="Desde" style={inputStyle} />
          <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} aria-label="Hasta" style={inputStyle} />
        </div>
      )}
      {cajas.length > 1 && (<>
        <label style={lbl}>¿Qué incluir?</label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <button onClick={() => setCajaId("todas")} style={pill(cajaId === "todas")}>Toda la iglesia</button>
          {cajas.map((c) => <button key={c.id} onClick={() => setCajaId(c.id)} style={pill(cajaId === c.id)}>{c.nombre}</button>)}
        </div>
      </>)}
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, marginTop: 12, cursor: "pointer" }}>
        <input type="checkbox" checked={detalle} onChange={(e) => setDetalle(e.target.checked)} /> Incluir cada movimiento (detalle)
      </label>
      <div style={{ background: "var(--wf-hover)", borderRadius: 12, padding: 12, margin: "12px 0", fontSize: 13 }}>
        {[["Saldo anterior", resumen.saldoAnterior], ["Entró", resumen.entro, C.verde], ["Salió", resumen.salio, C.rojo], ["Saldo final", resumen.saldoFinal]].map(([k, v, col]) => (
          <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "3px 0" }}><span>{k}</span><b style={{ color: col }}>{formatoMonto(v, moneda)}</b></div>
        ))}
      </div>
      <BotonesPdf nombre={`${titulo} ${textoPeriodo}.pdf`.replace(/[\\/:*?"<>|]/g, "-")} armar={() => pdfInforme({ ...pdfBase, titulo, periodo: textoPeriodo, resumen, cajas: cajasReporte, conDetalle: detalle })} />
    </ModalShell>
  );
}

// ---------- Ajustes de Finanzas: quién las ve, moneda y diezmo de las ventas ----------
function VentanaAjustes({ estado, miembros, acceso, moneda, diezmo, onDiezmo, onMoneda, onCambioAcceso, onCerrar, exportar = null }) {
  const [m, setM] = useState(moneda);
  const [error, setError] = useState(null);
  const [trabajando, setTrabajando] = useState(null);
  const cambiar = async (id, dar) => {
    setTrabajando(id); setError(null);
    try { await (dar ? darAcceso(id) : quitarAcceso(id)); await onCambioAcceso(); } catch (e) { setError(e.message); }
    setTrabajando(null);
  };
  return (
    <ModalShell title="Ajustes de Finanzas" icon={Settings} color={C.azul} onClose={onCerrar}>
      {/* El diezmo va primero y con su propia ventana (Eldin, 2026-12-23): estaba hasta abajo y no se encontraba. */}
      <div style={etiqueta}>Diezmo de las ventas</div>
      <div style={{ ...filaLista, borderBottom: "none" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5 }}><Church size={17} color={diezmo?.modo === "no" ? "var(--wf-muted)" : C.verde} />{diezmo?.modo === "no" ? "Desactivado" : textoModoDiezmo(diezmo)}</span>
        <button onClick={onDiezmo} style={pill(diezmo?.modo === "no")}>{diezmo?.modo === "no" ? "Activar" : "Cambiar"}</button>
      </div>
      <div style={{ ...etiqueta, marginTop: 14, display: "flex", alignItems: "center", gap: 5 }}><Lock size={11} /> Quién ve las finanzas</div>
      <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "6px 0 10px", lineHeight: 1.5 }}>Solo las personas marcadas ven y anotan las finanzas. Los demás, aunque sean administradores, no ven nada.</p>
      <div style={{ maxHeight: 300, overflowY: "auto" }}>
        {miembros.map((u) => {
          const esFundador = u.id === estado?.fundador;
          const tiene = esFundador || acceso.includes(u.id);
          return (
            <div key={u.id} style={{ ...filaLista, fontSize: 13.5 }}>
              <span>{u.nombre}{esFundador && <small style={sub}>Siempre (fundador de la iglesia)</small>}</span>
              {esFundador ? <Check size={18} color={C.verde} />
                : estado?.doy_acceso
                  ? <button onClick={() => cambiar(u.id, !tiene)} disabled={trabajando === u.id} aria-pressed={tiene} style={{ ...pill(tiene), minWidth: 64 }}>{trabajando === u.id ? "…" : tiene ? "Ve" : "No ve"}</button>
                  : <span style={{ fontSize: 12, color: tiene ? C.verde : "var(--wf-muted)" }}>{tiene ? "Ve" : "No ve"}</span>}
            </div>
          );
        })}
      </div>
      {!estado?.doy_acceso && <p style={{ fontSize: 12, color: "var(--wf-muted)" }}>Solo un administrador con acceso puede cambiar esto.</p>}
      <div style={{ ...etiqueta, margin: "16px 0 6px" }}>Moneda</div>
      <div style={{ display: "flex", gap: 8 }}>
        <input value={m} onChange={(e) => setM(e.target.value.slice(0, 6))} aria-label="Moneda" style={{ ...inputStyle, width: 90 }} />
        <button onClick={async () => { setError(null); try { await onMoneda(m.trim() || "Q"); } catch (e) { setError(e.message); } }} disabled={m.trim() === moneda} style={{ ...primaryBtn, width: "auto", padding: "9px 16px", opacity: m.trim() === moneda ? 0.5 : 1 }}>Guardar</button>
      </div>
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      {/* Descargar todo (Eldin, 2027-01-02): una copia limpia de todas las finanzas, también antes de borrar la iglesia. */}
      {exportar && (<>
        <div style={{ ...etiqueta, margin: "16px 0 6px" }}>Guardar una copia</div>
        <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "0 0 10px", lineHeight: 1.5 }}>Todas las cajas con cada movimiento, los recibos de entrega y las ventas, desde el inicio, en un PDF.</p>
        <BotonesPdf nombre={exportar.nombre} armar={exportar.armar} />
      </>)}
    </ModalShell>
  );
}

// ---------- Caja nueva (p. ej. Ministerio infantil) ----------
function VentanaCaja({ grupos, cajas, onCerrar, onCreada }) {
  const [nombre, setNombre] = useState("");
  const [grupoId, setGrupoId] = useState(null);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const yaTienen = new Set(cajas.map((c) => c.ministerio_id).filter(Boolean));
  const libres = grupos.filter((g) => !yaTienen.has(g.id));
  const elegirGrupo = (g) => { setGrupoId(g?.id || null); if (g && (!nombre.trim() || grupos.some((x) => x.name === nombre))) setNombre(g.name); };
  const crear = async () => {
    if (!nombre.trim()) { setError("Escribe el nombre de la caja"); return; }
    setGuardando(true); setError(null);
    try { await crearCaja({ nombre, ministerioId: grupoId }); onCreada(); } catch (e) { setError(e.message); setGuardando(false); }
  };
  return (
    <ModalShell title="Nueva caja" icon={Wallet} color={C.verde} onClose={onCerrar}>
      <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "0 0 4px", lineHeight: 1.5 }}>Cada caja lleva su propio dinero, sin mezclarse con la caja general. Por ejemplo, lo que junta un grupo con sus ventas.</p>
      {libres.length > 0 && (<>
        <label style={lbl}>¿Es de un grupo?</label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <button onClick={() => elegirGrupo(null)} style={pill(!grupoId)}>No</button>
          {libres.map((g) => <button key={g.id} onClick={() => elegirGrupo(g)} style={pill(grupoId === g.id)}>{g.name}</button>)}
        </div>
      </>)}
      <label style={lbl}>Nombre de la caja</label>
      <input value={nombre} onChange={(e) => setNombre(e.target.value.slice(0, 60))} placeholder="Ej.: Ministerio infantil, Pro templo…" style={inputStyle} />
      {error && <div style={{ color: C.rojo, fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      <button onClick={crear} disabled={guardando} style={{ ...primaryBtn, marginTop: 14, padding: 12, opacity: guardando ? 0.6 : 1 }}>{guardando ? "Creando…" : "Crear caja"}</button>
    </ModalShell>
  );
}
