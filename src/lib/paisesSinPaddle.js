// Países donde Paddle no trabaja (Eldin, 2026-12-05): ahí /web/pagar no abre Paddle y manda al WhatsApp de soporte.
// El país sale de la conexión (api/pais.js); con VPN alguien puede pasar, es lo normal.
import { WHATSAPP_SOPORTE } from "./soporte.js";

export const PAISES_SIN_PADDLE = { NI: "Nicaragua", VE: "Venezuela", CU: "Cuba", HT: "Haití" };

export const paisSinPaddle = (codigo) => (codigo ? PAISES_SIN_PADDLE[String(codigo).toUpperCase()] || null : null);

// Si no se puede saber el país (sin internet, fuera de Vercel, tarda mucho) → null y el pago sigue como siempre.
export async function consultarPais({ espera = 3000, fetcher = globalThis.fetch } = {}) {
  if (typeof fetcher !== "function") return null;
  const control = typeof AbortController === "function" ? new AbortController() : null;
  const reloj = setTimeout(() => control?.abort(), espera);
  try {
    const r = await fetcher("/api/pais", { cache: "no-store", signal: control?.signal });
    if (!r.ok) return null;
    const datos = await r.json();
    return typeof datos?.pais === "string" && /^[A-Za-z]{2}$/.test(datos.pais) ? datos.pais.toUpperCase() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(reloj);
  }
}

export const enlaceOtroMetodoPago = (nombrePais) =>
  `https://wa.me/${WHATSAPP_SOPORTE}?text=${encodeURIComponent(
    `Hola, quiero pagar un plan de WorshipFlow${nombrePais ? ` desde ${nombrePais}` : ""} y necesito otro método de pago.`
  )}`;
