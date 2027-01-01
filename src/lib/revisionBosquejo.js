import { supabase, callUsersFunction } from "./supabaseClient.js";
import { letraSubpunto } from "./bosquejos.js";

// El pastor revisa los bosquejos (pedido de Eldin, 2026-12-25; migración 20261225000000_pastor_revisa_bosquejos.sql).
// Quien predica manda su bosquejo al pastor; el pastor deja comentarios en cada parte (y, si quiere, escribe cómo
// quedaría: una sugerencia) y lo devuelve o lo aprueba. Quien predica ve cada comentario junto a su parte y aplica
// las sugerencias con un toque: él mismo corrige y aprende. Lo puede volver a mandar cuantas veces haga falta.
//
// Un comentario: { id, parte, texto, original?, sugerencia? }. La parte dice a qué se refiere:
//   "general" · "titulo" · "cita" · "idea" · "punto:<id>" (título del punto) · "nota:<id>" (su nota) ·
//   "sub:<id>" (título del subpunto) · "ideas:<id>" (sus ideas) · "conclusion:<n>" (la conclusión n, desde 0).
// original = cómo estaba esa parte cuando el pastor la leyó; sugerencia = cómo quedaría.

export const ESTADOS_REVISION = ["por_revisar", "devuelto", "aprobado"];
export const ETIQUETA_REVISION = { por_revisar: "Con el pastor", devuelto: "Con correcciones", aprobado: "Aprobado por el pastor" };

// ---------- Base de datos ----------

// null = la iglesia todavía no corrió el SQL (o no hay conexión): la revisión no aparece.
export async function estadoPredicacion() {
  try {
    const { data, error } = await supabase.rpc("predicacion_estado");
    if (error || !data || !(data.version >= 1)) return null;
    return { version: data.version, revisionObligatoria: !!data.revision_obligatoria, avisoTresDias: data.aviso_tres_dias === undefined ? null : !!data.aviso_tres_dias, pastores: Array.isArray(data.pastores) ? data.pastores : [], soyPastor: !!data.soy_pastor, puedoRevisar: !!data.puedo_revisar };
  } catch {
    return null;
  }
}

export function filaARevision(row) {
  if (!row) return null;
  return {
    bloqueId: row.item_servicio_id, eventoId: row.evento_id, estado: ESTADOS_REVISION.includes(row.estado) ? row.estado : "por_revisar",
    copia: row.copia && typeof row.copia === "object" ? row.copia : {}, comentarios: Array.isArray(row.comentarios) ? row.comentarios : [],
    enviadoPor: row.enviado_por || null, enviadoAt: row.enviado_at || null, revisadoPor: row.revisado_por || null, revisadoAt: row.revisado_at || null,
    historial: Array.isArray(row.historial) ? row.historial : [],
  };
}

// Las que esta persona puede ver (la base ya filtra): { [bloqueId]: revisión }.
export async function listarRevisiones() {
  try {
    const { data, error } = await supabase.from("revisiones_bosquejo").select("*");
    if (error) return {};
    return Object.fromEntries((data || []).map((row) => [row.item_servicio_id, filaARevision(row)]));
  } catch {
    return {};
  }
}

const errorAmable = (error) => new Error(/permiso|42501/i.test(`${error?.code} ${error?.message}`) ? "No tienes permiso para hacer esto." : error?.message || "No se pudo. Revisa tu conexión.");

export async function pedirRevision(bloqueId) {
  const { data, error } = await supabase.rpc("bosquejo_pedir_revision", { p_bloque: bloqueId });
  if (error) throw errorAmable(error);
  return filaARevision(data);
}

export async function devolverBosquejo(bloqueId, comentarios, aprobar = false) {
  const limpios = limpiarComentarios(comentarios);
  const { data, error } = await supabase.rpc("bosquejo_devolver", { p_bloque: bloqueId, p_comentarios: limpios, p_aprobar: !!aprobar });
  if (error) throw errorAmable(error);
  return filaARevision(data);
}

export async function configurarPredicacion(revisionObligatoria) {
  const { error } = await supabase.rpc("predicacion_configurar", { p_revision_obligatoria: !!revisionObligatoria });
  if (error) throw errorAmable(error);
  return estadoPredicacion();
}

// Recordar el bosquejo 3 días antes (Eldin, 2027-01-01): cada iglesia lo enciende o apaga. El aviso del día
// antes sale siempre. Lo manda procesar-recordatorios (ver supabase/functions/_shared/avisoBosquejo.js).
export async function configurarAvisoTresDias(activo) {
  const { error } = await supabase.rpc("predicacion_aviso_tres_dias", { p_activo: !!activo });
  if (error) throw errorAmable(error);
  return estadoPredicacion();
}

// Aviso (campanita + notificación del celular) a quien le toca: a los pastores al mandarlo; a quien predica al
// devolverlo o aprobarlo. Los destinatarios los decide el servidor. Si falla, lo hecho queda hecho.
export function avisarRevision(bloqueId) {
  return callUsersFunction("notificar-asignacion", { accion: "bosquejo_revision", bloque_id: bloqueId })
    .catch((e) => console.warn("No se pudo avisar de la revisión del bosquejo:", e.message));
}

// ---------- Las partes del bosquejo ----------

const separar = (parte) => { const i = String(parte || "").indexOf(":"); return i === -1 ? [String(parte || ""), ""] : [parte.slice(0, i), parte.slice(i + 1)]; };
const buscarSub = (b, id) => {
  for (const [i, p] of (b?.puntos || []).entries()) {
    const k = (p.subpuntos || []).findIndex((s) => s.id === id);
    if (k !== -1) return { p, i, s: p.subpuntos[k], k };
  }
  return null;
};

// ¿Esta parte es un texto que se puede corregir con una sugerencia? (la cita y lo general, solo comentario)
export const parteConTexto = (parte) => ["titulo", "idea", "punto", "nota", "sub", "ideas", "conclusion"].includes(separar(parte)[0]);

// El texto de una parte en este bosquejo (null si esa parte ya no existe).
export function valorDeParte(b, parte) {
  const [tipo, ref] = separar(parte);
  if (!b) return null;
  if (tipo === "titulo") return b.titulo ?? "";
  if (tipo === "idea") return b.ideaCentral ?? "";
  if (tipo === "cita") return b.citaBase?.ref || "";
  if (tipo === "punto" || tipo === "nota") {
    const p = (b.puntos || []).find((x) => x.id === ref);
    return p ? (tipo === "punto" ? p.titulo : p.nota) ?? "" : null;
  }
  if (tipo === "sub" || tipo === "ideas") {
    const hallado = buscarSub(b, ref);
    return hallado ? (tipo === "sub" ? hallado.s.titulo : hallado.s.ideas) ?? "" : null;
  }
  if (tipo === "conclusion") {
    const n = Number(ref);
    return Number.isInteger(n) && n >= 0 && n < (b.conclusiones || []).length ? b.conclusiones[n] ?? "" : null;
  }
  return null;
}

// El bosquejo con esa parte cambiada (para "Aplicar" una sugerencia). Si la parte ya no existe, igual.
export function conParte(b, parte, texto) {
  const [tipo, ref] = separar(parte);
  if (!b || valorDeParte(b, parte) === null || !parteConTexto(parte)) return b;
  if (tipo === "titulo") return { ...b, titulo: texto };
  if (tipo === "idea") return { ...b, ideaCentral: texto };
  if (tipo === "punto" || tipo === "nota") return { ...b, puntos: b.puntos.map((p) => (p.id === ref ? { ...p, [tipo === "punto" ? "titulo" : "nota"]: texto } : p)) };
  if (tipo === "sub" || tipo === "ideas") {
    return { ...b, puntos: b.puntos.map((p) => ({ ...p, subpuntos: (p.subpuntos || []).map((s) => (s.id === ref ? { ...s, [tipo === "sub" ? "titulo" : "ideas"]: texto } : s)) })) };
  }
  if (tipo === "conclusion") return { ...b, conclusiones: b.conclusiones.map((c, k) => (k === Number(ref) ? texto : c)) };
  return b;
}

// Cómo se llama esa parte, para leerla fuera de su lugar ("Punto 2", "Subpunto 1·A", "Conclusión 3"…).
export function nombreDeParte(b, parte) {
  const [tipo, ref] = separar(parte);
  if (tipo === "general") return "Comentario general";
  if (tipo === "titulo") return "Título";
  if (tipo === "cita") return "Cita base";
  if (tipo === "idea") return "Idea central";
  if (tipo === "punto" || tipo === "nota") {
    const i = (b?.puntos || []).findIndex((p) => p.id === ref);
    return i === -1 ? "Un punto que ya quitaste" : tipo === "punto" ? `Punto ${i + 1}` : `Nota del punto ${i + 1}`;
  }
  if (tipo === "sub" || tipo === "ideas") {
    const hallado = buscarSub(b, ref);
    if (!hallado) return "Un subpunto que ya quitaste";
    const nombre = `${hallado.i + 1}·${letraSubpunto(hallado.k)}`;
    return tipo === "sub" ? `Subpunto ${nombre}` : `Ideas del subpunto ${nombre}`;
  }
  if (tipo === "conclusion") return `Conclusión ${Number(ref) + 1}`;
  return "Comentario";
}

// En qué paso del asistente del bosquejo se corrige esa parte (Título · Cita base · Idea central · Puntos · Revisar).
export function pasoDeParte(parte) {
  const tipo = separar(parte)[0];
  return { titulo: 0, cita: 1, idea: 2, general: 4 }[tipo] ?? 3;
}

export const comentariosDeParte = (comentarios, parte) => (comentarios || []).filter((c) => c.parte === parte);
const igual = (a, b) => String(a ?? "").trim() === String(b ?? "").trim();
export const sugerenciaAplicada = (b, c) => !!c?.sugerencia && igual(valorDeParte(b, c.parte), c.sugerencia);

// Lo que quien predica todavía no ha atendido: sugerencias sin aplicar (las que no tienen sugerencia cuentan como leídas).
export const sugerenciasPendientes = (b, comentarios) => (comentarios || []).filter((c) => c.sugerencia && !sugerenciaAplicada(b, c) && valorDeParte(b, c.parte) !== null);

// ¿Cambió el bosquejo desde la copia que tiene el pastor? (para ofrecer "Volver a mandar al pastor")
const CAMPOS = ["titulo", "citaBase", "ideaCentral", "mostrarIdea", "puntos", "conclusiones"];
const contenido = (b) => JSON.stringify(CAMPOS.map((k) => (k === "titulo" || k === "ideaCentral" ? String(b?.[k] ?? "").trim() : k === "mostrarIdea" ? !!b?.[k] : b?.[k] ?? null)));
export const cambioDesdeLaCopia = (b, copia) => !!copia && contenido(b) !== contenido(copia);

// ¿Ya lo puede mandar a Multimedia? Si la iglesia pide el visto bueno del pastor, solo aprobado.
export const puedeIrAMultimedia = ({ obligatoria = false, revision = null } = {}) => !obligatoria || revision?.estado === "aprobado";

// Lo que se manda a la base: solo lo que sirve y recortado (la base vuelve a revisarlo).
export function limpiarComentarios(comentarios) {
  return (comentarios || [])
    .filter((c) => c && (String(c.texto || "").trim() || String(c.sugerencia || "").trim()))
    .slice(0, 80)
    .map((c) => ({
      id: String(c.id || crypto.randomUUID()).slice(0, 60), parte: String(c.parte || "general").slice(0, 80),
      ...(String(c.texto || "").trim() ? { texto: String(c.texto).trim().slice(0, 2000) } : {}),
      ...(c.sugerencia != null && String(c.sugerencia).trim() && c.original != null ? { original: String(c.original).slice(0, 4000) } : {}),
      ...(c.sugerencia != null && String(c.sugerencia).trim() ? { sugerencia: String(c.sugerencia).slice(0, 4000) } : {}),
    }));
}

// Lo que el pastor lleva escrito se guarda en su equipo: cerrar la ventana a medias no lo pierde.
const claveBorrador = (bloqueId) => `wf_revision_borrador_${bloqueId}`;
export function leerBorradorRevision(bloqueId) {
  try { const v = JSON.parse(localStorage.getItem(claveBorrador(bloqueId)) || "null"); return Array.isArray(v) ? v : null; } catch { return null; }
}
export function guardarBorradorRevision(bloqueId, comentarios) {
  try {
    if (comentarios?.length) localStorage.setItem(claveBorrador(bloqueId), JSON.stringify(comentarios));
    else localStorage.removeItem(claveBorrador(bloqueId));
  } catch { /* sin almacenamiento */ }
}
export const olvidarBorradorRevision = (bloqueId) => guardarBorradorRevision(bloqueId, null);

// "lunes 21 a las 8:30 p. m." — para "Lo mandaste…", "Te lo devolvió…".
export function cuandoFue(iso, ahora = new Date()) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hora = d.toLocaleTimeString("es", { hour: "numeric", minute: "2-digit" });
  const mismoDia = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const ayer = new Date(ahora); ayer.setDate(ayer.getDate() - 1);
  if (mismoDia(d, ahora)) return `hoy a las ${hora}`;
  if (mismoDia(d, ayer)) return `ayer a las ${hora}`;
  return `el ${d.toLocaleDateString("es", { weekday: "long" })} ${d.getDate()} de ${d.toLocaleDateString("es", { month: "long" })} a las ${hora}`;
}
