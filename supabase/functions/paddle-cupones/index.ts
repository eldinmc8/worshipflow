import { createClient } from "jsr:@supabase/supabase-js@2";
import { PRECIOS_PRUEBA, precios } from "../paddle-webhook/logica.ts";
import { cuerpoPaddle, desdePaddle, errorDelCupon } from "../_shared/cupones.js";

// Cupones de descuento de Paddle desde la consola (Eldin, 2026-12-28). SOLO el super admin. La llave de Paddle
// (secreto PADDLE_API_KEY, la misma de paddle-suscripcion) nunca sale del servidor.
// - accion "listar"                  → { cupones } (solo descuentos CON código; los de lanzamiento no salen). Paddle no deja
//   filtrar por "used": los agotados llegan con su estado igual.
// - accion "crear" { cupon }         → { cupon } (ver errorDelCupon en _shared/cupones.js)
// - accion "desactivar" | "activar" { id } → { cupon }. Nunca toca un descuento sin código.
// La llave necesita en Paddle el permiso de descuentos (Discounts: read y write), además de los que ya tenía.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), { status, headers: { ...CORS, "Content-Type": "application/json" } });

class ErrorPaddle extends Error {
  constructor(mensaje: string, public status: number, public codigo?: string) { super(mensaje); }
}

async function paddle(metodo: string, ruta: string, cuerpo?: unknown) {
  const llave = Deno.env.get("PADDLE_API_KEY") ?? "";
  const base = llave.startsWith("pdl_live_") ? "https://api.paddle.com" : "https://sandbox-api.paddle.com";
  const res = await fetch(`${base}${ruta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await res.json().catch(() => ({}));
  // Paddle pone el detalle útil en errors[] ("status: filtering status by 'used' not allowed"), no en detail.
  const campo = datos?.error?.errors?.[0];
  if (!res.ok) throw new ErrorPaddle([datos?.error?.detail || `Paddle respondió ${res.status}`, campo && `${campo.field}: ${campo.message}`].filter(Boolean).join(" "), res.status, datos?.error?.code);
  return datos.data;
}

// Plan → producto de Paddle, y precio → plan, a partir de los precios que ya conoce la app (logica.ts y el secreto
// PADDLE_PRECIOS). Así un cupón vale para todos los precios del plan, también los que se creen después.
async function catalogo() {
  const real = (Deno.env.get("PADDLE_API_KEY") ?? "").startsWith("pdl_live_");
  const mapa = precios(Deno.env.get("PADDLE_PRECIOS"));
  const ids = Object.keys(mapa).filter((id) => (real ? !(id in PRECIOS_PRUEBA) : id in PRECIOS_PRUEBA));
  const lista = ids.length ? await paddle("GET", `/prices?id=${ids.join(",")}&per_page=200`) : [];
  const planAProducto: Record<string, string> = {};
  const productoAPlan: Record<string, string> = {};
  for (const p of lista as Array<{ id: string; product_id: string }>) {
    const plan = mapa[p.id]?.plan;
    // Los precios del beneficio también son plan Iglesia; el primero que se vea de cada plan decide su producto.
    if (plan && !planAProducto[plan]) { planAProducto[plan] = p.product_id; productoAPlan[p.product_id] = plan; }
  }
  return { planAProducto, productoAPlan, precios: mapa };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const usuario = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: { user } } = await usuario.auth.getUser();
  if (!user) return json({ error: "Inicia sesión de nuevo." }, 401);
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: esSuper } = await admin.from("super_admins").select("usuario_id").eq("usuario_id", user.id).maybeSingle();
  if (!esSuper) return json({ error: "Solo el dueño de la plataforma maneja los cupones." }, 403);
  if (!Deno.env.get("PADDLE_API_KEY")) return json({ error: "Falta la llave de Paddle en el servidor." }, 503);

  let cuerpo: { accion?: string; cupon?: Record<string, unknown>; id?: string } = {};
  try { cuerpo = await req.json(); } catch { /* vacío */ }

  try {
    const cat = await catalogo();
    const ver = (d: unknown) => desdePaddle(d, { productos: cat.productoAPlan, precios: cat.precios });

    if (cuerpo.accion === "listar") {
      const lista = await paddle("GET", "/discounts?status=active,archived,expired&per_page=200&order_by=id[DESC]");
      return json({ cupones: (lista as Array<{ code: string | null }>).filter((d) => d.code).map(ver) });
    }

    if (cuerpo.accion === "crear") {
      const c = cuerpo.cupon ?? {};
      const cupon = {
        codigo: String(c.codigo ?? ""),
        tipo: c.tipo,
        valor: Number(c.valor),
        planes: Array.isArray(c.planes) ? c.planes.map(String) : [],
        pagos: c.pagos == null ? null : Number(c.pagos),
        usos: c.usos == null ? null : Number(c.usos),
        vence: c.vence ? String(c.vence) : null,
        nota: String(c.nota ?? ""),
      };
      const error = errorDelCupon(cupon);
      if (error) return json({ error }, 400);
      const repetido = await paddle("GET", `/discounts?code=${encodeURIComponent(cupon.codigo)}&status=active&per_page=1`);
      if ((repetido as unknown[]).length) return json({ error: `Ya hay un cupón activo con el código ${cupon.codigo}.` }, 409);
      const creado = await paddle("POST", "/discounts", cuerpoPaddle(cupon, cat.planAProducto));
      return json({ cupon: ver(creado) });
    }

    if (cuerpo.accion === "desactivar" || cuerpo.accion === "activar") {
      const id = String(cuerpo.id ?? "");
      if (!/^dsc_[a-z0-9]+$/.test(id)) return json({ error: "Cupón no válido." }, 400);
      const d = await paddle("GET", `/discounts/${id}`);
      // Los descuentos de lanzamiento (sin código) no se tocan desde aquí: los usan las fundadoras y la lista de espera.
      if (!d?.code) return json({ error: "Ese descuento no es un cupón y no se toca desde aquí." }, 403);
      const cambiado = await paddle("PATCH", `/discounts/${id}`, { status: cuerpo.accion === "desactivar" ? "archived" : "active" });
      return json({ cupon: ver(cambiado) });
    }

    return json({ error: "Acción desconocida." }, 400);
  } catch (e) {
    if (e instanceof ErrorPaddle && e.status === 403) {
      return json({ error: "La llave de Paddle del servidor no tiene permiso para descuentos. En Paddle, dale permiso de Discounts (leer y escribir)." }, 502);
    }
    return json({ error: (e as Error).message || "No se pudo completar con Paddle." }, 502);
  }
});
