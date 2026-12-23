// Fondos listos del editor de diapositivas (2026-12-23), dibujados para WorshipFlow: public/fondos-diseno/<clave>.jpg.
// NO borrar ni renombrar un archivo: las diapositivas guardadas lo buscan por su nombre.
export const urlFondo = (clave) => `/fondos-diseno/${clave}.jpg`;
export const FONDOS_DISENO = [
  ["agua", "Agua"], ["amanecer-cruz", "Amanecer con cruz"], ["arco-hojas", "Arco y hojas"], ["azul-profundo", "Azul profundo"],
  ["casas-noche", "Casas de noche"], ["celebracion", "Celebración"], ["colores-marca", "Colores de WorshipFlow"], ["escenario", "Escenario"],
  ["figuras-ninos", "Figuras de colores"], ["humo-oscuro", "Humo oscuro"], ["luna-celular", "Celular con luna"], ["luz-oracion", "Luz de oración"],
  ["montanas-noche", "Montañas de noche"], ["naranja", "Naranja"], ["noche-navidad", "Noche de Navidad"], ["trigo-vino", "Trigo"],
  ["verde-salvia", "Verde salvia"], ["violeta", "Violeta"],
].map(([clave, nombre]) => ({ clave, nombre, url: urlFondo(clave) })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
