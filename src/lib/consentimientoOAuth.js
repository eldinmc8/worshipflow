// Pantalla de permiso del conector de Claude (ver ConsentimientoOAuth.jsx). Aparte, sin React, para probarlo solo.

const PARAM_VUELTA = "autorizar-app";

// ¿Es la pantalla de permiso? Supabase manda a /oauth/consent?authorization_id=...; al volver de Google es /?autorizar-app=...
export function esPantallaDePermiso({ pathname = "", search = "" } = {}) {
  const p = new URLSearchParams(search);
  return (/^\/oauth\/consent\/?$/.test(pathname) && p.has("authorization_id")) || (pathname === "/" && p.has(PARAM_VUELTA));
}

export function idDeAutorizacion({ search = "" } = {}) {
  const p = new URLSearchParams(search);
  const id = (p.get("authorization_id") || p.get(PARAM_VUELTA) || "").trim();
  return /^[A-Za-z0-9._~-]{1,200}$/.test(id) ? id : "";
}

export const urlParaVolver = (origen, id) => `${origen}/?${PARAM_VUELTA}=${encodeURIComponent(id)}`;

export function nombreDeLaApp(detalle) {
  const c = detalle?.client || {};
  const nombre = String(c.client_name || c.name || "").trim();
  return nombre ? nombre.slice(0, 60) : "Una app";
}

export function hostDeRegreso(detalle) {
  try {
    return new URL(detalle?.redirect_uri || detalle?.redirect_url || "").hostname || "";
  } catch {
    return "";
  }
}
