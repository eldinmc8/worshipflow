// Cupones de descuento de Paddle en la consola del super admin (Eldin, 2026-12-28). Todo pasa por la Edge Function
// paddle-cupones: la llave de Paddle nunca llega al navegador. Las cuentas y los textos están en
// supabase/functions/_shared/cupones.js (los comparte con la función).
import { useCallback, useEffect, useState } from "react";
import { callUsersFunction } from "./supabaseClient.js";

export * from "../../supabase/functions/_shared/cupones.js";

const llamar = (accion, datos = {}) => callUsersFunction("paddle-cupones", { accion, ...datos });

// La lista se pide una vez y la comparten las pantallas que la usan (Más y el enlace de pago).
let guardada = null;
let pidiendo = null;
const oyentes = new Set();
const avisarTodos = () => oyentes.forEach((f) => f(guardada));
const ordenar = (lista) => [...lista].sort((a, b) => a.codigo.localeCompare(b.codigo, "es"));

export async function traerCupones({ otraVez = false } = {}) {
  if (guardada && !otraVez) return guardada;
  if (!pidiendo) {
    pidiendo = llamar("listar")
      .then((r) => { guardada = ordenar(r.cupones || []); avisarTodos(); return guardada; })
      .finally(() => { pidiendo = null; });
  }
  return pidiendo;
}

const poner = (cupon) => { guardada = ordenar([cupon, ...(guardada || []).filter((c) => c.id !== cupon.id)]); avisarTodos(); return cupon; };
export const crearCupon = async (cupon) => poner((await llamar("crear", { cupon })).cupon);
export const desactivarCupon = async (id) => poner((await llamar("desactivar", { id })).cupon);
export const activarCupon = async (id) => poner((await llamar("activar", { id })).cupon);

// Para las pruebas.
export function olvidarCupones() { guardada = null; pidiendo = null; }

// { cupones, error, cargando, recargar }. cupones = null mientras no han llegado.
export function useCupones() {
  const [cupones, setCupones] = useState(guardada);
  const [error, setError] = useState(null);
  const [cargando, setCargando] = useState(!guardada);
  const recargar = useCallback(async (otraVez = true) => {
    setCargando(true); setError(null);
    try { setCupones(await traerCupones({ otraVez })); } catch (e) { setError(e.message || "No se pudieron traer los cupones."); }
    setCargando(false);
  }, []);
  useEffect(() => {
    oyentes.add(setCupones);
    if (!guardada) recargar(false);
    return () => { oyentes.delete(setCupones); };
  }, [recargar]);
  return { cupones, error, cargando, recargar };
}
