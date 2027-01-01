// ─────────────────────────────────────────────────────────────────────────────────────────────
// AVISOS DEL BOSQUEJO AL PREDICADOR (pedido de Eldin, 2027-01-01: "que le recuerde 3 días antes y el
// día antes también"). Lo usa supabase/functions/procesar-recordatorios (cada 15 min).
//
// Dos avisos por bloque de Predicación y persona, cada uno una sola vez (avisos_bosquejo_enviados.aviso):
//   - "tres_dias": cuando faltan 3 días o menos y más de 24 horas para el culto.
//   - "dia":       dentro de las 24 horas antes del culto (el aviso de siempre).
// Si ya mandó el bosquejo, no sale ninguno. Si lo asignan con menos de 24 h, solo sale el del día.
// Cultos que ya empezaron: nada.
// ─────────────────────────────────────────────────────────────────────────────────────────────

export const HORA_MS = 3_600_000;
export const DIA_MS = 24 * HORA_MS;
export const VENTANA_TRES_DIAS_MS = 3 * DIA_MS;

// Qué aviso toca ahora para un culto que empieza en `inicioMs`: "tres_dias", "dia" o null.
export function avisoBosquejoQueToca(inicioMs, ahoraMs) {
  if (!Number.isFinite(inicioMs) || !Number.isFinite(ahoraMs)) return null;
  const falta = inicioMs - ahoraMs;
  if (falta <= 0) return null;
  if (falta <= DIA_MS) return "dia";
  if (falta <= VENTANA_TRES_DIAS_MS) return "tres_dias";
  return null;
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// "domingo 3 de enero" a partir de la fecha del evento ("2027-01-03"), igual en cualquier servidor.
export function fechaDelCulto(fecha) {
  const d = new Date(`${fecha}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return fecha;
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}

export function textoAvisoBosquejo(aviso, { titulo, fecha }) {
  if (aviso === "tres_dias") {
    return {
      titulo: `Prepara tu bosquejo: ${titulo}`,
      cuerpo: `Te toca predicar el ${fechaDelCulto(fecha)} y todavía no has enviado tu bosquejo. Entra al evento y toca "Agregar bosquejo" para que Multimedia tenga tus diapositivas a tiempo.`,
    };
  }
  return {
    titulo: `Prepara tu bosquejo: ${titulo}`,
    cuerpo: `Te toca predicar en menos de un día y todavía no has enviado tu bosquejo. Entra al evento y toca "Agregar bosquejo" para que Multimedia tenga tus diapositivas.`,
  };
}
