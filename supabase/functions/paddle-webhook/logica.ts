// Lógica pura de los avisos de Paddle (sin Deno ni Supabase) para poder probarla: firma y cambios del plan.
import { PRECIOS_BENEFICIO } from "./beneficio.ts";

export const GRACIA_DIAS = 3;
// Días que la iglesia conserva su plan cuando un cobro falla (Eldin, 2026-12-22).
export const DIAS_PAGO_FALLIDO = 7;
export const TOLERANCIA_SEG = 5 * 60;

// Precios de Paddle → plan. Los del modo de prueba van aquí; los del modo real se agregan con el secreto
// PADDLE_PRECIOS = {"pri_...": {"plan": "ministerio", "periodo": "mensual"}, ...} sin tocar el código.
export const PRECIOS_PRUEBA: Record<string, { plan: string; periodo: string }> = {
  pri_01m7b85590yd962hrysezw192r: { plan: "ministerio", periodo: "mensual" },
  pri_01m7b85rw9fear6kcqbhv526px: { plan: "ministerio", periodo: "anual" },
  pri_01m7b828dt7zexxkyg8getyr7e: { plan: "crecimiento", periodo: "mensual" },
  pri_01m7b838djdpz4xdjpk1kmjtty: { plan: "crecimiento", periodo: "anual" },
  pri_01m7b7q5bw2gv796ykfaqj8k9t: { plan: "iglesia", periodo: "mensual" },
  pri_01m7b7rr1caa03yk2fdtpb66nj: { plan: "iglesia", periodo: "anual" },
};
// Precios del modo real (Live, 2026-11-17). "prueba" = Iglesia mensual con 1 mes gratis (trial de Paddle):
// es la oferta de las iglesias nuevas; al terminar el mes se cobra como Iglesia mensual.
export const PRECIOS_REALES: Record<string, { plan: string; periodo: string }> = {
  pri_01m7p4n151m6z06qrwqjxf31dq: { plan: "ministerio", periodo: "mensual" },
  pri_01m7p4p77yaepcd2kw0415nwks: { plan: "ministerio", periodo: "anual" },
  pri_01m7p5198wc2nrbcpp3c72hnxt: { plan: "crecimiento", periodo: "mensual" },
  pri_01m7p52nepd48n18gcm3wm8bnt: { plan: "crecimiento", periodo: "anual" },
  pri_01m7p57kacjcsmn0db54164mr6: { plan: "iglesia", periodo: "mensual" },
  pri_01m7p58m4pvxf9cvxd5kgabzs7: { plan: "iglesia", periodo: "anual" },
};
// Planes nuevos (versión 2, iglesias creadas desde el 2026-12-28): Crecimiento $24.99 / $249 e Iglesia $39.99 / $399.
// Ministerio usa el mismo precio de siempre. Los mismos ids van en src/lib/paddle.js (PRECIOS_LIVE_V2).
export const PRECIOS_REALES_V2: Record<string, { plan: string; periodo: string }> = {
  pri_01maxjp7cdj495qh575hy5q4xy: { plan: "crecimiento", periodo: "mensual" },
  pri_01maxjp7fcy08npfwb31rv85rd: { plan: "crecimiento", periodo: "anual" },
  pri_01maxjp7jnsvs15xs29h2ztxf0: { plan: "iglesia", periodo: "mensual" },
  pri_01maxjp7nq9s4esg52fpfhxsxh: { plan: "iglesia", periodo: "anual" },
};
// Precios 2027 sin plan Gratis (versión 3, 2026-12-30): Ministerio $17.99 / $179.99, Crecimiento $39.99 / $399.99, Iglesia
// $63.99 / $639.99. Los mismos ids van en src/lib/paddle.js (PRECIOS_LIVE_V3). Quien paga con uno de estos queda en la
// versión 3 (límites de los planes nuevos), también si su iglesia era de antes (pasaba de Gratis a un plan nuevo).
export const PRECIOS_REALES_V3: Record<string, { plan: string; periodo: string; version?: number }> = {
  pri_01mb6jrw9nhkgy32pmrk5ax17n: { plan: "ministerio", periodo: "mensual" },
  pri_01mb6jrwcqsv8e152q459j5v7c: { plan: "ministerio", periodo: "anual" },
  pri_01mb6jrwfda17n9811pbh2aax1: { plan: "crecimiento", periodo: "mensual" },
  pri_01mb6jrwj75rwepb3wn90xmzj7: { plan: "crecimiento", periodo: "anual" },
  pri_01mb6jrwmzbswnxvzjg7xg28ff: { plan: "iglesia", periodo: "mensual" },
  pri_01mb6jrwqmrv1sjw6wbrz9dcrp: { plan: "iglesia", periodo: "anual" },
};
// Iglesia mensual con 1 mes gratis (trial). Cuenta como Iglesia mensual, pero nunca se usa para cambiar de plan.
export const PRECIO_PRUEBA_REAL = "pri_01m7pbervbwqyafheyppmyn6pk";
const PLANES_VALIDOS = new Set(["ministerio", "crecimiento", "iglesia"]);

// Los precios de los beneficios por grupo (beneficio.ts) también son plan Iglesia; su periodo sale del ciclo de cobro.
export function precios(extra?: string | null): Record<string, { plan: string; periodo: string | null; version?: number }> {
  const v3 = Object.fromEntries(Object.entries(PRECIOS_REALES_V3).map(([id, p]) => [id, { ...p, version: 3 }]));
  const base = { ...PRECIOS_PRUEBA, ...PRECIOS_REALES, ...PRECIOS_REALES_V2, ...v3, ...PRECIOS_BENEFICIO, [PRECIO_PRUEBA_REAL]: { plan: "iglesia", periodo: "mensual" } };
  try {
    return { ...base, ...JSON.parse(extra || "{}") };
  } catch {
    return base;
  }
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

function igualSeguro(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Paddle-Signature: "ts=1671552777;h1=eb4d0dc8..." — HMAC-SHA256 de "<ts>:<cuerpo>" con el secreto.
export async function firmaValida(cabecera: string | null, cuerpo: string, secreto: string, ahora = Date.now() / 1000) {
  if (!cabecera || !secreto) return false;
  const partes = Object.fromEntries(cabecera.split(";").map((p) => p.split("=") as [string, string]));
  const ts = Number(partes.ts);
  const h1s = cabecera.split(";").filter((p) => p.startsWith("h1=")).map((p) => p.slice(3));
  if (!ts || !h1s.length || Math.abs(ahora - ts) > TOLERANCIA_SEG) return false;
  const llave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const esperado = hex(await crypto.subtle.sign("HMAC", llave, new TextEncoder().encode(`${ts}:${cuerpo}`)));
  return h1s.some((h) => igualSeguro(h, esperado));
}

const masDias = (iso: string, dias: number) => new Date(new Date(iso).getTime() + dias * 86400000).toISOString();

// Qué cambia en la iglesia según el estado de la suscripción. null = nada que cambiar.
// deno-lint-ignore no-explicit-any
export function cambiosPorSuscripcion(sub: any, mapa: Record<string, { plan: string; periodo: string | null; version?: number }> = precios()): Record<string, unknown> | null {
  const item = sub?.items?.[0];
  const precioId = item?.price?.id;
  const conocido = precioId ? mapa[precioId] : undefined;
  const plan = conocido?.plan ?? item?.product?.custom_data?.plan ?? item?.price?.custom_data?.plan;
  const intervalo = item?.price?.billing_cycle?.interval;
  const periodo = conocido?.periodo ?? (intervalo === "year" ? "anual" : intervalo === "month" ? "mensual" : null);
  const base: Record<string, unknown> = {
    // Cualquier suscripción (con o sin prueba) gasta la única prueba gratis de la iglesia.
    prueba_usada: true,
    paddle_suscripcion_id: sub.id,
    cliente_pago_id: sub.customer_id ?? null,
    pago_estado: sub.scheduled_change?.action === "cancel" ? "cancela_al_final" : sub.status,
  };
  switch (sub.status) {
    case "active":
    case "trialing": {
      if (!plan || !PLANES_VALIDOS.has(plan)) return null;
      const fin = sub.current_billing_period?.ends_at;
      // En prueba (trialing) el periodo actual ES el mes gratis: vence al terminar (+ gracia) y la app muestra
      // "Prueba, te quedan X días". Al primer cobro llega "active" y se quita la marca de prueba.
      return { ...base, plan, plan_periodo: periodo, en_prueba: sub.status === "trialing", plan_vence: fin ? masDias(fin, GRACIA_DIAS) : null, ...(conocido?.version ? { planes_version: conocido.version } : {}) };
    }
    case "past_due": {
      // Conserva su plan 7 días desde el cobro que falló y luego pasa a Gratis. Hay que acortar la fecha: Paddle manda
      // "active" con el periodo NUEVO justo antes de cobrar, y sin esto quedaba casi un mes sin pagar. Se cuenta desde
      // el inicio del periodo para que los reintentos no la alarguen. Si un reintento pasa, llega "active" y vuelve.
      const cobro = sub.current_billing_period?.starts_at;
      return cobro ? { ...base, en_prueba: false, plan_vence: masDias(cobro, DIAS_PAGO_FALLIDO) } : base;
    }
    case "canceled":
      return { ...base, plan_vence: sub.canceled_at ?? new Date().toISOString() };
    case "paused":
      return { ...base, plan_vence: sub.paused_at ?? new Date().toISOString() };
    default:
      return base;
  }
}

// Doble suscripción (Eldin, 2026-12-29): si una iglesia llegó a tener dos suscripciones (Bethesda, noviembre) y se cancela
// o deja de pagar la que NO es la que la base tiene guardada, mientras la guardada sigue viva, ese aviso no toca el plan:
// antes la iglesia pasaba a Gratis aunque siguiera pagando la otra. Una suscripción nueva que llega activa o en prueba sí
// toma el lugar de la guardada.
const ESTADOS_VIVOS = new Set(["active", "trialing", "past_due", "cancela_al_final"]);
export type IglesiaPago = { paddle_suscripcion_id?: string | null; pago_estado?: string | null; plan_vence?: string | null };
// deno-lint-ignore no-explicit-any
export function esAvisoDeOtraSuscripcion(iglesia: IglesiaPago | null, sub: any, ahora = Date.now()): boolean {
  const guardada = iglesia?.paddle_suscripcion_id;
  if (!guardada || !sub?.id || guardada === sub.id) return false;
  if (sub.status === "active" || sub.status === "trialing") return false;
  const estado = iglesia?.pago_estado ?? "";
  if (!ESTADOS_VIVOS.has(estado)) return false;
  if (estado === "past_due") return true;
  return !iglesia?.plan_vence || new Date(iglesia.plan_vence).getTime() >= ahora;
}
