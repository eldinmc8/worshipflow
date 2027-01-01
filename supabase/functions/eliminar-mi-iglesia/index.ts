import { createClient } from "jsr:@supabase/supabase-js@2";
import { borrarTodo, cancelarSuscripciones, clientePaddle } from "../_shared/borrarIglesia.js";

// "Eliminar mi iglesia" desde Ajustes → Mi cuenta (Eldin, 2027-01-01: un usuario pidió por WhatsApp darse de baja y no
// encontró cómo). Lo hace un administrador de la iglesia, y solo con SU iglesia (la que dice su fila de usuarios; nunca
// una que mande el cliente). Para que no se borre por error, tiene que escribir el NOMBRE exacto de la iglesia.
// Nunca se borra una iglesia que tenga un super admin adentro (la de Eldin).
// Primero cancela su cobro en Paddle (si falla, no borra nada); luego borra todo y las cuentas de su gente, también la
// de quien llama. Ver _shared/borrarIglesia.js.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(payload: unknown, status: number) {
  return new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Inicia sesión de nuevo." }, 401);
    const callerClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !caller) return json({ error: "Inicia sesión de nuevo." }, 401);

    const admin = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: yo } = await admin.from("usuarios").select("rol, iglesia_id").eq("id", caller.id).maybeSingle();
    if (!yo?.iglesia_id || yo.rol !== "admin") return json({ error: "Solo un administrador de la iglesia puede eliminarla." }, 403);

    let body: { confirmacion?: string } = {};
    try { body = await req.json(); } catch { /* vacío */ }
    const confirmacion = String(body.confirmacion || "").trim();

    const iglesiaId = yo.iglesia_id as string;
    const { data: iglesia } = await admin.from("iglesias").select("id, nombre, paddle_suscripcion_id, cliente_pago_id").eq("id", iglesiaId).maybeSingle();
    if (!iglesia) return json({ error: "Tu iglesia ya no existe." }, 404);
    if (!confirmacion || confirmacion.toLowerCase() !== String(iglesia.nombre || "").trim().toLowerCase()) {
      return json({ error: "El nombre escrito no coincide con el de tu iglesia. No se borró nada." }, 400);
    }

    const { data: usuarios } = await admin.from("usuarios").select("id").eq("iglesia_id", iglesiaId);
    const ids = (usuarios || []).map((u: { id: string }) => u.id);
    if (ids.length) {
      const { data: supers } = await admin.from("super_admins").select("usuario_id").in("usuario_id", ids);
      if (supers?.length) return json({ error: "Esta iglesia no se puede eliminar desde aquí. Escríbenos y te ayudamos." }, 400);
    }

    // 1) El cobro. Si Paddle falla, no se borra nada.
    let suscripciones = 0;
    try {
      suscripciones = await cancelarSuscripciones(iglesia, clientePaddle(Deno.env.get("PADDLE_API_KEY") ?? ""));
    } catch (e) {
      console.error("eliminar-mi-iglesia: Paddle", iglesiaId, e);
      return json({ error: "No pudimos cancelar tu suscripción, así que no se borró nada. Intenta de nuevo en un momento o escríbenos." }, 502);
    }

    // 2-4) Archivos, la iglesia y las cuentas de su gente (también la tuya).
    try {
      const { archivos, cuentas, fallidas } = await borrarTodo(admin, iglesiaId, ids);
      console.log("eliminar-mi-iglesia", JSON.stringify({ iglesia: iglesiaId, nombre: iglesia.nombre, por: caller.id, suscripciones, archivos, cuentas, fallidas: fallidas.length }));
      return json({ success: true, nombre: iglesia.nombre, suscripciones_canceladas: suscripciones }, 200);
    } catch (e) {
      console.error("eliminar-mi-iglesia: borrar", iglesiaId, e);
      return json({ error: "No se pudo terminar de eliminar tu iglesia. Escríbenos y lo terminamos nosotros." + (suscripciones ? " Tu suscripción ya quedó cancelada." : "") }, 500);
    }
  } catch (e) {
    return json({ error: "Error inesperado: " + (e instanceof Error ? e.message : String(e)) }, 500);
  }
});
