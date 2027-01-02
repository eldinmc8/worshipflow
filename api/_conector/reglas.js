// Conector de WorshipFlow para Claude (2027-01-01): quién puede ver qué.
// La base ya separa las iglesias (RLS), pero qué ve cada persona DENTRO de su iglesia lo decide la app
// (PrototipoWorshipFlow.jsx: esSupervisorViewer, realEvents, decidirVisibilidadSetlist). Aquí va la misma idea,
// a propósito más corta y más cerrada: ante la duda, el conector enseña menos que la app, nunca más.

import { REGEX_PREDICACION } from "../../src/lib/predicacion.js";

const PERMISOS_VER_TODO = ["ver_todos_eventos", "editar_setlist", "gestionar_eventos", "revisar_bosquejos", "editar_eventos_setlist"];
const PERMISOS_VER_DIAPOS = ["ver_diapositivas", "editar_setlist", "gestionar_eventos", "revisar_bosquejos", "editar_eventos_setlist"];
const PERMISOS_CANCIONERO = ["ver_canciones", "gestionar_canciones"];

const tiene = (permisos, claves) => claves.some((c) => permisos?.[c] === true);

// usuario = fila de usuarios con su rol (roles_app) y los grupos que lidera.
export function perfilDe(usuario) {
  const rolApp = usuario?.roles_app || {};
  const permisos = rolApp.permisos || {};
  const esAdmin = usuario?.rol === "admin" || rolApp.protegido === true;
  const verTodo = esAdmin || ["supervisor", "pastor"].includes(usuario?.rol) || tiene(permisos, PERMISOS_VER_TODO);
  return {
    id: usuario?.id,
    nombre: usuario?.nombre || "",
    iglesiaId: usuario?.iglesia_id,
    esAdmin,
    verTodo,
    verDiapositivas: esAdmin || ["supervisor", "pastor"].includes(usuario?.rol) || tiene(permisos, PERMISOS_VER_DIAPOS),
    verCancionero: esAdmin || tiene(permisos, PERMISOS_CANCIONERO) || usuario?.lider_canciones === true,
    gruposQueLidera: new Set(usuario?.grupos_que_lidera || []),
  };
}

export const esPredicacion = (item) => item?.tipo === "bloque" && REGEX_PREDICACION.test(item.titulo || "");

// Todas las asignaciones de un evento: las del equipo (roles_evento → miembros_rol) y las de encargado de un bloque.
function asignacionesDe(evento) {
  const delEquipo = (evento.roles_evento || []).flatMap((r) => (r.miembros_rol || []).map((m) => ({ ...m, puesto: r.nombre, soloAdmin: r.visible_solo_admin === true, equipo: true })));
  const deBloques = (evento.items_servicio || []).flatMap((it) => (it.miembros_rol || []).map((m) => ({ ...m, puesto: it.titulo || "Encargado", soloAdmin: false, equipo: false, itemId: it.id })));
  return [...delEquipo, ...deBloques];
}

export function misAsignacionesEn(evento, perfil) {
  return asignacionesDe(evento).filter((a) => a.usuario_id && a.usuario_id === perfil.id);
}

function lideraAlgoDe(evento, perfil) {
  if (!perfil.gruposQueLidera.size) return false;
  if (evento.ministerio_id && perfil.gruposQueLidera.has(evento.ministerio_id)) return true;
  if ((evento.ministerios_invitados || []).some((g) => perfil.gruposQueLidera.has(g))) return true;
  return (evento.items_servicio || []).some((it) => it.ministerio_id && perfil.gruposQueLidera.has(it.ministerio_id));
}

// ¿Aparece este evento en su lista? Igual que la app: las plantillas nunca; quien ve todo, todos; los demás,
// solo donde les asignaron algo o donde está un grupo que lideran.
export function puedeVerEvento(evento, perfil) {
  if (!evento || evento.es_plantilla) return false;
  if (perfil.verTodo) return true;
  return misAsignacionesEn(evento, perfil).length > 0 || lideraAlgoDe(evento, perfil);
}

// Lo que se enseña de UN evento, ya filtrado. Las diapositivas (tipo slide) nunca salen: son texto de pantalla.
export function vistaDelEvento(evento, perfil) {
  const items = [...(evento.items_servicio || [])].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  const mias = misAsignacionesEn(evento, perfil);
  const enElEquipo = mias.some((a) => a.equipo);
  const bloquesMios = new Set(mias.filter((a) => a.itemId).map((a) => a.itemId));

  const verOrdenCompleto = perfil.verTodo;
  const verCantos = verOrdenCompleto || enElEquipo || perfil.verCancionero || lideraAlgoDe(evento, perfil);

  const orden = items
    .filter((it) => it.tipo !== "slide")
    .filter((it) => verOrdenCompleto || (it.tipo === "cancion" && verCantos) || bloquesMios.has(it.id))
    .map((it) => itemParaMostrar(it));

  const verEquipo = verOrdenCompleto || enElEquipo;
  const equipo = verEquipo
    ? asignacionesDe(evento)
      .filter((a) => a.equipo && (perfil.esAdmin || !a.soloAdmin))
      .map((a) => ({ puesto: a.puesto, nombre: a.nombre || "", estado: a.estado || null }))
    : [];

  const predicacion = items.find(esPredicacion);
  const verBosquejo = perfil.verDiapositivas || (predicacion && bloquesMios.has(predicacion.id));

  return {
    id: evento.id,
    titulo: evento.titulo,
    fecha: evento.fecha,
    hora: evento.hora ? String(evento.hora).slice(0, 5) : null,
    ubicacion: evento.ubicacion || null,
    ensayo: evento.ensayo_fecha ? { fecha: evento.ensayo_fecha, hora: evento.ensayo_hora ? String(evento.ensayo_hora).slice(0, 5) : null } : null,
    nota_alabanza: verCantos ? evento.nota_alabanza || null : null,
    orden,
    equipo,
    mis_asignaciones: mias.map((a) => ({ puesto: a.puesto, estado: a.estado || null })),
    puede_ver_bosquejo: !!verBosquejo,
    orden_parcial: !verOrdenCompleto,
  };
}

function itemParaMostrar(it) {
  if (it.tipo === "cancion") {
    const c = it.canciones || {};
    return { id: it.id, tipo: "canto", titulo: c.titulo || it.titulo || "", artista: c.artista || null, tono: it.tonalidad_override || c.tonalidad || null };
  }
  if (it.tipo === "biblia") return { id: it.id, tipo: "lectura", titulo: it.referencia || it.titulo || "", version: it.version_biblia || null };
  return { id: it.id, tipo: "parte", titulo: it.titulo || "", nota: it.descripcion || null };
}

// Bosquejo en texto sencillo. Forma guardada (lib/bosquejos.js): cita_base {ref, text}; puntos [{titulo, nota,
// versiculos [{ref}], subpuntos [{titulo, ideas, versiculos}]}]; conclusiones [texto].
export function bosquejoParaMostrar(b) {
  if (!b) return null;
  const arr = (v) => (Array.isArray(v) ? v : []);
  const refs = (v) => arr(v).map((x) => x?.ref).filter(Boolean);
  const ideas = (v) => (Array.isArray(v) ? v : typeof v === "string" ? v.split("\n") : []).map((x) => String(typeof x === "string" ? x : x?.texto || "").trim()).filter(Boolean);
  return {
    titulo: b.titulo || "",
    cita_base: typeof b.cita_base === "string" ? b.cita_base : b.cita_base?.ref || null,
    idea_central: b.idea_central || null,
    puntos: arr(b.puntos).map((p) => ({
      titulo: p?.titulo || "",
      nota: p?.nota || null,
      versiculos: refs(p?.versiculos),
      subpuntos: arr(p?.subpuntos).map((s) => ({ titulo: s?.titulo || "", ideas: ideas(s?.ideas), versiculos: refs(s?.versiculos) }))
        .filter((s) => s.titulo || s.ideas.length || s.versiculos.length),
    })).filter((p) => p.titulo || p.nota || p.versiculos.length),
    conclusiones: arr(b.conclusiones).map((c) => String(c || "").trim()).filter(Boolean),
  };
}
