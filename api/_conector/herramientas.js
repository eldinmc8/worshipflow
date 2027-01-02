// Conector de WorshipFlow para Claude: las herramientas. Por ahora solo para VER (Eldin, 2027-01-01: primero el
// conector para ver; armar el culto y el bosquejo vienen después). Cada una dice que solo lee (readOnlyHint), como
// pide el directorio de conectores de Anthropic.

import { bosquejoParaMostrar, esPredicacion, misAsignacionesEn, puedeVerEvento, vistaDelEvento } from "./reglas.js";

const SOLO_LEE = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const FECHA = { type: "string", description: "Fecha en formato AAAA-MM-DD." };

export const HERRAMIENTAS = [
  {
    name: "ver_proximos_cultos",
    title: "Ver próximos cultos",
    description: "Lista los cultos y eventos que vienen en la iglesia de la persona, con fecha, hora y si le toca servir. Solo incluye los que su rol le deja ver en WorshipFlow.",
    inputSchema: {
      type: "object",
      properties: {
        dias: { type: "integer", minimum: 1, maximum: 90, description: "Cuántos días hacia adelante mirar. Si no se dice, 14." },
        desde: { ...FECHA, description: "Desde qué fecha (AAAA-MM-DD). Si no se dice, desde hoy en la zona horaria de la iglesia." },
      },
      additionalProperties: false,
    },
    annotations: { title: "Ver próximos cultos", ...SOLO_LEE },
  },
  {
    name: "ver_culto",
    title: "Ver un culto",
    description: "Muestra un culto: orden (partes, cantos con su tono y lecturas), equipo por puesto y dónde le toca servir a la persona. Se busca por evento_id (de ver_proximos_cultos) o por fecha. Lo que la persona no puede ver en la app no sale aquí.",
    inputSchema: {
      type: "object",
      properties: {
        evento_id: { type: "string", description: "El id del evento, como lo da ver_proximos_cultos." },
        fecha: { ...FECHA, description: "Fecha del culto (AAAA-MM-DD), si no se tiene el id." },
      },
      additionalProperties: false,
    },
    annotations: { title: "Ver un culto", ...SOLO_LEE },
  },
  {
    name: "mis_asignaciones",
    title: "Mis asignaciones",
    description: "Dice dónde le toca servir a la persona (puesto y estado de confirmación) en los próximos cultos.",
    inputSchema: {
      type: "object",
      properties: { dias: { type: "integer", minimum: 1, maximum: 90, description: "Cuántos días hacia adelante. Si no se dice, 30." } },
      additionalProperties: false,
    },
    annotations: { title: "Mis asignaciones", ...SOLO_LEE },
  },
  {
    name: "buscar_cantos",
    title: "Buscar cantos",
    description: "Busca en el cancionero de la iglesia por título, artista, tema o categoría, y opcionalmente por tono. Da título, artista, tono, tempo y temas, en orden alfabético. Solo para quien puede ver el cancionero en la app.",
    inputSchema: {
      type: "object",
      properties: {
        texto: { type: "string", description: "Palabras a buscar (título, artista, tema). Vacío = todo el cancionero." },
        tono: { type: "string", description: "Tono exacto como se guarda en la app, por ejemplo G, Am, Bb." },
        limite: { type: "integer", minimum: 1, maximum: 100, description: "Cuántos cantos como máximo. Si no se dice, 30." },
      },
      additionalProperties: false,
    },
    annotations: { title: "Buscar cantos", ...SOLO_LEE },
  },
  {
    name: "ver_bosquejo",
    title: "Ver bosquejo de la prédica",
    description: "Lee el bosquejo del sermón de un culto: título, cita base, idea central, puntos con sus versículos y conclusiones. Solo para quien puede ver el bosquejo en la app (o predica ese día).",
    inputSchema: {
      type: "object",
      properties: { evento_id: { type: "string", description: "El id del evento, como lo da ver_proximos_cultos." } },
      required: ["evento_id"],
      additionalProperties: false,
    },
    annotations: { title: "Ver bosquejo de la prédica", ...SOLO_LEE },
  },
];

export class ErrorHerramienta extends Error {}

const esFecha = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const esId = (v) => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
const entero = (v, def, min, max) => (Number.isInteger(v) ? Math.min(max, Math.max(min, v)) : def);

export function hoyEn(zona, ahora = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: zona || "America/Guatemala", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guatemala", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
  }
}

export function sumarDias(fecha, dias) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// ctx = { datos, perfil, zona, ahora }
export async function usarHerramienta(nombre, args = {}, ctx) {
  const { datos, perfil } = ctx;
  const hoy = hoyEn(ctx.zona, ctx.ahora);
  args = args && typeof args === "object" ? args : {};

  switch (nombre) {
    case "ver_proximos_cultos": {
      if (args.desde !== undefined && !esFecha(args.desde)) throw new ErrorHerramienta("La fecha 'desde' debe ir como AAAA-MM-DD.");
      const desde = args.desde || hoy;
      const hasta = sumarDias(desde, entero(args.dias, 14, 1, 90));
      const eventos = (await datos.eventos({ iglesiaId: perfil.iglesiaId, desde, hasta })).filter((e) => puedeVerEvento(e, perfil));
      return {
        hoy,
        desde,
        hasta,
        cultos: eventos.map((e) => ({
          evento_id: e.id,
          titulo: e.titulo,
          fecha: e.fecha,
          hora: e.hora ? String(e.hora).slice(0, 5) : null,
          me_toca: misAsignacionesEn(e, perfil).map((a) => a.puesto),
        })),
      };
    }

    case "ver_culto": {
      let eventos;
      if (args.evento_id !== undefined) {
        if (!esId(args.evento_id)) throw new ErrorHerramienta("Ese evento_id no es válido. Usa el que da ver_proximos_cultos.");
        eventos = await datos.eventos({ iglesiaId: perfil.iglesiaId, id: args.evento_id, limite: 1 });
      } else if (args.fecha !== undefined) {
        if (!esFecha(args.fecha)) throw new ErrorHerramienta("La fecha debe ir como AAAA-MM-DD.");
        eventos = await datos.eventos({ iglesiaId: perfil.iglesiaId, desde: args.fecha, hasta: args.fecha, limite: 10 });
      } else {
        throw new ErrorHerramienta("Dime el evento_id o la fecha del culto.");
      }
      const visibles = eventos.filter((e) => puedeVerEvento(e, perfil));
      if (!visibles.length) return { encontrado: false, mensaje: "No encontré ese culto entre los que esta persona puede ver en WorshipFlow." };
      return { encontrado: true, cultos: visibles.map((e) => vistaDelEvento(e, perfil)) };
    }

    case "mis_asignaciones": {
      const hasta = sumarDias(hoy, entero(args.dias, 30, 1, 90));
      const eventos = await datos.eventos({ iglesiaId: perfil.iglesiaId, desde: hoy, hasta, limite: 120 });
      const conAlgo = eventos
        .map((e) => ({ e, mias: misAsignacionesEn(e, perfil) }))
        .filter(({ e, mias }) => mias.length && !e.es_plantilla);
      return {
        hoy,
        hasta,
        asignaciones: conAlgo.map(({ e, mias }) => ({
          evento_id: e.id,
          titulo: e.titulo,
          fecha: e.fecha,
          hora: e.hora ? String(e.hora).slice(0, 5) : null,
          puestos: mias.map((a) => ({ puesto: a.puesto, estado: a.estado || null })),
        })),
      };
    }

    case "buscar_cantos": {
      if (!perfil.verCancionero) throw new ErrorHerramienta("Esta persona no tiene permiso para ver el cancionero en WorshipFlow. Un administrador de su iglesia se lo puede dar.");
      if (args.texto !== undefined && typeof args.texto !== "string") throw new ErrorHerramienta("El texto de búsqueda debe ser texto.");
      if (args.tono !== undefined && typeof args.tono !== "string") throw new ErrorHerramienta("El tono debe ser texto, por ejemplo G o Am.");
      const limite = entero(args.limite, 30, 1, 100);
      const cantos = await datos.canciones({ iglesiaId: perfil.iglesiaId, texto: args.texto, tono: args.tono, limite });
      return {
        total: cantos.length,
        cantos: cantos.map((c) => ({ titulo: c.titulo, artista: c.artista || null, tono: c.tonalidad || null, tempo: c.tempo || null, compas: c.compas || null, temas: c.temas || null, categoria: c.categoria || null })),
        aviso: cantos.length === limite ? "Hay más resultados: afina la búsqueda o sube el límite." : undefined,
      };
    }

    case "ver_bosquejo": {
      if (!esId(args.evento_id)) throw new ErrorHerramienta("Ese evento_id no es válido. Usa el que da ver_proximos_cultos.");
      const [evento] = await datos.eventos({ iglesiaId: perfil.iglesiaId, id: args.evento_id, limite: 1 });
      if (!evento || !puedeVerEvento(evento, perfil)) return { encontrado: false, mensaje: "No encontré ese culto entre los que esta persona puede ver." };
      if (!vistaDelEvento(evento, perfil).puede_ver_bosquejo) throw new ErrorHerramienta("Esta persona no puede ver el bosquejo de este culto en WorshipFlow.");
      const bosquejos = await datos.bosquejos({ iglesiaId: perfil.iglesiaId, eventoId: evento.id });
      if (!bosquejos.length) return { encontrado: false, mensaje: "Este culto todavía no tiene bosquejo." };
      const predica = (evento.items_servicio || []).find(esPredicacion);
      const elegido = bosquejos.find((b) => predica && b.item_servicio_id === predica.id) || bosquejos[0];
      return { encontrado: true, culto: { titulo: evento.titulo, fecha: evento.fecha }, bosquejo: bosquejoParaMostrar(elegido) };
    }

    default:
      throw new ErrorHerramienta(`No conozco la herramienta ${nombre}.`);
  }
}
