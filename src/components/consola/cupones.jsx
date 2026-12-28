// Cupones de descuento (Eldin, 2026-12-28): en la consola → Más. Crear, ver cuántas veces se usó y desactivar, sin
// entrar a Paddle. Todo pasa por la Edge Function paddle-cupones (src/lib/cupones.js).
import { useState } from "react";
import { ChevronRight, Copy, Percent, RefreshCw, Shuffle } from "lucide-react";
import { confirmDialog } from "../../lib/confirm.js";
import {
  ESTADO_CUPON, NOMBRE_PLAN, PLANES_CUPON, activarCupon, crearCupon, descuentoCorto, desactivarCupon, errorDelCupon, hoyGuatemala, limpiarCodigo,
  resumenCupon, textoPagos, textoPlanes, textoUsos, useCupones,
} from "../../lib/cupones.js";
import { fechaLarga } from "../../lib/consolaIglesias.js";
import { notifyError } from "../../lib/toast.js";
import { avisar, copiar } from "./contexto.js";
import { Nada, Ventana } from "./piezas.jsx";

const Opciones = ({ lista, valor, onCambiar, etiqueta }) => (
  <div className="co-opciones" role="group" aria-label={etiqueta}>
    {lista.map((o) => <button key={String(o.id)} type="button" className="wf-filtro" aria-pressed={valor === o.id} onClick={() => onCambiar(o.id)}>{o.nombre}</button>)}
  </div>
);
const PAGOS = [{ id: 1, nombre: "Solo el primero" }, { id: 3, nombre: "3 pagos" }, { id: 6, nombre: "6 pagos" }, { id: 12, nombre: "12 pagos" }, { id: null, nombre: "Todos" }];
const USOS = [{ id: 1, nombre: "1 vez" }, { id: 10, nombre: "10" }, { id: 50, nombre: "50" }, { id: 100, nombre: "100" }, { id: null, nombre: "Sin límite" }];

const planesDe = (c) => (c.otros && !c.planes.length ? "Otros productos" : textoPlanes(c.planes) + (c.planes.length && c.planes.every((p) => p.periodo === "mensual") ? " (mensual)" : c.planes.length && c.planes.every((p) => p.periodo === "anual") ? " (anual)" : ""));
const venceTexto = (c) => (c.vence ? `vence el ${fechaLarga(c.vence)}` : "sin fecha");
// Un código al azar fácil de dictar: sin 0/O ni 1/I.
const inventar = () => `WF${Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("")}`;

export function HojaNuevoCupon({ onCerrar, onCreado }) {
  const [c, setC] = useState({ codigo: "", tipo: "porcentaje", valor: "", planes: ["iglesia"], pagos: 1, usos: null, vence: "", nota: "" });
  const [creando, setCreando] = useState(false);
  const [intento, setIntento] = useState(false);
  const poner = (x) => setC((v) => ({ ...v, ...x }));
  const cupon = { ...c, valor: c.valor === "" ? NaN : Number(c.valor), vence: c.vence || null };
  const error = errorDelCupon(cupon);
  const crear = async () => {
    setIntento(true);
    if (error || creando) return;
    setCreando(true);
    try {
      const hecho = await crearCupon(cupon);
      onCerrar(); onCreado?.(hecho);
      copiar(hecho.codigo, `Cupón ${hecho.codigo} listo, ya copié el código.`, `Cupón ${hecho.codigo} listo.`);
    } catch (e) { notifyError("No se pudo crear el cupón", e); setCreando(false); }
  };
  const cambiarPlan = (p) => poner({ planes: c.planes.includes(p) ? c.planes.filter((x) => x !== p) : [...c.planes, p] });
  return (
    <Ventana title="Nuevo cupón" icon={Percent} color="#1F8A73" onClose={() => !creando && onCerrar()}>
      <p className="co-explica">La iglesia lo escribe al pagar, o va ya puesto en el enlace de pago que le mandes.</p>
      <label className="co-campo">Código
        <span className="co-nota-nueva" style={{ marginTop: 0 }}>
          <input aria-label="Código" value={c.codigo} onChange={(e) => poner({ codigo: limpiarCodigo(e.target.value) })} placeholder="Ej. PAUTA25" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          <button type="button" className="wf-pastilla" onClick={() => poner({ codigo: inventar() })}><Shuffle size={17} /> Inventar</button>
        </span>
      </label>
      <div className="co-sub">Descuento</div>
      <div className="wf-segmento co-segmento" style={{ "--n": 2, "--i": c.tipo === "monto" ? 1 : 0 }} role="tablist" aria-label="Tipo de descuento">
        <button type="button" role="tab" aria-selected={c.tipo === "porcentaje"} onClick={() => poner({ tipo: "porcentaje" })}>Porcentaje</button>
        <button type="button" role="tab" aria-selected={c.tipo === "monto"} onClick={() => poner({ tipo: "monto" })}>Monto en dólares</button>
      </div>
      <label className="co-campo">{c.tipo === "porcentaje" ? "¿Cuánto por ciento?" : "¿Cuántos dólares menos?"}
        <input aria-label={c.tipo === "porcentaje" ? "Porcentaje" : "Dólares"} type="number" inputMode="decimal" min="0" step={c.tipo === "porcentaje" ? "1" : "0.01"} value={c.valor} onChange={(e) => poner({ valor: e.target.value })} placeholder={c.tipo === "porcentaje" ? "Ej. 25" : "Ej. 10"} />
      </label>
      <div className="co-sub">Planes</div>
      <PlanesMarcados planes={c.planes} onCambiar={cambiarPlan} />
      <div className="co-sub">¿En cuántos pagos?</div>
      <Opciones etiqueta="En cuántos pagos" lista={PAGOS} valor={c.pagos} onCambiar={(pagos) => poner({ pagos })} />
      <p className="co-resto">En un plan anual, cada pago es un año.</p>
      <div className="co-sub">¿Cuántas veces se puede usar?</div>
      <Opciones etiqueta="Cuántas veces se puede usar" lista={USOS} valor={c.usos} onCambiar={(usos) => poner({ usos })} />
      <label className="co-campo">Vence (opcional)<input aria-label="Vence" type="date" min={hoyGuatemala()} value={c.vence} onChange={(e) => poner({ vence: e.target.value })} /></label>
      <label className="co-campo" style={{ marginTop: 12 }}>Nota (solo la ves tú)<input value={c.nota} onChange={(e) => poner({ nota: e.target.value })} placeholder="Ej. promo de la pauta de enero" autoComplete="off" /></label>
      {!error && <div className="co-resultado"><span>{c.codigo} · {textoPlanes(c.planes)}</span><b>{resumenCupon(cupon)}</b></div>}
      {error && intento && <p className="co-explica" role="alert" style={{ marginTop: 14, color: "#C23B32" }}>{error}</p>}
      <button type="button" className="wf-principal co-ancho" style={{ marginTop: 16 }} disabled={creando} onClick={crear}>{creando ? "Creando…" : "Crear cupón"}</button>
    </Ventana>
  );
}

// Los planes como casillas que se prenden y apagan (Opciones solo marca uno).
function PlanesMarcados({ planes, onCambiar }) {
  return (
    <div className="co-planes" role="group" aria-label="Para qué planes" style={{ marginBottom: 6 }}>
      {PLANES_CUPON.map((p) => <button key={p} type="button" aria-pressed={planes.includes(p)} onClick={() => onCambiar(p)}><b>{NOMBRE_PLAN[p]}</b></button>)}
    </div>
  );
}

export function HojaCupon({ c, onCerrar }) {
  const [ocupado, setOcupado] = useState(false);
  const activo = c.estado === "active";
  const cambiar = async () => {
    if (activo && !(await confirmDialog(`¿Desactivar el cupón ${c.codigo}? Ya nadie podrá usarlo al pagar. Las iglesias que ya lo usaron conservan su descuento.`, { textoConfirmar: "Desactivar", danger: true }))) return;
    setOcupado(true);
    try {
      await (activo ? desactivarCupon(c.id) : activarCupon(c.id));
      onCerrar(); avisar(activo ? `Cupón ${c.codigo} desactivado.` : `Cupón ${c.codigo} activo otra vez.`);
    } catch (e) { notifyError(activo ? "No se pudo desactivar" : "No se pudo activar", e); setOcupado(false); }
  };
  const datos = [
    ["Código", <span key="c" className="co-codigo">{c.codigo}</span>],
    ["Descuento", `${descuentoCorto(c)}, ${textoPagos(c.pagos)}`],
    ["Planes", planesDe(c)],
    ["Uso", textoUsos(c)],
    ["Vence", c.vence ? fechaLarga(c.vence) : "Sin fecha"],
    ["Estado", ESTADO_CUPON[c.estado] || c.estado],
    c.nota && ["Nota", c.nota],
  ].filter(Boolean);
  return (
    <Ventana title={`Cupón ${c.codigo}`} icon={Percent} color={activo ? "#1F8A73" : "#64707F"} onClose={() => !ocupado && onCerrar()}>
      <dl className="co-numeros">{datos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {activo && <button type="button" className="wf-principal co-ancho" style={{ marginTop: 16 }} onClick={() => { copiar(c.codigo, "Código copiado."); onCerrar(); }}><Copy size={19} /> Copiar el código</button>}
      {(activo || c.estado === "archived") && (
        <button type="button" className={activo ? "wf-pastilla co-ancho co-borrar" : "wf-principal co-ancho"} style={activo ? undefined : { marginTop: 16 }} disabled={ocupado} onClick={cambiar}>
          {ocupado ? "Un momento…" : activo ? "Desactivar el cupón" : "Volver a activarlo"}
        </button>
      )}
    </Ventana>
  );
}

export function Cupones() {
  const { cupones, error, cargando, recargar } = useCupones();
  const [hoja, setHoja] = useState(null);
  const [viejos, setViejos] = useState(false);
  const activos = (cupones || []).filter((c) => c.estado === "active");
  const otros = (cupones || []).filter((c) => c.estado !== "active");
  return (
    <section className="wf-tarjeta co-sobre co-notas co-lista" aria-label="Cupones de descuento">
      <h2>Cupones de descuento</h2>
      <p>Para una iglesia o una promoción. Se crean en Paddle desde aquí.</p>
      {error ? (
        <Nada titulo="No pude traer los cupones" texto={error}><button type="button" className="wf-pastilla co-naranja" onClick={() => recargar()}><RefreshCw size={17} /> Intentar de nuevo</button></Nada>
      ) : (
        <>
          <div className="co-nota-nueva"><button type="button" className="wf-pastilla co-naranja" disabled={!cupones} onClick={() => setHoja({ tipo: "nuevo" })}>Nuevo cupón</button></div>
          {!cupones && cargando && <p className="co-resto" role="status">Trayendo los cupones…</p>}
          {cupones && !activos.length && <p className="co-resto">No hay cupones activos.</p>}
          {activos.map((c) => (
            <div key={c.id} className="co-renglon">
              <button type="button" className="co-abre" onClick={() => setHoja({ tipo: "ver", c })}>
                <b>{c.codigo} · {descuentoCorto(c)}</b><small>{planesDe(c)} · {textoUsos(c).toLowerCase()} · {venceTexto(c)}</small>
              </button>
              <button type="button" className="co-copiar" aria-label={`Copiar el código ${c.codigo}`} onClick={() => copiar(c.codigo, "Código copiado.")}><Copy size={17} /> Copiar</button>
            </div>
          ))}
          {otros.length > 0 && !viejos && <button type="button" className="co-renglon" onClick={() => setViejos(true)}><span><b>Ver los que ya no sirven</b><small>{otros.length} desactivados, vencidos o agotados</small></span><ChevronRight size={18} aria-hidden="true" /></button>}
          {viejos && (
            <>
              <div className="co-sub">Ya no sirven ({otros.length})</div>
              {otros.map((c) => (
                <button key={c.id} type="button" className="co-renglon" onClick={() => setHoja({ tipo: "ver", c })}>
                  <span><b>{c.codigo} · {descuentoCorto(c)}</b><small>{ESTADO_CUPON[c.estado] || c.estado} · {textoUsos(c).toLowerCase()}</small></span><ChevronRight size={18} aria-hidden="true" />
                </button>
              ))}
            </>
          )}
        </>
      )}
      {hoja?.tipo === "nuevo" && <HojaNuevoCupon onCerrar={() => setHoja(null)} />}
      {hoja?.tipo === "ver" && <HojaCupon c={(cupones || []).find((x) => x.id === hoja.c.id) || hoja.c} onCerrar={() => setHoja(null)} />}
    </section>
  );
}
