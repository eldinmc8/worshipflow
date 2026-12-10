// Culto de ejemplo para iglesias nuevas (pedido de Eldin, 2026-12-09): al crear la iglesia, crear-iglesia
// le arma un culto para el próximo domingo con bloques, las canciones de fábrica en el setlist, una lectura y
// un sermón sencillo sobre la grandeza de Dios, para que pueda proyectar su primer culto sin armar nada.
// Es un evento normal: se edita, se usa o se borra como cualquier otro (borrarlo no toca las canciones).
// También se le puso una vez a las iglesias ya registradas que nunca habían proyectado (SQL aparte).
//
// Lo usan crear-iglesia (Deno) y las pruebas (vitest): JS puro, sin imports.

export const TITULO_CULTO_DEMO = "Culto de ejemplo";
export const HORA_CULTO_DEMO = "10:00:00";
// Roles del equipo de alabanza ya puestos (vacíos), para que el paso "Asigna quién dirige la alabanza" de la
// guía (src/lib/guiaCultoDemo.js) sea solo elegir a la persona.
export const ROLES_CULTO_DEMO = ["Dirige la alabanza", "Voz", "Piano"];

const NOTA_BIENVENIDA =
  "Este es un culto de ejemplo para que veas lo fácil que es proyectar. Ábrelo en la consola (En vivo) y pasa las diapositivas. Puedes cambiarlo, usarlo de verdad o borrarlo.";

// Versículos en Reina-Valera 1960 (mismo código de versión y libros que usa la app con bolls.life).
const V = {
  salmo145: { ref: "Salmos 145:3", bookId: 19, bookName: "Salmos", chapter: 145, verse: 3,
    text: "Grande es Jehová, y digno de suprema alabanza; Y su grandeza es inescrutable." },
  salmo19: { ref: "Salmos 19:1", bookId: 19, bookName: "Salmos", chapter: 19, verse: 1,
    text: "Los cielos cuentan la gloria de Dios, Y el firmamento anuncia la obra de sus manos." },
  jeremias: { ref: "Jeremías 32:17", bookId: 24, bookName: "Jeremías", chapter: 32, verse: 17,
    text: "¡Oh Señor Jehová! he aquí que tú hiciste el cielo y la tierra con tu gran poder, y con tu brazo extendido, ni hay nada que sea difícil para ti;" },
  juan: { ref: "Juan 3:16", bookId: 43, bookName: "Juan", chapter: 3, verse: 16,
    text: "Porque de tal manera amó Dios al mundo, que ha dado a su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna." },
};
const VERSION = "RV1960";
const versiculoBosquejo = (v) => ({ ref: v.ref, version: VERSION, text: v.text, bookId: v.bookId, bookName: v.bookName, chapter: v.chapter, verseStart: v.verse, verseEnd: v.verse });

// El sermón, con la misma forma que guarda el bosquejo del predicador (src/lib/bosquejos.js). Las notas solo
// las ve el predicador (Modo Predicar / pantalla de escenario), nunca se proyectan.
export const SERMON_DEMO = {
  titulo: "La grandeza de Dios",
  puntos: [
    { id: "demo-p1", titulo: "Grande en su creación", nota: "Todo lo que vemos habla de Él: el cielo, el mar, cada amanecer.", versiculos: [versiculoBosquejo(V.salmo19)], subpuntos: [] },
    { id: "demo-p2", titulo: "Grande en su poder", nota: "No hay problema demasiado grande para Dios.", versiculos: [versiculoBosquejo(V.jeremias)], subpuntos: [] },
    { id: "demo-p3", titulo: "Grande en su amor", nota: "Su grandeza más hermosa: nos amó y dio a su Hijo.", versiculos: [versiculoBosquejo(V.juan)], subpuntos: [] },
  ],
  conclusiones: ["Un Dios tan grande merece toda nuestra adoración"],
};

// Próximo domingo (después de hoy) en la zona horaria de la iglesia, como "AAAA-MM-DD".
export function proximoDomingo(zonaHoraria, ahora = new Date()) {
  let partes;
  try {
    partes = new Intl.DateTimeFormat("en-CA", { timeZone: zonaHoraria || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(ahora);
  } catch {
    partes = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(ahora);
  }
  const p = Object.fromEntries(partes.map((x) => [x.type, x.value]));
  const hoy = new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day)));
  const dias = 7 - hoy.getUTCDay(); // domingo = 0 → dentro de 7 días; lunes → 6…
  hoy.setUTCDate(hoy.getUTCDate() + dias);
  return hoy.toISOString().slice(0, 10);
}

// Filas para la base: { evento, items, bosquejo, roles }. cancionIds = ids de las canciones (en su orden) para el
// setlist; nuevoId genera los uuid (así las diapositivas del sermón pueden apuntar a su bloque).
export function filasCultoDemo({ iglesiaId, creadoPor = null, fecha, cancionIds = [], nuevoId = () => crypto.randomUUID(), ahora = new Date() }) {
  const eventoId = nuevoId();
  const items = [];
  const base = () => ({ id: nuevoId(), evento_id: eventoId, iglesia_id: iglesiaId, orden: items.length, es_punto_bosquejo: false });
  const bloque = (titulo, descripcion = "") => { const f = { ...base(), tipo: "bloque", titulo, descripcion, estructura: [] }; items.push(f); return f; };
  const texto = (titulo, subtitulo = "", marca = null, esPunto = false) => {
    items.push({ ...base(), tipo: "slide", titulo, descripcion: "", subtitulo, fondo_tipo: "color", fondo_color: "#1B2029", es_punto_bosquejo: esPunto, estructura: marca || [] });
  };
  const biblia = (v, marca = null) => {
    items.push({ ...base(), tipo: "biblia", referencia: v.ref, version_biblia: VERSION, texto_biblia: v.text, libro_id: v.bookId, libro_nombre: v.bookName, capitulo: v.chapter, versiculo_inicio: v.verseStart ?? v.verse, versiculo_fin: v.verseEnd ?? v.verse, estructura: marca || [] });
  };

  bloque("Bienvenida", NOTA_BIENVENIDA);
  texto("¡Bienvenidos!", "Qué bueno que estás aquí");
  bloque("Alabanza");
  cancionIds.forEach((id) => items.push({ ...base(), tipo: "cancion", cancion_id: id, estructura: [] }));
  bloque("Lectura de la Palabra");
  biblia(V.salmo145);

  // Predicación: las diapositivas salen igual que cuando el predicador "Envía a Multimedia" su bosquejo
  // (bosquejoAItems): título → cada punto → su versículo → conclusión, marcadas con bosquejoDe = el bloque.
  const pred = bloque("Predicación", "Sermón de ejemplo: La grandeza de Dios");
  texto(SERMON_DEMO.titulo, "", { bosquejoDe: pred.id }, true);
  SERMON_DEMO.puntos.forEach((p, i) => {
    texto(p.titulo, "", { bosquejoDe: pred.id, punto: i + 1 }, true);
    p.versiculos.forEach((v) => biblia(v, { bosquejoDe: pred.id, punto: i + 1 }));
  });
  SERMON_DEMO.conclusiones.forEach((c, k) => texto(c, "", { bosquejoDe: pred.id, conclusion: k + 1 }, true));

  bloque("Ofrenda");
  bloque("Despedida");
  texto("Dios les bendiga", "¡Los esperamos el próximo domingo!");

  const momento = ahora.toISOString();
  const roles = ROLES_CULTO_DEMO.map((nombre, orden) => ({ id: nuevoId(), evento_id: eventoId, iglesia_id: iglesiaId, nombre, orden }));
  return {
    roles,
    evento: { id: eventoId, iglesia_id: iglesiaId, titulo: TITULO_CULTO_DEMO, fecha, hora: HORA_CULTO_DEMO, es_plantilla: false, creado_por: creadoPor },
    items,
    bosquejo: {
      item_servicio_id: pred.id, evento_id: eventoId, iglesia_id: iglesiaId, titulo: SERMON_DEMO.titulo,
      cita_base: null, idea_central: "", mostrar_idea: false, puntos: SERMON_DEMO.puntos, conclusiones: SERMON_DEMO.conclusiones,
      enviado_at: momento, updated_at: momento,
    },
  };
}

// Inserta el culto de ejemplo. Las canciones: las de fábrica que tenga la iglesia, en el orden de fábrica.
// Si algo falla, borra lo que alcanzó a crear (la iglesia queda igual, solo sin el ejemplo) y lanza el error.
export async function crearCultoDemo(admin, { iglesiaId, creadoPor = null, zonaHoraria }) {
  const { data: fabrica } = await admin.from("canciones_de_fabrica").select("orden, canciones(titulo)").order("orden");
  const { data: propias } = await admin.from("canciones").select("id, titulo").eq("iglesia_id", iglesiaId);
  const clave = (t) => String(t || "").trim().toLowerCase();
  const porTitulo = new Map((propias || []).map((c) => [clave(c.titulo), c.id]));
  const cancionIds = (fabrica || []).map((f) => porTitulo.get(clave(f.canciones?.titulo))).filter(Boolean);

  const { evento, items, bosquejo, roles } = filasCultoDemo({ iglesiaId, creadoPor, fecha: proximoDomingo(zonaHoraria), cancionIds });
  const { error: e1 } = await admin.from("eventos").insert(evento);
  if (e1) throw e1;
  const { error: e2 } = await admin.from("items_servicio").insert(items);
  if (e2) { await admin.from("eventos").delete().eq("id", evento.id); throw e2; }
  const { error: e3 } = await admin.from("bosquejos").insert(bosquejo);
  if (e3) console.error(`culto de ejemplo: el bosquejo no se guardó para iglesia ${iglesiaId}:`, e3); // las diapositivas ya están
  const { error: e4 } = await admin.from("roles_evento").insert(roles);
  if (e4) console.error(`culto de ejemplo: los roles no se guardaron para iglesia ${iglesiaId}:`, e4);
  return evento.id;
}
