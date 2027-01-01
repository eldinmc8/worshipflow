import { createClient } from "jsr:@supabase/supabase-js@2";
import { borrarTodo, cancelarSuscripciones, clientePaddle } from "../_shared/borrarIglesia.js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(payload: unknown, status: number) {
  return new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

// Borrar una iglesia por completo desde la consola general (pedido de Eldin, 2026-11-12: "creé algunas
// de prueba y quiero poder borrarlas"). Solo el super admin de la plataforma. Para que no se borre una
// por error, quien llama tiene que mandar el NOMBRE exacto de la iglesia (lo escribe en la consola), y
// nunca se borra una iglesia que tenga un super admin adentro (la tuya).
//
// Qué se borra y en qué orden: ver _shared/borrarIglesia.js (desde 2027-01-01 también cancela sus
// suscripciones de Paddle primero; si Paddle falla, no se borra nada).
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "No autorizado." }, 401);
    const callerClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !caller) return json({ error: "Sesión inválida." }, 401);
    const { data: esSuper } = await callerClient.rpc("soy_super_admin");
    if (esSuper !== true) return json({ error: "Solo el administrador de la plataforma puede borrar iglesias." }, 403);

    const body = await req.json();
    const iglesiaId = String(body.iglesia_id || "");
    const confirmacion = String(body.confirmacion || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(iglesiaId)) return json({ error: "Falta la iglesia." }, 400);

    const admin = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: iglesia } = await admin.from("iglesias").select("id, nombre").eq("id", iglesiaId).maybeSingle();
    if (!iglesia) return json({ error: "Esa iglesia ya no existe." }, 404);
    if (confirmacion !== String(iglesia.nombre || "").trim()) return json({ error: "El nombre escrito no coincide con el de la iglesia. No se borró nada." }, 400);

    const { data: usuarios } = await admin.from("usuarios").select("id").eq("iglesia_id", iglesiaId);
    const ids = (usuarios || []).map((u: { id: string }) => u.id);
    if (ids.length) {
      const { data: supers } = await admin.from("super_admins").select("usuario_id").in("usuario_id", ids);
      if (supers?.length) return json({ error: "Esta iglesia tiene un administrador de la plataforma. No se puede borrar desde aquí." }, 400);
    }
    if (caller.id && ids.includes(caller.id)) return json({ error: "No puedes borrar tu propia iglesia." }, 400);

    // 1) Paddle: si no se puede cancelar el cobro, no se borra nada.
    const { data: pago } = await admin.from("iglesias").select("id, paddle_suscripcion_id, cliente_pago_id").eq("id", iglesiaId).maybeSingle();
    let suscripciones = 0;
    try {
      suscripciones = await cancelarSuscripciones(pago, clientePaddle(Deno.env.get("PADDLE_API_KEY") ?? ""));
    } catch (e) {
      return json({ error: "No se pudo cancelar su suscripción en Paddle, así que no se borró nada: " + (e instanceof Error ? e.message : String(e)) }, 502);
    }

    // 2-4) Archivos, la iglesia (y en cascada todo lo suyo) y las cuentas de su gente.
    let r;
    try { r = await borrarTodo(admin, iglesiaId, ids); } catch (e) { return json({ error: (e as Error).message, suscripciones_canceladas: suscripciones }, 400); }
    const { archivos, cuentas, fallidas } = r;

    return json({ success: true, nombre: iglesia.nombre, usuarios: cuentas, archivos, cuentas_sin_borrar: fallidas.length, suscripciones_canceladas: suscripciones }, 200);
  } catch (e) {
    return json({ error: "Error inesperado: " + (e instanceof Error ? e.message : String(e)) }, 500);
  }
});
