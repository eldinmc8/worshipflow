import { useEffect, useState } from "react";
import { escucharProyeccion } from "./liveSession.js";

// Lo que el teléfono que lleva el culto necesita saber de su propia pantalla y de la pantalla de la iglesia (2026-12-22).

// ¿Hay una pantalla de proyección abierta? null = todavía no se sabe: la tele tarda unos segundos en abrir, así que
// antes de ESPERA_PANTALLA_MS no se dice que no hay. OJO: abre un canal de Realtime con el mismo nombre que usa la
// consola; en un mismo equipo solo puede estar uno de los dos (el teléfono nunca tiene la consola abierta).
export const ESPERA_PANTALLA_MS = 8000;
export function useHayPantalla(iglesiaId, activo) {
  const [hay, setHay] = useState(null);
  useEffect(() => {
    if (!iglesiaId || !activo) { setHay(null); return undefined; }
    const inicio = Date.now();
    return escucharProyeccion(iglesiaId, (si) => { if (si || Date.now() - inicio > ESPERA_PANTALLA_MS) setHay(si); });
  }, [iglesiaId, activo]);
  return hay;
}

// Una consulta de CSS como dato ("está acostado", "está de pie"…).
export function useConsulta(consulta) {
  const leer = () => { try { return !!window.matchMedia?.(consulta)?.matches; } catch { return false; } };
  const [si, setSi] = useState(leer);
  useEffect(() => {
    let m = null;
    try { m = window.matchMedia?.(consulta); } catch { m = null; }
    if (!m) return undefined;
    const alCambiar = () => setSi(!!m.matches);
    alCambiar();
    m.addEventListener?.("change", alCambiar);
    return () => m.removeEventListener?.("change", alCambiar);
  }, [consulta]);
  return si;
}
// Un teléfono acostado: la pantalla es ancha pero muy bajita.
export const TELEFONO_ACOSTADO = "(orientation: landscape) and (max-height: 520px)";

export function useSinInternet() {
  const [sin, setSin] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);
  useEffect(() => {
    const ver = () => setSin(navigator.onLine === false);
    window.addEventListener("online", ver); window.addEventListener("offline", ver);
    return () => { window.removeEventListener("online", ver); window.removeEventListener("offline", ver); };
  }, []);
  return sin;
}

// ¿El dedo se deslizó de lado? 1 = hacia la izquierda (lo que sigue), -1 = hacia la derecha (lo anterior), 0 = no: fue
// un toque, un movimiento muy corto o bajar la pantalla.
const MINIMO = 42;
export function gestoDeLado(dx, dy) {
  if (Math.abs(dx) < MINIMO || Math.abs(dx) < Math.abs(dy) * 1.4) return 0;
  return dx < 0 ? 1 : -1;
}

// ¿iPhone o iPad? Solo para decir dónde está el botón de duplicar pantalla en cada teléfono.
export function esApple(nav = typeof navigator !== "undefined" ? navigator : null) {
  if (!nav) return false;
  return /iPhone|iPad|iPod/i.test(nav.userAgent || "") || (/Macintosh/i.test(nav.userAgent || "") && (nav.maxTouchPoints || 0) > 1);
}
