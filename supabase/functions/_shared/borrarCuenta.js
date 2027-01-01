// "Eliminar mi cuenta" desde Ajustes → Mi cuenta (Eldin, 2027-01-01, junto con "Eliminar mi iglesia"). Cualquier persona
// borra SOLO su cuenta; la iglesia y lo que hizo (canciones, cultos) se quedan. Lógica pura, la usan la Edge Function
// eliminar-mi-cuenta y las pruebas.

export const PALABRA_CONFIRMAR = "ELIMINAR";
export const confirmacionValida = (t) => String(t || "").trim().toUpperCase() === PALABRA_CONFIRMAR;

// null si se puede borrar; si no, el mensaje para la persona. Nunca deja una iglesia sin administrador: si es el único,
// primero nombra a otro; si está sola en la iglesia, lo que toca es "Eliminar mi iglesia" (que además cancela el cobro).
// yo = fila de usuarios (o null), otrosAdmins / otrosMiembros = cuántos activos hay en su iglesia sin contarla.
export function motivoParaNoBorrar({ yo, esSuper = false, otrosAdmins = 0, otrosMiembros = 0 }) {
  if (esSuper) return "La cuenta del administrador de la plataforma no se puede eliminar desde aquí.";
  if (!yo?.iglesia_id || yo.rol !== "admin") return null;
  if (otrosAdmins > 0) return null;
  if (otrosMiembros > 0) return "Eres el único administrador de tu iglesia. Antes de irte, nombra a otra persona como administrador en Ajustes → Miembros, o elimina la iglesia.";
  return "Eres la única persona en tu iglesia. Para irte, usa \"Eliminar mi iglesia\": así también se cancela su suscripción.";
}
