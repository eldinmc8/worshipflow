import { supabase } from "./supabaseClient.js";

// Catálogo fijo de permisos que un rol puede tener activado/desactivado — cada uno corresponde a
// una acción real que ya existe en la app (ver PrototipoWorshipFlow.jsx: canControlLive, canStartLive,
// esSupervisorViewer, isAdminViewer). Agregar un permiso nuevo aquí no hace nada por sí solo: hay que
// además wirearlo en el punto del código que hoy decide esa acción.
// Agrupados por área de la iglesia (grupo) para que la pantalla de Roles se lea de un vistazo.
// "incluye": activar ese permiso ya da los otros (se muestran encendidos y bloqueados, y el código
// en PrototipoWorshipFlow.jsx aplica la misma regla), así el administrador no tiene que adivinar
// combinaciones.
//
// Fuera de la lista a propósito:
// - editar_eventos_setlist: el viejo "todo en uno". Lo sigue leyendo isAdminViewer en el código y
//   solo lo tiene el rol Administrador (protegido, ya tiene todo). Se reemplazó por los finos de abajo.
// - usar_asistente_ia, gestionar_usuarios, gestionar_roles: son solo del Administrador real (la Edge
//   Function y la RLS de usuarios/roles_app/iglesias exigen rol = 'admin'). Además, dejar que un rol
//   no-admin gestione usuarios o roles le permitiría darse a sí mismo más permisos.
export const GRUPOS_PERMISOS = ["Eventos", "Canciones", "Ministerios", "En vivo"];

export const PERMISOS_APP = [
  { clave: "ver_todos_eventos", grupo: "Eventos", etiqueta: "Ver todos los eventos", detalle: "Aunque no esté asignado. Solo mirar." },
  // Diapositivas (pedido de Eldin, 2026-11-06): un músico no necesita ver las slides ni el bosquejo del
  // predicador. Sin este permiso solo las ven el Administrador, el Supervisor, quien edita el Setlist y,
  // en cada evento, quien está asignado al bloque de Multimedia o al de Predicación (ver
  // puedeVerDiapositivasEvento en pantallas/eventos.jsx).
  { clave: "ver_diapositivas", grupo: "Eventos", etiqueta: "Ver las diapositivas y el bosquejo", detalle: "Slides, presentaciones y el bosquejo del predicador ya armado, en todos sus eventos. Solo mirar." },
  { clave: "editar_setlist", grupo: "Eventos", etiqueta: "Editar el Setlist", detalle: "Canciones, versículos, slides, bloques, orden, tonalidad para ese evento y encargados.", incluye: ["ver_todos_eventos", "ver_diapositivas"] },
  { clave: "gestionar_eventos", grupo: "Eventos", etiqueta: "Organizar eventos", detalle: "Crear eventos y plantillas, cambiar fecha y hora, recordatorios, publicar y eliminar.", incluye: ["ver_todos_eventos", "ver_diapositivas", "editar_setlist"] },
  // Revisión del pastor (2026-12-25, ver lib/revisionBosquejo.js): el rol de fábrica "Pastor" ya la trae; con esto un rol
  // propio (ej. "Anciano") también revisa. La base lo cumple en wf_revisa_bosquejos (20261225000000_pastor_revisa_bosquejos.sql).
  { clave: "revisar_bosquejos", grupo: "Eventos", etiqueta: "Revisar los bosquejos (pastor)", detalle: "Le llegan los bosquejos que le mandan los que predican: los comenta, sugiere correcciones y los aprueba.", incluye: ["ver_todos_eventos", "ver_diapositivas"] },
  { clave: "ver_canciones", grupo: "Canciones", etiqueta: "Ver el cancionero", detalle: "La pestaña Canciones con letras y acordes." },
  { clave: "gestionar_canciones", grupo: "Canciones", etiqueta: "Gestionar canciones", detalle: "Crear, editar, cambiar la tonalidad original y borrar canciones.", incluye: ["ver_canciones"] },
  { clave: "gestionar_ministerios", grupo: "Ministerios", etiqueta: "Gestionar ministerios", detalle: "Todos los grupos: crearlos, su planificación, recursos y líder. Para un solo grupo, asígnalo como líder dentro del grupo." },
  { clave: "iniciar_finalizar_vivo", grupo: "En vivo", etiqueta: "Iniciar y finalizar el culto en vivo", detalle: "Desde una computadora." },
  { clave: "controlar_estilo_vivo", grupo: "En vivo", etiqueta: "Cambiar el estilo de la proyección", detalle: "Fondo, letra y tamaño mientras se transmite." },
];

// Permisos por grupo (2026-10-30): cada grupo decide qué puede hacer SU líder, así para darle poder a
// alguien sobre su ministerio basta con ponerlo de líder — sin tocar su rol. Lo básico (siempre, sin
// interruptor): editar el grupo (planificación y recursos) y, en cada evento, el título y los
// encargados de los bloques vinculados al grupo. Estos son los extras, y valen SOLO en los eventos
// que tienen un bloque vinculado a ese grupo (menos el cancionero, que es de toda la iglesia).
export const PERMISOS_LIDER = [
  { clave: "editar_setlist", etiqueta: "Editar el Setlist de esos eventos", detalle: "Canciones, versículos, slides, orden, tonalidades y encargados — en los eventos donde está este grupo." },
  { clave: "equipo", etiqueta: "Armar el equipo de alabanza", detalle: "Quién toca y canta (piano, voz, batería…) en esos eventos." },
  { clave: "gestionar_canciones", etiqueta: "Gestionar el cancionero", detalle: "Crear, editar, cambiar la tonalidad original y borrar canciones." },
];

// ¿Este permiso está encendido porque otro activo ya lo incluye?
export function permisoIncluidoPor(clave, permisos) {
  return PERMISOS_APP.find((p) => permisos?.[p.clave] && p.incluye?.includes(clave)) || null;
}

// Puntos de partida al crear un rol: un toque y el rol queda casi listo, en vez de revisar cada
// interruptor. Después se puede ajustar lo que haga falta.
export const PLANTILLAS_ROL = [
  { nombre: "Líder de alabanza", permisos: { gestionar_canciones: true, editar_setlist: true } },
  { nombre: "Coordinador de eventos", permisos: { gestionar_eventos: true } },
  // "Coordinador de ministerios" (antes "Líder de ministerio"): maneja TODOS los grupos. Para que alguien
  // lidere UN solo grupo no hace falta ningún rol — se le asigna como líder dentro de ese grupo.
  { nombre: "Coordinador de ministerios", permisos: { gestionar_ministerios: true } },
  { nombre: "Equipo de proyección", permisos: { iniciar_finalizar_vivo: true, controlar_estilo_vivo: true } },
  { nombre: "Pastor / Supervisor", permisos: { ver_todos_eventos: true, ver_canciones: true, ver_diapositivas: true } },
];

// Resumen corto de lo que puede hacer un rol, para la lista de roles (ej. "Eventos · Canciones").
export function resumenPermisos(rol) {
  if (rol.protegido) return "Control total";
  const activos = PERMISOS_APP.filter((p) => rol.permisos?.[p.clave] || permisoIncluidoPor(p.clave, rol.permisos));
  if (activos.length === 0) return "Solo lo que le asignen";
  return [...new Set(activos.map((p) => p.grupo))].join(" · ");
}

export async function listarRoles() {
  const { data, error } = await supabase.from("roles_app").select("*").order("orden");
  if (error) throw error;
  return data;
}

// El nombre de un rol es único dentro de la iglesia (roles_app_iglesia_nombre_key).
const errorRol = (error) => (error.code === "23505" ? new Error("Ya existe un rol con ese nombre en tu iglesia.") : error);

export async function crearRol({ nombre, permisos }) {
  const { count } = await supabase.from("roles_app").select("id", { count: "exact", head: true });
  const { data, error } = await supabase.from("roles_app").insert({ nombre: nombre.trim(), permisos: permisos || {}, orden: count ?? 0 }).select().single();
  if (error) throw errorRol(error);
  return data;
}

export async function actualizarRol(id, patch) {
  const { error } = await supabase.from("roles_app").update(patch).eq("id", id);
  if (error) throw errorRol(error);
}

// No deja borrar el rol protegido, ni un rol que todavía tiene gente asignada — evita que alguien
// se quede sin rol de un momento a otro sin darse cuenta.
export async function eliminarRol(id) {
  const { data: rol } = await supabase.from("roles_app").select("protegido").eq("id", id).single();
  if (rol?.protegido) throw new Error("Este rol está protegido y no se puede eliminar.");
  const { count } = await supabase.from("usuarios").select("id", { count: "exact", head: true }).eq("rol_id", id);
  if ((count ?? 0) > 0) throw new Error(`Todavía hay ${count} persona(s) con este rol — cámbialas de rol primero.`);
  const { error } = await supabase.from("roles_app").delete().eq("id", id);
  if (error) throw error;
}
