// Lo que la consola de iglesias (components/consola/) lee y cambia en la base. Las cuentas están en consolaIglesias.js.
// Nunca trae contenido de una iglesia (letras, setlists, mensajes): solo números, fechas, su plan y quién la administra.
import { supabase, callUsersFunction } from "./supabaseClient.js";
import { traerTodas } from "./traerTodas.js";
import { listarOpiniones } from "./opiniones.js";
import { ordenarPor } from "./orden.js";
import { DIA, DIAS_ATENDIDO, plano } from "./consolaIglesias.js";

const COLUMNAS = "id, nombre, slug, activa, created_at, logo_url, ayuda_enviada_en, limite_asistente_diario, plan, plan_periodo, plan_vence, plan_nota, en_prueba, prueba_usada, pago_estado, pago_evento_en, grupo_beneficio, beneficio_plazo_hasta, beneficio_activado_en, beneficio_gratis_hasta, beneficio_precio_hasta, planes_version";

// Junta todo en una fila por iglesia: { ...actividad, ...plan y pago, admin, equipo, en_vivo, buscar }.
export function armarIglesias({ resumen = [], iglesias = [], usuarios = [], telefonos = [], vivos = [] }) {
  const actividad = new Map(resumen.map((r) => [r.id, r]));
  const telefono = new Map(telefonos.map((t) => [t.usuario_id, t.telefono]));
  const vivo = new Map(vivos.map((v) => [v.iglesia_id, v]));
  const gente = new Map();
  for (const u of usuarios) {
    if (!gente.has(u.iglesia_id)) gente.set(u.iglesia_id, []);
    gente.get(u.iglesia_id).push({ id: u.id, nombre: u.nombre || u.email || "Sin nombre", correo: u.email || "", rol: u.rol, activo: u.estado !== "inactivo", creado: u.created_at, telefono: telefono.get(u.id) || "" });
  }
  return iglesias.map((i) => {
    const equipo = ordenarPor(gente.get(i.id) || [], (p) => p.nombre);
    // A quién se le escribe: quien administra desde hace más tiempo; si hay uno con WhatsApp, ese.
    const admins = equipo.filter((p) => p.rol === "admin").sort((a, b) => b.activo - a.activo || new Date(a.creado) - new Date(b.creado));
    const admin = admins.find((p) => p.activo && p.telefono) || admins[0] || null;
    const v = vivo.get(i.id), r = actividad.get(i.id) || {};
    return {
      usuarios: equipo.length, ...r, ...i,
      creada: i.created_at,
      limite_asistente: i.limite_asistente_diario ?? 30,
      uso_real: !!r.uso_real,
      equipo, admin,
      en_vivo: v ? { titulo: v.libre ? "Transmisión libre" : v.evento_titulo || "Transmitiendo", desde: v.desde } : null,
      buscar: plano([i.nombre, ...equipo.flatMap((p) => [p.nombre, p.correo, p.telefono])].join(" ")),
    };
  });
}

/* ---------------- "Listo" en Hoy y notas propias ---------------- */
// Viven en la base con el SQL 20261228000000_consola_iglesias.sql. Sin él, "Listo" se guarda en este equipo y no hay notas.
const LLAVE = "wf_consola_atendidos";
const enEsteEquipo = () => { try { return JSON.parse(localStorage.getItem(LLAVE)) || {}; } catch { return {}; } };
const guardarEnEsteEquipo = (m) => { try { if (Object.keys(m).length) localStorage.setItem(LLAVE, JSON.stringify(m)); else localStorage.removeItem(LLAVE); } catch { /* sin almacenamiento: vale para esta sesión */ } };
let conTablas = false;

async function traerAtendidos() {
  // Solo los que todavía cuentan: así no crece con los años.
  const { data, error } = await supabase.from("consola_atendidos").select("clave, en").gte("en", new Date(Date.now() - DIAS_ATENDIDO * DIA).toISOString());
  conTablas = !error;
  const locales = enEsteEquipo();
  if (error) return locales;
  const marcados = Object.fromEntries((data || []).map((a) => [a.clave, new Date(a.en).getTime()]));
  // Lo que se marcó aquí antes de que existiera la tabla, se pasa a la base una vez.
  const nuevos = Object.entries(locales).filter(([clave]) => !marcados[clave]);
  if (nuevos.length) {
    const { error: falla } = await supabase.from("consola_atendidos").upsert(nuevos.map(([clave, en]) => ({ clave, en: new Date(en).toISOString() })));
    if (!falla) guardarEnEsteEquipo({});
  }
  return { ...locales, ...marcados };
}

export async function marcarListo(clave, en) {
  if (!conTablas) { const m = enEsteEquipo(); if (en) m[clave] = en; else delete m[clave]; guardarEnEsteEquipo(m); return; }
  const tabla = supabase.from("consola_atendidos");
  const { error } = await (en ? tabla.upsert({ clave, en: new Date(en).toISOString() }) : tabla.delete().eq("clave", clave));
  if (error) throw error;
}

export async function guardarNota(iglesiaId, texto, creadaEn = new Date().toISOString()) {
  const { data, error } = await supabase.from("consola_notas").insert({ iglesia_id: iglesiaId, texto, creada_en: creadaEn }).select("id, iglesia_id, texto, creada_en").single();
  if (error) throw error;
  return data;
}
export async function borrarNota(id) {
  const { error } = await supabase.from("consola_notas").delete().eq("id", id);
  if (error) throw error;
}

/* ---------------- Cargar ---------------- */
// Sin las iglesias, su actividad o su gente no hay nada que mostrar: se avisa. Lo demás puede faltar.
export async function cargarConsola() {
  const [resumen, iglesias, usuarios, vivos, telefonos, notas, atendidos, opiniones, codigos] = await Promise.all([
    supabase.rpc("resumen_plataforma"),
    traerTodas(() => supabase.from("iglesias").select(COLUMNAS).order("id")),
    traerTodas(() => supabase.from("usuarios").select("id, nombre, email, rol, estado, iglesia_id, created_at").order("id")),
    supabase.rpc("en_vivo_plataforma"),
    traerTodas(() => supabase.from("contactos_whatsapp").select("usuario_id, telefono").order("usuario_id")),
    supabase.from("consola_notas").select("id, iglesia_id, texto, creada_en").order("creada_en", { ascending: false }),
    traerAtendidos(),
    listarOpiniones().catch(() => []),
    supabase.from("codigos_invitacion").select("codigo, nota, creado_at, vence_at, usado_at, iglesia_id, plan_fundadora").order("creado_at", { ascending: false }),
  ]);
  const falla = resumen.error || iglesias.error || usuarios.error;
  if (falla) throw falla;
  return {
    iglesias: armarIglesias({ resumen: resumen.data || [], iglesias: iglesias.data, usuarios: usuarios.data, vivos: vivos.data || [], telefonos: telefonos.data || [] }),
    notas: notas.error ? null : notas.data || [], // null = todavía no existe la tabla: la ficha no muestra "Mis notas"
    atendidos, opiniones,
    codigos: codigos.data || [],
  };
}

// La última vez que entró cada persona de una iglesia: { id: fecha }.
export async function ultimosIngresos(iglesiaId) {
  const { data, error } = await supabase.rpc("usuarios_iglesia_plataforma", { p_iglesia: iglesiaId });
  if (error) throw error;
  return Object.fromEntries((data || []).map((u) => [u.id, u.ultimo_ingreso]));
}

/* ---------------- Cambiar ---------------- */
// Un cambio que la base no deja hacer no da error: simplemente no toca ninguna fila.
const sinPermiso = () => Object.assign(new Error("No tienes permiso para hacer este cambio"), { code: "42501" });
const rpc = async (nombre, datos) => { const { error } = await supabase.rpc(nombre, datos); if (error) throw error; };

export async function cambiarIglesia(id, cambios) {
  const { data, error } = await supabase.from("iglesias").update(cambios).eq("id", id).select("id");
  if (error) throw error;
  if (!data?.length) throw sinPermiso();
}
export async function cerrarEnVivo(id) {
  const { error } = await supabase.from("sesiones_en_vivo").update({ evento_id: null, liderado_por: null, slide_actual: null, blanked: false, ad_hoc_label: null, libre: false }).eq("iglesia_id", id);
  if (error) throw error;
}
export const cambiarPlan = (id, { plan, vence, nota }) => rpc("cambiar_plan_iglesia", { p_iglesia: id, p_plan: plan, p_vence: vence, p_nota: nota });
export const cambiarLimite = (id, limite) => rpc("cambiar_limite_asistente", { p_iglesia: id, p_limite: limite });
export const borrarIglesia = (id, confirmacion) => callUsersFunction("eliminar-iglesia", { iglesia_id: id, confirmacion });
export const ponerPassword = (id, password) => callUsersFunction("reiniciar-password", { id, password });
export const corregirCorreo = (id, email) => callUsersFunction("cambiar-correo", { id, email });

// Código de invitación: 12 letras al azar. Sirve para una sola iglesia y vence en 30 días (lo pone la base).
export async function crearCodigo(nota) {
  const codigo = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, "0")).join("");
  const { data, error } = await supabase.from("codigos_invitacion").insert({ codigo, nota: nota.trim() || null }).select("codigo, nota, creado_at, vence_at, usado_at, iglesia_id, plan_fundadora").single();
  if (error) throw error;
  return data;
}
export async function borrarCodigo(codigo) {
  const { data, error } = await supabase.from("codigos_invitacion").delete().eq("codigo", codigo).select("codigo");
  if (error) throw error;
  if (!data?.length) throw sinPermiso();
}
export const enlaceDelCodigo = (codigo) => `${window.location.origin}/?crear-iglesia&codigo=${encodeURIComponent(codigo)}`;
