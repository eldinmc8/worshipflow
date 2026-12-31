import { reportarError } from "./monitoreo.js";
import { esFalloDeConexion } from "./conexion.js";
export { esFalloDeConexion };
// Aviso flotante y bonito para errores/mensajes de la app — reemplaza los window.alert() nativos
// (feos, bloquean todo, y antes mostraban el mensaje técnico crudo de Supabase/JS tal cual, como si
// la app estuviera rota). Un solo suscriptor real (ToastHost.jsx, montado una vez en main.jsx)
// escucha estos eventos desde cualquier pantalla, así no hace falta pasar props por toda la app.
const listeners = new Set();
let nextId = 1;

// accion (opcional): { label, onClick } — un botón en el aviso, ej. "Deshacer" al quitar algo.
// clave (opcional): un aviso nuevo con la misma clave toma el lugar del anterior, para que no se amontonen.
export function showToast(message, type = "info", accion = null, clave = null) {
  const toast = { id: nextId++, message, type, accion, clave };
  listeners.forEach((fn) => fn(toast));
}

export function subscribeToast(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Error de tope del plan que lanza la base (wf_tope_canciones y compañía) o la función crear-usuario.
export function esLimiteDelPlan(err) {
  return /^limite_plan/.test(err?.hint || "") || !!err?.limite_plan || /^Tu plan permite hasta/.test(err?.message || "");
}

// Reemplazo directo de "window.alert(PREFIJO + ': ' + e.message)" en un catch — registra el error
// real en consola (para poder depurarlo) pero solo muestra al usuario un aviso bonito y sin detalles
// técnicos, distinto según sea o no un problema de conexión.
export function notifyError(prefix, err, accion = null) {
  console.error(prefix, err);
  if (esFalloDeConexion(err)) {
    showToast(`${prefix} — no hay conexión a internet ahora mismo.`, "offline");
  } else if (esLimiteDelPlan(err)) {
    // La base rechazó el cambio porque la iglesia llegó al tope de su plan (canciones, miembros,
    // grupos). Antes salía "No se pudo guardar. Inténtalo de nuevo." y la iglesia no sabía por qué
    // (Eldin, 2026-12-30): ahora ve el mensaje real, que ya dice cómo mejorar el plan.
    // Con un botón (una canción que se guardó sin señal y la base rechazó después) se dice además cuál fue.
    showToast(accion ? `${prefix}: ${err.message}` : err.message, "error", accion);
  } else if (err?.code === "42501" && /permiso/i.test(err?.message || "")) {
    // La base rechazó el cambio porque esta persona no tiene permiso (ver migración permisos_en_la_base).
    showToast(`${prefix}: ${err.message}.`, "error", accion);
    reportarError(new Error(`Sin permiso: ${prefix} — ${err.message}`), { donde: prefix });
  } else {
    showToast(`${prefix}. Inténtalo de nuevo.`, "error", accion);
    // Un guardado o una carga que falló (y no por falta de internet) también llega al monitoreo.
    reportarError(err instanceof Error ? err : new Error(`${prefix}: ${err?.message || err?.code || JSON.stringify(err)}`), { donde: prefix });
  }
}
