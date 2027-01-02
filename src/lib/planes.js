// Planes de suscripción (pedido de Eldin, 2026-11-10). La fuente de verdad son los límites en la base
// (migración 20261115000000_planes_suscripcion.sql: triggers que bloquean agregar por encima del plan).
// Aquí solo se muestran los planes y se ponen candados en la app para que nadie choque contra un error.
import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient.js";
import { cargarReto } from "./retoDiciembre.js";

// Los planes y el cuadro comparativo viven en planesDatos.js (sin Supabase) para que la página web los use
// también al publicar (vite.config.js arma con ellos el texto para Google).
import { PLANES, planesDe, SIN_PLAN } from "./planesDatos.js";
export { PLANES, PLANES_V1, PLANES_V2, SIN_PLAN, COMPARATIVO, planesDe, planesParaElegir, versionDe, PLANES_LANZAMIENTO } from "./planesDatos.js";

// version: la de la iglesia (mi_plan().version). Las iglesias de antes del 2026-12-28 ven sus precios de siempre.
// 'gratis' en la versión 3 (sin plan Gratis, 2026-12-30) es "Sin plan".
export const planPorId = (id, version) => planesDe(version).find((p) => p.id === id) || (id === "gratis" || !id ? SIN_PLAN : PLANES[0]);
// Nombre del plan actual de la iglesia (mi_plan()): "Sin plan" también para el Gratis de antes después del 31 de marzo de 2027.
export const planActual = (plan) => (plan?.sin_plan ? SIN_PLAN : planPorId(plan?.plan, plan?.version ?? 1));

// ---- Plan de MI iglesia: un solo pedido compartido por toda la app ----
let actual = null; // resultado de mi_plan(), o null mientras carga / si falla
let pedido = null;
const listeners = new Set();
const avisar = () => listeners.forEach((fn) => fn(actual));

let turno = 0; // si se pide otra vez antes de que conteste el anterior, solo vale la última respuesta
export function recargarPlan() {
  const mio = ++turno;
  // El reto de diciembre (lib/retoDiciembre.js) viaja junto al plan: abre el Modo Músico y muestra la barra del reto.
  pedido = Promise.all([supabase.rpc("mi_plan"), cargarReto()]).then(([{ data, error }, reto]) => {
    if (mio !== turno) return pedido;
    // Si falla (sin conexión, migración aún no aplicada), no se bloquea nada: la base igual protege.
    actual = error ? null : (data && reto ? { ...data, reto } : data);
    avisar();
    return actual;
  });
  return pedido;
}

// ---- El plan es de quien entró (2026-12-22) ----
// PlanesHost está puesto desde antes de iniciar sesión, así que el primer pedido salía sin sesión, volvía vacío
// y ya no se repetía: quien iniciaba sesión o acababa de crear su iglesia no veía sus días de prueba ni su plan
// hasta recargar la página. AuthGate avisa aquí quién entró (persona + iglesia), y al salir (null) se olvida.
let duenio = null;
export async function planDeQuienEntro(personaId, iglesiaId) {
  const quien = personaId && iglesiaId ? `${personaId}:${iglesiaId}` : null;
  if (quien === duenio) return;
  const habiaAlguien = !!duenio;
  duenio = quien;
  if (!quien || habiaAlguien) { turno++; pedido = null; actual = null; avisar(); }
  if (!quien) return;
  // Si la app se abrió con la sesión ya puesta, el primer pedido salió bien: no se repite.
  const plan = pedido ? await pedido.catch(() => null) : null;
  if (duenio === quien && plan?.iglesia_id !== iglesiaId) await recargarPlan();
}

export function usePlan() {
  const [plan, setPlan] = useState(actual);
  useEffect(() => {
    listeners.add(setPlan);
    if (!pedido) recargarPlan();
    else setPlan(actual);
    return () => listeners.delete(setPlan);
  }, []);
  return plan;
}

// ¿El plan permite esta función? Mientras no se sabe el plan, se permite (no se traban cultos por red).
export function permite(plan, funcion) {
  if (!plan?.limites) return true;
  // Reto de diciembre: mientras está abierto, el Modo Músico se abre también en Gratis.
  if (funcion === "modo_musico" && plan.reto?.modo_musico) return true;
  return plan.limites[funcion] !== false;
}

// Funciones por plan (pedido de Eldin, 2026-11-10: que cada plan sume algo más que miembros).
// Se deciden aquí (no en la base) porque son pantallas y herramientas, no datos que haya que proteger.
const NIVEL = { gratis: 0, ministerio: 1, crecimiento: 2, iglesia: 3 };
export const FUNCIONES_PLAN = {
  estilos_animados: { plan: "ministerio", nombre: "Todas las letras animadas y fondos en movimiento" },
  galeria_disenos: { plan: "ministerio", nombre: "Galería completa de diseños para diapositivas" },
  fondo_propio: { plan: "crecimiento", nombre: "Imagen o video propio de fondo" },
  // Importar presentaciones al culto. Las canciones (de internet o de archivos de Holyrics, ProPresenter, OpenLP, PDF…)
  // se cargan en todos los planes desde el 2026-12-20 (Eldin): antes pedían Crecimiento / Iglesia.
  importar: { plan: "crecimiento", nombre: "Importar PowerPoint y PDF al culto" },
  bosquejo: { plan: "crecimiento", nombre: "Bosquejo del predicador y Modo Predicar" },
  identidad: { plan: "crecimiento", nombre: "Identidad de la iglesia (logo y colores)" },
  animaciones_propias: { plan: "crecimiento", nombre: "Crear letras animadas propias" },
  roles_personalizados: { plan: "iglesia", nombre: "Roles y permisos personalizados" },
  // Plan Gratis más limitado (Eldin, 2026-11-26): canciones ilimitadas en los planes de pago, y esto pide Ministerio.
  pantallas_extra: { plan: "ministerio", nombre: "Pantalla de escenario y salida para OBS" },
  botones_rapidos: { plan: "ministerio", nombre: "Botones de un solo toque" },
  audio_culto: { plan: "ministerio", nombre: "Música y diapositivas con audio" },
  material_cancion: { plan: "ministerio", nombre: "Material de la canción (tutoriales, partituras y fotos)" },
  sin_conexion: { plan: "ministerio", nombre: "Preparar para usar sin conexión" },
  // Repertorios (Eldin, 2026-11-26): listas fijas de canciones para ensayar sin evento (lib/repertorios.js).
  repertorios: { plan: "ministerio", nombre: "Repertorios de canciones para ensayar" },
  // Finanzas (Eldin, 2027-01-02): en Crecimiento e Iglesia, en todas las versiones. La enciende el administrador principal
  // en Ajustes → Finanzas (finanzas_activar); la base revisa el plan (wf_plan_finanzas).
  finanzas: { plan: "crecimiento", nombre: "Finanzas de la iglesia (ofrendas, gastos, recibos y reportes)" },
};
// Planes nuevos (versión 2 en adelante): lo que cambia de plan frente a la versión 1. Las plantillas de eventos
// (Crecimiento) y los demás límites viven en la base (wf_limites_plan con versión). Finanzas ya no cambia (2027-01-02:
// Crecimiento e Iglesia en todas).
export const CAMBIOS_FUNCIONES_V2 = {};
export const funcionesDe = (plan) => (Number(plan?.version) >= 2 ? { ...FUNCIONES_PLAN, ...CAMBIOS_FUNCIONES_V2 } : FUNCIONES_PLAN);
// ¿El plan incluye esta función? Mientras no se sabe el plan, sí (no se traba un culto por la red).
export function tiene(plan, funcion) {
  if (!plan?.plan) return true;
  const req = funcionesDe(plan)[funcion]?.plan;
  return !req || (NIVEL[plan.plan] ?? 0) >= NIVEL[req];
}
export const nombrePlanRequerido = (funcion, plan) => planPorId(funcionesDe(plan)[funcion]?.plan, plan?.version).nombre;
// Compatibilidad: letras animadas y fondos en movimiento.
export const estilosAvanzados = (plan) => tiene(plan, "estilos_animados");
// Plan Gratis: 3 letras animadas básicas de fábrica (Eldin, 2026-11-26; antes 5), sin crear ni usar las de la galería.
export const ANIMACIONES_BASICAS = ["suave", "luz", "karaoke"];



// ¿Queda cupo? (null en el límite = ilimitado)
export function quedaCupo(plan, clave) {
  const lim = plan?.limites?.[clave];
  if (lim == null) return true;
  return (plan?.uso?.[clave] ?? 0) < lim;
}

export function diasRestantes(vence) {
  if (!vence) return null;
  return Math.max(0, Math.ceil((new Date(vence).getTime() - Date.now()) / 86400000));
}

// Abrir la ventana de planes desde cualquier lado (candados, avisos de límite).
const abrirListeners = new Set();
export function abrirPlanes() { abrirListeners.forEach((fn) => fn()); }
export function onAbrirPlanes(fn) { abrirListeners.add(fn); return () => abrirListeners.delete(fn); }
