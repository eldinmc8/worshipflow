// Asistente "¿Qué hago por ti?": de qué culto habla ("el domingo en la tarde", "el ensayo", "el próximo culto") y cómo se
// arma uno nuevo. Si hay duda, se pregunta una sola vez con botones y esa respuesta sirve para toda la orden.
// ctx lo arma resolver() en ayudante.js: { eventos, plantillas, grupos, hoy, hora, deEstaOrden, duda(), … }.
import { compareByDay, fechaConDia, formatHora, parseIsoDateLocal, tituloAutomatico } from "./dates.js";
import { fechaCorta, finDeMes, generarFechas, isoLocal } from "./publicarVarias.js";
import { esVacia, normalizar, palabrasDe, puntuar } from "./busqueda.js";
import { ordenarPor } from "./orden.js";
import { conMayuscula } from "./ayudantePuestos.js";

const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const dowDe = (iso) => parseIsoDateLocal(iso).getDay();
const diasEntre = (a, b) => Math.round((parseIsoDateLocal(b) - parseIsoDateLocal(a)) / 86400000);
export const minusculaInicial = (t) => (t ? t[0].toLowerCase() + t.slice(1) : t);
export const unir = (lista) => (lista.length < 2 ? lista.join("") : `${lista.slice(0, -1).join(", ")} y ${lista[lista.length - 1]}`);

// ---------------- Cómo se le dice a un culto ----------------
// "Domingo 27 de diciembre". El año solo si queda lejos: en diciembre, enero se entiende solo.
export function diaDe(iso, hoy) {
  const lejos = !hoy || Math.abs(diasEntre(hoy, iso)) > 200;
  return fechaConDia(iso, lejos ? parseIsoDateLocal(hoy || iso) : parseIsoDateLocal(iso));
}
export const cuandoEs = (ev, hoy) => [ev.date ? diaDe(ev.date, hoy) : "Sin fecha", formatHora(ev.hora)].filter(Boolean).join(" · ");

// El nombre propio, sin la fecha y la hora que ya se dicen aparte: "Domingo 27 de diciembre · 10:00 am" → "";
// "Servicio General Viernes – 26 mar · 7:00 pm" → "Servicio General Viernes".
export function nombrePropio(ev) {
  let t = String(ev?.title || "").trim();
  if (ev?.date) {
    for (const f of [tituloAutomatico(ev.date, null), fechaCorta(ev.date)]) {
      const i = t.toLowerCase().indexOf(f.toLowerCase());
      if (i >= 0) t = `${t.slice(0, i)} ${t.slice(i + f.length)}`;
    }
  }
  return t.replace(/\d{1,2}:\d{2}\s*[ap]\.?\s?m\.?/i, " ").replace(/\s+/g, " ").replace(/^[\s·–-]+|[\s·–-]+$/g, "");
}

// Varias fechas en pocas palabras: "4, 11, 18 y 25 de enero" o "27 de diciembre y 3 de enero".
export function fechasEnPalabras(fechas, hoy) {
  if (!fechas.length) return "";
  if (fechas.length === 1) return minusculaInicial(diaDe(fechas[0], hoy));
  const porMes = [];
  fechas.forEach((f) => {
    const mes = f.slice(0, 7);
    const ultimo = porMes[porMes.length - 1];
    if (ultimo?.mes === mes) ultimo.dias.push(+f.slice(8));
    else porMes.push({ mes, dias: [+f.slice(8)] });
  });
  return unir(porMes.map((m) => `${unir(m.dias.map(String))} de ${MESES[+m.mes.slice(5) - 1]}`));
}

// Un tiempo completo: "en enero", "del 4 al 10 de enero", "el domingo 20 de diciembre".
export function enEsosDias(desde, hasta, hoy) {
  const mes = (f) => MESES[+f.slice(5, 7) - 1];
  if (desde === hasta) return `el ${minusculaInicial(diaDe(desde, hoy))}`;
  if (desde.slice(0, 7) !== hasta.slice(0, 7)) return `del ${+desde.slice(8)} de ${mes(desde)} al ${+hasta.slice(8)} de ${mes(hasta)}`;
  return desde.endsWith("-01") && hasta === finDeMes(desde) ? `en ${mes(desde)}` : `del ${+desde.slice(8)} al ${+hasta.slice(8)} de ${mes(desde)}`;
}
const rangoDe = (paso, ctx) => { const desde = paso.desde || (paso.hasta < ctx.hoy ? paso.hasta : ctx.hoy); return { desde, hasta: paso.hasta || sumarDias(desde, 30) }; };

// El culto como lo muestran las tarjetas; el segundo, mientras no se sabe cuál es.
export const eventoDe = (ev, ctx) => ({ id: ev.id, cuando: cuandoEs(ev, ctx.hoy), nombre: nombrePropio(ev), nuevo: !!ev.nuevo, fecha: ev.date || "" });
export function sinCulto(paso, ctx) {
  const { desde, hasta } = rangoDe(paso, ctx);
  return { id: null, cuando: conMayuscula(paso.fechas?.length ? fechasEnPalabras(paso.fechas, ctx.hoy) : paso.desde || paso.hasta ? enEsosDias(desde, hasta, ctx.hoy) : paso.evento || "") };
}

// ---------------- Horas y partes del día ----------------
const minutos = (hora) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(hora || "")); return m ? +m[1] * 60 + +m[2] : null; };
// Por su hora o, si no tiene, por lo que dice su nombre ("Domingo PM").
export function parteDelDia(ev) {
  const min = minutos(ev?.hora);
  if (min !== null) return min < 720 ? "am" : min < 1080 ? "tarde" : "noche";
  const t = ` ${normalizar(ev?.title)} `;
  if (/ (am|manana|matutino) /.test(t)) return "am";
  if (/ (noche|nocturno|nocturna|vigilia) /.test(t)) return "noche";
  if (/ (pm|tarde|vespertino|vespertina) /.test(t)) return "tarde";
  return null;
}
const mismaParte = (a, b) => (a === "am") === (b === "am");

function deEseMomento(eventos, momento) {
  if (!momento) return eventos;
  if (momento === "am") return eventos.filter((e) => parteDelDia(e) === "am");
  const pm = eventos.filter((e) => parteDelDia(e) && parteDelDia(e) !== "am");
  const justos = pm.filter((e) => parteDelDia(e) === momento);
  return justos.length ? justos : pm; // "en la noche" y el culto es a las 5:30 pm: es ese
}
function deEsaHora(eventos, hora) {
  const h = minutos(hora);
  if (h === null) return eventos;
  const justos = eventos.filter((e) => minutos(e.hora) === h);
  return justos.length ? justos : eventos.filter((e) => minutos(e.hora) !== null && minutos(e.hora) % 720 === h % 720); // "a las 7" sin decir de qué
}

// ---------------- Por nombre ----------------
// Palabras que no distinguen a un culto de otro.
const GENERICAS = new Set([...DIAS, ...MESES, "domingos", "sabados", "culto", "cultos", "servicio", "servicios", "evento", "eventos", "reunion", "reuniones", "celebracion", "general", "iglesia", "normal", "proximo", "proxima", "siguiente", "este", "esta", "ese", "esa", "mismo", "nuevo", "nueva", "primer", "primero", "primera", "segundo", "segunda", "tercer", "tercero", "ultimo", "ultima", "dia", "hoy", "manana", "tarde", "noche", "am", "pm"]);
export const palabrasPropias = (nombre) => palabrasDe(nombre).filter((p) => !GENERICAS.has(p) && !esVacia(p) && !/^\d+$/.test(p));
const seLlama = (texto, propias) => puntuar(propias.join(" "), texto) !== null;
// "el primer servicio", "el segundo culto": por su orden en el día.
function ordinalDe(nombre) {
  const t = normalizar(nombre);
  return /\bprimer/.test(t) ? 0 : /\bsegund/.test(t) ? 1 : /\btercer/.test(t) ? 2 : /\bultim/.test(t) ? -1 : null;
}
function filtrar(eventos, paso, ctx) {
  const propias = palabrasPropias(paso.evento);
  const grupos = (e) => [e.ministryId, ...(e.ministeriosInvitados || [])].map((id) => ctx.grupos.find((g) => g.id === id)?.name).filter(Boolean).join(" ");
  let c = propias.length ? eventos.filter((e) => seLlama(`${e.title} ${grupos(e)}`, propias)) : eventos;
  c = deEseMomento(deEsaHora(c, paso.hora), paso.momento);
  const n = ordinalDe(paso.evento);
  const suyo = n !== null && c.length > 1 && c[n < 0 ? c.length - 1 : n];
  return suyo ? [suyo] : c;
}

export const porVenir = (ev, ctx) => !!ev.date && (ev.date > ctx.hoy || (ev.date === ctx.hoy && (!ev.hora || ev.hora >= ctx.hora)));
const opcionDe = (ev, ctx) => ({ valor: `id:${ev.id}`, texto: cuandoEs(ev, ctx.hoy), detalle: nombrePropio(ev) });
// Juntados por día y hora: "Domingos · 10:00 am" (5), "Viernes · 7:00 pm" (5).
export function tiposDe(eventos, hoy) {
  const m = new Map();
  eventos.forEach((e) => { const k = `${dowDe(e.date)}|${String(e.hora || "").slice(0, 5)}`; if (!m.has(k)) m.set(k, []); m.get(k).push(e); });
  return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([valor, suyos]) => {
    const dia = DIAS[+valor[0]];
    return { valor, dow: +valor[0], hora: valor.slice(2) || null, eventos: suyos, texto: suyos.length === 1 ? cuandoEs(suyos[0], hoy) : [conMayuscula(tildes(dia)) + (dia.endsWith("o") ? "s" : ""), formatHora(valor.slice(2))].filter(Boolean).join(" · ") };
  });
}
const PENDIENTE = { eventos: [], pendiente: true, notas: [] };
const MAX_CULTOS = 60;

// ---------------- ¿Cuál culto es? ----------------
// Devuelve { eventos, pendiente, notas }.
// - puedeCrear: si ese día no hay culto, ofrece crearlo (poner a alguien o una canción).
// - uno: no puede ser en varios a la vez (mover un culto de día).
// - mejor(ev): entre varios, los que tienen sentido (para quitar a alguien, donde está).
// - pasados: en un tiempo completo ("en diciembre") cuenta también los que ya pasaron.
export function ubicar(paso, ctx, { puedeCrear = false, uno = false, mejor = null, pasados = false } = {}) {
  const firma = normalizar([paso.evento, paso.hora, paso.momento].filter(Boolean).join(" "));
  const propias = palabrasPropias(paso.evento);
  let fechas = paso.fechas || [];
  if (fechas.some((f) => ctx.fechasPendientes.has(f))) return PENDIENTE; // primero se termina de armar el culto nuevo de ese día
  const deId = (valor) => [...ctx.deEstaOrden, ...ctx.eventos].filter((e) => `id:${e.id}` === valor);

  // "Todo enero", "esta semana". Si hay de varios (domingos en la mañana, viernes…) y no dijo cuáles, se pregunta una vez.
  if (!fechas.length && (paso.desde || paso.hasta)) {
    if (ctx.creacionPendiente) return PENDIENTE;
    const { desde, hasta } = rangoDe(paso, ctx), dias = enEsosDias(desde, hasta, ctx.hoy);
    const deEsosDias = [...new Set([...ctx.deEstaOrden, ...ctx.eventos])].filter((e) => e.date && e.date >= desde && e.date <= hasta).sort(compareByDay);
    const quedan = pasados ? deEsosDias : deEsosDias.filter((e) => porVenir(e, ctx));
    let c = filtrar(quedan, paso, ctx);
    if (mejor && c.some(mejor)) c = c.filter(mejor);
    if (puedeCrear && !deEsosDias.length && hasta >= ctx.hoy) {
      const r = crearLosDeSiempre(paso, ctx, `sin:${firma}`, { titulo: `Todavía no hay cultos ${dias}. ¿Cuáles creo?` });
      if (!r.sinCostumbre) return r;
    }
    if (!c.length) return { eventos: [], notas: [deEsosDias.length && !quedan.length ? `Los cultos ${dias} ya pasaron.` : quedan.length ? `No encontré ese culto ${dias}.` : `No hay cultos ${dias}.`] };
    const tipos = uno ? c.map((e) => ({ valor: e.id, texto: cuandoEs(e, ctx.hoy), eventos: [e] })) : tiposDe(c, ctx.hoy);
    if (tipos.length === 1 || ((paso.en_todos || mejor) && !uno)) return { eventos: c.slice(0, MAX_CULTOS), notas: [] };
    const varios = tipos.filter((t) => t.eventos.length > 1), sueltos = tipos.filter((t) => t.eventos.length === 1);
    const boton = (t) => ({ valor: t.valor, texto: t.texto, detalle: t.eventos.length > 1 ? `${t.eventos.length} cultos` : nombrePropio(t.eventos[0]) });
    const r = ctx.duda({
      clave: `cuales:${firma}:${desde}:${hasta}:${tipos.map((t) => t.valor).join(",")}`,
      titulo: uno ? "¿Cuál culto?" : "¿En cuáles cultos?", detalle: conMayuscula(dias),
      ...(tipos.length > 6 && varios.length ? { lista: { etiqueta: "Uno en especial", opciones: sueltos.map(boton) } } : null),
      opciones: [...(uno ? [] : [{ valor: "todos", texto: c.length === 2 ? "En los dos" : `En los ${c.length}` }]), ...(tipos.length > 6 && varios.length ? varios : tipos).map(boton)],
    });
    if (!r) return PENDIENTE;
    return { eventos: r === "todos" ? c.slice(0, MAX_CULTOS) : tipos.find((t) => t.valor === r)?.eventos || [], notas: [] };
  }

  if (!fechas.length) {
    // "Crea un culto el viernes y pon a Ana": habla del que se está creando.
    const creados = propias.length ? filtrar(ctx.deEstaOrden, paso, ctx) : ctx.deEstaOrden;
    if (creados.length) return { eventos: creados, notas: [] };
    if (ctx.creacionPendiente) return PENDIENTE;
    const futuros = ctx.eventos.filter((e) => porVenir(e, ctx)).sort(compareByDay);
    const dijoCual = !!(paso.evento || paso.hora || paso.momento);
    let c = filtrar(futuros, paso, ctx);
    if (mejor && c.some(mejor)) c = c.filter(mejor);
    else if (mejor && !dijoCual) c = [];
    if (paso.en_todos && !uno && c.length && (dijoCual || mejor)) return { eventos: c.slice(0, MAX_CULTOS), notas: [] };
    if (c.length === 1 && (dijoCual || mejor)) return { eventos: c, notas: [] };
    if (dijoCual && c.length) fechas = [c[0].date]; // "el próximo culto", "el ensayo": el que viene primero
    else {
      const lista = (c.length ? c : futuros).slice(0, 6);
      const todos = !!mejor && c.length > 1 && !uno;
      const r = ctx.duda({
        clave: `cual:${firma}:${mejor ? lista.map((e) => e.id).join(",") : ""}`,
        titulo: propias.length ? `No encontré "${paso.evento}". ¿Cuál es?` : "¿En cuál culto?",
        opciones: [...lista.map((e) => opcionDe(e, ctx)), ...(todos ? [{ valor: "todos", texto: `En los ${c.length}` }] : [])],
        fecha: { etiqueta: "Otro día" },
      });
      if (!r) return PENDIENTE;
      if (r === "todos") return { eventos: c.slice(0, MAX_CULTOS), notas: [] };
      if (r.startsWith("id:")) return { eventos: deId(r), notas: [] };
      fechas = [r.slice(2)]; // "d:2027-01-10"
      paso = { ...paso, evento: undefined };
    }
  }

  const claros = [], dudosos = [], faltan = [];
  for (const fecha of fechas) {
    const delDia = [...new Set([...ctx.deEstaOrden, ...ctx.eventos])].filter((e) => e.date === fecha).sort(compareByDay);
    let c = filtrar(delDia, paso, ctx);
    if (c.length > 1 && c.some((e) => ctx.deEstaOrden.includes(e))) c = c.filter((e) => ctx.deEstaOrden.includes(e));
    if (c.length > 1 && mejor && c.some(mejor)) c = c.filter(mejor);
    if (c.length === 1 || (c.length && paso.en_todos && !uno)) claros.push(...c);
    else if (c.length) dudosos.push({ fecha, c });
    else faltan.push({ fecha, delDia });
  }
  const notas = [];

  // Dos cultos el mismo día y no dijo cuál: se pregunta por la hora, una vez para todas las fechas.
  if (dudosos.length) {
    const porHora = (e) => `${e.hora || ""}|${normalizar(nombrePropio(e))}`;
    const iguales = dudosos.some(({ c }) => new Set(c.map(porHora)).size < c.length);
    const claveDe = iguales ? (e) => e.id : porHora;
    const grupos = new Map();
    dudosos.flatMap(({ c }) => c).forEach((e) => { if (!grupos.has(claveDe(e))) grupos.set(claveDe(e), e); });
    const lista = [...grupos].sort(([, a], [, b]) => (a.hora || "").localeCompare(b.hora || ""));
    const cuantos = dudosos[0].c.length;
    const una = dudosos.length === 1;
    const horas = new Set(lista.map(([, e]) => e.hora));
    const r = ctx.duda({
      clave: `hora:${firma}:${lista.map(([k]) => k).join(",")}`,
      titulo: una ? `¿En cuál culto del ${minusculaInicial(diaDe(dudosos[0].fecha, ctx.hoy))}?` : "Esos días hay más de un culto. ¿En cuál?",
      detalle: una ? "" : fechasEnPalabras(dudosos.map((d) => d.fecha), ctx.hoy),
      opciones: [
        ...lista.map(([valor, e]) => ({ valor, texto: (iguales && !una ? cuandoEs(e, ctx.hoy) : formatHora(e.hora)) || nombrePropio(e) || "Sin hora", detalle: e.hora && (horas.size < lista.length || nombrePropio(e)) ? nombrePropio(e) : "" })),
        ...(uno ? [] : [{ valor: "todos", texto: cuantos === 2 ? "En los dos" : "En todos" }]),
      ],
    });
    if (!r) return PENDIENTE;
    dudosos.forEach(({ fecha, c }) => {
      const elegidos = r === "todos" ? c : c.filter((e) => claveDe(e) === r);
      if (elegidos.length) claros.push(...elegidos);
      else faltan.push({ fecha, delDia: c });
    });
  }

  if (faltan.length && !claros.length) {
    const una = faltan.length === 1;
    const cerca = faltan.flatMap((f) => f.delDia);
    const vecinos = una && !cerca.length
      ? ctx.eventos.filter((e) => e.date && porVenir(e, ctx)).sort((a, b) => Math.abs(diasEntre(faltan[0].fecha, a.date)) - Math.abs(diasEntre(faltan[0].fecha, b.date))).slice(0, 2).sort(compareByDay)
      : [];
    const dia = una ? minusculaInicial(diaDe(faltan[0].fecha, ctx.hoy)) : "";
    const opciones = [
      ...(una ? cerca : []).map((e) => opcionDe(e, ctx)),
      ...(puedeCrear && faltan.every((f) => f.fecha >= ctx.hoy) ? [{ valor: "crear", texto: una ? "Crear uno ese día" : `Crear uno cada día (${faltan.length})`, crear: true }] : []),
      ...vecinos.map((e) => ({ ...opcionDe(e, ctx), texto: `${puedeCrear ? "Mejor el" : "El"} ${minusculaInicial(cuandoEs(e, ctx.hoy))}` })),
    ];
    if (!opciones.length) return { eventos: [], notas: [una ? `No hay ningún culto el ${dia}.` : "No hay cultos esos días."] };
    const r = ctx.duda({
      clave: `nohay:${firma}:${faltan.map((f) => f.fecha).join(",")}`,
      titulo: !una ? "No encontré cultos esos días. ¿Qué hago?" : cerca.length ? `No encontré ese culto el ${dia}. ¿Es ${cerca.length > 1 ? "alguno de estos" : "este"}?` : `No hay ningún culto el ${dia}. ${puedeCrear ? "¿Qué hago?" : "¿De cuál hablas?"}`,
      detalle: una ? "" : fechasEnPalabras(faltan.map((f) => f.fecha), ctx.hoy),
      opciones,
    });
    if (!r) return PENDIENTE;
    if (r === "crear") return crearCultos({ evento: paso.evento, hora: paso.hora, momento: paso.momento, fechas: faltan.map((f) => f.fecha) }, ctx, `sin:${firma}`);
    return { eventos: deId(r), notas };
  }
  if (faltan.length) notas.push(`${faltan.length === 1 ? "El" : "Los días"} ${fechasEnPalabras(faltan.map((f) => f.fecha), ctx.hoy)} no ${faltan.length === 1 ? "encontré ese culto: esa fecha no la toco" : "encontré ese culto: esas fechas no las toco"}.`);
  return { eventos: claros.sort(compareByDay), notas };
}

// ---------------- Un culto nuevo ----------------
const SIN_PLANTILLA = /\b(ensayo|reunion|taller|clase|limpieza|junta|retiro|paseo|campamento|cumple|boda|visita|almuerzo|convivio)/;

// Qué plantilla le toca a un culto: por su nombre, por el día ("Servicio General Viernes") y por la parte del día (AM/PM).
export function sugerirPlantillas({ nombre, fecha, parte }, plantillas) {
  const propias = palabrasPropias(nombre);
  const dia = DIAS[dowDe(fecha)];
  const puntos = (p) => {
    const t = normalizar(p.title);
    const suyos = DIAS.filter((d) => t.includes(d));
    if (suyos.length && !suyos.includes(dia)) return -1;
    let n = suyos.length ? 3 : 0;
    const suya = parteDelDia(p);
    if (parte && suya) n += mismaParte(parte, suya) ? 1 : -3;
    if (propias.length && seLlama(p.title, propias)) n += 5;
    return n;
  };
  const conPuntos = plantillas.map((p) => ({ p, n: puntos(p) }));
  const tope = Math.max(-1, ...conPuntos.map((x) => x.n));
  const mejores = conPuntos.filter((x) => x.n === tope && tope > 0).map((x) => x.p);
  return { mejores, porNombre: propias.length > 0 && mejores.some((p) => seLlama(p.title, propias)), propias };
}

// Los cultos de `antes` que son como este, uno por día: los que se llaman igual ("Culto de jóvenes") o los de ese día de la
// semana a esa hora (o, si no hay, en esa parte del día). Un ensayo solo se parece a otro ensayo.
export function parecidosA(ev, antes) {
  const propias = palabrasPropias(nombrePropio(ev));
  const aparte = (e) => SIN_PLANTILLA.test(normalizar(nombrePropio(e)));
  const lejos = (e) => aCuanto(e, ev);
  let c = propias.length ? antes.filter((e) => seLlama(nombrePropio(e), propias)) : [];
  if (!c.length && !aparte(ev)) {
    c = antes.filter((e) => !aparte(e) && dowDe(e.date) === dowDe(ev.date) && mismaParte(parteDelDia(e), parteDelDia(ev)));
    if (c.some((e) => !lejos(e))) c = c.filter((e) => !lejos(e));
  }
  return masCercanos(ev, c);
}
const aCuanto = (a, b) => Math.abs((minutos(a.hora) || 0) - (minutos(b.hora) || 0));
// De cada día, uno: el de la hora más cercana a la de ese culto.
export function masCercanos(ev, lista) {
  const porDia = new Map();
  [...lista].sort((x, y) => aCuanto(x, ev) - aCuanto(y, ev)).forEach((e) => { if (!porDia.has(e.date)) porDia.set(e.date, e); });
  return [...porDia.values()].sort(compareByDay);
}

// La hora a la que casi siempre es el culto de ese día ("los viernes, 7:00 pm").
export function horaDeSiempre(fecha, parte, eventos) {
  const cuenta = new Map();
  let total = 0;
  eventos.forEach((e) => {
    if (!e.date || !e.hora || dowDe(e.date) !== dowDe(fecha) || (parte && !mismaParte(parteDelDia(e), parte))) return;
    cuenta.set(e.hora, (cuenta.get(e.hora) || 0) + 1); total++;
  });
  const [hora, n] = [...cuenta].sort((a, b) => b[1] - a[1])[0] || [];
  return n && n / total >= 0.6 ? String(hora).slice(0, 5) : null;
}

// Los momentos y el equipo que trae una plantilla. Los ids de verdad se conocen al guardar: mientras, cada cosa se nombra
// por su lugar en la lista ("#3").
export const armadoDe = (plantilla) => ({
  worshipRoles: (plantilla?.worshipRoles || []).map((r, i) => ({ ...r, id: `#${i}`, members: (r.members || []).map((m, j) => ({ ...m, id: `#${i}.${j}`, status: "pendiente" })) })),
  serviceOrder: (plantilla?.serviceOrder || []).map((it, i) => ({ ...it, id: `#${i}`, encargados: (it.encargados || []).map((m, j) => ({ ...m, id: `#${i}.${j}`, status: "pendiente" })) })),
});

const sinHuecos = (p) => String(p.title || "").trim().replace(/\s+/g, " "); // un espacio doble la mandaba al principio de la lista

// Arma los cultos nuevos (todavía sin guardar) con los momentos y el equipo de su plantilla. Cada uno queda en
// ctx.deEstaOrden para que el resto de la orden lo encuentre. Mismo formato que ubicar().
export function crearCultos(pedido, ctx, id) {
  const { fechas, lugar } = pedido;
  const dicho = pedido.titulo || pedido.evento || "";
  const nombre = palabrasPropias(dicho).length ? conMayuscula(dicho) : "";
  const grupo = pedido.grupo ? ctx.grupos.find((g) => normalizar(g.name) === normalizar(pedido.grupo)) || ctx.grupos.find((g) => seLlama(g.name, palabrasDe(pedido.grupo))) : null;
  const eventos = [], notas = [], repetidos = [];
  const esperar = () => { ctx.creacionPendiente = true; fechas.forEach((f) => ctx.fechasPendientes.add(f)); return { ...PENDIENTE, notas }; };
  if (pedido.grupo && !grupo) notas.push(`No encontré el grupo "${pedido.grupo}": lo dejo como General.`);

  for (const fecha of fechas) {
    const clave = `${id}:${fecha}`;
    const ya = ctx.creados.get(clave);
    if (ya) { eventos.push(ya); continue; }
    const dow = dowDe(fecha);
    const parteDicha = pedido.momento || (pedido.hora ? parteDelDia({ hora: pedido.hora }) : null);

    // Plantilla
    let plantilla = null;
    let opciones = null; // para cambiarla desde la tarjeta
    if (ctx.plantillas.length) {
      const { mejores, porNombre, propias } = sugerirPlantillas({ nombre: dicho, fecha, parte: parteDicha }, ctx.plantillas);
      const pedida = pedido.plantilla ? ctx.plantillas.filter((p) => seLlama(p.title, palabrasDe(pedido.plantilla))) : [];
      const enBlanco = !pedida.length && !porNombre && SIN_PLANTILLA.test(normalizar(dicho));
      const sola = pedida.length === 1 ? pedida[0]
        : pedida.length ? null
        : propias.length && !porNombre ? null
        : mejores.length === 1 ? mejores[0]
        : !mejores.length && ctx.plantillas.length === 1 ? ctx.plantillas[0] : null;
      const primero = pedida.length ? pedida : mejores;
      opciones = {
        clave: `plantilla:${normalizar(`${dicho} ${pedido.plantilla || ""}`)}:${dow}:${parteDicha || ""}`,
        titulo: `¿Con qué plantilla creo ${nombre ? `"${nombre}"` : "el culto"}?`,
        opciones: [
          ...[...ordenarPor(primero, sinHuecos), ...ordenarPor(ctx.plantillas.filter((p) => !primero.includes(p)), sinHuecos)].map((p) => ({ valor: p.id, texto: sinHuecos(p) })),
          { valor: "blanco", texto: "En blanco", detalle: "Sin momentos ni equipo: lo armas después" },
        ],
      };
      const elegida = ctx.elegido(opciones.clave) || (enBlanco ? "blanco" : sola?.id) || ctx.duda(opciones);
      if (!elegida) return esperar();
      plantilla = ctx.plantillas.find((p) => p.id === elegida) || null;
      opciones = { ...opciones, valor: plantilla?.id || "blanco" };
    }

    // Hora
    const parte = parteDicha || (plantilla ? parteDelDia(plantilla) : null);
    let hora = pedido.hora || (plantilla?.hora && (!parte || mismaParte(parteDelDia(plantilla), parte)) ? String(plantilla.hora).slice(0, 5) : null) || (nombre ? null : horaDeSiempre(fecha, parte, ctx.eventos));
    if (!hora) {
      const r = ctx.duda({ clave: `a-que-hora:${normalizar(dicho)}:${dow}:${parte || ""}`, titulo: `¿A qué hora es${nombre ? ` "${nombre}"` : ` el culto del ${tildes(DIAS[dow])}`}?`, opciones: [{ valor: "sin", texto: "Dejarlo sin hora" }], hora: { valor: horaDeSiempre(fecha, parte, ctx.eventos) || "" } });
      if (!r) return esperar();
      hora = r === "sin" ? null : r.slice(2); // "h:19:00"
    }

    // ¿Ya hay uno a esa hora?
    const igual = ctx.eventos.filter((e) => e.date === fecha && (!e.hora || !hora || String(e.hora).slice(0, 5) === hora));
    if (igual.length) {
      if (fechas.length > 1) { repetidos.push(fecha); continue; }
      const r = ctx.duda({
        clave: `repetido:${clave}`,
        titulo: `El ${minusculaInicial(diaDe(fecha, ctx.hoy))} ya hay un culto${igual[0].hora ? ` a las ${formatHora(igual[0].hora)}` : ""}. ¿Qué hago?`,
        detalle: nombrePropio(igual[0]),
        opciones: [{ valor: "usar", texto: "Usar el que ya está" }, { valor: "otro", texto: "Crear otro" }],
      });
      if (!r) return esperar();
      if (r === "usar") {
        ctx.deEstaOrden.push(igual[0]); ctx.creados.set(clave, igual[0]); eventos.push(igual[0]);
        notas.push(`El ${minusculaInicial(cuandoEs(igual[0], ctx.hoy))} ya estaba creado: uso ese.`);
        continue;
      }
    }

    const nuevo = {
      id: `nuevo:${clave}`, nuevo: true, title: nombre || tituloAutomatico(fecha, hora), date: fecha, hora,
      location: lugar || plantilla?.location || "", ministryId: grupo?.id || plantilla?.ministryId || null, ministeriosInvitados: plantilla?.ministeriosInvitados || [],
      plantillaId: plantilla?.id || null, plantilla: plantilla ? sinHuecos(plantilla) : null, opcionesPlantilla: opciones,
      cancelado: ctx.quitado(clave),
      ...armadoDe(plantilla),
    };
    ctx.creados.set(clave, nuevo); ctx.deEstaOrden.push(nuevo); eventos.push(nuevo);
  }
  if (repetidos.length) notas.push(`Ya había culto a esa hora ${repetidos.length === 1 ? "el" : "los días"} ${fechasEnPalabras(repetidos, ctx.hoy)}: no lo repito.`);
  return { eventos, notas };
}

// "Crea los cultos de marzo": los que se repiten cada semana, a su hora de siempre. Mira las cinco semanas de antes; si ahí
// todavía no hay nada, las últimas que tengan cultos. Con `titulo` siempre pregunta (nadie pidió crearlos: hacen falta para
// lo que pidió). Mismo formato que ubicar(), más sinCostumbre: no hay ninguno que se repita.
export function crearLosDeSiempre(paso, ctx, id, { titulo } = {}) {
  const { desde, hasta } = rangoDe(paso, ctx), dias = enEsosDias(desde, hasta, ctx.hoy);
  const conDia = ctx.eventos.filter((e) => e.date && e.date < desde && !SIN_PLANTILLA.test(normalizar(nombrePropio(e)))).sort(compareByDay);
  const ultimo = conDia[conDia.length - 1]?.date;
  const tipos = tiposDe(filtrar(conDia.filter((e) => e.date > sumarDias(ultimo, -35)), { ...paso, evento: paso.evento || paso.titulo }, ctx), ctx.hoy).filter((t) => t.eventos.length > 2)
    .map((t) => ({ ...t, fechas: generarFechas({ desde: desde < ctx.hoy ? ctx.hoy : desde, hasta, dias: [t.dow] }) })).filter((t) => t.fechas.length);
  if (!tipos.length) return { ...PENDIENTE, sinCostumbre: true };
  const cuantos = (n) => (n === 1 ? "1 culto" : `${n} cultos`);
  const r = !titulo && (tipos.length === 1 || paso.en_todos) ? "todos" : ctx.duda({
    clave: `crear-cuales:${id}:${desde}`, titulo: titulo || `¿Cuáles cultos creo ${dias}?`,
    opciones: [
      ...(tipos.length > 1 ? [{ valor: "todos", texto: "Todos los de siempre", detalle: cuantos(tipos.reduce((n, t) => n + t.fechas.length, 0)), crear: !!titulo }] : []),
      ...tipos.map((t) => ({ valor: t.valor, texto: t.texto, detalle: cuantos(t.fechas.length), crear: !!titulo })),
      ...(titulo ? [{ valor: "ninguno", texto: "Ninguno por ahora" }] : []),
    ],
  });
  if (!r) { ctx.creacionPendiente = true; return PENDIENTE; }
  if (r === "ninguno") return { eventos: [], notas: [`No hay cultos ${dias}.`] };
  const partes = tipos.filter((t) => r === "todos" || t.valor === r).map((t) => crearCultos({ ...paso, evento: undefined, fechas: t.fechas, hora: paso.hora || t.hora }, ctx, `${id}.${t.valor.replace(/\W/g, "")}`));
  return { eventos: partes.flatMap((x) => x.eventos), pendiente: partes.some((x) => x.pendiente), notas: [...new Set(partes.flatMap((x) => x.notas))] };
}

// El título después de cambiar día u hora: si decía la fecha vieja, dice la nueva.
export function tituloAlMover(ev, date, hora) {
  const t = String(ev.title || "");
  if (!ev.date || !date) return t;
  const viejo = tituloAutomatico(ev.date, null);
  const i = t.toLowerCase().indexOf(viejo.toLowerCase());
  const corta = fechaCorta(ev.date);
  const j = t.indexOf(`– ${corta}`);
  let r = i >= 0 ? t.slice(0, i) + tituloAutomatico(date, null) + t.slice(i + viejo.length) : j >= 0 ? t.slice(0, j) + `– ${fechaCorta(date)}` + t.slice(j + corta.length + 2) : t;
  if (r === t && i < 0 && j < 0) return t;
  const horaVieja = formatHora(ev.hora), horaNueva = formatHora(hora);
  if (horaVieja && r.includes(horaVieja)) r = r.replace(horaVieja, horaNueva);
  else if (!horaVieja && horaNueva && i >= 0) r = `${r} · ${horaNueva}`;
  return r;
}

// "Servicio General Viernes" pasado a un sábado: el día que sigue diciendo su nombre, o null.
export function diaQueYaNoEs(titulo, fecha) {
  const suyos = DIAS.filter((d) => ` ${normalizar(titulo)} `.includes(` ${d} `));
  return suyos.length && !suyos.includes(DIAS[dowDe(fecha)]) ? tildes(suyos[0]) : null;
}

// Todos los cultos que calzan con lo que dijo, sin preguntar nada (para contestar o para saber si alguien está en ellos).
export function todosLosQueCalzan(paso, ctx, opciones = {}) {
  const callado = { ...ctx, duda: () => null, deEstaOrden: [...ctx.deEstaOrden], creados: new Map(), fechasPendientes: new Set(), creacionPendiente: false };
  return ubicar({ ...paso, en_todos: true }, callado, opciones).eventos;
}

// Revisa por su cuenta las fechas que entendió la IA: "el viernes 27" cuando el 27 es domingo, o "los domingos de abril" con
// una fecha que no cae en domingo. No las cambia: avisa para que la persona las vea antes de tocar "Hacerlo".
export function avisosDeFecha(frase, pasos) {
  const fechas = [...new Set(pasos.flatMap((p) => [...(p.fechas || []), p.fecha_nueva]).filter(Boolean))].sort();
  const t = normalizar(frase).replace(/\b(en|por|de) la manana\b/g, " ");
  const avisos = [];
  const con = /\b(domingo|lunes|martes|miercoles|jueves|viernes|sabado)\s+(\d{1,2})\b(?!\s*(?:am|pm|y media|de la))/g;
  for (const m of t.matchAll(con)) {
    const f = fechas.find((x) => +x.slice(8) === +m[2]);
    if (f && DIAS[dowDe(f)] !== m[1]) avisos.push(`Dijiste ${tildes(m[1])} ${m[2]}, pero el ${+f.slice(8)} de ${MESES[+f.slice(5, 7) - 1]} es ${tildes(DIAS[dowDe(f)])}. Revisa la fecha.`);
  }
  const dichos = DIAS.filter((d) => new RegExp(`\\b${d}s?\\b`).test(t));
  const numeros = new Set((t.match(/\d+/g) || []).map(Number));
  if (dichos.length && !/\b(hoy|manana|ayer|anoche|anteayer)\b/.test(t)) {
    const raras = fechas.filter((f) => !dichos.includes(DIAS[dowDe(f)]) && !numeros.has(+f.slice(8)));
    if (raras.length) avisos.push(`Revisa las fechas: el ${fechasEnPalabras(raras)} no ${raras.length === 1 ? "cae" : "caen"} en ${unir(dichos.map(tildes))}.`);
  }
  return avisos;
}
const tildes = (d) => d.replace("miercoles", "miércoles").replace("sabado", "sábado");
export const sumarDias = (iso, n) => { const d = parseIsoDateLocal(iso); return isoLocal(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
