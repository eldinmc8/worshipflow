// Asistente "¿Qué hago por ti?" (Eldin, 2026-12-24: "un asistente de coloca a tal persona en tal fecha, o crea este evento").
// La IA solo entiende la frase (supabase/functions/ayudante) y devuelve pasos con las palabras como se dijeron. Aquí la app
// busca a las personas, los cultos, los puestos y las canciones, arma lo que se va a hacer y pregunta con botones lo que
// falte. No cambia nada: eso lo hace ayudanteHacer.js cuando la persona toca "Hacerlo".
// Es puro: con los mismos pasos, datos y respuestas da lo mismo. Al escoger una opción se vuelve a llamar con esa respuesta.
import { normalizar } from "./busqueda.js";
import { formatHora } from "./dates.js";
import { ordenarPor } from "./orden.js";
import { avisosDeFecha, crearCultos, crearLosDeSiempre, cuandoEs, diaDe, diaQueYaNoEs, eventoDe, nombrePropio, palabrasPropias, porVenir, sinCulto, tituloAlMover, todosLosQueCalzan, ubicar, unir } from "./ayudanteEventos.js";
import { cancionesQueCalzan, cargosDe, esSuya, hablaDeSi, leerTono, personasQueCalzan, puestosDe, puestosDeSiempre, quienesSuelen, tonoPara } from "./ayudanteGente.js";
import { clavePuesto, conMayuscula, esDeUno, esMusical, porClave, puestosCercanos, puestosQueCalzan, soloDiceAlabanza } from "./ayudantePuestos.js";
import { repetir } from "./ayudanteRepetir.js";
import { responderPregunta } from "./ayudanteRespuestas.js";

function armarContexto(datos, elecciones, quitados) {
  const fuera = new Set(quitados);
  const elegido = (clave) => (elecciones[clave] && elecciones[clave] !== "?" ? elecciones[clave] : null);
  const ctx = {
    hoy: datos.hoy, hora: datos.hora || "00:00", miId: datos.miId,
    eventos: (datos.eventos || []).filter((e) => !e.esPlantilla), plantillas: datos.plantillas || [],
    personas: ordenarPor(datos.personas, (p) => p.nombre), canciones: ordenarPor(datos.canciones, (s) => s.title), grupos: datos.grupos || [],
    apodos: { personas: {}, puestos: {}, ...datos.apodos },
    esAlabanza: datos.esAlabanza || ((it) => it.type === "seccion" && /alabanza|ador/i.test(it.title || "")),
    deEstaOrden: [], creados: new Map(), fechasPendientes: new Set(), creacionPendiente: false, tomados: new Set(), hechos: new Set(),
    pregunta: null, avisos: [], vacios: new Map(),
    quitado: (id) => fuera.has(id),
    elegido,
    olvidado: (clave) => elecciones[clave] === "?", // tocó "Cambiar": se vuelve a preguntar
    // La respuesta de esa duda, o null y queda como la pregunta por hacer (una a la vez: la primera).
    duda(p) { const v = elegido(p.clave); if (!v && !ctx.pregunta) ctx.pregunta = p; return v; },
  };
  return ctx;
}

// Pocas opciones: todas en botones. Muchas: las más probables en botones y el resto en una lista.
const repartir = (primero, resto, etiqueta) => (primero.length + resto.length <= 6 ? { opciones: [...primero, ...resto] } : { opciones: primero, lista: { etiqueta, opciones: resto } });
const nombres = (gente) => unir(gente.map((m) => m.n || m.nombre));

// ---------------- Quién ----------------
// { persona } · { persona, apodo } si la recordó de otra vez · null si falta escoger.
function laPersona(dicho, ctx) {
  const deId = (id) => ctx.personas.find((p) => p.id === id);
  if (hablaDeSi(dicho) && deId(ctx.miId)) return { persona: deId(ctx.miId) };
  const llave = normalizar(dicho), clave = `persona:${llave}`;
  if (deId(ctx.elegido(clave))) return { persona: deId(ctx.elegido(clave)) };
  const { seguras, parecidas } = personasQueCalzan(dicho, ctx.personas);
  if (seguras.length === 1) return { persona: seguras[0] };
  const recordada = !seguras.length && !ctx.olvidado(clave) && deId(ctx.apodos.personas[llave]);
  if (recordada) return { persona: recordada, apodo: { dicho, clave } };
  const opcion = (p) => { const s = puestosDeSiempre(p.id, ctx)[0]; return { valor: p.id, texto: p.nombre, detalle: s ? `Suele estar en ${s.nombre}` : "", foto: p.foto_url || null }; };
  const primero = seguras.length ? seguras : ordenarPor(parecidas, (p) => p.nombre);
  ctx.duda({
    clave,
    titulo: seguras.length ? `¿Cuál ${conMayuscula(dicho)}?` : parecidas.length ? `No encontré a "${dicho}". ¿Te refieres a…?` : `No encontré a "${dicho}". ¿Quién es?`,
    opciones: primero.slice(0, 6).map(opcion),
    ...(seguras.length && seguras.length <= 6 ? null : { lista: { etiqueta: primero.length ? "Otra persona" : "Elige a la persona", opciones: ctx.personas.filter((p) => !primero.slice(0, 6).includes(p)).map(opcion) } }),
    ...(seguras.length ? null : { recuerda: { tipo: "personas", dicho: llave } }),
  });
  return null;
}

// ---------------- En qué puesto ----------------
// El mismo puesto para todos los cultos del paso: { claves } · { nuevo: { tipo, nombre } } · null si falta escoger.
function elPuesto({ dicho, persona, sale, eventos }, ctx) {
  const unicos = porClave(eventos.flatMap((ev) => puestosDe(ev, ctx)));
  const todos = [...unicos.values()];
  const opcion = (p, detalle) => ({ valor: p.clave, texto: p.nombre, detalle: detalle ?? (p.tipo === "rol" ? "Equipo de alabanza" : "") });
  const quien = persona ? persona.nombre : "";

  // "Cambia a Luis por Marta" sin decir en qué: en lo que tenía Luis.
  if (!dicho && sale) {
    const suyos = porClave(eventos.flatMap((ev) => cargosDe(ev, sale, ctx)));
    if (suyos.size === 1) return { claves: [...suyos.keys()], deQuienSale: true };
    if (suyos.size > 1) {
      const r = ctx.duda({ clave: `encargo:${sale.id}:${persona?.id || ""}`, titulo: `${sale.nombre} tiene ${suyos.size} encargos. ¿Cuál toma ${quien}?`, opciones: [...[...suyos.values()].map((p) => opcion(p, "")), { valor: "todos", texto: suyos.size === 2 ? "Los dos" : "Todos" }] });
      return r && { claves: r === "todos" ? [...suyos.keys()] : [r], deQuienSale: true };
    }
  }

  const exacto = dicho && todos.some((p) => normalizar(p.nombre) === normalizar(dicho));
  const soloAlabanza = !!dicho && !exacto && soloDiceAlabanza(dicho) && todos.some((p) => p.tipo === "rol");
  if (!dicho || soloAlabanza) {
    const entre = todos.filter((p) => !soloAlabanza || p.tipo === "rol");
    const suyos = (persona ? puestosDeSiempre(persona.id, ctx) : []).filter((x) => entre.some((p) => p.clave === x.clave)).slice(0, 3);
    const r = ctx.duda({
      clave: `puesto:${soloAlabanza ? "alabanza" : "?"}:${persona?.id || ""}`,
      titulo: quien ? `¿En qué pongo a ${quien}?` : "¿En qué puesto?",
      ...repartir(suyos.map((x) => opcion(unicos.get(x.clave), "Suele estar aquí")), entre.filter((p) => !suyos.some((x) => x.clave === p.clave)).map((p) => opcion(p)), suyos.length ? "Otro puesto" : "Elige el puesto"),
      ...(entre.length ? null : { texto: { etiqueta: "Escribe el puesto", ejemplo: "Voz, piano, bienvenida…" } }),
    });
    if (!r) return null;
    return r.startsWith("t:") ? elPuesto({ dicho: r.slice(2), persona, eventos }, ctx) : { claves: [r] };
  }

  const llave = normalizar(dicho), clave = `puesto:${llave}`;
  const calzan = puestosQueCalzan(dicho, todos);
  if (calzan.length === 1) return { claves: [calzan[0].clave], exacto: llave };
  if (calzan.length > 1) {
    // "Guitarra" y hay acústica y eléctrica: si esa persona siempre está en una, es esa (se puede cambiar).
    const suya = `${clave}:${persona?.id || ""}`;
    const siempre = persona && !ctx.elegido(suya) && !ctx.olvidado(suya) ? calzan.filter((p) => puestosDeSiempre(persona.id, ctx).some((x) => x.clave === p.clave)) : [];
    if (siempre.length === 1) return { claves: [siempre[0].clave], apodo: { clave: suya, nota: "Es donde suele estar" } };
    const r = ctx.duda({ clave: suya, titulo: quien ? `¿En cuál pongo a ${quien}?` : `¿En cuál "${dicho}"?`, ...repartir(calzan.map((p) => opcion(p, "")), [], "") });
    return r && { claves: [r] };
  }

  const recordado = !ctx.elegido(clave) && !ctx.olvidado(clave) ? ctx.apodos.puestos[llave] : null;
  if (recordado && unicos.has(recordado)) return { claves: [recordado], apodo: { dicho, clave } };
  const musical = esMusical(dicho), nombre = conMayuscula(dicho);
  if (!todos.length && musical !== null) return { nuevo: { tipo: musical ? "rol" : "bloque", nombre } }; // culto en blanco: no hay nada que escoger
  const cerca = puestosCercanos(dicho, todos).slice(0, 3);
  const r = ctx.duda({
    clave,
    titulo: `${eventos.length === 1 ? "Ese culto no tiene" : "Esos cultos no tienen"} "${nombre}". ¿Qué hago?`,
    opciones: [
      ...cerca.map((p) => ({ ...opcion(p, ""), texto: `Es ${p.nombre}` })),
      ...(musical === false ? [] : [{ valor: "nuevo:rol", texto: `Agregar "${nombre}"`, detalle: "Al equipo de alabanza", crear: true }]),
      ...(musical === true ? [] : [{ valor: "nuevo:bloque", texto: `Agregar "${nombre}"`, detalle: "Como un momento del culto", crear: true }]),
    ],
    lista: { etiqueta: "Otro puesto", opciones: todos.filter((p) => !cerca.includes(p)).map((p) => opcion(p)) },
    recuerda: { tipo: "puestos", dicho: llave },
  });
  return r && (r.startsWith("nuevo:") ? { nuevo: { tipo: r.slice(6), nombre } } : { claves: [r] });
}


// ---------------- Poner a alguien ----------------
function poner(paso, i, ctx) {
  const dichos = (paso.personas?.length ? paso.personas : [""]).map((dicho, j) => ({ dicho, id: `${i}:${j}` })).filter((q) => !ctx.quitado(q.id));
  if (!dichos.length) return [];
  const sale = paso.en_lugar_de ? laPersona(paso.en_lugar_de, ctx) : null;
  const quienes = dichos.map((q) => ({ ...q, ...(q.dicho ? laPersona(q.dicho, ctx) : null) }));
  const pendiente = (q, evento) => ({ id: q.id, tipo: "poner", que: `${q.persona?.id || q.dicho}|${paso.puesto || ""}`, titulo: q.persona?.nombre || conMayuscula(q.dicho) || "Alguien", puesto: conMayuscula(paso.puesto), evento, falta: true });
  if (paso.en_lugar_de && !sale) return quienes.map((q) => pendiente(q, sinCulto(paso, ctx)));
  const lugar = ubicar(paso, ctx, { puedeCrear: true, mejor: sale ? (ev) => cargosDe(ev, sale.persona, ctx).length > 0 : null });
  if (lugar.pendiente) return quienes.map((q) => pendiente(q, sinCulto(paso, ctx)));
  if (!lugar.eventos.length) return quienes.map((q) => ({ ...pendiente(q, sinCulto(paso, ctx)), falta: false, igual: true, avisos: lugar.notas }));

  return quienes.flatMap((q) => {
    const eventos = lugar.eventos.filter((ev) => !ev.cancelado && !ctx.quitado(`${q.id}:${ev.id}`));
    if (!eventos.length) return [];
    const enEspera = () => eventos.map((ev) => ({ ...pendiente(q, eventoDe(ev, ctx)), id: `${q.id}:${ev.id}` }));
    if (q.dicho && !q.persona) return enEspera();
    const p = elPuesto({ dicho: paso.puesto, persona: q.persona, sale: sale?.persona, eventos }, ctx);
    if (!p) return enEspera();
    // "Pon a alguien en el bajo": quienes suelen estar ahí van primero.
    if (!q.persona) {
      const primero = p.claves ? ordenarPor(quienesSuelen(p.claves[0], ctx), (x) => x.nombre) : [];
      const opcion = (x) => ({ valor: x.id, texto: x.nombre, detalle: primero.includes(x) ? "Suele estar aquí" : "" });
      const r = ctx.duda({ clave: `quien:${i}`, titulo: `¿A quién pongo${paso.puesto ? ` en ${paso.puesto}` : ""}?`, ...repartir(primero.map(opcion), ctx.personas.filter((x) => !primero.includes(x)).map(opcion), primero.length ? "Otra persona" : "Elige a la persona") });
      const persona = r && ctx.personas.find((x) => x.id === r);
      if (!persona) return enEspera();
      q = { ...q, persona };
    }
    const { persona } = q;
    const suya = (m) => esSuya(m, persona), sala = (m) => !!sale && esSuya(m, sale.persona);
    const deLaOrden = (m) => quienes.some((o) => o.persona && esSuya(m, o.persona));

    // El lugar exacto en cada culto. Con varios iguales ("Voz", "Voz"), el primero que esté libre.
    const lugares = eventos.flatMap((ev) => {
      if (p.nuevo) return [{ ev, slot: { ...p.nuevo, nuevo: true, gente: [] }, iguales: [] }];
      const todos = puestosDe(ev, ctx);
      return p.claves.map((clave) => {
        const iguales = todos.filter((x) => clavePuesto(x.nombre) === clave);
        if (p.deQuienSale && !iguales.some((x) => x.gente.some(sala))) return null;
        const libre = (x) => !x.gente.some((m) => m.status !== "rechazado") && !ctx.tomados.has(`${ev.id}|${x.id}`);
        const slot = iguales.find((x) => x.gente.some(sala)) || iguales.find((x) => x.gente.some(suya)) || iguales.find((x) => p.exacto && normalizar(x.nombre) === p.exacto && libre(x)) || iguales.find(libre) || iguales[0];
        if (slot) return { ev, slot, iguales };
        const modelo = porClave(eventos.flatMap((e) => puestosDe(e, ctx))).get(clave);
        return modelo.tipo === "rol" ? { ev, slot: { tipo: "rol", nombre: modelo.nombre, nuevo: true, gente: [] }, iguales } : { ev, sinPuesto: modelo.nombre };
      }).filter(Boolean);
    });
    lugares.forEach((l) => {
      if (!l.slot) return;
      l.yaEsta = l.iguales.map((x) => x.gente.find(suya)).find(Boolean);
      l.otros = l.slot.gente.filter((m) => m.status !== "rechazado" && !sala(m) && !deLaOrden(m));
    });

    // Puestos de una sola persona (prédica, bajo…) donde ya hay alguien: ¿se cambia?
    const ocupados = lugares.filter((l) => l.slot && !l.yaEsta && l.otros.length && esDeUno(l.slot.nombre) && !l.slot.gente.some(sala));
    let cambiar = false;
    if (ocupados.length) {
      const quienesEstan = [...new Set(ocupados.flatMap((l) => l.otros.map((m) => m.n)))];
      const uno = quienesEstan.length === 1, puesto = ocupados[0].slot.nombre;
      const r = ctx.duda({
        clave: `ocupado:${i}:${persona.id}:${clavePuesto(puesto)}`,
        titulo: uno || ocupados.length === 1 ? `En ${puesto} ya ${uno ? "está" : "están"} ${unir(quienesEstan)}. ¿Qué hago?` : `En ${puesto} ya hay alguien en ${ocupados.length === lugares.length ? "esos" : `${ocupados.length} de esos`} cultos. ¿Qué hago?`,
        detalle: ocupados.length === 1 ? cuandoEs(ocupados[0].ev, ctx.hoy) : ocupados.slice(0, 5).map((l) => `${diaDe(l.ev.date, ctx.hoy)}: ${nombres(l.otros)}`).join(" · "),
        opciones: [
          { valor: "cambiar", texto: `Cambiar${uno ? ` a ${quienesEstan[0]}` : "los"} por ${persona.nombre}` },
          { valor: "dejar", texto: uno ? "Dejar a los dos" : "Dejar a todos" },
        ],
      });
      if (!r) return enEspera().map((f) => ({ ...f, puesto }));
      cambiar = r === "cambiar";
    }

    return lugares.map(({ ev, slot, sinPuesto, yaEsta, otros, iguales }) => {
      const fila = { id: p.claves?.length > 1 ? `${q.id}:${ev.id}:${clavePuesto(slot?.nombre || sinPuesto)}` : `${q.id}:${ev.id}`, tipo: "poner", titulo: persona.nombre, personaId: persona.id, foto: persona.foto_url || null, evento: eventoDe(ev, ctx), avisos: [] };
      if (ctx.quitado(fila.id)) return null;
      if (sinPuesto) return { ...fila, que: `${persona.id}|${sinPuesto}`, puesto: sinPuesto, igual: true, avisos: ["Ese culto no tiene ese puesto"] };
      const unico = `${ev.id}|${slot.id || normalizar(slot.nombre)}|${persona.id}`;
      if (ctx.hechos.has(unico)) return null;
      ctx.hechos.add(unico); ctx.tomados.add(`${ev.id}|${slot.id}`);
      const salen = slot.gente.filter((m) => !suya(m) && (sala(m) || (m.status === "rechazado" && !yaEsta) || (cambiar && otros.includes(m))));
      const quedan = slot.gente.filter((m) => !suya(m) && !salen.includes(m));
      const tambien = cargosDe(ev, persona, ctx).filter((x) => !iguales.some((y) => y.id === x.id));
      if (tambien.some((x) => x.gente.some((m) => suya(m) && m.status === "rechazado"))) fila.avisos.push("Dijo que ese día no puede");
      else if (tambien.length) fila.avisos.push(`También está en ${unir(tambien.map((x) => x.nombre))}`);
      if (sale && !slot.gente.some(sala)) fila.avisos.push(`${sale.persona.nombre} no estaba ahí`);
      if (yaEsta) fila.avisos.unshift(yaEsta.status === "rechazado" ? "Ya está ahí, pero dijo que no puede" : "Ya está ahí");
      return {
        ...fila, que: `${persona.id}|${clavePuesto(slot.nombre)}`, puesto: slot.nombre, puestoNuevo: !!slot.nuevo,
        detalle: salen.length ? `En lugar de ${nombres(salen)}` : quedan.length ? `Con ${nombres(quedan.slice(0, 3))}${quedan.length > 3 ? ` y ${quedan.length - 3} más` : ""}` : "",
        apodo: q.apodo || p.apodo || null,
        avisa: [...(yaEsta ? [] : [{ id: persona.id, nombre: persona.nombre }]), ...salen.filter((m) => m.status !== "rechazado").map((m) => ({ id: m.usuarioId, nombre: m.n }))],
        igual: !!yaEsta && !salen.length,
        cambio: yaEsta && !salen.length ? null : { tipo: "poner", evento: ev.id, puesto: { tipo: slot.tipo, id: slot.id || null, nombre: slot.nombre, nuevo: !!slot.nuevo, predica: !!slot.predica }, persona: yaEsta ? null : { id: persona.id, nombre: persona.nombre }, salen: salen.map((m) => m.id) },
      };
    }).filter(Boolean);
  }).concat(notasAparte(lugar.notas, i));
}
const notasAparte = (notas, i) => notas.map((nota, k) => ({ id: `${i}:nota:${k}`, tipo: "nota", titulo: nota, igual: true }));

// ---------------- Quitar a alguien ----------------
function quitar(paso, i, ctx) {
  const dichos = (paso.personas || []).map((dicho, j) => ({ dicho, id: `${i}:${j}` })).filter((q) => !ctx.quitado(q.id));
  if (paso.personas?.length && !dichos.length) return [];
  const quienes = dichos.map((q) => ({ ...q, ...laPersona(q.dicho, ctx) }));
  const base = (q) => ({ id: q.id, tipo: "quitar", que: `${q.persona?.id || q.dicho}|sale`, titulo: q.persona?.nombre || conMayuscula(q.dicho), foto: q.persona?.foto_url || null, puesto: conMayuscula(paso.puesto), evento: sinCulto(paso, ctx) });
  if (quienes.some((q) => !q.persona)) return quienes.map((q) => ({ ...base(q), falta: true }));
  if (!quienes.length && !paso.puesto) return [{ id: `${i}`, tipo: "nota", titulo: "Dime a quién quito, por ejemplo: quita a Ana del domingo.", igual: true }];

  // Sus puestos en ese culto; si dijo uno, solo ese.
  const suyos = (ev, persona) => {
    const cargos = persona ? cargosDe(ev, persona, ctx) : puestosDe(ev, ctx).filter((x) => x.gente.length);
    if (!paso.puesto) return cargos;
    const calzan = puestosQueCalzan(paso.puesto, cargos);
    return soloDiceAlabanza(paso.puesto) && !calzan.some((x) => normalizar(x.nombre) === normalizar(paso.puesto)) ? cargos.filter((x) => x.tipo === "rol") : calzan;
  };
  const esta = (ev) => (quienes.length ? quienes.some((q) => suyos(ev, q.persona).length) : suyos(ev, null).length > 0);
  const dijoCual = paso.fechas?.length || paso.desde || paso.hasta || paso.evento || paso.hora || paso.momento;
  const donde = dijoCual ? todosLosQueCalzan(paso, ctx) : ctx.eventos.filter((e) => porVenir(e, ctx));
  if ((donde.length > 1 || !dijoCual) && !donde.some(esta)) {
    const otro = donde.find((ev) => quienes.some((q) => cargosDe(ev, q.persona, ctx).length)); // está, pero en otro puesto
    return (quienes.length ? quienes : [{ id: `${i}`, dicho: paso.puesto }]).map((q) => ({ ...base(q), igual: true, avisos: [otro && q.persona && paso.puesto ? `No está en ${paso.puesto}` : dijoCual ? "No está en ninguno de esos cultos" : "No está en ningún culto que viene"] }));
  }
  const lugar = ubicar(paso, ctx, { mejor: esta });
  if (lugar.pendiente) return quienes.map((q) => ({ ...base(q), falta: true }));
  const filas = lugar.eventos.filter((ev) => !ev.cancelado).flatMap((ev) => {
    // Sin nombre ("quita al del bajo"): quien esté en ese puesto.
    const gente = quienes.length ? quienes : [...new Map(suyos(ev, null).flatMap((x) => x.gente).map((m) => [m.usuarioId || m.n, m])).values()].map((m) => ({ id: `${i}:${m.usuarioId || m.n}`, persona: { id: m.usuarioId || null, nombre: m.n } }));
    return gente.map((q) => {
      const id = `${q.id}:${ev.id}`;
      const cargos = suyos(ev, q.persona);
      if (ctx.quitado(id)) return null;
      const evento = eventoDe(ev, ctx);
      if (!cargos.length) return lugar.eventos.length > 1 && esta(ev) === false ? null : { ...base(q), id, evento, igual: true, avisos: [paso.puesto && cargosDe(ev, q.persona, ctx).length ? `No está en ${paso.puesto}: está en ${unir(cargosDe(ev, q.persona, ctx).map((x) => x.nombre))}` : "No está en ese culto"] };
      return {
        ...base(q), id, evento, puesto: unir(cargos.map((x) => x.nombre)), que: `${q.persona.id || q.persona.nombre}|sale`, apodo: q.apodo || null,
        avisa: cargos.some((x) => x.gente.some((m) => esSuya(m, q.persona) && m.status !== "rechazado")) ? [q.persona] : [],
        cambio: { tipo: "quitar", evento: ev.id, persona: { id: q.persona.id, nombre: q.persona.nombre }, de: cargos.map((x) => ({ tipo: x.tipo, id: x.id, miembros: x.gente.filter((m) => esSuya(m, q.persona)).map((m) => m.id) })) },
      };
    }).filter(Boolean);
  });
  if (!filas.length && !lugar.notas.length) return quienes.map((q) => ({ ...base(q), igual: true, avisos: ["No está en esos cultos"] }));
  return filas.concat(notasAparte(lugar.notas, i));
}

// ---------------- Cultos: crear, cambiar, borrar ----------------
function crear(paso, i, ctx) {
  let fechas = paso.fechas || [];
  const nombre = palabrasPropias(paso.titulo || paso.evento).length ? conMayuscula(paso.titulo || paso.evento) : "";
  const espera = { id: `${i}`, tipo: "crear", titulo: nombre || "Culto nuevo", evento: sinCulto({ ...paso, evento: "" }, ctx), falta: true };
  // Lo sacó con la X: lo que iba en ese culto tampoco se hace.
  if (ctx.quitado(espera.id)) {
    fechas.forEach((f) => ctx.deEstaOrden.push({ id: `nuevo:${i}:${f}`, nuevo: true, cancelado: true, title: nombre, date: f, hora: paso.hora || null, worshipRoles: [], serviceOrder: [] }));
    return [];
  }
  if (!fechas.length && (paso.desde || paso.hasta)) {
    const { pendiente, notas, sinCostumbre } = crearLosDeSiempre(paso, ctx, `${i}`);
    if (!sinCostumbre) return [...(pendiente ? [espera] : []), ...notasAparte(notas, i)];
  }
  if (!fechas.length) {
    const r = ctx.duda({ clave: `fecha:${i}`, titulo: `¿Qué día es ${nombre ? `"${nombre}"` : "el culto nuevo"}?`, opciones: [], fecha: { etiqueta: "Elige el día" } });
    if (!r) { ctx.creacionPendiente = true; return [espera]; }
    fechas = [r.slice(2)];
  }
  const { pendiente, notas } = crearCultos({ ...paso, fechas }, ctx, `${i}`);
  return [...(pendiente ? [espera] : []), ...notasAparte(notas, i)]; // los cultos creados se dibujan en filasDeCreados
}
function filasDeCreados(ctx) {
  return [...ctx.creados].filter(([clave, ev]) => ev.nuevo && !ctx.quitado(clave)).map(([clave, ev]) => {
    const gente = new Set([...ev.worshipRoles.flatMap((r) => r.members), ...ev.serviceOrder.flatMap((it) => it.encargados)].map((m) => m.usuarioId).filter((id) => id && id !== ctx.miId));
    return {
      id: clave, tipo: "crear", titulo: nombrePropio(ev) || "Culto nuevo", evento: eventoDe(ev, ctx), plantilla: ev.opcionesPlantilla, conPlantilla: ev.plantilla,
      detalles: [ev.location, ctx.grupos.find((g) => g.id === ev.ministryId)?.name && `Del grupo ${ctx.grupos.find((g) => g.id === ev.ministryId).name}`, !ev.hora && "Sin hora"].filter(Boolean),
      avisos: gente.size ? [`Le aviso a ${gente.size === 1 ? "1 persona" : `${gente.size} personas`} de la plantilla`] : [],
      cambio: { tipo: "crear", clave: ev.id, plantillaId: ev.plantillaId, titulo: ev.title, fecha: ev.date, hora: ev.hora, lugar: ev.location, grupoId: ev.ministryId },
    };
  });
}

function cambiar(paso, i, ctx) {
  // "Cambia el culto del viernes a las 8": si no dijo nada más, esa hora es la nueva.
  let p = paso;
  if (!p.fecha_nueva && !p.hora_nueva && !p.titulo && !p.lugar && p.hora) p = { ...p, hora_nueva: p.hora, hora: undefined };
  const base = { id: `${i}`, tipo: "cambiar", titulo: sinCulto(p, ctx).cuando || "Un culto" };
  if (!p.fecha_nueva && !p.hora_nueva && !p.titulo && !p.lugar) return [{ ...base, tipo: "nota", titulo: "Dime qué le cambio al culto: el día, la hora, el nombre o el lugar.", igual: true }];
  const lugar = ubicar(p, ctx, { uno: !!p.fecha_nueva });
  if (lugar.pendiente) return [{ ...base, falta: true }];
  if (!lugar.eventos.length) return [{ ...base, igual: true, avisos: lugar.notas }];
  return lugar.eventos.filter((ev) => !ev.cancelado && !ctx.quitado(`${i}:${ev.id}`)).map((ev) => {
    const date = p.fecha_nueva || ev.date, hora = p.hora_nueva || (ev.hora ? String(ev.hora).slice(0, 5) : null), location = p.lugar ? conMayuscula(p.lugar) : ev.location || "";
    const title = p.titulo ? conMayuscula(p.titulo) : tituloAlMover(ev, date, hora);
    const lineas = [
      date !== ev.date && { que: "Día", antes: ev.date ? diaDe(ev.date, ctx.hoy) : "Sin fecha", despues: diaDe(date, ctx.hoy) },
      formatHora(hora) !== formatHora(ev.hora) && { que: "Hora", antes: formatHora(ev.hora) || "Sin hora", despues: formatHora(hora) },
      p.titulo && title !== ev.title && { que: "Nombre", antes: ev.title, despues: title },
      p.lugar && location !== (ev.location || "") && { que: "Lugar", antes: ev.location || "Sin lugar", despues: location },
    ].filter(Boolean);
    const choca = lineas.length ? ctx.eventos.find((e) => e.id !== ev.id && e.date === date && formatHora(e.hora) === formatHora(hora)) : null;
    const gente = puestosDe(ev, ctx).some((x) => x.gente.length);
    const diaViejo = date !== ev.date ? diaQueYaNoEs(title, date) : null;
    const fila = { ...base, id: `${i}:${ev.id}`, titulo: cuandoEs(ev, ctx.hoy), detalle: nombrePropio(ev), lineas, evento: eventoDe(ev, ctx) };
    if (!lineas.length) return { ...fila, igual: true, avisos: ["Ya está así"] };
    return {
      ...fila,
      avisos: [choca && `Ese día ya hay un culto a esa hora${nombrePropio(choca) ? `: ${nombrePropio(choca)}` : ""}`, diaViejo && `Su nombre sigue diciendo "${diaViejo}"`, gente && !ev.nuevo && (date !== ev.date || lineas.some((l) => l.que === "Hora")) && "La app no le avisa a la gente de este cambio"].filter(Boolean),
      cambio: { tipo: "datos", evento: ev.id, datos: { title, dateLabel: ev.dateLabel || "", date, hora, location } },
    };
  }).concat(notasAparte(lugar.notas, i));
}

function borrar(paso, i, ctx) {
  const lugar = ubicar(paso, ctx, {});
  if (lugar.pendiente) return [{ id: `${i}`, tipo: "borrar", titulo: sinCulto(paso, ctx).cuando || "Un culto", falta: true }];
  if (!lugar.eventos.length) return [{ id: `${i}`, tipo: "nota", titulo: lugar.notas[0] || "No encontré ese culto.", igual: true }];
  return lugar.eventos.filter((ev) => !ev.cancelado && !ctx.quitado(`${i}:${ev.id}`)).map((ev) => ({ id: `${i}:${ev.id}`, tipo: "borrar", titulo: cuandoEs(ev, ctx.hoy), detalle: nombrePropio(ev), igual: true, abrir: ev.nuevo ? null : ev.id, avisos: ["Borrar un culto no se puede deshacer, por eso no lo hago yo. Ábrelo y toca Eliminar."] }));
}

// ---------------- Canciones ----------------
const detalleCancion = (s) => ({ valor: s.id, texto: s.title, detalle: s.artist && s.artist !== "Unknown" ? s.artist : "", tono: s.key || "" });
function laCancion(dicho, ctx) {
  const clave = `cancion:${normalizar(dicho)}`;
  const { seguras, parecidas } = cancionesQueCalzan(dicho, ctx.canciones);
  if (seguras.length === 1) return seguras[0];
  const primero = ordenarPor(seguras.length ? seguras : parecidas, (s) => s.title);
  const r = ctx.duda({
    clave,
    titulo: seguras.length ? `¿Cuál "${dicho}"?` : parecidas.length ? `No encontré "${dicho}". ¿Es alguna de estas?` : `No tienes "${dicho}" en tus canciones. ¿Cuál es?`,
    detalle: seguras.length ? "" : "Si es nueva, agrégala primero en Canciones.",
    opciones: primero.map(detalleCancion),
    lista: { etiqueta: primero.length ? "Otra canción" : "Elige la canción", opciones: ctx.canciones.filter((s) => !primero.includes(s)).map(detalleCancion) },
  });
  return r ? ctx.canciones.find((s) => s.id === r) : null;
}
const cancionesDe = (ev, ctx) => (ev.serviceOrder || []).filter((it) => it.type === "cancion").map((it) => ({ it, song: ctx.canciones.find((s) => s.id === it.songId) })).filter((x) => x.song);

function ponerCancion(paso, i, ctx) {
  const dichos = (paso.canciones || []).map((dicho, j) => ({ dicho, id: `${i}:${j}` })).filter((q) => !ctx.quitado(q.id));
  if (paso.canciones?.length && !dichos.length) return [];
  if (!dichos.length) {
    const r = ctx.duda({ clave: `cual-cancion:${i}`, titulo: "¿Qué canción agrego?", opciones: [], lista: { etiqueta: "Elige la canción", opciones: ctx.canciones.map(detalleCancion) } });
    if (!r) return [{ id: `${i}:0`, tipo: "cancion", que: "?", titulo: "Una canción", evento: sinCulto(paso, ctx), falta: true }];
    dichos.push({ dicho: ctx.canciones.find((s) => s.id === r)?.title || "", id: `${i}:0`, song: ctx.canciones.find((s) => s.id === r) });
  }
  const canciones = dichos.map((q) => ({ ...q, song: q.song || laCancion(q.dicho, ctx) }));
  const base = (q) => ({ id: q.id, tipo: "cancion", que: q.song?.id || q.dicho, titulo: q.song?.title || conMayuscula(q.dicho), evento: sinCulto(paso, ctx) });
  const lugar = ubicar(paso, ctx, { puedeCrear: true });
  if (lugar.pendiente) return canciones.map((q) => ({ ...base(q), falta: true }));
  if (!lugar.eventos.length) return canciones.map((q) => ({ ...base(q), igual: true, avisos: lugar.notas }));
  const leido = paso.tono ? leerTono(paso.tono) : null;
  return canciones.flatMap((q) => lugar.eventos.filter((ev) => !ev.cancelado && !ctx.quitado(`${q.id}:${ev.id}`)).map((ev) => {
    const fila = { ...base(q), id: `${q.id}:${ev.id}`, evento: eventoDe(ev, ctx), avisos: [] };
    if (!q.song) return { ...fila, falta: true };
    const unico = `${ev.id}|cancion|${q.song.id}`;
    if (ctx.hechos.has(unico)) return null;
    ctx.hechos.add(unico);
    if (paso.tono && !leido) fila.avisos.push(`No entendí el tono "${paso.tono}": va en el suyo`);
    const tono = leido ? tonoPara(q.song, leido) : null;
    const propio = tono && tono !== q.song.key ? tono : null; // null = el tono de la canción
    const ya = cancionesDe(ev, ctx).find((x) => x.song.id === q.song.id)?.it;
    if (!ya) return { ...fila, tono: tono || q.song.key || "", cambio: { tipo: "cancion", evento: ev.id, songId: q.song.id, tono: propio } };
    const actual = ya.keyOverride || q.song.key;
    if (!tono || tono === actual) return { ...fila, tono: actual, igual: true, avisos: [...fila.avisos, "Ya está en la lista"] };
    return { ...fila, tono, tonoAntes: actual, avisos: [...fila.avisos, "Ya está en la lista: solo le cambio el tono"], cambio: { tipo: "tono", evento: ev.id, item: ya.id, tono: propio } };
  }).filter(Boolean)).concat(notasAparte(lugar.notas, i));
}

function quitarCancion(paso, i, ctx) {
  const dichos = paso.canciones || [];
  const enEse = (ev, dicho) => { const suyas = cancionesDe(ev, ctx); const { seguras } = cancionesQueCalzan(dicho, suyas.map((x) => x.song)); return suyas.filter((x) => seguras.includes(x.song)); };
  const tiene = dichos.length ? (ev) => dichos.some((d) => enEse(ev, d).length) : (ev) => cancionesDe(ev, ctx).length > 0;
  const base = (d, j) => ({ id: `${i}:${j}`, tipo: "quitarCancion", que: `sale|${normalizar(d)}`, titulo: conMayuscula(d) || "Una canción", evento: sinCulto(paso, ctx) });
  const donde = paso.fechas?.length || paso.desde || paso.hasta || paso.evento || paso.hora || paso.momento ? todosLosQueCalzan(paso, ctx) : ctx.eventos.filter((e) => porVenir(e, ctx));
  if (donde.length > 1 && !donde.some(tiene)) return (dichos.length ? dichos : [""]).map((d, j) => ({ ...base(d, j), igual: true, avisos: [dichos.length ? "No está en ninguno de esos cultos" : "Esos cultos no tienen canciones"] }));
  const lugar = ubicar(paso, ctx, { mejor: tiene });
  if (lugar.pendiente) return (dichos.length ? dichos : [""]).map((d, j) => ({ ...base(d, j), falta: true }));
  if (!lugar.eventos.length) return [{ ...base(dichos[0] || "", 0), igual: true, avisos: lugar.notas }];
  return lugar.eventos.filter((ev) => !ev.cancelado).flatMap((ev) => {
    const evento = eventoDe(ev, ctx);
    const fila = (d, j, items, song) => (ctx.quitado(`${i}:${j}:${ev.id}`) ? null : { ...base(d, j), id: `${i}:${j}:${ev.id}`, titulo: song?.title || conMayuscula(d), evento, ...(items.length ? { cambio: { tipo: "quitarCancion", evento: ev.id, items: items.map((x) => x.it.id) } } : { igual: true, avisos: ["No está en ese culto"] }) });
    if (!dichos.length) {
      const suyas = cancionesDe(ev, ctx);
      if (!suyas.length) return [{ ...base("", 0), evento, igual: true, avisos: ["Ese culto no tiene canciones"] }];
      const r = suyas.length === 1 ? "todas" : ctx.duda({ clave: `sale-cancion:${i}:${ev.id}`, titulo: "¿Qué canción quito?", detalle: cuandoEs(ev, ctx.hoy), opciones: [...suyas.map((x) => ({ valor: x.it.id, texto: x.song.title })), { valor: "todas", texto: "Todas" }] });
      if (!r) return [{ ...base("", 0), evento, falta: true }];
      return suyas.filter((x) => r === "todas" || x.it.id === r).map((x) => fila(x.song.title, x.it.id, [x], x.song));
    }
    return dichos.map((d, j) => {
      let items = enEse(ev, d);
      const distintas = [...new Set(items.map((x) => x.song))];
      if (distintas.length > 1) {
        const r = ctx.duda({ clave: `sale-cancion:${normalizar(d)}:${ev.id}`, titulo: `¿Cuál "${d}"?`, detalle: cuandoEs(ev, ctx.hoy), opciones: distintas.map(detalleCancion) });
        if (!r) return { ...base(d, j), id: `${i}:${j}:${ev.id}`, evento, falta: true };
        items = items.filter((x) => x.song.id === r);
      }
      return fila(d, j, items, items[0]?.song);
    });
  }).filter(Boolean).concat(notasAparte(lugar.notas, i));
}

// ---------------- Todo junto ----------------
const HACEN = { repetir_personas: (paso, i, ctx) => repetir(paso, i, ctx, { laPersona }), poner_persona: poner, quitar_persona: quitar, cambiar_evento: cambiar, borrar_evento: borrar, poner_cancion: ponerCancion, quitar_cancion: quitarCancion };

// datos: { frase, hoy "YYYY-MM-DD", hora "HH:MM", eventos, plantillas, personas, canciones, grupos, miId, apodos, esAlabanza }.
// elecciones: { [clave de la pregunta]: valor }. quitados: ids de lo que la persona sacó con la X.
// Devuelve { filas, tarjetas, respuestas, avisos, pregunta, cambios, avisar, noEntendi, listo }.
export function resolver(pasos, datos, elecciones = {}, quitados = []) {
  const ctx = armarContexto(datos, elecciones, quitados);
  // Primero lo que se crea: así "pon a Ana en el culto del viernes" encuentra el que se está creando.
  const nuevas = pasos.flatMap((p, i) => (p.accion === "crear_evento" ? crear(p, i, ctx) : []));
  const respuestas = [];
  // Lo que se repite de otros días va al final: llena solo lo que quedó vacío ("…y el 10 pon a Luis").
  const orden = pasos.map((p, i) => ({ i, p: p.accion === "poner_persona" && (p.como_desde || p.como_hasta) ? { ...p, accion: "repetir_personas" } : p }));
  const repite = (x) => x.p.accion === "repetir_personas";
  const demas = [...orden.filter((x) => !repite(x)), ...orden.filter(repite)].flatMap(({ p, i }) => {
    if (ctx.quitado(`${i}`)) return [];
    if (p.accion === "preguntar") { respuestas.push(...responderPregunta(p, i, ctx, { laPersona, laCancion })); return []; }
    return HACEN[p.accion] ? HACEN[p.accion](p, i, ctx) : [];
  });
  const filas = conLoQueQuita([...filasDeCreados(ctx), ...nuevas, ...demas].map((f) => (f.cambio && f.evento?.fecha && f.evento.fecha < ctx.hoy ? { ...f, avisos: [...(f.avisos || []), "Ese culto ya pasó"] } : f)));
  const cambios = filas.map((f) => f.cambio).filter(Boolean);
  // A quién le llega un aviso: a quien entra y a quien sale, igual que lo manda avisosDe (ayudanteHacer.js).
  const avisar = [...new Map(filas.filter((f) => f.cambio && !(f.evento?.fecha && f.evento.fecha < ctx.hoy)).flatMap((f) => f.avisa || []).filter((p) => p.id && p.id !== ctx.miId).map((p) => [p.id, p.nombre])).values()];
  return {
    filas, tarjetas: agrupar(filas), respuestas, avisos: [...new Set([...avisosDeFecha(datos.frase, pasos), ...ctx.avisos])],
    pregunta: ctx.pregunta, cambios, avisar, noEntendi: pasos.some((p) => p.accion === "otra"),
    listo: !ctx.pregunta && cambios.length > 0,
  };
}

// Qué se saca al tocar la X de una fila: esa fila y, si era la única de su persona (o de su pedido), también lo de arriba,
// para que ya no se pregunte por ella ("¿Cuál Luis?").
function conLoQueQuita(filas) {
  const sueltas = filas.filter((f) => f.tipo !== "nota" && f.tipo !== "crear");
  return filas.map((f) => {
    const quita = [f.id];
    if (sueltas.includes(f)) {
      const partes = f.id.split(":");
      while (partes.length > 1) {
        partes.pop();
        const antes = partes.join(":");
        if (sueltas.some((o) => o !== f && (o.id === antes || o.id.startsWith(`${antes}:`)))) break;
        quita.push(antes);
      }
    }
    return { ...f, quita };
  });
}

// Las filas en tarjetas: por culto ("Domingo 27 · 10:00 am": Marta, Luis, dos cantos) o, si es lo mismo en muchos cultos,
// por persona ("Marta Ruiz · Bienvenida": 4, 11, 18 y 25 de enero).
export function agrupar(filas) {
  const tarjetas = [];
  const creadas = filas.filter((f) => f.tipo === "crear");
  if (creadas.length === 1) tarjetas.push({ id: creadas[0].id, tipo: "crear", titulo: creadas[0].evento?.cuando || creadas[0].titulo, detalle: creadas[0].evento?.cuando ? creadas[0].titulo : "", evento: creadas[0].evento, fila: creadas[0], filas: [] });
  else if (creadas.length) tarjetas.push({ id: "creadas", tipo: "crear", titulo: `${creadas.length} cultos nuevos`, detalle: new Set(creadas.map((f) => f.titulo)).size === 1 && creadas[0].titulo !== "Culto nuevo" ? creadas[0].titulo : "", fila: { ...creadas[0], detalles: creadas[0].detalles || [], avisos: creadas[0].avisos }, filas: creadas.map((f) => ({ ...f, porCulto: true })) });

  const sueltas = filas.filter((f) => ["poner", "quitar", "cancion", "quitarCancion"].includes(f.tipo));
  const cultos = new Set(sueltas.map((f) => f.evento?.id).filter(Boolean)), ques = new Set(sueltas.map((f) => f.que));
  const porCosa = cultos.size > ques.size && !sueltas.some((f) => f.enCulto); // el equipo completo de un mes se lee culto por culto
  const grupos = new Map();
  sueltas.forEach((f) => { const k = porCosa ? f.que : f.evento?.id || f.evento?.cuando || ""; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(f); });
  grupos.forEach((suyas, k) => {
    const [f] = suyas;
    if (porCosa && f.rol) { tarjetas.push({ id: `cosa:${k}`, tipo: "rol", titulo: f.rol, detalle: `${new Set(suyas.map((x) => x.evento.id)).size} cultos`, porCosa: true, filas: suyas.map((x) => ({ ...x, porCulto: true, conQuien: true })) }); return; }
    if (porCosa) { tarjetas.push({ id: `cosa:${k}`, tipo: f.tipo, titulo: f.titulo, detalle: f.puesto || "", tono: f.tono, foto: f.foto, porCosa: true, filas: suyas.map((x) => ({ ...x, porCulto: true })) }); return; }
    const nueva = creadas.length === 1 && creadas[0].evento?.id && creadas[0].evento.id === f.evento?.id ? tarjetas[0] : null;
    if (nueva) nueva.filas = suyas;
    else tarjetas.push({ id: `culto:${k}`, tipo: "culto", titulo: f.evento?.cuando || "Falta saber en cuál culto", detalle: [f.evento?.nombre, suyas.find((x) => x.como)?.como].filter(Boolean).join(" · "), evento: f.evento, filas: suyas });
  });
  filas.filter((f) => f.tipo === "cambiar" || f.tipo === "borrar").forEach((f) => tarjetas.push({ id: f.id, tipo: f.tipo, titulo: f.titulo, detalle: f.detalle || "", evento: f.evento, fila: f, filas: [] }));
  const notas = filas.filter((f) => f.tipo === "nota");
  if (notas.length) tarjetas.push({ id: "notas", tipo: "nota", notas: [...new Set(notas.map((f) => f.titulo))], filas: [] });
  return tarjetas;
}

// Lo que conviene recordar en este equipo: cómo le dice esta persona a alguien ("Chepe") o a un puesto ("voz").
export function apodosNuevos(respondidas, elecciones) {
  const out = { personas: {}, puestos: {} };
  respondidas.forEach((p) => {
    const v = elecciones[p.clave];
    if (p.recuerda && v && v !== "?" && !v.startsWith("nuevo:") && !v.startsWith("t:")) out[p.recuerda.tipo][p.recuerda.dicho] = v;
  });
  return out;
}
