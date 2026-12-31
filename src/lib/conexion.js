// ¿Por qué falló algo que iba a la base? Aparte de toast.js para poder preguntarlo desde cualquier lado.

// Distingue un fallo por falta de internet de un error real de la app, para no culparla de algo que
// en realidad es que se cortó la señal — y para no mostrarle a la iglesia un mensaje técnico (fetch
// failed, TypeError, etc.) que se ve como que la app está fallando.
export function esFalloDeConexion(err) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return /failed to fetch|networkerror|load failed|network request failed/i.test(err?.message || "");
}

// Fallos que se arreglan solos esperando: sin internet, la sesión que se está renovando o el servidor ocupado.
// status: el de la respuesta (0 = la petición no llegó). Los demás (sin permiso, tope del plan) no cambian por insistir.
export function esPasajero(err) {
  return !!err && (esFalloDeConexion(err) || [0, 401, 408, 425, 429].includes(err.status) || err.status >= 500);
}
