import { createClient } from "jsr:@supabase/supabase-js@2";
import { confirmacionValida, motivoParaNoBorrar } from "../_shared/borrarCuenta.js";

// "Eliminar mi cuenta" desde Ajustes → Mi cuenta (Eldin, 2027-01-01). Cualquier persona borra SOLO su propia cuenta
// (la de la sesión; nunca otra que mande el cliente), escribiendo ELIMINAR para confirmar. Su fila de usuarios y lo suyo
// caen en cascada con la cuenta de Auth; lo que creó (canciones, cultos, grupos) se queda en la iglesia sin autor.
// No deja una iglesia sin administrador: ver _shared/borrarCuenta.js.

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

    let body: { confirmacion?: string } = {};
    try { body = await req.json(); } catch { /* vacío */ }
    if (!confirmacionValida(body.confirmacion)) return json({ error: "Escribe ELIMINAR para confirmar. No se borró nada." }, 400);

    const admin = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: yo } = await admin.from("usuarios").select("id, rol, iglesia_id").eq("id", caller.id).maybeSingle();
    const { data: sup } = await admin.from("super_admins").select("usuario_id").eq("usuario_id", caller.id).maybeSingle();

    let otrosAdmins = 0, otrosMiembros = 0;
    if (yo?.iglesia_id && yo.rol === "admin") {
      const { count: a } = await admin.from("usuarios").select("id", { count: "exact", head: true })
        .eq("iglesia_id", yo.iglesia_id).eq("rol", "admin").eq("estado", "activo").neq("id", caller.id);
      const { count: m } = await admin.from("usuarios").select("id", { count: "exact", head: true })
        .eq("iglesia_id", yo.iglesia_id).neq("id", caller.id);
      otrosAdmins = a ?? 0; otrosMiembros = m ?? 0;
    }
    const motivo = motivoParaNoBorrar({ yo, esSuper: !!sup, otrosAdmins, otrosMiembros });
    if (motivo) return json({ error: motivo }, 409);

    // La única referencia a usuarios que no se borra ni se vacía sola (ON DELETE NO ACTION).
    await admin.from("asistente_config").update({ actualizado_por: null }).eq("actualizado_por", caller.id);

    const { error } = await admin.auth.admin.deleteUser(caller.id);
    if (error && !/not found/i.test(error.message)) {
      console.error("eliminar-mi-cuenta", caller.id, error.message);
      return json({ error: "No se pudo eliminar tu cuenta. Intenta de nuevo o escríbenos." }, 500);
    }
    console.log("eliminar-mi-cuenta", JSON.stringify({ usuario: caller.id, iglesia: yo?.iglesia_id ?? null }));
    return json({ success: true }, 200);
  } catch (e) {
    return json({ error: "Error inesperado: " + (e instanceof Error ? e.message : String(e)) }, 500);
  }
});
