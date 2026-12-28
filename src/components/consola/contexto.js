// Lo que comparten las pantallas de la consola de iglesias: los datos y las acciones (los pone PlataformaAdmin.jsx).
import { createContext, useContext } from "react";
import { useAspectoNuevo } from "../../lib/aspecto.js";
import { showToast } from "../../lib/toast.js";

export const Consola = createContext(null);
export const useConsola = () => useContext(Consola);

// La consola siempre va con el aspecto nuevo, también en un equipo que eligió el anterior: ahí lo lleva ella misma (los
// estilos de aspecto.css lo buscan arriba de cada pieza, y el oscuro va en el mismo elemento).
export function useMarco() {
  const nuevo = useAspectoNuevo();
  return nuevo ? null : { "data-aspecto": "nuevo", "data-theme": document.documentElement.getAttribute("data-theme") || undefined };
}

export const ROL = { admin: "Administrador", multimedia: "Multimedia", musico: "Músico", miembro: "Miembro", supervisor: "Supervisor", pastor: "Pastor" };

export const correoPara = (correo, asunto, texto) => `mailto:${correo}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`;

// Los avisos de la consola van de uno en uno: al marcar varios "Listo" seguidos no se amontonan.
export const avisar = (texto, tipo, accion) => showToast(texto, tipo, accion, "consola");

// Copia y avisa. Hay teléfonos que no dejan copiar si pasó un momento desde el toque: se dice en vez de callarlo.
export async function copiar(texto, aviso, siNo = "No se pudo copiar. Tócalo otra vez.") {
  try { await navigator.clipboard.writeText(texto); avisar(aviso); return true; } catch { avisar(siNo, "error"); return false; }
}
