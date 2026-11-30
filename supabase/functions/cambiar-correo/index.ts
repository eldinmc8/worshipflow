import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(payload: unknown, status: number) {
  return new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Corregir el correo de OTRA persona cuando se escribió mal (el correo rebota y nunca llegan sus avisos).
// Solo para el super admin (consola general) o el administrador de la misma iglesia. Cada quien cambia su propio
// correo desde Ajustes (con confirmación por correo), no por aquí. No toca nada del plan ni del beneficio de la iglesia.
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "No autorizado." }, 401);
    const callerClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
    const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !caller) return json({ error: "Sesión inválida." }, 401);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const { data: callerRow } = await admin.from("usuarios").select("rol, iglesia_id").eq("id", caller.id).maybeSingle();
    const { data: esSuperAdmin } = await admin.from("super_admins").select("usuario_id").eq("usuario_id", caller.id).maybeSingle();
    if (!esSuperAdmin && callerRow?.rol !== "admin") return json({ error: "Solo un administrador puede corregir un correo." }, 403);

    const body = await req.json();
    const id = String(body.id || "").trim();
    const nuevo = String(body.email || "").trim().toLowerCase();
    if (!id) return json({ error: "Falta el usuario." }, 400);
    if (!EMAIL_RE.test(nuevo)) return json({ error: "Ese correo no es válido." }, 400);
    if (id === caller.id) return json({ error: "Tu propio correo se cambia desde Ajustes." }, 400);

    const { data: objetivo } = await admin.from("usuarios").select("email, iglesia_id").eq("id", id).maybeSingle();
    if (!objetivo) return json({ error: "No encontramos a ese usuario." }, 404);
    if (!esSuperAdmin && objetivo.iglesia_id !== callerRow?.iglesia_id) return json({ error: "Ese usuario no pertenece a tu iglesia." }, 403);
    if (objetivo.email === nuevo) return json({ error: "Ese ya es su correo." }, 400);

    const { data: yaExiste } = await admin.from("usuarios").select("id").eq("email", nuevo).maybeSingle();
    if (yaExiste) return json({ error: "Ya existe una cuenta con ese correo." }, 400);

    // El correo nuevo queda confirmado porque lo escribe un administrador. Desde ese momento el correo viejo ya no
    // sirve para entrar (la pantalla lo avisa antes de guardar).
    const { error: authError } = await admin.auth.admin.updateUser(id, { email: nuevo, email_confirm: true });
    if (authError) return json({ error: "No se pudo cambiar el correo: " + authError.message }, 400);

    const { error: filaError } = await admin.from("usuarios").update({ email: nuevo }).eq("id", id);
    if (filaError) {
      // Deja las dos tablas iguales: si falla la fila, se devuelve el correo anterior en Auth.
      await admin.auth.admin.updateUser(id, { email: objetivo.email, email_confirm: true });
      return json({ error: "No se pudo guardar el correo: " + filaError.message }, 400);
    }
    return json({ success: true }, 200);
  } catch (e) {
    return json({ error: "Error inesperado: " + (e instanceof Error ? e.message : String(e)) }, 500);
  }
});
