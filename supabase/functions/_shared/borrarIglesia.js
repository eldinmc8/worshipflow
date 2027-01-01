// Borrar una iglesia por completo (Eldin, 2027-01-01: un usuario pidió por WhatsApp darse de baja y no encontró cómo).
// Lo usan dos Edge Functions: eliminar-iglesia (el super admin desde la consola) y eliminar-mi-iglesia (el administrador
// de la iglesia desde Ajustes → Mi cuenta). Sin Deno: recibe el cliente de Supabase (service role) y una función que
// habla con Paddle, así se puede probar con vitest.
//
// Orden, a propósito:
//  1. Cancelar en Paddle todas las suscripciones vivas de la iglesia, con efecto inmediato. Si Paddle falla, NO se
//     borra nada: una iglesia borrada que sigue pagando es lo peor que puede pasar.
//  2. Los archivos de la iglesia en Storage (todos los buckets guardan bajo "<iglesia_id>/…").
//  3. La fila de iglesias: todas sus tablas caen en cascada (canciones, eventos, setlists, grupos, usuarios, finanzas…).
//  4. Las cuentas de Auth de su gente, para que ese correo se pueda volver a usar.
// No hay reembolso automático: quien pagó hace poco y lo pide, lo pide por WhatsApp o correo.

// Estados de Paddle en los que la suscripción todavía puede cobrar.
export const ESTADOS_VIVOS = ["active", "trialing", "past_due", "paused"];

// Las suscripciones de la lista de Paddle que son de esta iglesia: la guardada, o las que la página de pago marcó con
// su iglesia_id (así se cancela también una segunda suscripción, como la doble de Bethesda en noviembre). Una
// suscripción de otra iglesia del mismo cliente de Paddle no se toca.
export function suscripcionesDeLaIglesia(iglesia, lista) {
  const guardada = iglesia?.paddle_suscripcion_id || null;
  return (lista || []).filter((s) => s && (s.id === guardada || String(s.custom_data?.iglesia_id ?? "") === iglesia?.id));
}

// Qué hay que hacer con una suscripción de Paddle: "nada" (ya no cobra, o ya está programada para cancelarse al final
// del mes), "cancelar", o "quitar_cambio_y_cancelar" (tiene otro cambio programado, como una pausa, que Paddle no deja
// encimar con la cancelación).
export function queHacerCon(sub) {
  if (!sub || !ESTADOS_VIVOS.includes(sub.status)) return "nada";
  if (sub.scheduled_change?.action === "cancel") return "nada";
  if (sub.scheduled_change) return "quitar_cambio_y_cancelar";
  return "cancelar";
}

// paddle(metodo, ruta, cuerpo?) → data de Paddle, o lanza un Error. null si no hay llave de Paddle en el servidor.
// Devuelve cuántas suscripciones se cancelaron. Lanza un Error si alguna no se pudo cancelar.
export async function cancelarSuscripciones(iglesia, paddle) {
  const ids = new Set();
  if (iglesia?.paddle_suscripcion_id) ids.add(iglesia.paddle_suscripcion_id);
  if (!paddle) {
    if (ids.size) throw new Error("Los pagos con tarjeta no están configurados en el servidor.");
    return 0;
  }
  if (iglesia?.cliente_pago_id) {
    const lista = await paddle("GET", `/subscriptions?customer_id=${encodeURIComponent(iglesia.cliente_pago_id)}&status=${ESTADOS_VIVOS.join(",")}&per_page=50`);
    for (const s of suscripcionesDeLaIglesia(iglesia, lista)) ids.add(s.id);
  }
  let canceladas = 0;
  for (const id of ids) {
    const sub = await paddle("GET", `/subscriptions/${encodeURIComponent(id)}`);
    const paso = queHacerCon(sub);
    if (paso === "nada") continue;
    if (paso === "quitar_cambio_y_cancelar") await paddle("PATCH", `/subscriptions/${encodeURIComponent(id)}`, { scheduled_change: null });
    await paddle("POST", `/subscriptions/${encodeURIComponent(id)}/cancel`, { effective_from: "immediately" });
    canceladas++;
  }
  return canceladas;
}

async function archivosDe(admin, bucket, carpeta) {
  const out = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await admin.storage.from(bucket).list(carpeta, { limit: 1000, offset: desde });
    if (error || !data?.length) break;
    for (const f of data) {
      const ruta = `${carpeta}/${f.name}`;
      if (f.id === null) out.push(...(await archivosDe(admin, bucket, ruta))); // es una carpeta
      else out.push(ruta);
    }
    if (data.length < 1000) break;
  }
  return out;
}

// Pasos 2 a 4. ids = los usuarios de la iglesia (leídos ANTES de borrarla). Lanza un Error si la fila de la iglesia no se
// pudo borrar (los archivos ya se habrán borrado; la iglesia sigue ahí y se puede intentar otra vez).
export async function borrarTodo(admin, iglesiaId, ids) {
  let archivos = 0;
  const { data: buckets } = await admin.storage.listBuckets();
  for (const b of buckets || []) {
    const rutas = await archivosDe(admin, b.id, iglesiaId);
    for (let i = 0; i < rutas.length; i += 100) {
      const { error } = await admin.storage.from(b.id).remove(rutas.slice(i, i + 100));
      if (!error) archivos += Math.min(100, rutas.length - i);
    }
  }

  const { error: errIglesia } = await admin.from("iglesias").delete().eq("id", iglesiaId);
  if (errIglesia) throw new Error("No se pudo borrar la iglesia: " + errIglesia.message);

  let cuentas = 0;
  const fallidas = [];
  for (const id of ids) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error && !/not found/i.test(error.message)) fallidas.push(id); else cuentas++;
  }
  return { archivos, cuentas, fallidas };
}

// Cliente de Paddle con la llave del servidor (pdl_live_ = real, lo demás = prueba). null si no hay llave.
export function clientePaddle(llave, pedir = fetch) {
  if (!llave) return null;
  const base = llave.startsWith("pdl_live_") ? "https://api.paddle.com" : "https://sandbox-api.paddle.com";
  return async (metodo, ruta, cuerpo) => {
    const res = await pedir(`${base}${ruta}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    const datos = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(datos?.error?.detail || `Paddle respondió ${res.status}`);
    return datos.data;
  };
}
