// Qué pasa al tocar Siguiente o Anterior (2026-12-22: antes vivía dentro de la consola). La misma regla la usan la
// consola de la computadora, el control remoto y el teléfono que lleva el culto sin computadora:
//  1. una diapositiva diseñada con elementos "al clic" primero revela (o esconde, al volver) su siguiente paso;
//  2. un versículo suelto de la Biblia recorre sus partes y, en la última (o la primera), salta al versículo de al lado;
//  3. si no, se pasa a la diapositiva de al lado.
import { pasosDeDiapositiva } from "./animaciones.js";

// totalSuelto: cuántas diapositivas tiene lo improvisado que está al aire (null = se va por el orden del culto).
// soloPasos: el predicador al final de su bosquejo solo puede revelar los pasos de esa diapositiva.
// Devuelve { tipo: "paso", paso } · { tipo: "versiculo", dir } · { tipo: "ir", indice } · { tipo: "nada" }.
export function queSigue({ dir, current, paso = 0, navIdx = 0, totalSuelto = null, soloPasos = false }) {
  const pasos = current?.diseno ? pasosDeDiapositiva(current.diseno) : 0;
  if (dir > 0 && paso < pasos) return { tipo: "paso", paso: paso + 1 };
  if (dir < 0 && pasos > 0 && paso > 0) return { tipo: "paso", paso: paso - 1 };
  if (soloPasos) return { tipo: "nada" };
  const enElBorde = totalSuelto !== null && (dir > 0 ? navIdx >= totalSuelto - 1 : navIdx <= 0);
  if (enElBorde && current?.type === "biblia" && current.bookId) return { tipo: "versiculo", dir };
  return { tipo: "ir", indice: navIdx + dir };
}
