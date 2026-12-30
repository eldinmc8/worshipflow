// Página de anuncios (/web/empieza, 2026-12-30): quien toca "Empezar por $9.99" crea su iglesia y luego se le abre
// "Tu plan" para pagar. La página está en worshipflowapp.com y la app en app.worshipflowapp.com, así que el aviso
// viaja en la dirección (?crear-iglesia&planes=1) y aquí se guarda 2 horas en el equipo: sobrevive a confirmar el
// correo en otra pestaña y a entrar con Google. PlanesHost lo toma (una sola vez) cuando entra el administrador.
const CLAVE = "wf-pagar-tras-crear-hasta";
const DURA = 2 * 60 * 60 * 1000;

export function recordarPagoTrasCrear(ahora = Date.now()) {
  try { localStorage.setItem(CLAVE, String(ahora + DURA)); } catch { /* sin almacenamiento: elige el plan en Ajustes */ }
}

export function vieneAPagar(ahora = Date.now()) {
  try { return Number(localStorage.getItem(CLAVE)) > ahora; } catch { return false; }
}

// Devuelve true una sola vez (y lo borra) si el aviso sigue vigente.
export function tomarPagoTrasCrear(ahora = Date.now()) {
  const si = vieneAPagar(ahora);
  try { localStorage.removeItem(CLAVE); } catch { /* nada */ }
  return si;
}
