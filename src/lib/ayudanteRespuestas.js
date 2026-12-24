// Asistente "¿Qué hago por ti?": las preguntas ("¿quién toca el domingo?", "¿cuándo me toca?", "¿qué falta?"). Se contestan
// aquí mismo con lo que la app ya tiene, sin gastar en la IA. No se pregunta cuál culto: si ese día hay dos, salen los dos.
import { compareByDay, parseIsoDateLocal } from "./dates.js";
import { necesitaAtencion } from "./inicio.js";
import { conMayuscula, puestosQueCalzan, soloDiceAlabanza } from "./ayudantePuestos.js";
import { cuandoEs, enEsosDias, fechasEnPalabras, nombrePropio, porVenir, sumarDias, todosLosQueCalzan, unir } from "./ayudanteEventos.js";
import { cargosDe, esSuya, puestosDe } from "./ayudanteGente.js";

const MAX = 12; // renglones por respuesta: más no se leen en el teléfono

// Los cultos de los que habla la pregunta. Sin día: el próximo día con culto (o los de `dias` días).
function cultosDe(paso, ctx, dias = 0) {
  if (paso.fechas?.length || paso.evento || paso.momento || paso.hora) return todosLosQueCalzan(paso, { ...ctx, deEstaOrden: [] }, { pasados: true });
  const futuros = ctx.eventos.filter((e) => porVenir(e, ctx)).sort(compareByDay);
  if (paso.desde || paso.hasta || dias) {
    const desde = paso.desde || ctx.hoy, hasta = paso.hasta || sumarDias(desde, dias || 31);
    return (desde < ctx.hoy ? ctx.eventos.filter((e) => e.date).sort(compareByDay) : futuros).filter((e) => e.date >= desde && e.date <= hasta);
  }
  return futuros.filter((e) => e.date === futuros[0]?.date);
}
const tarjeta = (ev, ctx, id, lineas, vacio = "") => ({ id: `${id}:${ev.id}`, titulo: cuandoEs(ev, ctx.hoy), detalle: nombrePropio(ev), eventoId: ev.id, lineas, vacio });
const sola = (id, titulo, vacio, lineas = []) => [{ id, titulo, detalle: "", eventoId: null, lineas, vacio }];
const noHay = (paso, ctx) => (paso.fechas?.length ? `No encontré culto el ${fechasEnPalabras(paso.fechas, ctx.hoy)}.` : "No encontré ese culto.");
const recortar = (lineas) => (lineas.length > MAX ? [...lineas.slice(0, MAX), { texto: `y ${lineas.length - MAX} más` }] : lineas);

export function responderPregunta(paso, i, ctx, { laPersona, laCancion }) {
  const id = `r${i}`;
  const elegir = (puestos) => {
    if (!paso.puesto) return puestos;
    const calzan = puestosQueCalzan(paso.puesto, puestos);
    return soloDiceAlabanza(paso.puesto) || !calzan.length ? puestos.filter((p) => (soloDiceAlabanza(paso.puesto) ? p.tipo === "rol" : false)) : calzan;
  };

  if (paso.pregunta === "cuando_sirve") {
    return (paso.personas?.length ? paso.personas : ["yo"]).flatMap((dicho, j) => {
      const persona = laPersona(dicho, ctx)?.persona;
      if (!persona) return []; // la pregunta "¿Cuál Luis?" ya quedó hecha
      const cultos = (paso.fechas?.length || paso.desde || paso.hasta ? cultosDe(paso, ctx) : ctx.eventos.filter((e) => porVenir(e, ctx)).sort(compareByDay))
        .map((ev) => ({ ev, cargos: elegir(cargosDe(ev, persona, ctx)) })).filter((x) => x.cargos.length);
      const lineas = cultos.map(({ ev, cargos }) => ({ texto: cuandoEs(ev, ctx.hoy), detalle: cargos.map((c) => c.nombre).join(" y "), estado: cargos.some((c) => c.gente.some((m) => esSuya(m, persona) && m.status === "rechazado")) ? "rechazado" : cargos.every((c) => c.gente.some((m) => esSuya(m, persona) && m.status === "confirmado")) ? "confirmado" : "pendiente", eventoId: ev.id }));
      return sola(`${id}:${j}`, persona.id === ctx.miId ? "Lo que te toca" : `Lo que le toca a ${persona.nombre}`, "No tiene nada asignado en los cultos que vienen.".replace("No tiene", persona.id === ctx.miId ? "No tienes" : "No tiene"), recortar(lineas));
    });
  }

  if (paso.pregunta === "ultima_vez") {
    if (paso.canciones?.length) return paso.canciones.flatMap((dicho, j) => {
      const song = laCancion(dicho, ctx);
      if (!song) return [];
      const con = ctx.eventos.filter((e) => e.date && (e.serviceOrder || []).some((it) => it.type === "cancion" && it.songId === song.id)).sort(compareByDay);
      const antes = con.filter((e) => !porVenir(e, ctx)).reverse(), luego = con.filter((e) => porVenir(e, ctx));
      const linea = (e, detalle) => ({ texto: cuandoEs(e, ctx.hoy), detalle, eventoId: e.id });
      return sola(`${id}:${j}`, song.title, "No la encontré en ningún culto.", [
        ...(antes.length ? [linea(antes[0], antes.length === 1 ? "La única vez que la encontré" : `La última vez · ${antes.length} cultos en total`)] : []),
        ...(luego.length ? [linea(luego[0], "Está en la lista de este culto que viene")] : []),
      ]);
    });
    if (paso.personas?.length) return paso.personas.flatMap((dicho, j) => {
      const persona = laPersona(dicho, ctx)?.persona;
      if (!persona) return [];
      const antes = ctx.eventos.filter((e) => e.date && !porVenir(e, ctx)).map((ev) => ({ ev, cargos: elegir(cargosDe(ev, persona, ctx)) })).filter((x) => x.cargos.length).sort((a, b) => compareByDay(b.ev, a.ev));
      return sola(`${id}:${j}`, `La última vez de ${persona.nombre}`, "No encontré ningún culto pasado donde haya servido.", antes.slice(0, 3).map(({ ev, cargos }) => ({ texto: cuandoEs(ev, ctx.hoy), detalle: cargos.map((c) => c.nombre).join(" y "), eventoId: ev.id })));
    });
    return sola(id, "¿La última vez de qué?", "Dime la canción o la persona. Por ejemplo: ¿cuándo cantamos Digno?");
  }

  if (paso.pregunta === "que_eventos") {
    const cultos = cultosDe(paso, ctx, 7);
    const titulo = paso.fechas?.length ? conMayuscula(fechasEnPalabras(paso.fechas, ctx.hoy)) : paso.desde && paso.hasta ? conMayuscula(enEsosDias(paso.desde, paso.hasta, ctx.hoy)) : paso.desde || paso.hasta ? "Los cultos de esos días" : "Los próximos 7 días";
    return sola(id, titulo, "No hay cultos esos días.", recortar(cultos.map((ev) => ({ texto: cuandoEs(ev, ctx.hoy), detalle: nombrePropio(ev), eventoId: ev.id }))));
  }

  if (paso.pregunta === "que_falta") {
    const pedidos = paso.fechas?.length || paso.evento || paso.desde || paso.hasta;
    const cultos = pedidos ? cultosDe(paso, ctx) : ctx.eventos.filter((e) => porVenir(e, ctx));
    if (pedidos && !cultos.length) return sola(id, "¿Qué falta?", noHay(paso, ctx));
    // Lo mismo que avisa Inicio, sin repetir el nombre del culto y con los puestos vacíos en un solo renglón.
    const avisos = necesitaAtencion(cultos, ctx.canciones, pedidos ? 400 : 14, parseIsoDateLocal(ctx.hoy));
    const deEse = (ev) => {
      const suyos = avisos.filter((a) => a.eventId === ev.id).map((a) => ({ ...a, texto: a.texto.slice((ev.title || "Evento").length + 2) }));
      const vacios = suyos.filter((a) => a.tipo === "rol").map((a) => a.texto.replace(/^falta /, ""));
      return [...suyos.filter((a) => a.tipo !== "rol").map((a) => ({ texto: conMayuscula(a.texto) })), ...(vacios.length ? [{ texto: `Falta quien esté en: ${unir(vacios)}` }] : [])];
    };
    const con = cultos.filter((ev) => avisos.some((a) => a.eventId === ev.id)).sort(compareByDay);
    if (!con.length) return sola(id, "¿Qué falta?", pedidos ? "No le falta nada a ese culto." : "No falta nada en los próximos 14 días.");
    return con.slice(0, 6).map((ev) => tarjeta(ev, ctx, id, deEse(ev)));
  }

  const cultos = cultosDe(paso, ctx, paso.pregunta === "sin_confirmar" ? 14 : 0).slice(0, 8);
  if (!cultos.length) return sola(id, paso.pregunta === "que_canciones" ? "Canciones" : "¿Quién sirve?", paso.fechas?.length || paso.evento ? noHay(paso, ctx) : "No hay cultos próximos.");

  if (paso.pregunta === "que_canciones") {
    return cultos.map((ev) => tarjeta(ev, ctx, id, (ev.serviceOrder || []).filter((it) => it.type === "cancion").map((it) => {
      const song = ctx.canciones.find((s) => s.id === it.songId);
      return { texto: song?.title || "Canción", tono: it.keyOverride || song?.key || "" };
    }), "Todavía no tiene canciones."));
  }

  if (paso.pregunta === "sin_confirmar") {
    const con = cultos.map((ev) => tarjeta(ev, ctx, id, recortar(elegir(puestosDe(ev, ctx)).flatMap((p) => p.gente.filter((m) => m.status !== "confirmado").map((m) => ({ texto: m.n, detalle: p.nombre, estado: m.status || "pendiente" })))))).filter((t) => t.lineas.length);
    return con.length ? con : sola(id, "Confirmaciones", "Todos los asignados ya confirmaron.");
  }

  // quien_sirve
  const persona = paso.personas?.length ? laPersona(paso.personas[0], ctx)?.persona : null;
  if (paso.personas?.length && !persona) return [];
  return cultos.map((ev) => {
    const puestos = elegir(persona ? cargosDe(ev, persona, ctx) : puestosDe(ev, ctx));
    const lineas = puestos.filter((p) => paso.puesto || p.gente.length).map((p) => ({ texto: p.nombre, gente: p.gente.map((m) => ({ nombre: m.n, estado: m.status || "pendiente" })) }));
    const vacios = paso.puesto || persona || !lineas.length ? [] : puestos.filter((p) => p.tipo === "rol" && !p.gente.length);
    if (vacios.length) lineas.push({ texto: `Falta quien esté en: ${unir(vacios.map((p) => p.nombre.toLowerCase()))}`, suave: true });
    return tarjeta(ev, ctx, id, lineas, persona ? `${persona.nombre} no está en ese culto.` : paso.puesto ? `Ese culto no tiene "${paso.puesto}".` : "Todavía no hay nadie asignado.");
  });
}

// Preguntas de un toque: no pasan por la IA.
export const PREGUNTAS_RAPIDAS = [
  { texto: "¿Qué falta?", pasos: [{ accion: "preguntar", pregunta: "que_falta" }] },
  { texto: "¿Quién no ha confirmado?", pasos: [{ accion: "preguntar", pregunta: "sin_confirmar" }] },
  { texto: "¿Quién sirve en el próximo culto?", pasos: [{ accion: "preguntar", pregunta: "quien_sirve" }] },
  { texto: "¿Cuándo me toca?", pasos: [{ accion: "preguntar", pregunta: "cuando_sirve", personas: ["yo"] }] },
];
