import { createClient } from "jsr:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk@1.25.0";
import { ESQUEMA, INSTRUCCIONES, MAX_FRASE, hoyConfiable, leerRespuesta, mensajeParaLaIA } from "../_shared/ayudanteFrase.js";

// Asistente "¿Qué hago por ti?" (Eldin, 2026-12-24): recibe UNA frase ("pon a Ana en el piano el domingo") y
// devuelve los pasos que entendió. No lee ni cambia nada de la iglesia: eso lo hace la app con sus funciones de siempre.
//   { modo: "estado" }  → { activo }          (¿esta iglesia ya lo tiene?)
//   { frase, hoy }      → { pasos, uso }      (gasta uno del tope diario del plan)
// Con el header x-bienvenida-secret (desde SQL) entiende la frase sin sesión y sin gastar el tope: sirve para
// repasar muchas frases cuando se cambian las instrucciones. Con { contar: true } no usa la IA (no cuesta): solo dice si la
// clave sirve y cuánto mide el pedido. Eso NO revisa el molde de la respuesta (ESQUEMA): si se cambia, mandar una frase.
const MODELO = "claude-haiku-5-5";

// Abierto a los administradores de todas las iglesias (Eldin, 2027-01-02: "liberemos todo, con los límites"): cada plan
// tiene su tope diario (wf_limites_plan: Gratis y sin plan 5, Ministerio 30, Crecimiento 60, Iglesia 100).
const ABIERTO_A_TODAS = true;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

// Una consulta que falla no es un "no": se repite y, si sigue, es un error. Pasa poquísimo, pero un tropiezo de un segundo
// no debe decirle a nadie que no tiene el asistente (la app lo recordaría una semana).
// deno-lint-ignore no-explicit-any
async function leer(consulta: () => PromiseLike<{ data: any; error: unknown }>) {
  let r = await consulta();
  if (r.error) r = await consulta();
  if (r.error) throw r.error;
  return r.data;
}

const NO_ENTENDI: Record<string, string> = {
  larga: "Es mucho de una sola vez. Pídemelo en dos partes.",
  rechazo: "Con eso no puedo ayudarte. Pídeme algo de tus cultos.",
  ilegible: "No te entendí. Dímelo con otras palabras.",
};

const laIA = () => new Anthropic({ timeout: 25_000, maxRetries: 1 });
const pedido = (frase: string, hoy: string): Anthropic.MessageCountTokensParams => ({
  model: MODELO,
  system: [{ type: "text", text: INSTRUCCIONES, cache_control: { type: "ephemeral" } }],
  messages: [{ role: "user", content: mensajeParaLaIA({ frase, hoy }) }],
  output_config: { effort: "low", format: { type: "json_schema", schema: ESQUEMA } },
});
async function entender(frase: string, hoy: string) {
  const message = await laIA().messages.create({ ...pedido(frase, hoy), max_tokens: 4000 } as Anthropic.MessageCreateParamsNonStreaming);
  return { leido: leerRespuesta(message), usage: message.usage };
}

// Lo que ve la persona cuando la IA falla. Si es algo de la cuenta de la IA, solo el dueño de la plataforma lee el motivo.
function explicarFallo(e: unknown, esDueno: boolean) {
  if (e instanceof Anthropic.APIConnectionTimeoutError) return "Tardé demasiado. Intenta otra vez.";
  if (e instanceof Anthropic.RateLimitError || e instanceof Anthropic.OverloadedError) return "Hay mucha gente pidiéndome cosas. Intenta en un momento.";
  const base = "El asistente no está disponible en este momento. Intenta más tarde.";
  return esDueno && e instanceof Anthropic.APIError ? `${base} (Solo tú ves esto: ${e.apiMessage || e.message})` : base;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "No permitido." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({}));
    const frase = String(body.frase ?? "").trim();

    const secreto = req.headers.get("x-bienvenida-secret");
    if (secreto) {
      const valido = await leer(() => admin.rpc("verificar_secreto_bienvenida", { p_secreto: secreto }));
      if (valido !== true) return json({ error: "No autorizado." }, 401);
      const inicio = Date.now(), hoy = hoyConfiable(body.hoy);
      try {
        if (body.contar) return json({ ...await laIA().messages.countTokens(pedido(frase, hoy)), ms: Date.now() - inicio });
        const { leido, usage } = await entender(frase, hoy);
        return json({ frase, ...leido, usage, ms: Date.now() - inicio });
      } catch (e) {
        return json({ frase, error: explicarFallo(e, true) }, 503);
      }
    }

    const sesion = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: { user }, error: sinSesion } = await sesion.auth.getUser();
    if (!user && !(sinSesion?.status && sinSesion.status >= 400 && sinSesion.status < 500)) throw sinSesion;
    if (!user) return json({ error: "Tu sesión se cerró. Vuelve a entrar." }, 401);
    const quien = await leer(() => admin.from("usuarios").select("rol, estado, iglesia_id").eq("id", user.id).maybeSingle());
    const duenos = await leer(() => admin.from("super_admins").select("usuario_id"));
    const idsDuenos: string[] = (duenos ?? []).map((d: { usuario_id: string }) => d.usuario_id);
    let activo = quien?.rol === "admin" && quien.estado === "activo";
    if (activo && !ABIERTO_A_TODAS) {
      const deSuIglesia = await leer(() => admin.from("usuarios").select("id").in("id", idsDuenos).eq("iglesia_id", quien.iglesia_id));
      activo = !!deSuIglesia?.length;
    }
    if (body.modo === "estado") return json({ activo });
    if (!activo) return json({ error: "El asistente todavía no está activo en tu cuenta.", activo: false }, 403);
    if (frase.length < 2) return json({ error: "Dime qué necesitas." }, 400);
    if (frase.length > MAX_FRASE) return json({ error: NO_ENTENDI.larga }, 400);

    // El tope de hoy se aparta ANTES de preguntarle a la IA (la base lo cuenta una sola vez aunque pidan dos a la par).
    const tope = { p_iglesia: quien.iglesia_id };
    const { data: reserva, error: sinTope } = await admin.rpc("reservar_mensaje_asistente", tope);
    if (sinTope) throw sinTope;
    const uso = { usados: reserva.usados, limite: reserva.limite };
    if (!reserva.permitido) return json({ error: `Hoy tu iglesia ya usó sus ${uso.limite} pedidos al asistente. Mañana se renuevan.`, uso }, 429);

    let respuesta;
    try {
      respuesta = await entender(frase, hoyConfiable(body.hoy));
    } catch (e) {
      console.error("ayudante: la IA no respondió:", e instanceof Error ? e.message : e);
      await admin.rpc("devolver_mensaje_asistente", tope); // si la IA falló, ese pedido no cuenta
      return json({ error: explicarFallo(e, idsDuenos.includes(user.id)), uso: { ...uso, usados: uso.usados - 1 } }, 503);
    }
    const { leido, usage } = respuesta;
    await admin.rpc("sumar_tokens_asistente", {
      ...tope,
      p_entrada: usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
      p_salida: usage.output_tokens,
    });
    if (leido.problema) return json({ error: NO_ENTENDI[leido.problema], uso }, 422);
    return json({ pasos: leido.pasos, uso });
  } catch (e) {
    console.error("ayudante:", e instanceof Error ? e.message : e);
    return json({ error: "El asistente no está disponible en este momento. Intenta más tarde." }, 500);
  }
});
