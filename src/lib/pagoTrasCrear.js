// Página de anuncios (/web/empieza, 2026-12-30): quien toca el botón de compra crea su iglesia y luego se le abre
// "Tu plan" para pagar. La página está en worshipflowapp.com y la app en app.worshipflowapp.com, así que el aviso
// viaja en la dirección (?crear-iglesia&planes=1) y aquí se guarda 2 horas en el equipo: sobrevive a confirmar el
// correo en otra pestaña y a entrar con Google. PlanesHost lo toma (una sola vez) cuando entra el administrador.
//
// Cobrar al crear (Eldin, 2027-01-01: "crearían su iglesia y luego al darle crear su iglesia queda creada y ya los
// lleva al enlace de pago"). TODA iglesia nueva elige su plan en el mismo formulario de Crear mi iglesia; al tocar
// "Crear mi iglesia" la iglesia se crea como siempre (sin plan, versión 3) y la persona va directo a /web/pagar, que
// abre Paddle sola. El plan lo sube el aviso de Paddle (paddle-webhook), igual que cualquier otro pago. Si no paga, la
// iglesia queda sin plan con 2 transmisiones de prueba en modo práctica (mis_practicas) y paga después desde "Tu plan". Países sin Paddle: /web/pagar muestra
// el WhatsApp para pedir otro método (api/pais.js). El plan elegido viaja en la dirección (?plan=&periodo=), en
// user_metadata (registro con correo: sobrevive a confirmar el correo en otro aparato) y 2 h en este equipo (Google).
import { enlacePago } from "./paddle.js";
import { PLANES } from "./planesDatos.js";

const CLAVE = "wf-pagar-tras-crear-hasta";
const DURA = 2 * 60 * 60 * 1000;

export function recordarPagoTrasCrear(ahora = Date.now()) {
  try { localStorage.setItem(CLAVE, String(ahora + DURA)); } catch { /* sin almacenamiento: elige el plan en Ajustes */ }
}

export function vieneAPagar(ahora = Date.now()) {
  try { return Number(localStorage.getItem(CLAVE)) > ahora; } catch { return false; }
}

// Devuelve true una sola vez (y lo borra) si el aviso sigue vigente.
export function tomarPagoTrasCrear(ahora = Date.now()) {
  const si = vieneAPagar(ahora);
  try { localStorage.removeItem(CLAVE); } catch { /* nada */ }
  return si;
}

export const PLAN_AL_CREAR = "crecimiento"; // el "Más popular"
const CLAVE_PLAN = "wf-plan-al-crear";
const planValido = (id) => PLANES.some((p) => p.id === id);
const periodoValido = (p) => p === "mensual" || p === "anual";

// { plan, periodo }: de la dirección, de lo que escribió al registrarse, de este equipo o el de siempre.
export function planInicial({ search = typeof window !== "undefined" ? window.location.search : "", meta = {}, ahora = Date.now() } = {}) {
  let url = {};
  try { const p = new URLSearchParams(search); url = { plan: p.get("plan"), periodo: p.get("periodo") }; } catch { /* sin dirección */ }
  let guardado = {};
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_PLAN) || "null");
    if (g && g.hasta > ahora) guardado = g;
  } catch { /* sin almacenamiento */ }
  const plan = [url.plan, meta?.plan_elegido, guardado.plan].find(planValido) || PLAN_AL_CREAR;
  const periodo = [url.periodo, meta?.periodo_elegido, guardado.periodo].find(periodoValido) || "mensual";
  return { plan, periodo };
}

export function recordarPlanAlCrear({ plan, periodo }, ahora = Date.now()) {
  try { localStorage.setItem(CLAVE_PLAN, JSON.stringify({ plan, periodo, hasta: ahora + DURA })); } catch { /* nada */ }
}

export function olvidarPlanAlCrear() {
  try { localStorage.removeItem(CLAVE_PLAN); } catch { /* nada */ }
}

// Enlace de pago de una iglesia recién creada: precios nuevos (versión 3), su plan y su correo ya puestos.
export function enlacePagoAlCrear({ iglesiaId, correo, plan, periodo }) {
  return enlacePago({ plan: planValido(plan) ? plan : PLAN_AL_CREAR, anual: periodo === "anual", iglesiaId, correo, version: 3 });
}

// Lleva a pagar. Devuelve false si falta la iglesia (entonces la app abre "Tu plan" al entrar).
export function irAPagarAlCrear({ iglesiaId, correo, plan, periodo }, ir = (u) => window.location.assign(u)) {
  if (!/^[0-9a-f-]{36}$/i.test(iglesiaId || "")) { recordarPagoTrasCrear(); return false; }
  tomarPagoTrasCrear();
  olvidarPlanAlCrear();
  ir(enlacePagoAlCrear({ iglesiaId, correo, plan, periodo }));
  return true;
}
