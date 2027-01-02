// Conector de WorshipFlow para Claude, parte 2 (Eldin, 2027-01-01): armar el orden del culto y preparar el bosquejo.
// Solo en los planes de pago (Ministerio, Crecimiento, Iglesia); sin plan o en Gratis, el conector solo lee.
// Nada de aquí borra ni asigna personas (eso queda para después, como dice el plan). Los permisos los decide la BASE
// con el token de la persona (triggers de 20261102000000_permisos_en_la_base.sql y la política de bosquejos), igual
// que en la app: aquí solo se arma el cambio y se traduce la respuesta a palabras sencillas.

import { esPredicacion, puedeVerEvento, vistaDelEvento } from "./reglas.js";

export class ErrorEscritura extends Error {}

const PLANES_QUE_ARMAN = ["ministerio", "crecimiento", "iglesia"];
const EDITA = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const ID_EVENTO = { type: "string", description: "El id del evento, como lo dan ver_proximos_cultos o ver_culto." };
const DESPUES_DE = { type: "string", description: "Después de qué parte o canto va (su título o su id de ver_culto). Si es una parte, como Alabanza, queda al final de esa parte. 'inicio' lo pone de primero." };
const TONO = { type: "string", description: "Tono como se escribe en la app: C, C#, Db, D, Eb, E, F, F#, Gb, G, Ab, A, Bb, B, con m si es menor (Am)." };

export const HERRAMIENTAS_ESCRITURA = [
  {
    name: "agregar_canto",
    title: "Agregar canto al culto",
    description: "Agrega un canto del cancionero de la iglesia al orden de un culto, con su tono si se quiere. Si no se dice dónde, va al final de la parte de Alabanza (o al final del culto). El canto debe existir en el cancionero: si no está, hay que agregarlo primero en la app. Necesita un plan de pago y un rol que pueda editar ese culto.",
    inputSchema: {
      type: "object",
      properties: {
        evento_id: ID_EVENTO,
        cancion: { type: "string", description: "Título del canto como está en el cancionero." },
        cancion_id: { type: "string", description: "Id del canto, si ya se tiene." },
        tono: TONO,
        despues_de: DESPUES_DE,
      },
      required: ["evento_id"],
      additionalProperties: false,
    },
    annotations: { title: "Agregar canto al culto", ...EDITA, idempotentHint: false },
  },
  {
    name: "agregar_parte",
    title: "Agregar parte al culto",
    description: "Agrega una parte (un bloque, como Bienvenida, Ofrenda o Predicación) al orden de un culto. Si no se dice dónde, va al final. Necesita un plan de pago y un rol que pueda editar ese culto.",
    inputSchema: {
      type: "object",
      properties: {
        evento_id: ID_EVENTO,
        titulo: { type: "string", description: "Nombre de la parte, por ejemplo Ofrenda." },
        nota: { type: "string", description: "Nota opcional para quienes sirven en esa parte." },
        despues_de: DESPUES_DE,
      },
      required: ["evento_id", "titulo"],
      additionalProperties: false,
    },
    annotations: { title: "Agregar parte al culto", ...EDITA, idempotentHint: false },
  },
  {
    name: "mover_en_culto",
    title: "Mover en el culto",
    description: "Cambia de lugar un canto o una parte dentro del orden de un culto. Mover una parte mueve solo esa fila, no lo que tiene debajo. Necesita un plan de pago y un rol que pueda editar ese culto.",
    inputSchema: {
      type: "object",
      properties: {
        evento_id: ID_EVENTO,
        que: { type: "string", description: "Título o id (de ver_culto) del canto o la parte que se mueve." },
        despues_de: DESPUES_DE,
      },
      required: ["evento_id", "que", "despues_de"],
      additionalProperties: false,
    },
    annotations: { title: "Mover en el culto", ...EDITA, idempotentHint: true },
  },
  {
    name: "cambiar_tono",
    title: "Cambiar el tono de un canto en el culto",
    description: "Cambia el tono de un canto solo para ese culto (el tono original del cancionero no cambia). Necesita un plan de pago y un rol que pueda editar ese culto.",
    inputSchema: {
      type: "object",
      properties: { evento_id: ID_EVENTO, canto: { type: "string", description: "Título o id (de ver_culto) del canto." }, tono: TONO },
      required: ["evento_id", "canto", "tono"],
      additionalProperties: false,
    },
    annotations: { title: "Cambiar el tono de un canto en el culto", ...EDITA, idempotentHint: true },
  },
  {
    name: "preparar_bosquejo",
    title: "Preparar bosquejo de la prédica",
    description: "Guarda un bosquejo como borrador en la parte de Predicación de un culto que todavía no tiene bosquejo: título, cita base, idea central, puntos con subpuntos y conclusiones. No lo envía a Multimedia: quien predica lo revisa y lo envía desde la app. Las citas quedan anotadas como texto; para que un versículo salga en pantalla se agrega con el buscador de la app. Si ya hay bosquejo, no lo pisa. Necesita un plan de pago y ser quien predica ese día o poder editar el culto.",
    inputSchema: {
      type: "object",
      properties: {
        evento_id: ID_EVENTO,
        titulo: { type: "string", description: "Título del sermón." },
        cita_base: { type: "string", description: "Cita base, por ejemplo Juan 5:1-9." },
        idea_central: { type: "string", description: "La idea central o introducción." },
        puntos: {
          type: "array", maxItems: 10,
          items: {
            type: "object",
            properties: {
              titulo: { type: "string" },
              nota: { type: "string", description: "Lo que quien predica quiere decir en este punto." },
              versiculos: { type: "array", maxItems: 8, items: { type: "string" }, description: "Citas, por ejemplo Salmos 19:1." },
              subpuntos: { type: "array", maxItems: 6, items: { type: "object", properties: { titulo: { type: "string" }, ideas: { type: "array", maxItems: 8, items: { type: "string" } } }, additionalProperties: false } },
            },
            required: ["titulo"],
            additionalProperties: false,
          },
        },
        conclusiones: { type: "array", maxItems: 6, items: { type: "string" } },
      },
      required: ["evento_id", "titulo"],
      additionalProperties: false,
    },
    annotations: { title: "Preparar bosquejo de la prédica", ...EDITA, idempotentHint: false },
  },
];

export const esHerramientaDeEscritura = (nombre) => HERRAMIENTAS_ESCRITURA.some((h) => h.name === nombre);

const esId = (v) => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const texto = (v, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const normal = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
export const RE_TONO = /^[A-G](#|b)?m?$/;

export function tituloDeItem(it) {
  if (it.tipo === "cancion") return it.canciones?.titulo || it.titulo || "";
  if (it.tipo === "biblia") return it.referencia || it.titulo || "";
  return it.titulo || "";
}

export const ordenar = (items) => [...(items || [])].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || String(a.id).localeCompare(String(b.id)));

// Busca UNA fila del culto por id o por título (sin acentos ni mayúsculas). Las diapositivas no se tocan.
export function buscarItem(items, que, { soloCantos = false } = {}) {
  const candidatos = items.filter((it) => it.tipo !== "slide" && (!soloCantos || it.tipo === "cancion"));
  if (esId(que)) {
    const it = candidatos.find((x) => x.id === que);
    if (!it) throw new ErrorEscritura("No encontré eso en el orden de este culto.");
    return it;
  }
  const q = normal(que);
  if (!q) throw new ErrorEscritura("Dime el título o el id de lo que quieres tocar en el culto.");
  const exactos = candidatos.filter((it) => normal(tituloDeItem(it)) === q);
  const parecidos = exactos.length ? exactos : candidatos.filter((it) => normal(tituloDeItem(it)).includes(q));
  if (parecidos.length === 1) return parecidos[0];
  if (!parecidos.length) throw new ErrorEscritura(`No encontré "${texto(que, 80)}" en el orden de este culto.`);
  throw new ErrorEscritura(`Hay varias coincidencias (${parecidos.map(tituloDeItem).join(", ")}). Usa el id que da ver_culto.`);
}

// ¿En qué posición de la lista (ya ordenada) entra algo nuevo?
export function posicionPara(lista, despuesDe, { tipo }) {
  if (despuesDe !== undefined && despuesDe !== null && String(despuesDe).trim() !== "") {
    if (normal(despuesDe) === "inicio") return 0;
    const ref = buscarItem(lista, despuesDe);
    const i = lista.indexOf(ref);
    if (ref.tipo !== "bloque") return i + 1;
    const siguienteParte = lista.findIndex((it, k) => k > i && it.tipo === "bloque");
    return siguienteParte === -1 ? lista.length : siguienteParte;
  }
  if (tipo === "cancion") {
    const i = lista.findIndex((it) => it.tipo === "bloque" && /alabanza|adoraci/.test(normal(it.titulo)));
    if (i !== -1) {
      const siguienteParte = lista.findIndex((it, k) => k > i && it.tipo === "bloque");
      return siguienteParte === -1 ? lista.length : siguienteParte;
    }
  }
  return lista.length;
}

// Cambios de "orden" para que la base quede igual que la lista: solo las filas que cambian.
export function cambiosDeOrden(lista) {
  return lista.map((it, i) => ({ it, i })).filter(({ it, i }) => it.orden !== i).map(({ it, i }) => ({ id: it.id, orden: i }));
}

async function verificarPlan(ctx) {
  ctx.planPromesa ??= ctx.datos.miPlan();
  const plan = await ctx.planPromesa;
  if (!plan || plan.sin_plan || !PLANES_QUE_ARMAN.includes(plan.plan)) {
    throw new ErrorEscritura("Armar el culto desde Claude viene con los planes Ministerio, Crecimiento e Iglesia. Esta iglesia todavía no tiene uno de esos planes, así que por ahora solo puedo ver. Un administrador lo puede elegir en la app, en Tu plan.");
  }
}

async function eventoParaEditar(ctx, eventoId) {
  if (!esId(eventoId)) throw new ErrorEscritura("Ese evento_id no es válido. Usa el que da ver_proximos_cultos.");
  const [evento] = await ctx.datos.eventos({ iglesiaId: ctx.perfil.iglesiaId, id: eventoId, limite: 1 });
  if (!evento || !puedeVerEvento(evento, ctx.perfil)) throw new ErrorEscritura("No encontré ese culto entre los que esta persona puede ver en WorshipFlow.");
  return evento;
}

async function guardarOrden(ctx, eventoId, lista) {
  for (const c of cambiosDeOrden(lista)) await ctx.datos.cambiarItem(c.id, eventoId, { orden: c.orden });
}

async function cultoActualizado(ctx, eventoId, mensaje) {
  const [evento] = await ctx.datos.eventos({ iglesiaId: ctx.perfil.iglesiaId, id: eventoId, limite: 1 });
  return { hecho: true, mensaje, culto: evento ? vistaDelEvento(evento, ctx.perfil) : null };
}

const filaBase = (eventoId, orden) => ({ id: crypto.randomUUID(), evento_id: eventoId, orden, estructura: [], fondo_tipo: "color", es_punto_bosquejo: false });

export async function usarHerramientaDeEscritura(nombre, args = {}, ctx) {
  args = args && typeof args === "object" ? args : {};
  await verificarPlan(ctx);
  const evento = await eventoParaEditar(ctx, args.evento_id);
  const lista = ordenar(evento.items_servicio);

  switch (nombre) {
    case "agregar_canto": {
      if (args.tono !== undefined && !RE_TONO.test(String(args.tono).trim())) throw new ErrorEscritura("Ese tono no lo reconozco. Escríbelo como en la app: G, Bb, F#m…");
      let cancion = null;
      if (args.cancion_id !== undefined) {
        if (!esId(args.cancion_id)) throw new ErrorEscritura("Ese cancion_id no es válido.");
        cancion = await ctx.datos.cancion({ iglesiaId: ctx.perfil.iglesiaId, id: args.cancion_id });
      } else if (texto(args.cancion)) {
        const opciones = await ctx.datos.cancionesPorTitulo({ iglesiaId: ctx.perfil.iglesiaId, texto: args.cancion });
        const exactas = opciones.filter((c) => normal(c.titulo) === normal(args.cancion));
        const elegidas = exactas.length ? exactas : opciones;
        if (elegidas.length > 1) throw new ErrorEscritura(`Hay varios cantos con ese nombre: ${elegidas.map((c) => `${c.titulo}${c.artista ? ` (${c.artista})` : ""}`).join(", ")}. Dime cuál.`);
        cancion = elegidas[0] || null;
      } else {
        throw new ErrorEscritura("Dime qué canto agregar.");
      }
      if (!cancion) throw new ErrorEscritura("Ese canto no está en el cancionero de la iglesia. Primero hay que agregarlo en la app (Canciones).");
      const pos = posicionPara(lista, args.despues_de, { tipo: "cancion" });
      const fila = { ...filaBase(evento.id, pos), tipo: "cancion", cancion_id: cancion.id, tonalidad_override: args.tono ? String(args.tono).trim() : null };
      await ctx.datos.insertarItem(fila);
      await guardarOrden(ctx, evento.id, [...lista.slice(0, pos), fila, ...lista.slice(pos)]);
      const yaEstaba = lista.some((it) => it.cancion_id === cancion.id);
      return cultoActualizado(ctx, evento.id, `Agregué "${cancion.titulo}"${args.tono ? ` en ${String(args.tono).trim()}` : ""} al culto.${yaEstaba ? " Ojo: este canto ya estaba en el culto." : ""}`);
    }

    case "agregar_parte": {
      const titulo = texto(args.titulo, 80);
      if (!titulo) throw new ErrorEscritura("Dime el nombre de la parte.");
      const pos = posicionPara(lista, args.despues_de, { tipo: "bloque" });
      const fila = { ...filaBase(evento.id, pos), tipo: "bloque", titulo, descripcion: texto(args.nota, 500), ministerio_id: null };
      await ctx.datos.insertarItem(fila);
      await guardarOrden(ctx, evento.id, [...lista.slice(0, pos), fila, ...lista.slice(pos)]);
      return cultoActualizado(ctx, evento.id, `Agregué la parte "${titulo}" al culto.`);
    }

    case "mover_en_culto": {
      const item = buscarItem(lista, args.que);
      const resto = lista.filter((it) => it !== item);
      const pos = posicionPara(resto, args.despues_de, { tipo: item.tipo });
      const nueva = [...resto.slice(0, pos), item, ...resto.slice(pos)];
      await guardarOrden(ctx, evento.id, nueva);
      return cultoActualizado(ctx, evento.id, `Moví "${tituloDeItem(item)}".`);
    }

    case "cambiar_tono": {
      const tono = String(args.tono || "").trim();
      if (!RE_TONO.test(tono)) throw new ErrorEscritura("Ese tono no lo reconozco. Escríbelo como en la app: G, Bb, F#m…");
      const item = buscarItem(lista, args.canto, { soloCantos: true });
      await ctx.datos.cambiarItem(item.id, evento.id, { tonalidad_override: tono });
      return cultoActualizado(ctx, evento.id, `"${tituloDeItem(item)}" queda en ${tono} para este culto.`);
    }

    case "preparar_bosquejo": {
      const titulo = texto(args.titulo, 200);
      if (!titulo) throw new ErrorEscritura("El bosquejo necesita un título.");
      const predica = lista.find(esPredicacion);
      if (!predica) throw new ErrorEscritura("Este culto no tiene una parte de Predicación. Se puede agregar con agregar_parte y el título Predicación.");
      const existentes = await ctx.datos.bosquejos({ iglesiaId: ctx.perfil.iglesiaId, eventoId: evento.id });
      if (existentes.some((b) => b.item_servicio_id === predica.id)) throw new ErrorEscritura("Este culto ya tiene bosquejo. Para no pisarlo, se edita en la app.");
      await ctx.datos.insertarBosquejo(filaDeBosquejo(evento.id, predica.id, args, titulo));
      return { hecho: true, mensaje: `Guardé el bosquejo "${titulo}" como borrador. Quien predica lo revisa, agrega los versículos con el buscador de la app para que salgan en pantalla, y lo envía a Multimedia desde la app.`, culto: { titulo: evento.titulo, fecha: evento.fecha } };
    }

    default:
      throw new ErrorEscritura(`No conozco la herramienta ${nombre}.`);
  }
}

// Forma que guarda la app (lib/bosquejos.js: guardarBosquejo, nuevoPunto, nuevoSubpunto). Los versículos quedan
// como texto en la nota del punto: sin el texto de la Biblia, una cita vacía saldría en blanco en la pantalla.
export function filaDeBosquejo(eventoId, bloqueId, args, titulo) {
  const lista = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
  const cita = texto(args.cita_base, 120);
  const idea = texto(args.idea_central);
  return {
    item_servicio_id: bloqueId,
    evento_id: eventoId,
    titulo,
    cita_base: null,
    idea_central: [cita ? `Cita base: ${cita}` : "", idea].filter(Boolean).join("\n"),
    mostrar_idea: false,
    puntos: lista(args.puntos, 10).map((p) => {
      const citas = lista(p?.versiculos, 8).map((v) => texto(v, 80)).filter(Boolean);
      return {
        id: crypto.randomUUID(),
        titulo: texto(p?.titulo, 200),
        nota: [texto(p?.nota), citas.length ? `Versículos: ${citas.join("; ")}` : ""].filter(Boolean).join("\n"),
        versiculos: [],
        subpuntos: lista(p?.subpuntos, 6).map((s) => ({ id: crypto.randomUUID(), titulo: texto(s?.titulo, 200), ideas: lista(s?.ideas, 8).map((x) => texto(x, 300)).filter(Boolean).join("\n"), versiculos: [] }))
          .filter((s) => s.titulo || s.ideas),
      };
    }).filter((p) => p.titulo || p.nota),
    conclusiones: lista(args.conclusiones, 6).map((c) => texto(c, 500)).filter(Boolean),
    updated_at: new Date().toISOString(),
  };
}
