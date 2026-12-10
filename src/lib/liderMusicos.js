// Quién dirige a los músicos y si sigue ahí (en vivo y en ensayos).
//
// · Fresco: mandó "sigo aquí" hace menos de 25 s → los que se unieron lo siguen.
// · Salió un momento (25 s – 3 min): por ejemplo, fue a la app de la mixer (Eldin, 2026-12-10). Los
//   músicos se quedan quietos donde iban y NADIE puede tomarle el mando; al volver sigue dirigiendo
//   sin tocar nada.
// · Se fue (más de 3 min): ya cualquiera puede tocar "Dirigir a los músicos".
export const LIDER_FRESCO_MS = 25000;
export const LIDER_AUSENTE_MS = 3 * 60 * 1000;

export function edadDelLider(estado, ahora = Date.now()) {
  if (!estado?.liderId || !estado?.heartbeat) return Infinity;
  const t = new Date(estado.heartbeat).getTime();
  return Number.isFinite(t) ? Math.max(0, ahora - t) : Infinity;
}

export function liderFresco(estado, ahora = Date.now()) {
  return edadDelLider(estado, ahora) < LIDER_FRESCO_MS;
}

// Hay un líder que salió un momento (todavía no se le puede quitar el mando).
export function liderAusente(estado, ahora = Date.now()) {
  const e = edadDelLider(estado, ahora);
  return e >= LIDER_FRESCO_MS && e < LIDER_AUSENTE_MS;
}

// Ya no hay nadie dirigiendo de verdad: nadie registrado o se fue hace más de 3 min.
export function sinLider(estado, ahora = Date.now()) {
  return edadDelLider(estado, ahora) >= LIDER_AUSENTE_MS;
}
