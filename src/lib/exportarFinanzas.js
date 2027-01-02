// Descargar todas las finanzas en un PDF (Eldin, 2027-01-02). Lo usan el engrane de Finanzas y "Eliminar mi iglesia"
// (borrar la iglesia borra sus finanzas). Solo quien ve todo (el dueño de Finanzas y a quien él se lo dio): la base no le
// da los números a nadie más.
import { supabase } from "./supabaseClient.js";
import { estadoFinanzas, cargarFinanzas, cargarVentas } from "./finanzas.js";
import { pdfTodasLasFinanzas, nombreArchivoExportar, compartirODescargar } from "./finanzasPdf.js";

// Para la ventana de Eliminar mi iglesia: ¿hay finanzas y las puede descargar quien está borrando?
export async function puedoExportarFinanzas() {
  const e = await estadoFinanzas().catch(() => null);
  return { hay: !!e?.activo, puedo: !!e?.activo && !!e?.veo };
}

export async function exportarFinanzas({ iglesia, logoUrl = null, moneda = null, compartir = false } = {}) {
  const estado = await estadoFinanzas();
  if (!estado?.activo || !estado?.veo) throw new Error("Solo quien lleva las finanzas de la iglesia las puede descargar.");
  const [datos, ventas] = await Promise.all([
    cargarFinanzas({ completo: true }),
    cargarVentas().catch(() => ({ ventas: [], entregas: [] })),
  ]);
  let nombre = iglesia;
  if (!nombre) {
    const { data } = await supabase.from("iglesias").select("nombre").maybeSingle();
    nombre = data?.nombre || "";
  }
  const blob = await pdfTodasLasFinanzas({
    iglesia: nombre, logoUrl, moneda: moneda || estado.moneda || "Q",
    cajas: datos.cajas, movimientos: datos.movimientos, entregas: ventas.entregas || [], ventas: ventas.ventas || [],
  });
  return compartirODescargar(blob, nombreArchivoExportar(nombre), { compartir });
}
