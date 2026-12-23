import { createClient } from "jsr:@supabase/supabase-js@2";

// Avisos de Paddle (pedido de Eldin, 2026-11-13). Paddle llama aquí cada vez que una suscripción se crea,
// se renueva, se cancela o deja de pagarse, y esta función actualiza el plan de la iglesia.
//
// - No pide sesión (verify_jwt = false): la seguridad es la firma Paddle-Signature, hecha con el secreto
//   del destino de notificaciones (PADDLE_WEBHOOK_SECRET). Sin firma válida no se toca nada.
// - La iglesia viaja en custom_data.iglesia_id (lo pone la página de pago). Si no viene, se busca por el
//   id de la suscripción ya guardado.
// - Plan pagado: plan_vence = fin del periodo pagado + 3 días de gracia. Si deja de pagar o cancela, la
//   fecha ya no se mueve y al pasar la iglesia cuenta como Gratis (wf_plan_efectivo). Nada se borra.

import { firmaValida, cambiosPorSuscripcion, precios } from "./logica.ts";
import { cambiosPorBeneficio } from "./beneficio.ts";
import { armarCorreoPagoFallido, DIAS_SIN_REPETIR, tocaAvisarPagoFallido } from "../_shared/correoPagoFallido.js";

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

// Correo al admin cuando un cobro falla (Eldin, 2026-12-22). Nunca lanza error: el plan ya quedó actualizado y
// Paddle debe recibir su 200 aunque el correo falle.
// deno-lint-ignore no-explicit-any
async function avisarPagoFallido(admin: any, evento: any, iglesiaId: string) {
  try {
    const apiKey = Deno.env.get("RESEND_API_KEY");
    if (!apiKey) throw new Error("Falta RESEND_API_KEY");
    // Una sola vez por cobro: si la iglesia ya tuvo otro aviso de pago fallido hace poco, no se repite.
    const desde = new Date(new Date(evento.occurred_at).getTime() - DIAS_SIN_REPETIR * 86400000).toISOString();
    const { data: previos, error } = await admin.from("pagos_eventos").select("id").eq("iglesia_id", iglesiaId)
      .eq("tipo", "subscription.past_due").neq("id", evento.event_id).gte("ocurrido", desde).limit(1);
    if (error) throw new Error(error.message);
    if (previos?.length) return;

    const { data: ig } = await admin.from("iglesias").select("nombre, plan, plan_vence, activa").eq("id", iglesiaId).maybeSingle();
    const { data: ad } = await admin.from("usuarios").select("email, nombre").eq("iglesia_id", iglesiaId)
      .eq("rol", "admin").eq("estado", "activo").order("created_at", { ascending: true }).limit(1);
    if (!ig?.activa || !ad?.[0]?.email) return;
    const c = armarCorreoPagoFallido({
      nombre: String(ad[0].nombre || "").trim().split(/\s+/)[0] || "", iglesia: ig.nombre || "tu iglesia", plan: ig.plan,
      enGratis: ig.plan === "gratis" || (!!ig.plan_vence && new Date(ig.plan_vence) <= new Date()),
    });
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": `pago-fallido-${evento.event_id}` },
      body: JSON.stringify({ from: "WorshipFlow <acceso@worshipflowapp.com>", to: [ad[0].email], reply_to: "worshipflowiglesia@gmail.com", subject: c.asunto, html: c.html, text: c.texto }),
    });
    if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
  } catch (e) {
    console.error("correo de pago fallido", iglesiaId, String(e));
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const cuerpo = await req.text();
  const secreto = Deno.env.get("PADDLE_WEBHOOK_SECRET") ?? "";
  if (!(await firmaValida(req.headers.get("Paddle-Signature"), cuerpo, secreto))) {
    return json({ error: "Firma no válida" }, 401);
  }

  // deno-lint-ignore no-explicit-any
  let evento: any;
  try {
    evento = JSON.parse(cuerpo);
  } catch {
    return json({ error: "Cuerpo no válido" }, 400);
  }
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const tipo: string = evento.event_type ?? "";
  const sub = evento.data ?? {};

  // Solo nos importan las suscripciones; el resto se registra y se responde 200 para que Paddle no reintente.
  let iglesiaId: string | null = null;
  if (tipo.startsWith("subscription.")) {
    const delPago = String(sub.custom_data?.iglesia_id ?? "");
    iglesiaId = /^[0-9a-f-]{36}$/i.test(delPago) ? delPago : null;
    if (!iglesiaId && sub.id) {
      const { data } = await admin.from("iglesias").select("id").eq("paddle_suscripcion_id", sub.id).maybeSingle();
      iglesiaId = data?.id ?? null;
    }
  }

  // Registro (y freno a duplicados: si el event_id ya estaba, no se vuelve a aplicar).
  const { error: errReg } = await admin.from("pagos_eventos").insert({
    id: evento.event_id, tipo, iglesia_id: iglesiaId, ocurrido: evento.occurred_at ?? null, datos: evento,
  });
  if (errReg) {
    if (errReg.code === "23505") return json({ ok: true, repetido: true });
    // Si la iglesia no existe (FK), igual registramos sin iglesia.
    if (errReg.code === "23503") {
      await admin.from("pagos_eventos").insert({ id: evento.event_id, tipo, iglesia_id: null, ocurrido: evento.occurred_at ?? null, datos: evento });
      return json({ ok: true, sin_iglesia: true });
    }
    return json({ error: errReg.message }, 500);
  }

  if (!tipo.startsWith("subscription.") || !iglesiaId) return json({ ok: true, ignorado: true });

  // Mientras estemos en el modo de prueba de Paddle (tarjetas de prueba, sin dinero real), solo se aplican
  // cambios a iglesias donde hay un super admin (la tuya), para que nadie suba de plan con una tarjeta de
  // prueba. Al pasar a cobros reales se pone el secreto PADDLE_MODO = real.
  if ((Deno.env.get("PADDLE_MODO") ?? "prueba") !== "real") {
    const { data: supers } = await admin.from("super_admins").select("usuario_id");
    const ids = (supers ?? []).map((s: { usuario_id: string }) => s.usuario_id);
    const { count } = ids.length
      ? await admin.from("usuarios").select("id", { count: "exact", head: true }).eq("iglesia_id", iglesiaId).in("id", ids)
      : { count: 0 };
    if (!count) return json({ ok: true, ignorado: "modo de prueba: iglesia sin super admin" });
  }

  const cuando = evento.occurred_at ?? new Date().toISOString();
  const normales = cambiosPorSuscripcion(sub, precios(Deno.env.get("PADDLE_PRECIOS")));

  // Beneficio de lanzamiento por grupo (2026-11-23): solo para iglesias con grupo_beneficio. Si las columnas
  // todavía no existen o falla la lectura, se sigue con la lógica de siempre.
  const { data: iglesia } = await admin.from("iglesias")
    .select("grupo_beneficio, beneficio_activado_en, beneficio_plazo_hasta")
    .eq("id", iglesiaId).maybeSingle();
  const delBeneficio = cambiosPorBeneficio(iglesia ?? null, tipo, sub, cuando);

  // La activación se guarda aparte (y solo si sigue sin activar), para que no se pierda si llega fuera de orden.
  if (delBeneficio && "beneficio_activado_en" in delBeneficio) {
    const { error: errBen } = await admin.from("iglesias").update(delBeneficio).eq("id", iglesiaId).is("beneficio_activado_en", null);
    if (errBen) return json({ error: errBen.message }, 500);
  }
  const extra = delBeneficio && !("beneficio_activado_en" in delBeneficio) ? delBeneficio : null;
  if (!normales && !extra) return json({ ok: true, sin_cambios: !delBeneficio });
  const cambios = { ...(normales ?? {}), ...(extra ?? {}) };

  // No aplicar un aviso más viejo que el último que ya se aplicó (Paddle puede reintentar fuera de orden).
  const { error } = await admin.from("iglesias")
    .update({ ...cambios, pago_evento_en: cuando })
    .eq("id", iglesiaId)
    .or(`pago_evento_en.is.null,pago_evento_en.lte."${cuando}"`);
  if (error) return json({ error: error.message }, 500);
  if (tocaAvisarPagoFallido(tipo, sub, cuando)) await avisarPagoFallido(admin, evento, iglesiaId);
  return json({ ok: true });
});
