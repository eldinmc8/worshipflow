import { createClient } from "jsr:@supabase/supabase-js@2";
import { armarCorreoBienvenida, enviarBienvenidaIglesia, mandarPorResend } from "../_shared/correoBienvenida.js";

// Correo de bienvenida (2026-11-30) para las iglesias que ya existían antes de que crear-iglesia lo mandara solo,
// y para mandar una prueba. Se llama desde SQL (net.http_post) con el secreto 'bienvenida_secret' del Vault en el
// header x-bienvenida-secret, igual que procesar-recordatorios (el secreto nunca se escribe en un archivo ni chat).
//   { "prueba": "correo@x.com", "iglesia_id": "..." }  → manda el correo de esa iglesia a ese correo, SIN marcarla.
//   { "pendientes": true, "limite": 40 }               → manda a las iglesias activas sin bienvenida_enviada_en.
//   { "contar": true }                                 → solo dice cuántas faltan.

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "No permitido" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const secreto = req.headers.get("x-bienvenida-secret");
  const { data: valido } = secreto ? await admin.rpc("verificar_secreto_bienvenida", { p_secreto: secreto }) : { data: false };
  if (valido !== true) return json({ error: "No autorizado" }, 401);
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) return json({ error: "Falta RESEND_API_KEY" }, 500);

  const body = await req.json().catch(() => ({}));

  if (body.prueba) {
    const { data: ig } = await admin.from("iglesias")
      .select("nombre, plan, grupo_beneficio, beneficio_activado_en, beneficio_plazo_hasta").eq("id", body.iglesia_id).maybeSingle();
    const { data: u } = await admin.from("usuarios").select("nombre").eq("email", String(body.prueba).toLowerCase()).maybeSingle();
    const correo = armarCorreoBienvenida({
      nombre: u?.nombre || "", iglesia: ig?.nombre || "Iglesia de prueba", plan: ig?.plan || "gratis",
      grupoBeneficio: ig?.grupo_beneficio, beneficioActivadoEn: ig?.beneficio_activado_en, beneficioPlazoHasta: ig?.beneficio_plazo_hasta,
    });
    correo.asunto = "[Prueba] " + correo.asunto;
    try {
      await mandarPorResend(apiKey, String(body.prueba), correo);
      return json({ enviado: true });
    } catch (e) {
      return json({ error: String(e) }, 500);
    }
  }

  const { data: faltan, error } = await admin.from("iglesias").select("id").is("bienvenida_enviada_en", null)
    .eq("activa", true).order("created_at", { ascending: true });
  if (error) return json({ error: error.message }, 500);
  if (body.contar || !body.pendientes) return json({ faltan: faltan?.length ?? 0 });

  const limite = Math.min(Number(body.limite) || 40, 80);
  const resultado: Record<string, number> = {};
  const errores: string[] = [];
  for (const { id } of (faltan ?? []).slice(0, limite)) {
    try {
      const r = await enviarBienvenidaIglesia(admin, id, apiKey);
      resultado[r] = (resultado[r] ?? 0) + 1;
    } catch (e) {
      resultado.error = (resultado.error ?? 0) + 1;
      errores.push(`${id}: ${String(e)}`);
      console.error(`bienvenida falló para iglesia ${id}:`, e);
    }
    await esperar(600); // Resend deja 2 correos por segundo
  }
  return json({ resultado, errores, quedan: Math.max((faltan?.length ?? 0) - limite, 0) });
});
