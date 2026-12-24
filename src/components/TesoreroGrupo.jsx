import { useEffect, useMemo, useState } from "react";
import { Wallet, Check } from "lucide-react";
import { ModalShell, primaryBtn } from "../pantallas/compartido.jsx";
import { supabase, callUsersFunction } from "../lib/supabaseClient.js";
import { ponerTesorero, crearCaja } from "../lib/finanzas.js";

// Tesorero de una caja (Eldin, 2026-12-18). El líder del grupo (o quien ve todas las finanzas) elige a una persona; el líder
// y el tesorero ven y manejan la caja del grupo en la pestaña Finanzas. El de la Caja general es el "Tesorero de la iglesia"
// (2026-12-23): sale de primero al entregar dinero y, si no ve todas las finanzas, ve y maneja solo la Caja general.

const VERDE = "#1F8A73";
const ordenNombre = (a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es", { sensitivity: "base" });

export function VentanaElegirTesorero({ caja, miembros, liderId, onCerrar, onListo }) {
  const [sel, setSel] = useState(caja.tesorero_id || null);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const general = caja.tipo === "general", grupo = !!caja.ministerio_id;
  const gente = useMemo(() => [...miembros].filter((m) => m.nombre && m.id !== liderId && (m.estado || "activo") === "activo").sort(ordenNombre), [miembros, liderId]);
  const guardar = async () => {
    setGuardando(true); setError(null);
    try {
      await ponerTesorero(caja.id, sel);
      if (sel && sel !== caja.tesorero_id) {
        callUsersFunction("notificar-asignacion", { usuario_id: sel, tipo: "asignacion", titulo: `Eres tesorero de ${general ? "la iglesia" : caja.nombre}`, cuerpo: `Ábrelo en la pestaña Finanzas para ver y anotar el dinero ${grupo ? "del grupo" : `de ${caja.nombre}`}.` }).catch(() => {});
      }
      onListo(sel);
    } catch (e) { setError(e.message); setGuardando(false); }
  };
  const filaPersona = (id, nombre) => (
    <button key={id || "nadie"} onClick={() => setSel(id)} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", padding: "11px 2px", background: "none", border: "none", borderBottom: "1px solid var(--wf-divider)", fontSize: 14, color: "var(--wf-text)", cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}>
      <span style={{ color: id ? "inherit" : "var(--wf-muted)" }}>{nombre}</span>
      {sel === id && <Check size={18} color="#1F8A73" />}
    </button>
  );
  return (
    <ModalShell title={general ? "Tesorero de la iglesia" : `Tesorero de ${caja.nombre}`} icon={Wallet} color="#1F8A73" onClose={onCerrar} alto>
      <p style={{ fontSize: 12.5, color: "var(--wf-muted)", margin: "0 0 8px", lineHeight: 1.5 }}>{general
        ? "A quien elijas le entregan el dinero de las ventas y los diezmos: sale de primero al entregar y lo confirma con su firma. En Finanzas ve y anota la Caja general; las demás cajas no, si no se las das."
        : grupo ? "El tesorero lleva el dinero del grupo: lo ve y lo anota en Finanzas, igual que el líder. Nadie más del grupo lo ve."
        : `El tesorero lleva el dinero de ${caja.nombre}: lo ve y lo anota en Finanzas. No ve las demás cajas.`}</p>
      <div style={{ flex: 1, overflowY: "auto" }}>
        {filaPersona(null, grupo ? "Sin tesorero (solo el líder)" : "Nadie por ahora")}
        {gente.map((m) => filaPersona(m.id, m.nombre))}
      </div>
      {error && <div style={{ color: "#C23B32", fontSize: 12.5, marginTop: 8 }}>{error}</div>}
      <button onClick={guardar} disabled={guardando} style={{ ...primaryBtn, marginTop: 10, padding: 12, opacity: guardando ? 0.6 : 1 }}>{guardando ? "Guardando…" : "Guardar"}</button>
    </ModalShell>
  );
}

// Fila "Caja del grupo · Tesorero" para la pantalla de un grupo. Solo sale si la iglesia tiene Finanzas y el
// grupo tiene caja, y solo a quien puede verla (la base solo devuelve la caja al líder, al tesorero o a quien ve todo).
export function CajaDelGrupo({ ministerioId, nombreGrupo, liderId, miId, puedoElegir, miembros }) {
  const [caja, setCaja] = useState(undefined);
  const [abierta, setAbierta] = useState(false);
  const [creando, setCreando] = useState(false);
  useEffect(() => {
    let vivo = true;
    supabase.from("finanzas_cajas").select("id, nombre, tipo, tesorero_id, archivada").eq("ministerio_id", ministerioId).eq("archivada", false).limit(1)
      .then(({ data, error }) => { if (vivo) setCaja(error ? null : data?.[0] || null); });
    return () => { vivo = false; };
  }, [ministerioId]);
  // Quien ve todas las finanzas puede crear la caja del grupo desde aquí.
  if (caja === null && puedoElegir) return (
    <button onClick={async () => { setCreando(true); try { setCaja(await crearCaja({ nombre: nombreGrupo || "Caja del grupo", ministerioId })); } catch { setCreando(false); } }} disabled={creando} className="hoverable"
      style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", background: "var(--wf-card)", border: "none", borderRadius: 14, boxShadow: "var(--wf-sombra)", padding: "11px 13px", marginBottom: 18, cursor: "pointer", textAlign: "left", color: "var(--wf-text)", fontFamily: "inherit" }}>
      <Wallet size={17} color={VERDE} style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, fontSize: 13 }}><b>Caja del grupo</b><span style={{ display: "block", fontSize: 12, color: "var(--wf-muted)" }}>Para el dinero de sus ventas, separado de la Caja general.</span></span>
      <span style={{ fontSize: 12, fontWeight: 700, color: VERDE }}>{creando ? "Creando…" : "Crear"}</span>
    </button>
  );
  if (!caja) return null;
  const tesorero = miembros.find((m) => m.id === caja.tesorero_id)?.nombre;
  const puedo = puedoElegir || liderId === miId;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, background: "var(--wf-card)", borderRadius: 14, boxShadow: "var(--wf-sombra)", padding: "11px 13px", marginBottom: 18 }}>
      <Wallet size={17} color={VERDE} style={{ flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 700 }}>Caja del grupo</div>
        <div style={{ fontSize: 12.5, color: "var(--wf-muted)" }}>Tesorero: <b style={{ color: "var(--wf-text)" }}>{tesorero || "todavía no hay"}</b>{caja.tesorero_id === miId ? " (tú)" : ""} · se ve en Finanzas</div>
      </div>
      {puedo && <button onClick={() => setAbierta(true)} className="hoverable" style={{ flexShrink: 0, border: "none", borderRadius: 10, padding: "7px 11px", fontSize: 12, fontWeight: 700, cursor: "pointer", background: "#1F8A731f", color: VERDE }}>{tesorero ? "Cambiar" : "Elegir"}</button>}
      {abierta && <VentanaElegirTesorero caja={caja} miembros={miembros} liderId={liderId} onCerrar={() => setAbierta(false)} onListo={(id) => { setCaja({ ...caja, tesorero_id: id }); setAbierta(false); }} />}
    </div>
  );
}

// "Ver como" (Eldin, 2026-12-18): Finanzas no se muestra con los datos de otra persona (serían los del admin real),
// pero en vez de esconder la pestaña sin decir nada, dice qué vería esa persona.
export function FinanzasVerComo({ persona, nombre, fundadorId, grupos = [] }) {
  const [info, setInfo] = useState(null);
  useEffect(() => {
    let vivo = true;
    Promise.all([
      supabase.from("finanzas_cajas").select("id, nombre, tipo, ministerio_id, tesorero_id, vendedores, archivada").eq("archivada", false),
      supabase.from("finanzas_acceso").select("usuario_id"),
    ]).then(([c, a]) => { if (vivo) setInfo({ cajas: c.data || [], acceso: (a.data || []).map((x) => x.usuario_id) }); });
    return () => { vivo = false; };
  }, []);
  if (!info) return null;
  const todo = persona === fundadorId || info.acceso.includes(persona);
  const liderDe = (c) => grupos.find((g) => g.id === c.ministerio_id)?.leaderId;
  const lineas = todo ? [] : info.cajas.flatMap((c) => {
    if (c.ministerio_id && liderDe(c) === persona) return [`${c.nombre} (líder del grupo)`];
    if (c.tesorero_id === persona) return [`${c.nombre} (tesorero)`];
    if ((c.vendedores || []).includes(persona)) return [`${c.nombre} (solo sus ventas)`];
    return [];
  }).sort((a, b) => a.localeCompare(b, "es"));
  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "20px 14px" }}>
      <div style={{ background: "var(--wf-card)", borderRadius: 16, boxShadow: "var(--wf-sombra)", padding: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 15 }}><Wallet size={18} color={VERDE} /> Finanzas de {nombre}</div>
        <p style={{ fontSize: 13.5, lineHeight: 1.6, margin: "10px 0 0" }}>
          {todo ? `${nombre} ve todas las finanzas de la iglesia.`
            : lineas.length ? <>En su teléfono, {nombre} ve la pestaña Finanzas con:</>
            : `${nombre} no ve Finanzas.`}
        </p>
        {lineas.length > 0 && <ul style={{ margin: "6px 0 0", paddingLeft: 20, fontSize: 13.5, lineHeight: 1.7 }}>{lineas.map((l) => <li key={l}>{l}</li>)}</ul>}
        <p style={{ fontSize: 12, color: "var(--wf-muted)", margin: "12px 0 0", lineHeight: 1.5 }}>En "Ver como" no se muestran los números: serían los tuyos, no los de {nombre}. Una encargada también ve las ventas donde cobra o ayuda.</p>
      </div>
    </div>
  );
}
