// Iglesia de mentira para probar el asistente "¿Qué hago por ti?": dos cultos cada domingo (AM y PM), miércoles y viernes,
// con las plantillas, los puestos y los nombres de momentos como los escriben de verdad las iglesias.
import { tituloAutomatico } from "../../lib/dates.js";

export const HOY = "2026-12-24"; // jueves
const P = (id, nombre) => ({ id, nombre, rol: "miembro", foto_url: null });
export const personas = [
  P("ana", "Ana Lucía Pérez"), P("beto", "Alberto Morales"), P("eldin", "Eldin Prueba"), P("jose", "José González"), P("juan", "Juan Carlos López"),
  P("luisg", "Luis Gómez"), P("luish", "Luis Hernández"), P("mario", "Mario Castillo"), P("marta", "Marta Ruiz"), P("pedro", "Pedro Díaz"), P("rosa", "Rosa Aguilar"),
];
const nombreDe = (id) => personas.find((p) => p.id === id)?.nombre;
export const canciones = [
  { id: "c1", title: "Cuán grande es Él", artist: "Himno", key: "G", category: "adoracion", tempo: 70 },
  { id: "c2", title: "Cuán grande es Dios", artist: "En Espíritu y en Verdad", key: "C", category: "adoracion", tempo: 76 },
  { id: "c3", title: "Digno", artist: "Marcos Brunet", key: "Am", category: "adoracion", tempo: 68 },
  { id: "c4", title: "Alabaré", artist: "Unknown", key: "E", category: "jubilo", tempo: 120 },
  { id: "c5", title: "Renuévame", artist: "Marcos Witt", key: "D", category: "adoracion", tempo: 64 },
];
export const grupos = [{ id: "g-jov", name: "Jóvenes" }, { id: "g-ala", name: "Alabanza" }];

let n = 0;
const gente = (ids) => (ids || []).map((x) => { const [id, estado] = String(x).split(":"); return { id: `m${++n}`, n: nombreDe(id) || id, usuarioId: nombreDe(id) ? id : null, status: estado || "confirmado", lead: false }; });
export const rol = (name, ...ids) => ({ id: `rol${++n}`, name, members: gente(ids) });
export const bloque = (title, ...ids) => ({ id: `blo${++n}`, type: "seccion", title, description: "", ministryId: null, encargados: gente(ids) });
export const canto = (songId, extra = {}) => ({ id: `can${++n}`, type: "cancion", songId, encargados: [], ...extra });
export const culto = (id, date, hora, { title, roles = [], orden = [], ...resto } = {}) => ({ id, title: title ?? tituloAutomatico(date, hora), dateLabel: "", date, hora, location: "Templo", esPlantilla: false, ministryId: null, ministeriosInvitados: [], worshipRoles: roles, serviceOrder: orden, reminders: [], ...resto });

const equipoAM = (o = {}) => [rol("Batería", ...(o.bateria || [])), rol("Bajo eléctrico", ...(o.bajo || [])), rol("Piano", ...(o.piano || [])), rol("Guitarra acústica", ...(o.acustica || [])), rol("Guitarra eléctrica", ...(o.electrica || [])), rol("Dirección de cantos y alabanzas", ...(o.dirige || []))];
const equipoPM = (o = {}) => equipoAM(o).map((r) => (r.name.startsWith("Dirección") ? { ...r, name: "Dirección de cantos y alabanza" } : r));
const momentos = (o = {}) => [bloque("Bienvenida", ...(o.bienvenida || [])), bloque("Orden y limpieza", ...(o.limpieza || [])), bloque("Multimedia", ...(o.multimedia || [])), bloque("Lectura y oración inicial", ...(o.lectura || [])), bloque("Bloque de Alabanza"), ...(o.cantos || []).map((c) => canto(c)), bloque("Escuelita dominical Infantil", ...(o.infantil || [])), bloque("Escuelita Dominical Adolescentes"), bloque("Prédica", ...(o.predica || [])), bloque("Ofrenda y oración final", ...(o.ofrenda || [])), bloque("Ventas ")];
const entreSemana = (o = {}) => [bloque("Bienvenida"), bloque("Multimedia", ...(o.multimedia || [])), bloque("Bloque de Alabanza"), bloque("Prédica", ...(o.predica || [])), bloque("Ofrenda y oración final")];

export function armarIglesia() {
  n = 0;
  const eventos = [
    // Pasados: enseñan dónde suele estar cada quien.
    culto("p1", "2026-12-13", "10:00", { roles: equipoAM({ bajo: ["luisg"], piano: ["ana"], electrica: ["pedro"], dirige: ["rosa"] }), orden: momentos({ predica: ["mario"], cantos: ["c1", "c3"], multimedia: ["juan"] }) }),
    culto("p2", "2026-12-20", "10:00", { roles: equipoAM({ bajo: ["luisg"], piano: ["ana"], electrica: ["pedro"], dirige: ["rosa"] }), orden: momentos({ predica: ["mario"], cantos: ["c1"], multimedia: ["juan"] }) }),
    culto("v0", "2026-12-25", "19:00", { title: "Servicio General Viernes – 25 dic · 7:00 pm", roles: equipoAM(), orden: entreSemana({ predica: ["mario"] }) }),
    culto("d1am", "2026-12-27", "10:00", { roles: equipoAM({ bajo: ["luisg"], piano: ["ana:pendiente"], dirige: ["rosa"] }), orden: momentos({ predica: ["mario"], cantos: ["c1"], multimedia: ["juan:rechazado"] }) }),
    culto("d1pm", "2026-12-27", "17:00", { roles: equipoPM(), orden: momentos() }),
    culto("x1", "2026-12-30", "19:00", { title: "Servicio General  Miércoles – 30 dic · 7:00 pm", roles: equipoAM(), orden: entreSemana() }),
    culto("v1", "2027-01-01", "19:00", { title: "Servicio General Viernes – 1 ene · 7:00 pm", roles: equipoAM(), orden: entreSemana() }),
    ...["2027-01-03", "2027-01-10", "2027-01-17", "2027-01-24", "2027-01-31"].flatMap((f, i) => [
      culto(`d${i + 2}am`, f, "10:00", { roles: equipoAM(i === 1 ? { bajo: ["jose"] } : {}), orden: momentos(i === 0 ? { predica: ["mario"] } : {}) }),
      culto(`d${i + 2}pm`, f, "17:00", { roles: equipoPM(), orden: momentos() }),
    ]),
    culto("jov", "2027-01-09", "18:00", { title: "Culto de jóvenes", ministryId: "g-jov", roles: [rol("Voz"), rol("Voz"), rol("Guitarra")], orden: [bloque("Alabanza"), bloque("Mensaje"), bloque("Dinámica")] }),
  ];
  const plantilla = (id, title, hora, roles, orden) => ({ ...culto(id, null, hora, { title, roles, orden }), esPlantilla: true });
  const plantillas = [
    plantilla("t-am", "Servicio General Domingo AM", "10:00", equipoAM({ dirige: ["rosa"] }), momentos({ multimedia: ["juan"] })),
    plantilla("t-pm", "Servicio General Domingo PM", "17:00", equipoPM(), momentos()),
    plantilla("t-vi", "Servicio General Viernes ", null, equipoAM(), entreSemana()),
    plantilla("t-mi", "Servicio General  Miércoles ", null, equipoAM(), entreSemana()),
  ];
  return { eventos, plantillas };
}
export const armarDatos = (extra = {}) => ({ frase: "", hoy: HOY, hora: "09:00", miId: "eldin", personas, canciones, grupos, apodos: {}, ...armarIglesia(), ...extra });

// Los mismos cultos como los guarda la base, para abrir la app completa con ellos (ayudantePantalla.test.jsx).
export function comoFilas(iglesiaId, extra = {}) {
  const { eventos, plantillas } = armarIglesia();
  const f = { eventos: [], items_servicio: [], roles_evento: [], miembros_rol: [] };
  const deEse = (gente, de) => gente.forEach((m, i) => f.miembros_rol.push({ id: m.id, item_servicio_id: null, rol_id: null, ...de, nombre: m.n, usuario_id: m.usuarioId, estado: m.status, lead: m.lead, orden: i, iglesia_id: iglesiaId }));
  [...eventos, ...plantillas].forEach((ev) => {
    f.eventos.push({ id: ev.id, titulo: ev.title, fecha: ev.date, hora: ev.hora, fecha_label: "", ubicacion: ev.location, es_plantilla: ev.esPlantilla, ministerio_id: ev.ministryId, ministerios_invitados: [], iglesia_id: iglesiaId });
    ev.serviceOrder.forEach((it, i) => {
      f.items_servicio.push({ id: it.id, evento_id: ev.id, orden: i, estructura: [], iglesia_id: iglesiaId, ...(it.type === "cancion" ? { tipo: "cancion", cancion_id: it.songId, tonalidad_override: it.keyOverride || null } : { tipo: "bloque", titulo: it.title, descripcion: "" }) });
      deEse(it.encargados, { item_servicio_id: it.id });
    });
    ev.worshipRoles.forEach((r, i) => { f.roles_evento.push({ id: r.id, evento_id: ev.id, nombre: r.name, orden: i, iglesia_id: iglesiaId }); deEse(r.members, { rol_id: r.id }); });
  });
  return {
    ...f,
    usuarios: personas.map((p) => ({ ...p, rol: p.id === "eldin" ? "admin" : "miembro", rol_id: null, iglesia_id: iglesiaId, activo: true, email: `${p.id}@iglesia.org` })),
    canciones: canciones.map((c) => ({ id: c.id, titulo: c.title, artista: c.artist, tonalidad: c.key, tempo: c.tempo, categoria: c.category, iglesia_id: iglesiaId })),
    ministerios: grupos.map((g) => ({ id: g.id, nombre: g.name, color: "#E8821E", lider_id: null, permisos_lider: {}, iglesia_id: iglesiaId })),
    ...extra,
  };
}
