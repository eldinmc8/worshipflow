// Los ejemplos de la ventana "¿Qué hago por ti?", con la gente, los puestos y los cantos de esa iglesia: así se entiende de
// una vez cómo pedir, y el que se toca de verdad funciona.
import { normalizar } from "./busqueda.js";
import { DIAS_SEMANA } from "./publicarVarias.js";
import { compareByDay, parseIsoDateLocal } from "./dates.js";
import { fechasEnPalabras, porVenir, sumarDias } from "./ayudanteEventos.js";
import { cargosDe, quienesSuelen } from "./ayudanteGente.js";
import { clavePuesto } from "./ayudantePuestos.js";

const GENERALES = ["Pon a Ana en el piano el domingo", "Agrega una canción al próximo culto"];
const NUEVO = "Crea un ensayo el sábado a las 5 de la tarde";

const minuscula = (t) => (t ? t[0].toLowerCase() + t.slice(1) : t);
// "hoy", "mañana", "el domingo" (los próximos 6 días) o "el 10 de enero".
function cuando(fecha, hoy) {
  if (fecha === hoy) return "hoy";
  if (fecha === sumarDias(hoy, 1)) return "mañana";
  return fecha <= sumarDias(hoy, 6) ? `el ${DIAS_SEMANA[parseIsoDateLocal(fecha).getDay()].toLowerCase()}` : `el ${fechasEnPalabras([fecha], hoy).replace(/^\S+ /, "")}`;
}

// datos: los mismos de resolver() (ayudante.js), sin la frase.
export function ejemplosPara(datos) {
  const ctx = { ...datos, eventos: (datos.eventos || []).filter((e) => !e.esPlantilla) };
  const futuros = ctx.eventos.filter((e) => porVenir(e, ctx)).sort(compareByDay).slice(0, 12);
  // Solo el primer nombre, si nadie más se llama así.
  const nombre = (p) => { const uno = p.nombre.trim().split(/\s+/)[0]; return ctx.personas.filter((x) => normalizar(x.nombre).split(" ").includes(normalizar(uno))).length === 1 ? uno : p.nombre.trim(); };
  const puestos = futuros.flatMap((ev) => (ev.worshipRoles || []).map((r) => {
    const gente = (r.members || []).filter((m) => m.status !== "rechazado");
    return { ev, r, gente, libres: quienesSuelen(clavePuesto(r.name), ctx).filter((p) => p.id !== ctx.miId && !cargosDe(ev, p, ctx).length) };
  }));
  const vacio = puestos.find((x) => !x.gente.length && x.libres.length);
  const cambio = puestos.find((x) => x.ev !== vacio?.ev && x.gente.length === 1 && x.libres.length && ctx.personas.some((p) => p.id === x.gente[0].usuarioId));

  const veces = new Map();
  ctx.eventos.forEach((ev) => (ev.serviceOrder || []).forEach((it) => { if (it.type === "cancion") veces.set(it.songId, (veces.get(it.songId) || 0) + 1); }));
  const sinElla = (s) => !(futuros[0].serviceOrder || []).some((it) => it.songId === s.id);
  const canto = futuros.length ? (ctx.canciones || []).filter(sinElla).sort((a, b) => (veces.get(b.id) || 0) - (veces.get(a.id) || 0))[0] : null;

  const suyos = [
    vacio && `Pon a ${nombre(vacio.libres[0])} en ${minuscula(vacio.r.name.trim())} ${cuando(vacio.ev.date, ctx.hoy)}`,
    cambio && `Cambia a ${nombre(ctx.personas.find((p) => p.id === cambio.gente[0].usuarioId))} por ${nombre(cambio.libres[0])} ${cuando(cambio.ev.date, ctx.hoy)}`,
    canto && `Agrega ${canto.title.trim()} al próximo culto`,
  ].filter(Boolean);
  return [...(suyos.length ? suyos : GENERALES), NUEVO];
}
