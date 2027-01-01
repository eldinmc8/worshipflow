// "Eliminar mi iglesia" desde Ajustes → Mi cuenta (Eldin, 2027-01-01). La Edge Function eliminar-mi-iglesia hace el
// trabajo: cancela el cobro de Paddle, borra todo y las cuentas de la gente. Aquí solo lo que ve el administrador.
import { callUsersFunction, supabase } from "./supabaseClient.js";

const limpio = (t) => String(t || "").trim().replace(/\s+/g, " ").toLowerCase();

// Lo escrito coincide con el nombre de la iglesia (sin fijarse en mayúsculas ni espacios de más). La función del
// servidor revisa lo mismo, pero sin juntar espacios: se le manda el nombre tal como está guardado.
export const nombreCoincide = (escrito, nombre) => !!limpio(nombre) && limpio(escrito) === limpio(nombre);

// Lo que se borra, para la ventana de confirmación.
export const QUE_SE_BORRA = [
  "Todas las canciones, cultos, setlists y grupos",
  "Los archivos, fondos e imágenes que subieron",
  "Las finanzas y todo lo demás guardado de la iglesia",
  "Las cuentas de todos los miembros: nadie podrá volver a entrar",
];

export async function eliminarMiIglesia(nombreGuardado) {
  const r = await callUsersFunction("eliminar-mi-iglesia", { confirmacion: String(nombreGuardado || "").trim() });
  // La cuenta ya no existe: se cierra la sesión en este equipo (si falla, da igual).
  try { await supabase.auth.signOut({ scope: "local" }); } catch { /* ya no hay sesión */ }
  return r;
}

// "Eliminar mi cuenta" (Eldin, 2027-01-01): cualquier persona borra solo su cuenta. La Edge Function eliminar-mi-cuenta
// revisa que no deje a la iglesia sin administrador. Aquí: mandar la palabra y cerrar la sesión de este equipo.
export { PALABRA_CONFIRMAR, confirmacionValida } from "../../supabase/functions/_shared/borrarCuenta.js";

export const QUE_SE_BORRA_CUENTA = [
  "Tu acceso: ya no podrás entrar con este correo ni con Google",
  "Tus asignaciones, avisos y lo que solo era tuyo",
];

export async function eliminarMiCuenta(palabra) {
  const r = await callUsersFunction("eliminar-mi-cuenta", { confirmacion: String(palabra || "").trim() });
  try { await supabase.auth.signOut({ scope: "local" }); } catch { /* ya no hay sesión */ }
  return r;
}
