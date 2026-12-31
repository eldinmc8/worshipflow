// Cobros con Paddle (pedido de Eldin, 2026-11-13).
//
// El pago SIEMPRE se hace en worshipflowapp.com/web/pagar (dominio público aprobado por Paddle), nunca dentro
// de app.worshipflowapp.com (Paddle no aprueba una dirección que pide iniciar sesión). Desde la app, "Pagar con
// tarjeta" lleva a esa página con el plan, el periodo, la iglesia y el correo; al terminar regresa a la app.
// Quien sube el plan es el aviso de Paddle (Edge Function paddle-webhook), no esta página.

import { beneficioPorGrupo } from "./beneficios.js";

// Token público de Paddle.js. "test_..." = modo de prueba (sandbox); "live_..." = cobros reales.
export const PADDLE_TOKEN = "live_265ee5f7cd9cd5db55861ec8e1a";

// Mientras se prueba con el sandbox, solo el super admin ve el botón de pagar con tarjeta.
export const PAGOS_SOLO_SUPER_ADMIN = false;

export const entornoPaddle = (token = PADDLE_TOKEN) => (token.startsWith("test_") ? "sandbox" : "production");
export const pagosConfigurados = (token = PADDLE_TOKEN) => token.startsWith("test_") || token.startsWith("live_");

// Precios de Paddle por plan y periodo: los del modo de prueba (sandbox) y los reales (live, 2026-11-17). Se usan
// los que corresponden al token. "prueba" = Iglesia mensual con 1 mes gratis (trial de Paddle, pide tarjeta).
const PRECIOS_SANDBOX = {
  ministerio: { mensual: "pri_01m7b85590yd962hrysezw192r", anual: "pri_01m7b85rw9fear6kcqbhv526px" },
  crecimiento: { mensual: "pri_01m7b828dt7zexxkyg8getyr7e", anual: "pri_01m7b838djdpz4xdjpk1kmjtty" },
  iglesia: { mensual: "pri_01m7b7q5bw2gv796ykfaqj8k9t", anual: "pri_01m7b7rr1caa03yk2fdtpb66nj" },
};
const PRECIOS_LIVE = {
  ministerio: { mensual: "pri_01m7p4n151m6z06qrwqjxf31dq", anual: "pri_01m7p4p77yaepcd2kw0415nwks" },
  crecimiento: { mensual: "pri_01m7p5198wc2nrbcpp3c72hnxt", anual: "pri_01m7p52nepd48n18gcm3wm8bnt" },
  iglesia: { mensual: "pri_01m7p57kacjcsmn0db54164mr6", anual: "pri_01m7p58m4pvxf9cvxd5kgabzs7", prueba: "pri_01m7pbervbwqyafheyppmyn6pk" },
};
// Planes nuevos (versión 2, iglesias creadas desde el 2026-12-28): Crecimiento $24.99 / $249 y Iglesia $39.99 / $399.
// Ministerio sigue en $9.99 / $99.99 (lo que cobra Paddle; la web decía $99 hasta el 2026-12-29) y usa el mismo precio de siempre. Los precios nuevos se crean en Paddle y su id
// ("pri_...") va aquí y en supabase/functions/paddle-webhook/logica.ts (PRECIOS_REALES_V2; una prueba revisa que
// coincidan). Mientras falte un id, ese plan no se puede pagar con tarjeta en la versión 2 (sale "Quiero este plan").
// Creados en Paddle el 2026-12-28 (sin prueba), en los mismos productos de Crecimiento e Iglesia.
const PRECIOS_LIVE_V2 = {
  ministerio: PRECIOS_LIVE.ministerio,
  crecimiento: { mensual: "pri_01maxjp7cdj495qh575hy5q4xy", anual: "pri_01maxjp7fcy08npfwb31rv85rd" },
  iglesia: { mensual: "pri_01maxjp7jnsvs15xs29h2ztxf0", anual: "pri_01maxjp7nq9s4esg52fpfhxsxh" },
};
// Precios 2027 sin plan Gratis (versión 3, Eldin 2026-12-30): Ministerio $17.99, Crecimiento $39.99, Iglesia $63.99 al mes
// (anual = 10 meses: $179.99 / $399.99 / $639.99). Se crean en Paddle (sin prueba) en los mismos tres productos; sus ids
// van aquí y en supabase/functions/paddle-webhook/logica.ts (PRECIOS_REALES_V3; una prueba revisa que coincidan).
// Creados en Paddle el 2026-12-31 (sin prueba), en los mismos tres productos.
const PRECIOS_LIVE_V3 = {
  ministerio: { mensual: "pri_01mb6jrw9nhkgy32pmrk5ax17n", anual: "pri_01mb6jrwcqsv8e152q459j5v7c" },
  crecimiento: { mensual: "pri_01mb6jrwfda17n9811pbh2aax1", anual: "pri_01mb6jrwj75rwepb3wn90xmzj7" },
  iglesia: { mensual: "pri_01mb6jrwmzbswnxvzjg7xg28ff", anual: "pri_01mb6jrwqmrv1sjw6wbrz9dcrp" },
};
export const PRECIOS_LIVE_NUEVOS = PRECIOS_LIVE_V3;
export const preciosPaddle = (token = PADDLE_TOKEN, version = 1) => (entornoPaddle(token) === "sandbox" ? PRECIOS_SANDBOX : Number(version) >= 3 ? PRECIOS_LIVE_V3 : Number(version) >= 2 ? PRECIOS_LIVE_V2 : PRECIOS_LIVE);
export const PRECIOS_PADDLE = preciosPaddle();
export const DIAS_PRUEBA_TARJETA = 30;

export const precioPaddle = (plan, periodo, token = PADDLE_TOKEN, version = 1) => {
  const id = preciosPaddle(token, version)[plan]?.[periodo] ?? null;
  return id && id.startsWith("pri_") ? id : null;
};
// ¿Ya están en Paddle los precios de ese plan en esa versión? (si no, la app no ofrece "Pagar con tarjeta")
export const pagoConTarjetaListo = (plan, version = 1, token = PADDLE_TOKEN) => !!precioPaddle(plan, "mensual", token, version) && !!precioPaddle(plan, "anual", token, version);
// ¿Se puede ofrecer el mes gratis con tarjeta? (hace falta el precio con trial configurado en Paddle)
export const pruebaConTarjetaLista = (token = PADDLE_TOKEN) => pagosConfigurados(token) && !!precioPaddle("iglesia", "prueba", token);

export const URL_PAGO = "https://worshipflowapp.com/web/pagar";
export const URL_APP = "https://app.worshipflowapp.com/";

// beneficio = true: el enlace es para activar el beneficio de lanzamiento del grupo (ver beneficios.js).
// version: la de los planes de la iglesia (mi_plan().version); con 2 se cobran los precios nuevos.
export function enlacePago({ plan, anual, prueba = false, beneficio = false, iglesiaId, correo, version }) {
  const p = new URLSearchParams({ plan: prueba || beneficio ? "iglesia" : plan, periodo: prueba ? "prueba" : anual ? "anual" : "mensual", iglesia: iglesiaId || "" });
  if (!prueba && !beneficio && Number(version) >= 2) p.set("v", String(Number(version) >= 3 ? 3 : 2));
  if (correo) p.set("correo", correo);
  if (beneficio) p.set("beneficio", "1");
  return `${URL_PAGO}?${p.toString()}`;
}

// Lee y valida los datos de la página de pago. null si falta algo o no es válido.
export function leerPedidoPago(search) {
  const p = new URLSearchParams(search);
  const plan = p.get("plan");
  const periodo = p.get("periodo");
  const iglesia = p.get("iglesia") || "";
  const version = p.get("v") === "3" ? 3 : p.get("v") === "2" ? 2 : 1;
  const precio = precioPaddle(plan, periodo, PADDLE_TOKEN, version);
  if (!precio || !/^[0-9a-f-]{36}$/i.test(iglesia)) return null;
  const correo = p.get("correo") || "";
  // Código de descuento de una iglesia específica (2026-12-28): ?codigo=ABC. El código se crea en Paddle, limitado a su
  // precio y número de usos; aquí solo se pone solo en el pago para que la iglesia no tenga que escribirlo.
  const codigo = (p.get("codigo") || "").toUpperCase();
  return { plan, periodo, iglesia, precio, version, correo: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) ? correo : "", beneficio: p.get("beneficio") === "1", codigo: /^[A-Z0-9]{3,32}$/.test(codigo) ? codigo : "" };
}

// Beneficio de lanzamiento por grupo (2026-11-23): la página de pago (sin sesión) pregunta a la base si esa iglesia
// puede activar su beneficio (función beneficio_para_pago, migración 20261126000000). Devuelve el grupo o null.
// Si algo falla (sin conexión, migración aún no aplicada), null: se usa el pago normal de siempre.
export async function consultarBeneficio(iglesiaId, { fetchFn = globalThis.fetch, url = import.meta.env?.VITE_SUPABASE_URL, llave = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY, esperaMs = 6000 } = {}) {
  if (!url || !llave || !fetchFn || !/^[0-9a-f-]{36}$/i.test(iglesiaId || "")) return null;
  const control = typeof AbortController !== "undefined" ? new AbortController() : null;
  const reloj = control ? setTimeout(() => control.abort(), esperaMs) : null;
  try {
    const res = await fetchFn(`${url}/rest/v1/rpc/beneficio_para_pago`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: llave, Authorization: `Bearer ${llave}` },
      body: JSON.stringify({ p_iglesia: iglesiaId }),
      ...(control ? { signal: control.signal } : {}),
    });
    if (!res.ok) return null;
    const grupo = await res.json();
    return beneficioPorGrupo(grupo) ? grupo : null;
  } catch {
    return null;
  } finally {
    if (reloj) clearTimeout(reloj);
  }
}

// Doble suscripción (Eldin, 2026-12-29): la página de pago (sin sesión) pregunta a la base si esa iglesia ya tiene una
// suscripción viva con Paddle (función suscripcion_para_pago, migración 20261229000100). true = ya paga (o su pago está
// atrasado, o canceló y termina su mes): no se abre un segundo pago. Si algo falla, null: se sigue con el pago normal.
export async function consultarSuscripcion(iglesiaId, { fetchFn = globalThis.fetch, url = import.meta.env?.VITE_SUPABASE_URL, llave = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY, esperaMs = 6000 } = {}) {
  if (!url || !llave || !fetchFn || !/^[0-9a-f-]{36}$/i.test(iglesiaId || "")) return null;
  const control = typeof AbortController !== "undefined" ? new AbortController() : null;
  const reloj = control ? setTimeout(() => control.abort(), esperaMs) : null;
  try {
    const res = await fetchFn(`${url}/rest/v1/rpc/suscripcion_para_pago`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: llave, Authorization: `Bearer ${llave}` },
      body: JSON.stringify({ p_iglesia: iglesiaId }),
      ...(control ? { signal: control.signal } : {}),
    });
    if (!res.ok) return null;
    const ya = await res.json();
    return typeof ya === "boolean" ? ya : null;
  } catch {
    return null;
  } finally {
    if (reloj) clearTimeout(reloj);
  }
}

// Lo que se le pasa a Paddle.Checkout.open: con beneficio, el precio y el descuento del grupo (discountId, sin
// código visible); sin beneficio, el precio del pedido como siempre.
export function opcionesCheckout(pedido, grupo = null) {
  const b = beneficioPorGrupo(grupo);
  return {
    items: [{ priceId: b ? b.precio : pedido.precio, quantity: 1 }],
    ...(b ? { discountId: b.descuento } : pedido.codigo ? { discountCode: pedido.codigo } : {}),
    ...(pedido.correo ? { customer: { email: pedido.correo } } : {}),
    customData: b ? { iglesia_id: pedido.iglesia, beneficio: grupo } : { iglesia_id: pedido.iglesia },
    settings: { displayMode: "overlay", locale: "es", theme: "light", allowLogout: !pedido.correo },
  };
}

// Carga Paddle.js una sola vez.
let cargando = null;
export function cargarPaddle(token = PADDLE_TOKEN) {
  if (typeof window === "undefined") return Promise.reject(new Error("Sin navegador"));
  if (window.Paddle?.Initialized) return Promise.resolve(window.Paddle);
  if (cargando) return cargando;
  cargando = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    s.async = true;
    s.onload = () => {
      try {
        if (entornoPaddle(token) === "sandbox") window.Paddle.Environment.set("sandbox");
        resolve(window.Paddle);
      } catch (e) { reject(e); }
    };
    s.onerror = () => { cargando = null; reject(new Error("No se pudo cargar el pago. Revisa tu conexión.")); };
    document.head.appendChild(s);
  });
  return cargando;
}
