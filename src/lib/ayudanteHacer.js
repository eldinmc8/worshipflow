// Asistente "¿Qué hago por ti?": hace lo que la persona aprobó con "Hacerlo" y sabe deshacerlo. Los cambios vienen de
// resolver() (ayudante.js) y se guardan con las mismas funciones de la app, que llegan en `manos` (PrototipoWorshipFlow.jsx):
//   eventos() · la lista al momento, con las plantillas          hoy · "YYYY-MM-DD"          idNuevo()
//   crear(plantilla, { fechas: [{ date, title }], hora, location }) → { eventos: [los que se guardaron] }
//   guardar(id, { worshipRoles, serviceOrder, datos }) → true si la base lo guardó
//   borrar(id) → true si se borró          conCancion(orden, songId, tono) → el orden con ese canto en su bloque
//   avisar(usuarioId, { titulo, cuerpo, eventoId })
// Cada cambio se anota paso a paso (por id, no como una foto del culto) para que "Deshacer" quite solo eso y respete lo que
// otra persona haya cambiado mientras tanto.
import { normalizar } from "./busqueda.js";
import { compareByDay } from "./dates.js";
import { resumenRango } from "./publicarVarias.js";
import { armadoDe, unir } from "./ayudanteEventos.js";

const LISTA = { rol: "worshipRoles", bloque: "serviceOrder" };
const GENTE = { rol: "members", bloque: "encargados" };
const nombreDe = (x) => x.name ?? x.title ?? "";

// ---------------- Un culto y lo que se le hace ----------------
// culto: { worshipRoles, serviceOrder, datos }. Cada función anota en `pasos` lo que hizo, para poder regresarlo.
const lugarDe = (culto, { tipo, id }) => culto[LISTA[tipo]].find((x) => x.id === id);
const conGente = (culto, { tipo, id }, fn) => { culto[LISTA[tipo]] = culto[LISTA[tipo]].map((x) => (x.id === id ? { ...x, [GENTE[tipo]]: fn(x[GENTE[tipo]] || []) } : x)); };

function sacar(culto, lugar, miembroId, pasos) {
  const donde = lugarDe(culto, lugar);
  const gente = donde?.[GENTE[lugar.tipo]] || [];
  const indice = gente.findIndex((m) => m.id === miembroId);
  if (indice < 0) return;
  conGente(culto, lugar, (g) => g.filter((m) => m.id !== miembroId));
  pasos.push({ que: "salio", lugar, puesto: nombreDe(donde), indice, quien: gente[indice] });
}

function aplicar(culto, cambios, manos) {
  const pasos = [];
  const faltaron = [];
  for (const c of cambios) {
    if (c.tipo === "poner") {
      const { tipo, id, nombre, nuevo, predica } = c.puesto;
      const lista = culto[LISTA[tipo]];
      const mismo = (x) => normalizar(nombreDe(x)) === normalizar(nombre) && (tipo === "rol" || x.type === "seccion");
      let donde = lista.find((x) => x.id === id) || lista.find(mismo);
      if (!donde && !nuevo) { faltaron.push(nombre); continue; }
      if (!donde) {
        donde = tipo === "rol" ? { id: manos.idNuevo(), name: nombre, members: [] } : { id: manos.idNuevo(), type: "seccion", title: nombre, description: "", ministryId: null, encargados: [] };
        culto[LISTA[tipo]] = [...lista, donde];
        pasos.push({ que: "lugarNuevo", lugar: { tipo, id: donde.id } });
      }
      const lugar = { tipo, id: donde.id };
      const antes = donde[GENTE[tipo]] || [];
      const primero = antes.findIndex((m) => c.salen.includes(m.id));
      c.salen.forEach((m) => sacar(culto, lugar, m, pasos));
      if (c.persona && !antes.some((m) => m.usuarioId === c.persona.id)) {
        const quien = { id: manos.idNuevo(), n: c.persona.nombre, usuarioId: c.persona.id, status: "pendiente", lead: false };
        conGente(culto, lugar, (g) => (primero < 0 ? [...g, quien] : [...g.slice(0, primero), quien, ...g.slice(primero)]));
        pasos.push({ que: "entro", lugar, puesto: nombreDe(donde), predica: !!predica, quien });
      }
    } else if (c.tipo === "quitar") {
      c.de.forEach((d) => d.miembros.forEach((m) => sacar(culto, { tipo: d.tipo, id: d.id }, m, pasos)));
    } else if (c.tipo === "cancion") {
      const eran = new Set(culto.serviceOrder.map((it) => it.id));
      culto.serviceOrder = manos.conCancion(culto.serviceOrder, c.songId, c.tono);
      culto.serviceOrder.filter((it) => !eran.has(it.id)).forEach((it) => pasos.push(it.type === "seccion" ? { que: "lugarNuevo", lugar: { tipo: "bloque", id: it.id } } : { que: "canto", id: it.id }));
    } else if (c.tipo === "quitarCancion") {
      c.items.forEach((id) => {
        const indice = culto.serviceOrder.findIndex((it) => it.id === id);
        if (indice < 0) return;
        pasos.push({ que: "cantoFuera", indice, item: culto.serviceOrder[indice] });
        culto.serviceOrder = culto.serviceOrder.filter((it) => it.id !== id);
      });
    } else if (c.tipo === "tono") {
      const it = culto.serviceOrder.find((x) => x.id === c.item);
      if (!it) { faltaron.push("esa canción"); continue; }
      pasos.push({ que: "tono", id: it.id, antes: it.keyOverride ?? null, despues: c.tono });
      culto.serviceOrder = culto.serviceOrder.map((x) => (x.id === it.id ? { ...x, keyOverride: c.tono } : x));
    } else if (c.tipo === "datos") {
      pasos.push({ que: "datos", antes: culto.datos, despues: c.datos });
      culto.datos = c.datos;
    }
  }
  return { pasos, faltaron };
}

// Lo contrario de cada paso, del último al primero y sobre el culto como está AHORA. Lo que ya no se puede regresar (alguien
// borró ese puesto o le cambió la hora después) se deja como está.
function regresar(culto, pasos) {
  const vuelta = [];
  for (const p of [...pasos].reverse()) {
    if (p.que === "entro") sacar(culto, p.lugar, p.quien.id, vuelta);
    else if (p.que === "salio") {
      const gente = lugarDe(culto, p.lugar)?.[GENTE[p.lugar.tipo]];
      if (!gente || gente.some((m) => m.id === p.quien.id || (m.usuarioId && m.usuarioId === p.quien.usuarioId))) continue;
      conGente(culto, p.lugar, (g) => [...g.slice(0, p.indice), p.quien, ...g.slice(p.indice)]);
      vuelta.push({ que: "entro", lugar: p.lugar, puesto: p.puesto, quien: p.quien });
    } else if (p.que === "lugarNuevo") {
      const lista = culto[LISTA[p.lugar.tipo]], i = lista.findIndex((x) => x.id === p.lugar.id);
      const vacio = i >= 0 && !(lista[i][GENTE[p.lugar.tipo]] || []).length && (p.lugar.tipo === "rol" || !lista[i + 1] || lista[i + 1].type === "seccion");
      if (vacio) culto[LISTA[p.lugar.tipo]] = lista.filter((x) => x.id !== p.lugar.id);
    } else if (p.que === "canto") culto.serviceOrder = culto.serviceOrder.filter((it) => it.id !== p.id);
    else if (p.que === "cantoFuera") { if (!culto.serviceOrder.some((it) => it.id === p.item.id)) culto.serviceOrder = [...culto.serviceOrder.slice(0, p.indice), p.item, ...culto.serviceOrder.slice(p.indice)]; }
    else if (p.que === "tono") culto.serviceOrder = culto.serviceOrder.map((it) => (it.id === p.id && (it.keyOverride ?? null) === p.despues ? { ...it, keyOverride: p.antes } : it));
    else if (p.que === "datos" && iguales(culto.datos, p.despues)) culto.datos = p.antes;
  }
  return vuelta;
}

const datosDe = (ev) => ({ title: ev.title, dateLabel: ev.dateLabel || "", date: ev.date || null, hora: ev.hora ? String(ev.hora).slice(0, 5) : null, location: ev.location || "" });
const iguales = (a, b) => ["title", "date", "hora", "location"].every((k) => (a[k] || "") === (b[k] || ""));
const copia = (ev) => ({ worshipRoles: ev.worshipRoles || [], serviceOrder: ev.serviceOrder || [], datos: datosDe(ev) });
// Solo lo que de verdad cambió: así no se vuelve a guardar el setlist por mover a alguien del equipo.
const porGuardar = (ev, culto) => ({
  ...(culto.worshipRoles !== (ev.worshipRoles || culto.worshipRoles) || (!ev.worshipRoles && culto.worshipRoles.length) ? { worshipRoles: culto.worshipRoles } : {}),
  ...(culto.serviceOrder !== (ev.serviceOrder || culto.serviceOrder) || (!ev.serviceOrder && culto.serviceOrder.length) ? { serviceOrder: culto.serviceOrder } : {}),
  ...(iguales(datosDe(ev), culto.datos) ? {} : { datos: culto.datos }),
});
// De a tres para no saturar la conexión (igual que "Publicar en varias fechas").
async function deATres(lista, fn) {
  const cola = [...lista];
  await Promise.all([1, 2, 3].map(async () => { while (cola.length) await fn(cola.shift()); }));
}

// ---------------- Avisos ----------------
// Uno por persona, aunque la hayan puesto en veinte cultos. A quien ya había dicho que no puede no se le avisa que salió.
// movidas: [{ quien: { usuarioId, status }, evento, puesto, tipo, predica, entra }]
export function avisosDe(movidas, hoy) {
  const porPersona = new Map();
  movidas.forEach((m) => {
    if (!m.quien.usuarioId || (m.evento.date && m.evento.date < hoy) || (!m.entra && m.quien.status === "rechazado")) return;
    const k = `${m.quien.usuarioId}|${m.entra}`;
    if (!porPersona.has(k)) porPersona.set(k, []);
    porPersona.get(k).push(m);
  });
  return [...porPersona.values()].map((suyas) => {
    const [{ quien, entra }] = suyas;
    const eventos = [...new Map(suyas.map((m) => [m.evento.id, m.evento])).values()].sort(compareByDay);
    const puestosEn = (ev) => [...new Set(suyas.filter((m) => m.evento.id === ev.id).map((m) => m.puesto))];
    const puestos = puestosEn(eventos[0]), una = eventos.length === 1;
    const mismos = eventos.every((ev) => puestosEn(ev).join("|") === puestos.join("|"));
    const varios = `${eventos.length} servicios, ${resumenRango(eventos.map((e) => e.date))}`;
    const soloEquipo = suyas.every((m) => m.tipo === "rol");
    return {
      usuarioId: quien.usuarioId, eventoId: eventos[0].id,
      titulo: entra ? "Se te ha asignado" : soloEquipo ? "Te quitaron del equipo de alabanza" : "Te quitaron un encargo",
      cuerpo: entra
        ? `${una || mismos ? `Para ${unir(puestos.map((p) => `"${p}"`))} en` : "En"} ${una ? `"${eventos[0].title}".` : `${varios}. Entra a Eventos para confirmar.`}${una && suyas.some((m) => m.predica) ? " Entra al evento y toca \"Agregar bosquejo\" para preparar tu mensaje." : ""}`
        : `${soloEquipo ? "Ya no estás en el equipo de alabanza de" : "Ya no tienes un encargo en"} ${una ? `"${eventos[0].title}".` : `${varios}.`}`,
    };
  });
}
const movidasDe = (pasos, evento) => pasos.filter((p) => p.que === "entro" || p.que === "salio").map((p) => ({ quien: p.quien, evento, puesto: p.puesto, tipo: p.lugar.tipo, predica: p.predica, entra: p.que === "entro" }));
const avisar = (movidas, manos) => avisosDe(movidas, manos.hoy).forEach(({ usuarioId, ...aviso }) => manos.avisar(usuarioId, aviso));

// ---------------- Hacerlo ----------------
// Devuelve { hechos, fallas, registro }: cuántos cultos cambió, qué no se pudo guardar (en palabras) y lo que necesita
// deshacer(). Si algo falla, lo demás sí queda hecho.
export async function hacer(cambios, manos) {
  const registro = { creados: [], cambiados: [] };
  const fallas = [], movidas = [];
  const deEse = (id) => cambios.filter((c) => c.tipo !== "crear" && c.evento === id);
  const todos = manos.eventos();

  // Los cultos nuevos se guardan ya con su gente y sus cantos: los que llevan lo mismo, juntos.
  const grupos = new Map();
  cambios.filter((c) => c.tipo === "crear").forEach((c) => {
    const lleva = deEse(c.clave).map(({ evento: _evento, ...resto }) => resto);
    const k = JSON.stringify([c.plantillaId, c.hora, c.lugar, c.grupoId, lleva]);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(c);
  });
  for (const suyos of grupos.values()) {
    const [c] = suyos;
    const plantilla = todos.find((e) => e.id === c.plantillaId) || { title: c.titulo };
    const culto = { ...armadoDe(plantilla), datos: {} };
    aplicar(culto, deEse(c.clave), manos).faltaron.forEach((que) => fallas.push(`${que} en ${c.titulo}`));
    const { eventos } = await manos.crear({ ...plantilla, ministryId: c.grupoId, worshipRoles: culto.worshipRoles, serviceOrder: culto.serviceOrder }, { fechas: suyos.map((x) => ({ date: x.fecha, title: x.titulo })), hora: c.hora, location: c.lugar });
    suyos.filter((x) => !eventos.some((e) => e.date === x.fecha)).forEach((x) => fallas.push(x.titulo));
    eventos.forEach((ev) => {
      registro.creados.push({ id: ev.id, huella: huellaDe(ev) });
      ev.worshipRoles.forEach((r) => r.members.forEach((quien) => movidas.push({ quien, evento: ev, puesto: r.name, tipo: "rol", entra: true })));
      ev.serviceOrder.forEach((it) => (it.encargados || []).forEach((quien) => movidas.push({ quien, evento: ev, puesto: it.title || "un encargo", tipo: "bloque", predica: deEse(c.clave).some((x) => x.puesto?.predica && x.puesto.nombre === it.title), entra: true })));
    });
  }

  // Los que ya existen: un solo guardado por culto.
  const existentes = [...new Set(cambios.filter((c) => c.tipo !== "crear" && !cambios.some((n) => n.tipo === "crear" && n.clave === c.evento)).map((c) => c.evento))];
  await deATres(existentes, async (id) => {
    const ev = manos.eventos().find((e) => e.id === id);
    if (!ev) { fallas.push("un culto que ya no existe"); return; }
    const culto = copia(ev);
    const { pasos, faltaron } = aplicar(culto, deEse(id), manos);
    faltaron.forEach((que) => fallas.push(`${que} en ${ev.title}`));
    if (!pasos.length) return;
    if (!(await manos.guardar(id, porGuardar(ev, culto)))) { fallas.push(ev.title); return; }
    registro.cambiados.push({ id, pasos });
    movidas.push(...movidasDe(pasos, { ...ev, ...culto.datos }));
  });
  avisar(movidas, manos);
  return { hechos: registro.creados.length + registro.cambiados.length, fallas, registro };
}

// Para saber si alguien ya trabajó en un culto recién creado: sus momentos, sus cantos y su gente (no sus confirmaciones).
const huellaDe = (ev) => [...ev.serviceOrder.flatMap((it) => [it.id, ...(it.encargados || []).map((m) => m.id)]), ...ev.worshipRoles.flatMap((r) => [r.id, ...r.members.map((m) => m.id)])].sort().join(" ");

// Dos intentos de la misma orden ("Intentar con lo que faltó") se deshacen juntos.
export const juntarRegistros = (a, b) => ({
  creados: [...a.creados, ...b.creados],
  cambiados: [...new Map([...a.cambiados, ...b.cambiados].map((c) => [c.id, null])).keys()].map((id) => ({ id, pasos: [...a.cambiados, ...b.cambiados].filter((c) => c.id === id).flatMap((c) => c.pasos) })),
});

// ---------------- Deshacer ----------------
// Devuelve { fallas }: lo que no se pudo regresar, en palabras.
export async function deshacer(registro, manos) {
  const fallas = [], movidas = [];
  await deATres(registro.creados, async ({ id, huella }) => {
    const ev = manos.eventos().find((e) => e.id === id);
    if (!ev) return; // ya lo borraron
    if (huellaDe(ev) !== huella) { fallas.push(`${ev.title} (ya le hicieron cambios: ábrelo si quieres borrarlo)`); return; }
    if (!(await manos.borrar(id))) { fallas.push(ev.title); return; }
    ev.worshipRoles.forEach((r) => r.members.forEach((quien) => movidas.push({ quien, evento: ev, puesto: r.name, tipo: "rol", entra: false })));
    ev.serviceOrder.forEach((it) => (it.encargados || []).forEach((quien) => movidas.push({ quien, evento: ev, puesto: it.title, tipo: "bloque", entra: false })));
  });
  await deATres(registro.cambiados, async ({ id, pasos }) => {
    const ev = manos.eventos().find((e) => e.id === id);
    if (!ev) return;
    const culto = copia(ev);
    const vuelta = regresar(culto, pasos);
    const cambia = porGuardar(ev, culto);
    if (!Object.keys(cambia).length) return;
    if (!(await manos.guardar(id, cambia))) { fallas.push(ev.title); return; }
    movidas.push(...movidasDe(vuelta, { ...ev, ...culto.datos }));
  });
  avisar(movidas, manos);
  return { fallas };
}
