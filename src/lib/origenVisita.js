// De dónde llegó la visita (Eldin, 2026-12-31, pauta de enero 2027): guarda los parámetros utm_source /
// utm_medium / utm_campaign (y el clic de TikTok o de Meta) de los enlaces marcados, para saber qué red trajo
// cada iglesia que se registra.
//
// La página (worshipflowapp.com) y la app (app.worshipflowapp.com) no comparten lo guardado en el equipo, así que:
//   1. main.jsx llama guardarOrigenDeLaDireccion() al abrir cualquiera de las dos.
//   2. La página pasa el origen a la app dentro del enlace de "Crear mi iglesia" (conOrigen).
//   3. La app lo manda a crear-iglesia junto con el registro (leerOrigen), también si la persona confirma el correo
//      o entra con Google más tarde en el mismo equipo.
// Solo se guarda de dónde vino (red, medio, campaña), nunca datos de la persona.

const CLAVE = "wf-origen-visita";
const DURA = 30 * 24 * 60 * 60 * 1000; // 30 días, lo mismo que suelen contar TikTok y Meta
const CAMPOS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "ttclid", "fbclid"];
const limpiar = (v) => String(v || "").trim().slice(0, 100);

// Lee los parámetros de una dirección (?utm_source=...). Devuelve null si no trae ninguno.
export function origenDeDireccion(search) {
  let p;
  try { p = new URLSearchParams(search || ""); } catch { return null; }
  const o = {};
  for (const c of CAMPOS) { const v = limpiar(p.get(c)); if (v) o[c] = v; }
  if (!Object.keys(o).length) return null;
  // Un clic de anuncio sin enlace marcado: al menos se sabe la red.
  if (!o.utm_source && o.ttclid) { o.utm_source = "tiktok"; o.utm_medium = o.utm_medium || "anuncio"; }
  if (!o.utm_source && o.fbclid) { o.utm_source = "meta"; }
  return o;
}

// Guarda el origen si la dirección trae uno (la visita más reciente con enlace marcado es la que cuenta).
export function guardarOrigenDeLaDireccion(search = typeof window !== "undefined" ? window.location.search : "", ahora = Date.now()) {
  const o = origenDeDireccion(search);
  if (!o) return;
  try { localStorage.setItem(CLAVE, JSON.stringify({ ...o, guardado: ahora })); } catch { /* sin almacenamiento: no se sabe el origen */ }
}

// El origen guardado (sin vencer), o null.
export function leerOrigen(ahora = Date.now()) {
  try {
    const o = JSON.parse(localStorage.getItem(CLAVE) || "null");
    if (!o || !(ahora - Number(o.guardado) < DURA)) return null;
    const limpio = {};
    for (const c of CAMPOS) { const v = limpiar(o[c]); if (v) limpio[c] = v; }
    return Object.keys(limpio).length ? limpio : null;
  } catch { return null; }
}

// Agrega el origen guardado a un enlace hacia la app (?crear-iglesia...), sin pisar lo que ya traiga.
export function conOrigen(href, ahora = Date.now()) {
  const o = leerOrigen(ahora);
  if (!o || !href) return href;
  const [base, hash] = String(href).split("#");
  const yaTiene = new URLSearchParams(base.split("?")[1] || "");
  const extra = Object.entries(o).filter(([k]) => !yaTiene.has(k))
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  if (!extra) return href;
  return `${base}${base.includes("?") ? "&" : "?"}${extra}${hash !== undefined ? "#" + hash : ""}`;
}
