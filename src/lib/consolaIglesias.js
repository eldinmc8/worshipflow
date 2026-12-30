// Las cuentas de la consola de iglesias (Eldin, 2026-12-28), sin pantalla ni base de datos: en qué va la suscripción de cada
// iglesia, cuánto entra, qué cobros vienen y a quién hay que atender hoy. La pantalla está en components/consola/ y lo que
// lee de la base, en consolaDatos.js. Solo números y fechas de cada iglesia, nunca su contenido.
import { planesDe, SIN_PLAN } from "./planesDatos.js";
import { beneficioPorGrupo, estadoBeneficio, ofertaCorta } from "./beneficios.js";
import { diasDesde, estadoSalud, haceCuanto, ultimaActividad } from "./saludIglesia.js";
import { URL_APP, enlacePago } from "./paddle.js";
import { compararTexto } from "./orden.js";
import { resumenCupon } from "../../supabase/functions/_shared/cupones.js";

export const DIA = 86400000;
const GRACIA_DIAS = 3; // el aviso de Paddle deja el plan 3 días más allá del cobro (GRACIA_DIAS en paddle-webhook/logica.ts)
export const PRECIO_ESPECIAL = 9.99; // el de todos los beneficios
export const DIAS_PRUEBA = 14;
const DIAS_FRIA = 14; // paga y nadie la abre desde hace tanto
export const DIAS_ATENDIDO = 21; // "Listo" quita algo de Hoy; si después de esto sigue igual, vuelve a salir

// activa = tiene una suscripción viva con tarjeta (pagando o todavía en sus meses gratis).
export const ESTADOS = {
  paga: { nombre: "Paga", varias: "Pagan", color: "#1F8A73", activa: true },
  meses: { nombre: "Meses gratis", varias: "En meses gratis, con tarjeta", color: "#2F5FA8", activa: true },
  seva: { nombre: "Canceló", varias: "Cancelaron y terminan su mes", color: "#B15EA0", activa: true },
  fallo: { nombre: "No pasó el cobro", varias: "No pasó el cobro", color: "#C23B32" },
  prueba: { nombre: "En prueba", varias: "En prueba, sin tarjeta", color: "#E8821E" },
  beneficio: { nombre: "Beneficio sin activar", varias: "Beneficio sin activar", color: "#5661B3" },
  mano: { nombre: "Activado a mano", varias: "Activadas a mano", color: "#8A6D1F" },
  gratis: { nombre: "Gratis", varias: "Plan Gratis", color: "#64707F" },
  pausada: { nombre: "Pausada", varias: "Pausadas", color: "#8996A6" },
};

const ms = (f) => { const t = f ? new Date(f).getTime() : NaN; return Number.isFinite(t) ? t : null; };
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
// Precios según los planes de cada iglesia (planes_version: 1 las de antes del 2026-12-28, 2 las nuevas). Sin el dato,
// los de siempre (consolaDatos.js lo lee de la tabla iglesias; todas las de antes del 2026-12-28 son versión 1).
const versionDe = (r) => Number(r?.planes_version) || 1;
export const planDe = (id, version = 1) => planesDe(version).find((p) => p.id === id) || (id === "gratis" ? SIN_PLAN : planesDe(version)[0]);

/* ---------------- Fechas y dinero ---------------- */
export const dinero = (n) => `$${(Number(n) || 0).toFixed(2)}`;
// "5 de enero"; con el año solo si queda lejos (si no, sobra).
export const fechaLarga = (f, ahora = Date.now()) => new Date(f).toLocaleDateString("es", { day: "numeric", month: "long", ...(Math.abs(ms(f) - ahora) > 300 * DIA ? { year: "numeric" } : null) });
export const fechaDia = (f) => new Date(f).toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" });
export const mesCorto = (f) => new Date(f).toLocaleDateString("es", { month: "short" }).replace(".", "");
export const mesLargo = (f) => new Date(f).toLocaleDateString("es", { month: "long" });
export const hora = (f) => new Date(f).toLocaleTimeString("es-GT", { hour: "numeric", minute: "2-digit" });
// Días de calendario, como los cuenta la gente: algo que vence mañana en la noche es "mañana".
const medianoche = (t) => new Date(t).setHours(0, 0, 0, 0);
export const diasPara = (f, ahora = Date.now()) => Math.max(0, Math.round((medianoche(f) - medianoche(ahora)) / DIA));
export const enDias = (n) => (n <= 0 ? "hoy" : n === 1 ? "mañana" : `en ${n} días`);
// El mismo día de otro mes; si ese mes no lo tiene (31 de enero + 1 mes), su último día.
function masMeses(fecha, n) {
  const d = new Date(fecha), dia = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d;
}

/* ---------------- La suscripción de una iglesia ---------------- */
const vigente = (r, ahora) => { const v = ms(r.plan_vence); return v == null || v > ahora; };
// Con un cobro fallido Paddle deja el plan una semana. Si dura mucho más (o no tiene fecha), lo puso Eldin a mano: esa
// iglesia ya no debe nada, aunque Paddle siga intentando con la tarjeta.
const planAMano = (r) => !!r.plan && r.plan !== "gratis" && (!r.plan_vence || ms(r.plan_vence) - (ms(r.pago_evento_en) ?? 0) > 28 * DIA);
export const beneficioDe = (r, ahora = Date.now()) => estadoBeneficio({ grupo: r.grupo_beneficio, activado_en: r.beneficio_activado_en, plazo_hasta: r.beneficio_plazo_hasta }, ahora);

// Primero manda lo que dice Paddle: una iglesia con tarjeta puede seguir marcada "en prueba" y no lo está.
export function estadoSuscripcion(r, ahora = Date.now()) {
  if (r.activa === false) return "pausada";
  if (r.pago_estado === "active") return "paga";
  if (r.pago_estado === "trialing") return "meses";
  if (r.pago_estado === "cancela_al_final" && r.plan_vence && vigente(r, ahora)) return "seva";
  if (r.pago_estado === "past_due" && !planAMano(r)) return "fallo";
  if (beneficioDe(r, ahora) === "disponible") return "beneficio";
  if (r.en_prueba && r.plan !== "gratis" && vigente(r, ahora)) return "prueba";
  if (r.plan && r.plan !== "gratis" && vigente(r, ahora)) return "mano";
  return "gratis";
}
export const activa = (r, ahora = Date.now()) => !!ESTADOS[estadoSuscripcion(r, ahora)].activa;

// ¿Paddle todavía tiene viva su suscripción? Un enlace de pago nuevo le abriría una segunda: se arregla o se cambia en
// "Tu plan", dentro de la app (igual que en PlanesModal).
export const tieneSuscripcion = (r, ahora = Date.now()) => r.pago_estado === "past_due" || (["active", "trialing", "cancela_al_final"].includes(r.pago_estado) && vigente(r, ahora));

// Lo que se le cobra en esa fecha. El precio especial es del plan Iglesia mensual y termina en beneficio_precio_hasta: el
// cobro de ese mismo día ya es normal (por eso los 2 días de margen, Paddle y la app no guardan la misma hora).
export function precioEn(r, cuando = Date.now()) {
  const especial = r.beneficio_activado_en && beneficioPorGrupo(r.grupo_beneficio) && r.plan === "iglesia" && r.plan_periodo !== "anual";
  const hasta = ms(r.beneficio_precio_hasta);
  if (especial && (hasta == null || cuando < hasta - 2 * DIA)) return PRECIO_ESPECIAL;
  const p = planDe(r.plan, versionDe(r));
  return r.plan_periodo === "anual" ? p.precioAnual : p.precio;
}
export const cadaCuanto = (r) => (r.plan_periodo === "anual" ? "año" : "mes");
// Fin del periodo que ya tiene: el día del próximo cobro o, si canceló, el día que se le termina.
export const finDelPeriodo = (r) => (r.plan_vence ? ms(r.plan_vence) - GRACIA_DIAS * DIA : null);

// Lo que entra al mes hoy: solo las que ya pagan (un pago anual se reparte en 12).
export const alMes = (lista, ahora = Date.now()) => lista.filter((r) => estadoSuscripcion(r, ahora) === "paga")
  .reduce((s, r) => s + precioEn(r, ahora) / (r.plan_periodo === "anual" ? 12 : 1), 0);

// Cobros esperados mes por mes, si nadie cancela. `ya` = las que hoy pagan; `nuevas` = las que salen de sus meses gratis.
export function cobrosPorMes(lista, meses = 6, ahora = Date.now()) {
  const hoy = new Date(ahora);
  const cajas = Array.from({ length: meses }, (_, i) => ({ mes: new Date(hoy.getFullYear(), hoy.getMonth() + i, 1), ya: 0, nuevas: 0, cobros: [] }));
  const fin = new Date(hoy.getFullYear(), hoy.getMonth() + meses, 1);
  for (const r of lista) {
    const e = estadoSuscripcion(r, ahora);
    const primero = e === "paga" || e === "meses" ? finDelPeriodo(r) : null;
    if (!primero) continue;
    for (let i = 0; i < 120; i++) {
      const fecha = masMeses(primero, i * (r.plan_periodo === "anual" ? 12 : 1));
      if (fecha >= fin) break;
      if (fecha.getTime() < ahora - DIA) continue;
      const caja = cajas[(fecha.getFullYear() - hoy.getFullYear()) * 12 + fecha.getMonth() - hoy.getMonth()];
      if (!caja) continue;
      const monto = precioEn(r, fecha.getTime());
      caja[e === "paga" ? "ya" : "nuevas"] += monto;
      caja.cobros.push({ id: r.id, nombre: r.nombre, fecha, monto });
    }
  }
  cajas.forEach((c) => c.cobros.sort((a, b) => a.fecha - b.fecha));
  return cajas;
}

// En qué parte de su beneficio va: gratis → precio especial → precio normal. Vacío si no tiene uno andando.
export function fasesBeneficio(r, ahora = Date.now()) {
  const b = beneficioPorGrupo(r.grupo_beneficio);
  if (!b || !r.beneficio_activado_en || !activa(r, ahora)) return [];
  const gratis = ms(r.beneficio_gratis_hasta), precio = ms(r.beneficio_precio_hasta);
  const fases = [];
  if (b.mesesGratis && gratis) fases.push({ titulo: "Gratis", detalle: `hasta el ${fechaLarga(gratis, ahora)}`, fin: gratis });
  fases.push({ titulo: `${dinero(PRECIO_ESPECIAL)} al mes`, detalle: precio ? `hasta el ${fechaLarga(precio, ahora)}` : "para siempre", fin: precio });
  if (precio) fases.push({ titulo: `${dinero(planDe("iglesia", versionDe(r)).precio)} al mes`, detalle: "después", fin: null });
  const actual = fases.findIndex((f) => !f.fin || ahora < f.fin);
  return fases.map((f, i) => ({ titulo: f.titulo, detalle: f.detalle, actual: i === actual, hecha: i < actual }));
}

// Lo que dice la tarjeta de la suscripción: lo principal en grande y una línea que lo explica.
export function resumenSuscripcion(r, ahora = Date.now()) {
  const e = estadoSuscripcion(r, ahora);
  const cobro = finDelPeriodo(r), vence = r.plan_vence ? fechaLarga(r.plan_vence, ahora) : "";
  const atrasado = cobro && cobro < ahora - DIA ? `Debía cobrarse el ${fechaLarga(cobro, ahora)}. Revísala en Paddle` : "";
  if (e === "paga") return [`${dinero(precioEn(r, ahora))} al ${cadaCuanto(r)}`, atrasado || (cobro ? `Próximo cobro: ${fechaDia(cobro)}, ${enDias(diasPara(cobro, ahora))}` : "Sin fecha del próximo cobro")];
  if (e === "meses") return ["Todavía no paga", atrasado || (cobro ? `Tiene tarjeta. Primer cobro de ${dinero(precioEn(r, cobro))} el ${fechaLarga(cobro, ahora)}` : "Tiene tarjeta")];
  if (e === "seva") { const d = diasPara(cobro ?? ahora, ahora); return [d === 0 ? "Termina hoy" : d === 1 ? "Termina mañana" : `Termina en ${d} días`, `Canceló. El ${fechaLarga(cobro ?? ahora, ahora)} pasa a Gratis`]; }
  if (e === "fallo") return ["No pasó el cobro", vigente(r, ahora) && vence ? `Paddle lo vuelve a intentar. Si no pasa, queda en Gratis el ${vence}` : "Ya quedó en Gratis. Si paga, su plan regresa solo"];
  if (e === "prueba") { const d = diasPara(r.plan_vence ?? ahora, ahora); return [d === 0 ? "Su prueba termina hoy" : d === 1 ? "Su prueba termina mañana" : `Quedan ${d} días de prueba`, vence ? `Sin tarjeta. El ${vence} pasa a Gratis` : "Sin tarjeta"]; }
  if (e === "beneficio") return [`${ofertaCorta(beneficioPorGrupo(r.grupo_beneficio))} sin activar`, r.beneficio_plazo_hasta ? `Puede activarlo hasta el ${fechaLarga(r.beneficio_plazo_hasta, ahora)} a las ${hora(r.beneficio_plazo_hasta)}` : "Puede activarlo cuando quiera"];
  if (e === "mano") return [`Plan ${planDe(r.plan, versionDe(r)).nombre}`, vence ? `Lo activaste tú, hasta el ${vence}` : "Lo activaste tú, sin fecha de fin"];
  if (e === "pausada") return ["Pausada", "Nadie de esta iglesia puede entrar"];
  // Gratis: por qué quedó ahí.
  if (r.pago_estado === "canceled") return ["Plan Gratis", vence ? `Canceló su plan el ${vence}` : "Canceló su plan"];
  if (beneficioDe(r, ahora) === "vencido") return ["Plan Gratis", `Tenía ${ofertaCorta(beneficioPorGrupo(r.grupo_beneficio))} y venció el ${fechaLarga(r.beneficio_plazo_hasta, ahora)} sin activarlo`];
  if (r.en_prueba && vence) return ["Plan Gratis", `Su prueba terminó el ${vence}`];
  return ["Plan Gratis", r.prueba_usada ? "Su prueba ya terminó" : "No ha tenido un plan de pago"];
}

// "Paga $29.99 al mes", "En prueba · quedan 2 días"…: la etiqueta de cada iglesia en la lista.
export function detalleEstado(r, ahora = Date.now()) {
  const e = estadoSuscripcion(r, ahora);
  if (e === "paga") return `Paga ${dinero(precioEn(r, ahora))} al ${cadaCuanto(r)}`;
  if (e === "meses" && r.plan_vence) return `Meses gratis · cobra el ${fechaLarga(finDelPeriodo(r), ahora)}`;
  if (e === "seva") return `Canceló · termina el ${fechaLarga(finDelPeriodo(r) ?? ahora, ahora)}`;
  if (e === "prueba" && r.plan_vence) { const d = diasPara(r.plan_vence, ahora); return `En prueba · ${d === 0 ? "termina hoy" : d === 1 ? "queda 1 día" : `quedan ${d} días`}`; }
  if (e === "beneficio" && r.beneficio_plazo_hasta) return `Beneficio sin activar · vence ${enDias(diasPara(r.beneficio_plazo_hasta, ahora))}`;
  if (e === "mano") return `Plan ${planDe(r.plan, versionDe(r)).nombre}, activado a mano`;
  return ESTADOS[e].nombre;
}

/* ---------------- Cómo la usan ---------------- */
export const proyecto = (r) => !!r.ultima_transmision;
export const diasSinUso = (r, ahora = Date.now()) => diasDesde(ultimaActividad(r), ahora);
export const sinUso = (r, ahora = Date.now()) => ["dormida", "bajando"].includes(estadoSalud(r, ahora));
// Sin el SQL 20261228000000 solo se sabe cuándo iniciaron sesión, no cuándo abrieron la app: se dice como es.
export const laAbrio = (r, cuando) => (cuando ? `${r?.uso_real ? "la abrió" : "entró"} ${cuando}` : "todavía no entra");

export function uso(r, ahora = Date.now()) {
  if (r.en_vivo) return `En vivo: ${r.en_vivo.titulo}`;
  const gente = plural(r.usuarios ?? 0, "persona", "personas");
  if (sinUso(r, ahora)) { const u = ultimaActividad(r); return u ? `Nadie la usa desde ${haceCuanto(u, ahora)}` : "Nadie ha entrado todavía"; }
  return proyecto(r) ? `Proyectó ${haceCuanto(r.ultima_transmision, ahora)} · ${gente}` : `No ha proyectado · ${gente}`;
}

/* ---------------- Hoy: lo que hay que atender ---------------- */
// "Listo" se guarda con la fecha que lo provocó: si después se le vence otra cosa (le diste más días), vuelve a salir.
const LIMITE = { beneficio: (r) => r.beneficio_plazo_hasta, prueba: (r) => r.plan_vence, seva: (r) => r.plan_vence };
const claveDe = (grupo, r) => [grupo, r.id, ...(LIMITE[grupo] ? [String(LIMITE[grupo](r)).slice(0, 10)] : [])].join(":");

// De lo más urgente a lo menos. Un beneficio que ya venció no sale: ya no hay nada que activar (Eldin, 2026-12-28: "no
// demos prórroga"; quien la quiera dar la tiene en la ficha de la iglesia).
export function pendientes(lista, opiniones = [], ahora = Date.now()) {
  const est = new Map(lista.map((r) => [r.id, estadoSuscripcion(r, ahora)]));
  const de = (fn, fecha) => lista.filter(fn).sort((a, b) => (fecha ? (ms(fecha(a)) ?? 0) - (ms(fecha(b)) ?? 0) : 0) || compararTexto(a.nombre, b.nombre));
  const es = (r, ...estados) => estados.includes(est.get(r.id));
  const grupos = [
    { id: "fallo", titulo: "No pasó el cobro", items: de((r) => es(r, "fallo"), (r) => r.pago_evento_en).reverse() },
    { id: "beneficio", titulo: "Se les vence el beneficio", items: de((r) => es(r, "beneficio") && r.beneficio_plazo_hasta && diasPara(r.beneficio_plazo_hasta, ahora) <= 5, (r) => r.beneficio_plazo_hasta) },
    { id: "prueba", titulo: "Se les acaba la prueba", items: de((r) => es(r, "prueba") && r.plan_vence && diasPara(r.plan_vence, ahora) <= 3, (r) => r.plan_vence) },
    { id: "seva", titulo: "Cancelaron", items: de((r) => es(r, "seva"), (r) => r.plan_vence) },
    { id: "fria", titulo: "Pagan y dejaron de usarla", items: de((r) => r.uso_real && es(r, "paga", "meses") && (diasSinUso(r, ahora) ?? 99) >= DIAS_FRIA, ultimaActividad) },
    { id: "nueva", titulo: "Nuevas que no han proyectado", items: de((r) => es(r, "prueba") && !proyecto(r) && (diasDesde(r.creada, ahora) ?? 99) <= 10 && diasPara(r.plan_vence ?? ahora, ahora) > 3, (r) => r.creada).reverse() },
  ].map((g) => ({ ...g, items: g.items.map((r) => ({ clave: claveDe(g.id, r), r })) }));
  const porId = new Map(lista.map((r) => [r.id, r]));
  grupos.push({ id: "opinion", titulo: "Opiniones por aprobar", items: opiniones.filter(porAprobar).map((o) => ({ clave: `opinion:${o.id}`, o, r: porId.get(o.iglesia_id) || null })) });
  return grupos.filter((g) => g.items.length);
}
// Solo se puede publicar la que dio permiso y dice algo.
export const porAprobar = (o) => o.estado === "pendiente" && !!o.permite_publicar;

// Quita lo que ya se marcó "Listo" hace poco. `atendidos` = { clave: cuándo (ms) }.
export const sinAtendidos = (grupos, atendidos, ahora = Date.now()) => grupos
  .map((g) => ({ ...g, items: g.items.filter((it) => !(ahora - (atendidos[it.clave] ?? 0) < DIAS_ATENDIDO * DIA)) }))
  .filter((g) => g.items.length);

// Las dos líneas de cada tarjeta de Hoy.
export function razon(grupo, r, ahora = Date.now()) {
  if (grupo === "fallo") return [`${precioEn(r, ahora) ? `${dinero(precioEn(r, ahora))} al ${cadaCuanto(r)}, falló` : "Falló"} ${haceCuanto(r.pago_evento_en, ahora)}`, vigente(r, ahora) && r.plan_vence ? `Si no paga, pasa a Gratis el ${fechaLarga(r.plan_vence, ahora)}` : "Ya quedó en Gratis"];
  if (grupo === "beneficio") return [`${ofertaCorta(beneficioPorGrupo(r.grupo_beneficio))} sin activar`, `Vence ${enDias(diasPara(r.beneficio_plazo_hasta, ahora))} a las ${hora(r.beneficio_plazo_hasta)}`];
  if (grupo === "prueba") return [`Termina ${enDias(diasPara(r.plan_vence, ahora))}`, r.transmisiones_30d ? `Proyectó ${plural(r.transmisiones_30d, "culto", "cultos")} en la prueba` : "No ha proyectado"];
  if (grupo === "seva") return [`Termina el ${fechaLarga(finDelPeriodo(r) ?? ahora, ahora)}`, r.en_prueba ? "Canceló en sus meses gratis" : `Pagaba ${dinero(precioEn(r, ahora))} al ${cadaCuanto(r)}`];
  if (grupo === "fria") return [estadoSuscripcion(r, ahora) === "meses" ? "Está en sus meses gratis, con tarjeta" : `Paga ${dinero(precioEn(r, ahora))} al ${cadaCuanto(r)}`, ultimaActividad(r) ? `Nadie la usa desde ${haceCuanto(ultimaActividad(r), ahora)}` : "Nadie ha entrado todavía"];
  if (grupo === "nueva") return [`Creada ${haceCuanto(r.creada, ahora)}${r.ayuda_enviada_en ? ", ya recibió el correo de ayuda" : ""}`, `${plural(r.usuarios ?? 0, "persona", "personas")}, ${plural(r.canciones_propias ?? 0, "canción propia", "canciones propias")}`];
  return ["", ""];
}

/* ---------------- La lista de iglesias ---------------- */
export const FILTROS = [
  { id: "todas", nombre: "Todas", fn: () => true },
  { id: "activas", nombre: "Suscripción activa", fn: (r) => activa(r) },
  ...["prueba", "fallo", "beneficio", "gratis"].map((e) => ({ id: e, nombre: ESTADOS[e].nombre, fn: (r) => estadoSuscripcion(r) === e })),
  { id: "sinuso", nombre: "Sin uso", fn: (r) => sinUso(r) },
  { id: "vivo", nombre: "En vivo", fn: (r) => !!r.en_vivo },
];
export const filtroDe = (id) => FILTROS.find((f) => f.id === id) || (ESTADOS[id] ? { id, nombre: ESTADOS[id].nombre, fn: (r) => estadoSuscripcion(r) === id } : FILTROS[0]);
export const plano = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export const ORDENES = [["nombre", "De la A a la Z"], ["uso", "Último uso"], ["nuevas", "Más nuevas"]];

// Busca por iglesia, persona, correo o teléfono, sin importar tildes. `r.buscar` ya viene en plano (consolaDatos.js).
export function filtrar(lista, { filtro = "todas", busqueda = "", orden = "nombre" } = {}) {
  const palabras = plano(busqueda).split(/\s+/).filter(Boolean);
  const nombre = (a, b) => compararTexto(a.nombre, b.nombre);
  const mas = (campo) => (a, b) => (ms(campo(b)) ?? 0) - (ms(campo(a)) ?? 0) || nombre(a, b);
  return lista.filter(filtroDe(filtro).fn).filter((r) => palabras.every((p) => (r.buscar ?? plano(r.nombre)).includes(p)))
    .sort(orden === "uso" ? mas(ultimaActividad) : orden === "nuevas" ? mas((r) => r.creada) : nombre);
}

/* ---------------- Mensajes ya escritos (se pueden cambiar antes de mandarlos) ---------------- */
export const primerNombre = (t) => String(t || "").trim().split(/\s+/)[0] || "";
const hola = (n) => `Hola${n ? ` ${n}` : ""}, soy Eldin, de WorshipFlow.`;
export const ENLACE_TU_PLAN = `${URL_APP}?planes=1`; // abre "Tu plan" en la app: ahí se arregla el pago, se cambia o se cancela

export const MENSAJES = [
  { id: "ayuda", nombre: "Primer culto", asunto: "¿Te ayudo con tu primer culto en WorshipFlow?", texto: (n, r) => `${hola(n)} Vi que crearon "${r.nombre}" en la app. ¿Te ayudo a preparar tu primer culto? Si me mandas la lista de tus canciones, te ayudo a cargarlas.` },
  { id: "prueba", nombre: "Se acaba la prueba", solo: "prueba", asunto: "Tu prueba de WorshipFlow", texto: (n, r) => `${hola(n)} La prueba de "${r.nombre}" termina ${r.plan_vence ? enDias(diasPara(r.plan_vence)) : "pronto"}. ¿Cómo les ha ido? Para seguir con todo abierto, el plan se activa aquí, es un minuto:\n${enlaceDeCobro(r)}\n¿Te ayudo con algo?` },
  { id: "beneficio", nombre: "Vence el beneficio", solo: "beneficio", asunto: "Tu beneficio de WorshipFlow", texto: (n, r) => `${hola(n)} "${r.nombre}" tiene guardado un beneficio de ${ofertaCorta(beneficioPorGrupo(r.grupo_beneficio))} del plan Iglesia, pero vence ${r.beneficio_plazo_hasta ? enDias(diasPara(r.beneficio_plazo_hasta)) : "pronto"}. Se activa aquí, es un minuto:\n${enlaceDeCobro(r)}\n¿Te ayudo?` },
  { id: "fallo", nombre: "No pasó el cobro", solo: "fallo", asunto: "Tu pago de WorshipFlow no pasó", texto: (n, r) => `${hola(n)} El último cobro de "${r.nombre}" no pasó; casi siempre es la tarjeta o el banco. Se arregla aquí, en «Arreglar mi pago»:\n${ENLACE_TU_PLAN}\n¿Te ayudo?` },
  { id: "seva", nombre: "Canceló", solo: "seva", asunto: "¿Qué les faltó en WorshipFlow?", texto: (n, r) => `${hola(n)} Vi que "${r.nombre}" canceló su plan. ¿Me cuentas qué les faltó? Me sirve mucho para mejorar la app.` },
  { id: "fria", nombre: "Hace días no la usan", asunto: "¿Todo bien con WorshipFlow?", texto: (n, r) => `${hola(n)} Hace días que no usan la app en "${r.nombre}". ¿Se les complicó algo? Si quieres lo vemos juntos por aquí.` },
  { id: "saludo", nombre: "Saludar", asunto: "¿Cómo les va con WorshipFlow?", texto: (n, r) => `${hola(n)} ¿Cómo les va con la app en "${r.nombre}"? ¿Hay algo que les gustaría que tuviera?` },
];
// Los que le tocan a esta iglesia, con el más útil primero.
export function mensajesPara(r, ahora = Date.now()) {
  const e = estadoSuscripcion(r, ahora), primero = mensajeSugerido(r, ahora);
  return MENSAJES.filter((m) => !m.solo || m.solo === e).sort((a, b) => (b.id === primero) - (a.id === primero));
}
export function mensajeSugerido(r, ahora = Date.now()) {
  const e = estadoSuscripcion(r, ahora);
  if (e === "fallo" || e === "seva" || e === "beneficio") return e;
  if (e === "prueba" && r.plan_vence && diasPara(r.plan_vence, ahora) <= 3) return "prueba";
  if (!proyecto(r) && (diasDesde(r.creada, ahora) ?? 99) <= 30) return "ayuda";
  if ((diasSinUso(r, ahora) ?? 99) >= DIAS_FRIA) return "fria";
  return proyecto(r) ? "saludo" : "ayuda";
}

// El enlace que le toca: con suscripción viva, "Tu plan" dentro de la app; con beneficio guardado, el que lo activa; si no,
// el pago del plan elegido.
// `cupon` (opcional, solo con el pago normal): el enlace lleva su código puesto (?codigo=, ver leerPedidoPago).
export function enlaceDeCobro(r, { plan = "iglesia", anual = false, cupon = null } = {}, ahora = Date.now()) {
  if (tieneSuscripcion(r, ahora)) return ENLACE_TU_PLAN;
  if (beneficioDe(r, ahora) === "disponible") return enlacePago({ beneficio: true, iglesiaId: r.id });
  const enlace = enlacePago({ plan, anual, iglesiaId: r.id, version: versionDe(r) });
  return cupon?.codigo ? `${enlace}&codigo=${encodeURIComponent(cupon.codigo)}` : enlace;
}
// Lo que va a pagar quien abra ese enlace (vacío si es "Tu plan": ahí elige).
export function precioDelEnlace(r, { plan = "iglesia", anual = false, cupon = null } = {}, ahora = Date.now()) {
  if (tieneSuscripcion(r, ahora)) return "";
  const b = beneficioDe(r, ahora) === "disponible" ? beneficioPorGrupo(r.grupo_beneficio) : null;
  const normal = `${dinero(planDe("iglesia", versionDe(r)).precio)} al mes`, especial = `${dinero(PRECIO_ESPECIAL)} al mes`;
  if (b && !b.mesesGratis) return `${especial} por ${b.mesesPrecio} meses, luego ${normal}`;
  if (b) return b.mesesPrecio == null ? `${ofertaCorta(b)}, luego ${especial}` : `${ofertaCorta(b)}, ${b.mesesPrecio} meses a ${especial} y luego ${normal}`;
  const p = planDe(plan, versionDe(r));
  const precio = anual ? `${dinero(p.precioAnual)} al año` : `${dinero(p.precio)} al mes`;
  return cupon?.codigo ? `${precio}, con ${resumenCupon(cupon)}` : precio;
}
export function mensajeDeCobro(n, r, elegido, ahora = Date.now()) {
  const enlace = enlaceDeCobro(r, elegido, ahora);
  if (r.pago_estado === "past_due") return MENSAJES.find((m) => m.id === "fallo").texto(n, r);
  if (tieneSuscripcion(r, ahora)) return `${hola(n)} Aquí ves el plan de "${r.nombre}" y puedes cambiarlo o cambiar tu tarjeta:\n${enlace}\nCualquier duda, aquí estoy.`;
  if (beneficioDe(r, ahora) === "disponible") return `${hola(n)} Con este enlace activas el beneficio de "${r.nombre}" (${precioDelEnlace(r, elegido, ahora)}):\n${enlace}\nSe activa al momento. Cualquier duda, aquí estoy.`;
  return `${hola(n)} Con este enlace activas el plan ${planDe(elegido?.plan || "iglesia", versionDe(r)).nombre} de "${r.nombre}" (${precioDelEnlace(r, elegido, ahora)}):\n${enlace}\nSe paga con tarjeta y se activa al momento. Cualquier duda, aquí estoy.`;
}

/* ---------------- Cambios que se hacen a mano ---------------- */
// Qué se puede alargar con "Dar más días": la prueba (también si ya terminó) o el plan que tiene. null si Paddle lleva la
// cuenta o si no tiene fecha de fin.
export function queAlargar(r, ahora = Date.now()) {
  const e = estadoSuscripcion(r, ahora);
  if (["paga", "meses", "seva", "pausada", "beneficio"].includes(e) || (e === "mano" && !r.plan_vence)) return null;
  return e === "prueba" || e === "gratis" ? "prueba" : "plan";
}
// El plan que tendrá esos días. Con un beneficio, si el cobro falla Paddle la deja en Gratis de una vez: se le devuelve Iglesia.
export const planQueAlarga = (r) => (r.plan && r.plan !== "gratis" ? r.plan : "iglesia");
// La prórroga es aparte: vuelve a abrir (o alarga) el plazo para activar el beneficio que tiene guardado.
export const puedeProrroga = (r, ahora = Date.now()) => r.activa !== false && ["disponible", "vencido"].includes(beneficioDe(r, ahora)) && !!r.beneficio_plazo_hasta && !tieneSuscripcion(r, ahora);

// Las columnas que cambian al dar `dias` más, hasta el final de ese día.
const finDelDia = (t) => { const d = new Date(t); d.setHours(23, 59, 59, 0); return d.toISOString(); };
export function alargar(r, dias, { prorroga = false } = {}, ahora = Date.now()) {
  const hasta = finDelDia(Math.max(ahora, ms(prorroga ? r.beneficio_plazo_hasta : r.plan_vence) ?? 0) + dias * DIA);
  if (!prorroga) return { hasta, cambios: queAlargar(r, ahora) === "prueba" ? { plan: "iglesia", en_prueba: true, plan_vence: hasta } : { ...(planQueAlarga(r) !== r.plan ? { plan: planQueAlarga(r) } : null), plan_vence: hasta } };
  // Las fundadoras tienen el plan Iglesia abierto mientras lo activan: su plan termina junto con el plazo.
  const juntos = r.plan !== "gratis" && !r.en_prueba && r.plan_vence && Math.abs(ms(r.plan_vence) - ms(r.beneficio_plazo_hasta)) < DIA;
  return { hasta, cambios: { beneficio_plazo_hasta: hasta, ...(juntos ? { plan_vence: hasta } : null) } };
}
