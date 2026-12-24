// Asistente "¿Qué hago por ti?": "según lo hecho en diciembre, pon a quien toca el piano todo enero" (Eldin, 2026-12-24).
// A cada culto le toca la gente de uno de antes que se le parece: los domingos en la mañana como los domingos en la mañana,
// el primero del mes como el primero; si se iban turnando, sigue el turno. Solo llena lo que está vacío: a quien ya está no
// lo cambia. La IA no ve a nadie: solo entiende qué puesto, para cuándo y de cuándo se copia.
import { compareByDay } from "./dates.js";
import { normalizar } from "./busqueda.js";
import { finDeMes } from "./publicarVarias.js";
import { clavePuesto, conMayuscula, marcas, porClave, puestosCercanos, puestosQueCalzan, soloDiceAlabanza } from "./ayudantePuestos.js";
import { cargosDe, esSuya, puestosDe } from "./ayudanteGente.js";
import { enEsosDias, eventoDe, fechasEnPalabras, masCercanos, minusculaInicial, parecidosA, porVenir, sinCulto, sumarDias, tiposDe, ubicar, unir } from "./ayudanteEventos.js";

const DIAS_ATRAS = 35; // "los de siempre", sin decir de cuándo: las cinco semanas de antes
const esta = (m) => m.status !== "rechazado";

export function repetir(paso, i, ctx, { laPersona }) {
  const nota = (titulo, k = 0) => ({ id: `${i}:nota:${k}`, tipo: "nota", titulo, igual: true });
  const de = paso.como_desde || paso.como_hasta, a = paso.como_hasta || paso.como_desde;
  // "Repite lo de diciembre", sin decir para cuándo: el mes que sigue.
  const sinDecir = !paso.fechas?.length && !paso.desde && !paso.hasta && !ctx.deEstaOrden.length;
  const para = sinDecir && de < a ? { ...paso, desde: sumarDias(a, 1), hasta: finDeMes(sumarDias(a, 1)) } : paso;
  const espera = [{ id: `${i}`, tipo: "poner", que: `repetir:${i}`, titulo: "Los mismos de antes", puesto: conMayuscula(paso.puesto), evento: sinCulto(para, ctx), falta: true }];

  // ---- Para cuáles cultos, y de cuáles se copia ----
  const lugar = ubicar({ ...para, en_todos: true }, ctx, { puedeCrear: true, pasados: true });
  if (lugar.pendiente) return espera;
  const cultos = lugar.eventos.filter((ev) => !ev.cancelado);
  const destinos = cultos.filter((ev) => paso.fechas?.length || porVenir(ev, ctx));
  if (!cultos.length) return [nota(lugar.notas[0] || "No encontré esos cultos.")];
  if (!destinos.length) return [nota("Esos cultos ya pasaron.")];
  const desde = de || sumarDias(cultos[0].date, -DIAS_ATRAS), hasta = a || sumarDias(cultos[0].date, -1);
  const cuando = enEsosDias(desde, hasta, ctx.hoy);
  const antes = ctx.eventos.filter((e) => e.date && e.date >= desde && e.date <= hasta && !destinos.includes(e)).sort(compareByDay);
  if (!antes.length) return [nota(`No encontré cultos ${cuando} para ver quién sirvió.`)];

  // ---- En qué puestos y con quiénes ----
  const unicos = porClave(antes.flatMap((ev) => puestosDe(ev, ctx))), todos = [...unicos.values()]; // los que había entonces
  const dicho = marcas(paso.puesto).size ? paso.puesto : ""; // "el equipo": todos los puestos
  const alabanza = !!dicho && soloDiceAlabanza(dicho) && !todos.some((p) => normalizar(p.nombre) === normalizar(dicho));
  const completo = !dicho || alabanza; // el equipo de un día se copia entero; un puesto, uno por uno
  let cuales = !dicho ? todos : alabanza ? todos.filter((p) => p.tipo === "rol") : puestosQueCalzan(dicho, todos);
  if (!cuales.length) {
    const llave = normalizar(dicho), clave = `puesto-antes:${llave}`;
    const cerca = puestosCercanos(dicho, todos).slice(0, 3);
    const opcion = (p) => ({ valor: p.clave, texto: p.nombre, detalle: p.tipo === "rol" ? "Equipo de alabanza" : "" });
    const recordado = !ctx.elegido(clave) && !ctx.olvidado(clave) && unicos.has(ctx.apodos.puestos[llave]) ? ctx.apodos.puestos[llave] : null;
    const r = recordado || ctx.duda({ clave, titulo: `Esos cultos no tienen "${conMayuscula(dicho)}". ¿Cuál es?`, opciones: cerca.map(opcion), lista: { etiqueta: "Elige el puesto", opciones: todos.filter((p) => !cerca.includes(p)).map(opcion) }, recuerda: { tipo: "puestos", dicho: llave } });
    if (!r) return espera;
    cuales = [unicos.get(r)];
  }
  const ellos = (paso.personas || []).map((d) => laPersona(d, ctx)?.persona);
  if (ellos.includes(undefined)) return espera;
  const lugaresDe = (ev, clave) => puestosDe(ev, ctx).filter((p) => clavePuesto(p.nombre) === clave);
  const quienes = (ev, clave) => lugaresDe(ev, clave).flatMap((p) => p.gente.filter(esta)).map((m) => ctx.personas.find((p) => p.id === m.usuarioId)).filter((p) => p && (!ellos.length || ellos.includes(p)));

  // ---- De cuál culto se toma ----
  // "El equipo del domingo pasado para el viernes": es de un solo día y ninguno se le parece; ese, el de la hora más cercana.
  const deEseDia = desde === hasta && !destinos.some((ev) => parecidosA(ev, antes).length);
  const vistos = new Map(); // culto → los de antes que son como él
  const parecidos = (ev) => { if (!vistos.has(ev)) vistos.set(ev, deEseDia ? masCercanos(ev, antes) : parecidosA(ev, antes)); return vistos.get(ev); };
  const firma = (ev) => parecidos(ev).map((e) => e.id).join();
  // Cuántos cultos como este hay antes que él, desde ese día (0 = es el primero).
  const lugarEntre = (ev, desdeDia) => new Set([...ctx.eventos, ...cultos].filter((x) => x.date && x.date >= desdeDia && x.date < ev.date && firma(x) === firma(ev)).map((x) => x.date)).size;
  // Se toman por turno (A, B, A, B): cada cuántos se repite. 1 = siempre los mismos. Con el equipo completo basta que casi todo coincida.
  const cadaCuantos = (gente) => {
    const igual = (x, y) => { const hay = x.map((g, k) => [g, y[k]]).filter(([g, h]) => g || h); return hay.filter(([g, h]) => g === h).length >= hay.length * 0.8; };
    let n = 1;
    while (n * 2 <= gente.length && gente.some((g, k) => k >= n && !igual(g, gente[k - n]))) n++;
    return n * 2 <= gente.length ? n : 0;
  };
  // { ev, siempre }: de cuál se copian esos puestos y si ahí siempre estuvieron los mismos.
  function deCual(ev, claves) {
    const conAlguien = parecidos(ev).map((e) => ({ e, gente: claves.map((c) => quienes(e, c).map((p) => p.id).sort().join()) })).filter((x) => x.gente.some(Boolean));
    const n = conAlguien.length;
    if (!n) return null;
    const gente = conAlguien.map((x) => x.gente), turno = cadaCuantos(gente);
    const ultimo = conAlguien[n - 1].e.date, siempre = new Set(gente.map((g) => g.join("|"))).size === 1;
    let k = lugarEntre(ev, `${ev.date.slice(0, 7)}-01`) % n; // el segundo del mes, como el segundo
    if (turno && ev.date > ultimo) k = n - turno + (lugarEntre(ev, sumarDias(ultimo, 1)) % turno);
    else if (!de && !turno) { // "los de siempre" y no hay un turno claro: los que más veces han estado; si empatan, los últimos
      const veces = (g) => gente.filter((h) => h.join("|") === g.join("|")).length;
      k = gente.reduce((mejor, g, x) => (veces(g) >= veces(gente[mejor]) ? x : mejor), 0);
    }
    return { ev: conAlguien[k].e, siempre };
  }

  const sinNadie = [];
  const filas = destinos.flatMap((ev) => {
    const delDia = completo ? deCual(ev, cuales.map((p) => p.clave)) : null;
    if (completo && !delDia) { sinNadie.push(ev); return []; }
    let falto = false;
    const suyas = cuales.flatMap(({ clave, nombre, tipo }) => {
      const mios = lugaresDe(ev, clave);
      const base = { tipo: "poner", puesto: mios[0]?.nombre || nombre, evento: eventoDe(ev, ctx), avisos: [], enCulto: completo && !ellos.length };
      const libres = mios.length || tipo !== "rol" ? mios.filter((p) => !p.gente.some(esta) && !ctx.tomados.has(`${ev.id}|${p.id}`)) : [{ tipo, id: null, nombre, nuevo: true, gente: [] }];
      if (!libres.length) {
        if (completo) return [];
        if (!mios.length) return [{ ...base, id: `${i}:${ev.id}:${clave}`, que: `falta|${clave}`, titulo: nombre, igual: true, avisos: ["Ese culto no tiene ese puesto"] }];
        return mios.flatMap((p) => p.gente.filter(esta)).map((m) => ({ ...base, id: `${i}:${ev.id}:${clave}:${m.id}`, que: `${m.usuarioId || m.n}|${clave}`, titulo: m.n, foto: ctx.personas.find((p) => p.id === m.usuarioId)?.foto_url || null, igual: true, avisos: ["Ya está ahí: no cambio nada"] }));
      }
      const fuente = delDia || deCual(ev, [clave]);
      if (!fuente) { falto = true; return []; }
      const como = fuente.siempre ? "" : `Como el ${fechasEnPalabras([fuente.ev.date], ctx.hoy).replace(/^\S+ /, "")}`;
      const yaEstan = (p) => mios.some((x) => x.gente.some((m) => esta(m) && esSuya(m, p)));
      const caben = libres.length < mios.length ? libres.length : 60; // con un lugar ya tomado, solo los que quedan
      return quienes(fuente.ev, clave).filter((p) => !yaEstan(p)).slice(0, caben).map((persona, j) => {
        const slot = libres[Math.min(j, libres.length - 1)];
        const fila = { ...base, id: `${i}:${ev.id}:${clave}:${persona.id}`, que: `${persona.id}|${clave}`, titulo: persona.nombre, personaId: persona.id, foto: persona.foto_url || null, puesto: slot.nombre, puestoNuevo: !!slot.nuevo, como: base.enCulto ? como : "" };
        const unico = `${ev.id}|${slot.id || normalizar(slot.nombre)}|${persona.id}`;
        if (ctx.quitado(fila.id) || ctx.hechos.has(unico)) return null;
        const tambien = cargosDe(ev, persona, ctx);
        if (tambien.some((x) => x.gente.some((m) => esSuya(m, persona) && !esta(m)))) return { ...fila, igual: true, avisos: ["Dijo que ese día no puede: queda vacío"] };
        ctx.hechos.add(unico); ctx.tomados.add(`${ev.id}|${slot.id}`);
        const salen = slot.gente.filter((m) => !esta(m));
        return {
          ...fila,
          detalle: [salen.length && `En lugar de ${unir(salen.map((m) => m.n))}`, !base.enCulto && como].filter(Boolean).join(" · "),
          avisos: dicho && !alabanza && tambien.length ? [`También está en ${unir(tambien.map((x) => x.nombre))}`] : [],
          avisa: [{ id: persona.id, nombre: persona.nombre }],
          cambio: { tipo: "poner", evento: ev.id, puesto: { tipo: slot.tipo, id: slot.id || null, nombre: slot.nombre, nuevo: !!slot.nuevo, predica: !!slot.predica }, persona: { id: persona.id, nombre: persona.nombre }, salen: salen.map((m) => m.id) },
        };
      }).filter(Boolean);
    });
    if (falto && !suyas.length) sinNadie.push(ev); // de dos guitarras, basta que una tenga a quién copiar
    return suyas;
  });

  // Un puesto con varias personas: una sola lista por fecha, como un rol del mes ("Piano": 3 Ana, 6 Luis, 8 Rosa…).
  if (!completo) cuales.forEach(({ clave, nombre }) => {
    const suyas = filas.filter((f) => f.que.endsWith(`|${clave}`));
    if (new Set(suyas.map((f) => f.que)).size > 1) suyas.forEach((f) => { f.que = `rol|${clave}`; f.rol = nombre; });
  });

  const enCuales = (nombres) => (nombres.length ? ` en ${unir(nombres)}` : ""), suyos = completo ? [] : cuales.map((p) => p.nombre);
  const aEllos = ellos.length ? `a ${unir(ellos.map((p) => p.nombre))}` : "";
  if (filas.some((f) => f.cambio)) ctx.avisos.push(`Me basé en los cultos ${cuando.replace(/^en /, "de ").replace(/^el /, "del ")}. Donde ya hay alguien no cambio nada.`);
  if (!filas.length) return [nota(sinNadie.length === destinos.length ? `No encontré ${aEllos || "a nadie"}${enCuales(suyos)} ${cuando} en cultos como esos.` : "Ya hay alguien en todos esos lugares: no cambio nada.")];
  filas.push(...lugar.notas.map(nota));
  if (sinNadie.length) {
    const paraCuales = unir(tiposDe(sinNadie, ctx.hoy).map((t) => `${t.eventos.length > 1 ? "los" : "el"} ${minusculaInicial(t.texto).replace(" · ", " a las ")}`));
    // Pidió varios puestos y falta en los mismos cultos: se dice una sola vez.
    const llave = [cuando, aEllos, paraCuales].join("|"), ya = ctx.vacios.get(llave);
    const puestos = [...(ya?.puestos || []), ...suyos], dicha = ya?.dicha || nota("", "vacios");
    dicha.titulo = `${cuando[0].toUpperCase()}${cuando.slice(1)} no encontré ${aEllos || "a quién copiar"}${enCuales(puestos)} ${aEllos ? "en cultos como" : "para"} ${paraCuales}: ahí no cambio nada.`;
    ctx.vacios.set(llave, { puestos, dicha });
    if (!ya) filas.push(dicha);
  }
  return filas;
}
