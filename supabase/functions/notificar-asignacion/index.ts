import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(payload: unknown, status: number) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const TIPOS_VALIDOS = ["asignacion", "recordatorio", "general"];

// Manda una notificación in-app (tabla notificaciones) y, si el usuario tiene algún dispositivo
// suscrito a push, también un Web Push real — usado tanto aquí (asignaciones) como por
// procesar-recordatorios (recordatorios programados). Si no hay llaves VAPID configuradas todavía,
// simplemente no manda push y deja la notificación in-app funcionando igual.
async function enviarPush(
  admin: ReturnType<typeof createClient>,
  usuarioId: string,
  payload: { title: string; body: string },
) {
  const vapidPublic = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivate = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidSubject = Deno.env.get("VAPID_SUBJECT");
  if (!vapidPublic || !vapidPrivate || !vapidSubject) return;
  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

  const { data: subs } = await admin.from("push_subscriptions").select("*").eq("usuario_id", usuarioId);
  for (const sub of subs ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
      );
    } catch (e) {
      // 404/410: el navegador dice que esa suscripción ya no existe (se desinstaló, expiró, etc.).
      const statusCode = (e as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await admin.from("push_subscriptions").delete().eq("id", sub.id);
      }
    }
  }
}

const REGEX_PREDICACION = /pr[eé]dic|serm[oó]n|mensaje/i;
// Mismo criterio que esBloquePredicacion (src/lib/predicacion.js): manda la marca manual
// (estructura.predicacion) y, si no hay, el nombre del bloque.
function esBloquePredicacion(b: { titulo: string | null; estructura?: unknown }) {
  const e = b.estructura as { predicacion?: unknown } | null | undefined;
  if (e && !Array.isArray(e) && typeof e.predicacion === "boolean") return e.predicacion;
  return REGEX_PREDICACION.test(b.titulo || "");
}

async function avisarBosquejoEnviado(
  admin: ReturnType<typeof createClient>,
  callerId: string,
  iglesiaId: string,
  bloqueId: string,
  puedeAsignar: boolean,
  pasa: string | null = null,
) {
  if (!bloqueId) return json({ error: "Falta bloque_id." }, 400);
  const { data: bloque } = await admin.from("items_servicio").select("id, evento_id, tipo, titulo, estructura, iglesia_id").eq("id", bloqueId).maybeSingle();
  if (!bloque || bloque.iglesia_id !== iglesiaId || bloque.tipo !== "bloque" || !esBloquePredicacion(bloque)) {
    return json({ error: "Ese bloque no es de Predicación." }, 400);
  }
  const { count: asignado } = await admin.from("miembros_rol").select("id", { count: "exact", head: true })
    .eq("item_servicio_id", bloqueId).eq("usuario_id", callerId);
  if (!asignado && !puedeAsignar) return json({ error: "No tienes permiso para avisar sobre este bosquejo." }, 403);

  // Solo justo después de enviarlo (evita que se use para mandar el mismo aviso una y otra vez).
  const { data: bosquejo } = await admin.from("bosquejos").select("titulo, enviado_at").eq("item_servicio_id", bloqueId).maybeSingle();
  if (!bosquejo?.enviado_at || Date.now() - new Date(bosquejo.enviado_at).getTime() > 10 * 60_000) {
    return json({ error: "Ese bosquejo no se acaba de enviar." }, 400);
  }

  const { data: evento } = await admin.from("eventos").select("titulo").eq("id", bloque.evento_id).single();
  const { data: quien } = await admin.from("usuarios").select("nombre").eq("id", callerId).single();

  // Destinatarios: los asignados al bloque de Multimedia de ese evento; si no hay, el equipo con rol Multimedia.
  const { data: bloquesMultimedia } = await admin.from("items_servicio").select("id")
    .eq("evento_id", bloque.evento_id).eq("tipo", "bloque").ilike("titulo", "%multimedia%");
  let destinatarios: string[] = [];
  const idsMultimedia = (bloquesMultimedia ?? []).map((b: { id: string }) => b.id);
  if (idsMultimedia.length) {
    const { data: enc } = await admin.from("miembros_rol").select("usuario_id").in("item_servicio_id", idsMultimedia).not("usuario_id", "is", null);
    destinatarios = (enc ?? []).map((m: { usuario_id: string }) => m.usuario_id);
  }
  if (destinatarios.length === 0) {
    const { data: equipo } = await admin.from("usuarios").select("id").eq("iglesia_id", iglesiaId).eq("rol", "multimedia");
    destinatarios = (equipo ?? []).map((u: { id: string }) => u.id);
  }
  destinatarios = [...new Set(destinatarios)].filter((id) => id !== callerId);

  const titulo = `Bosquejo listo: ${bosquejo.titulo}`;
  const nombre = quien?.nombre || "El predicador";
  // Quién pasa las diapositivas (2026-12-25): lo eligió al enviarlo. Es solo para el texto del aviso; lo que la
  // consola obedece sale de las diapositivas mismas (estructura.pasa).
  const quienPasa = pasa === "predicador" ? ` Las pasará ${nombre} desde su celular; tú también puedes moverlas si hace falta.`
    : pasa === "multimedia" ? " Tú pasas las diapositivas desde la consola." : "";
  const cuerpo = `${nombre} envió su bosquejo para "${evento?.titulo || "el culto"}". Las diapositivas ya están en el Setlist.${quienPasa}`;
  for (const usuarioId of destinatarios) {
    const { error } = await admin.from("notificaciones").insert({ usuario_id: usuarioId, tipo: "general", titulo, cuerpo, evento_id: bloque.evento_id, iglesia_id: iglesiaId });
    if (!error) await enviarPush(admin, usuarioId, { title: titulo, body: cuerpo });
  }
  return json({ success: true, avisados: destinatarios.length }, 200);
}

// Revisión del pastor (2026-12-25, migración 20261225000000_pastor_revisa_bosquejos.sql): la app acaba de cambiar una
// revisión con bosquejo_pedir_revision o bosquejo_devolver y pide avisar. Todo sale de la revisión misma (nada del cuerpo
// más que el bloque): solo si cambió en los últimos 10 minutos y la cambió quien llama. Por_revisar → a los pastores
// (rol Pastor o un rol con "revisar_bosquejos", activos); devuelto/aprobado → a quien lo mandó y a quien predica en ese
// bloque. No se repite el mismo aviso a la misma persona en 2 minutos.
async function avisarRevisionBosquejo(admin: ReturnType<typeof createClient>, callerId: string, iglesiaId: string, bloqueId: string) {
  if (!bloqueId) return json({ error: "Falta bloque_id." }, 400);
  const { data: r } = await admin.from("revisiones_bosquejo")
    .select("item_servicio_id, evento_id, iglesia_id, estado, copia, comentarios, enviado_por, revisado_por, updated_at")
    .eq("item_servicio_id", bloqueId).maybeSingle();
  if (!r || r.iglesia_id !== iglesiaId) return json({ error: "Esa revisión no existe." }, 400);
  if (Date.now() - new Date(r.updated_at).getTime() > 10 * 60_000) return json({ error: "Esa revisión no acaba de cambiar." }, 400);
  const quienLaCambio = r.estado === "por_revisar" ? r.enviado_por : r.revisado_por;
  if (quienLaCambio !== callerId) return json({ error: "No tienes permiso para avisar sobre esta revisión." }, 403);

  const { data: evento } = await admin.from("eventos").select("titulo").eq("id", r.evento_id).single();
  const { data: quien } = await admin.from("usuarios").select("nombre").eq("id", callerId).single();
  const tituloBosquejo = String((r.copia as { titulo?: string } | null)?.titulo || "").trim() || "tu bosquejo";
  const cuantos = Array.isArray(r.comentarios) ? r.comentarios.length : 0;
  const nombre = quien?.nombre || (r.estado === "por_revisar" ? "Un predicador" : "El pastor");

  let destinatarios: string[] = [];
  let titulo = "", cuerpo = "";
  if (r.estado === "por_revisar") {
    const { data: gente } = await admin.from("usuarios").select("id, rol, rol_id").eq("iglesia_id", iglesiaId).eq("estado", "activo");
    const idsRoles = [...new Set((gente ?? []).map((u: { rol_id: string | null }) => u.rol_id).filter(Boolean))];
    let conPermiso = new Set<string>();
    if (idsRoles.length) {
      const { data: roles } = await admin.from("roles_app").select("id, permisos").in("id", idsRoles);
      conPermiso = new Set((roles ?? []).filter((x: { permisos?: Record<string, unknown> }) => x.permisos?.revisar_bosquejos === true).map((x: { id: string }) => x.id));
    }
    destinatarios = (gente ?? []).filter((u: { rol: string; rol_id: string | null }) => u.rol === "pastor" || (u.rol_id && conPermiso.has(u.rol_id))).map((u: { id: string }) => u.id);
    titulo = `Bosquejo para revisar: ${tituloBosquejo}`;
    cuerpo = `${nombre} te mandó su bosquejo para "${evento?.titulo || "el culto"}". Revísalo y devuélvelo con tus comentarios.`;
  } else {
    const { data: predican } = await admin.from("miembros_rol").select("usuario_id").eq("item_servicio_id", bloqueId).not("usuario_id", "is", null);
    destinatarios = [r.enviado_por, ...(predican ?? []).map((m: { usuario_id: string }) => m.usuario_id)].filter(Boolean) as string[];
    if (r.estado === "aprobado") {
      titulo = `Bosquejo aprobado: ${tituloBosquejo}`;
      cuerpo = `${nombre} aprobó tu bosquejo${cuantos ? ` y te dejó ${cuantos} comentario${cuantos === 1 ? "" : "s"}` : ""}. Ya lo puedes enviar a Multimedia.`;
    } else {
      titulo = `El pastor revisó tu bosquejo: ${tituloBosquejo}`;
      cuerpo = `${nombre} te lo devolvió con ${cuantos} comentario${cuantos === 1 ? "" : "s"}. Ábrelo para ver sus correcciones.`;
    }
  }
  destinatarios = [...new Set(destinatarios)].filter((id) => id !== callerId);
  if (!destinatarios.length) return json({ success: true, avisados: 0 }, 200);

  const desde = new Date(Date.now() - 2 * 60_000).toISOString();
  const { data: yaAvisados } = await admin.from("notificaciones").select("usuario_id").in("usuario_id", destinatarios).eq("titulo", titulo).gte("created_at", desde);
  const saltar = new Set((yaAvisados ?? []).map((n: { usuario_id: string }) => n.usuario_id));
  let avisados = 0;
  for (const usuarioId of destinatarios) {
    if (saltar.has(usuarioId)) continue;
    const { error } = await admin.from("notificaciones").insert({ usuario_id: usuarioId, tipo: "general", titulo, cuerpo, evento_id: r.evento_id, iglesia_id: iglesiaId });
    if (!error) { avisados++; await enviarPush(admin, usuarioId, { title: titulo, body: cuerpo }); }
  }
  return json({ success: true, avisados }, 200);
}

// "Pide entrar a la iglesia" (2026-12-18): quien abrió el enlace para unirse acaba de quedar pendiente
// y se les avisa a los administradores activos de ESA iglesia (campanita + push). Quien llama todavía no
// tiene fila en "usuarios", así que esto va antes de ese chequeo; el servidor saca todo de la solicitud
// (nada del cuerpo), solo si está pendiente y es de los últimos 10 minutos, y no repite el aviso de la
// misma persona en 12 horas (volver a abrir el enlace no manda otro).
const TITULO_SOLICITUD = "Pide entrar a la iglesia";
async function avisarSolicitudIngreso(admin: ReturnType<typeof createClient>, callerId: string) {
  const { data: sol } = await admin.from("solicitudes_ingreso").select("iglesia_id, nombre, email, estado, creado_at")
    .eq("usuario_id", callerId).maybeSingle();
  if (!sol || sol.estado !== "pendiente") return json({ error: "No hay una solicitud pendiente." }, 400);
  if (Date.now() - new Date(sol.creado_at).getTime() > 10 * 60_000) return json({ success: true, avisados: 0 }, 200);

  const { data: admins } = await admin.from("usuarios").select("id")
    .eq("iglesia_id", sol.iglesia_id).eq("rol", "admin").eq("estado", "activo");
  const ids = [...new Set((admins ?? []).map((u: { id: string }) => u.id))];
  if (!ids.length) return json({ success: true, avisados: 0 }, 200);

  const quien = sol.nombre || sol.email;
  const cuerpo = `${quien} (${sol.email}) abrió el enlace para unirse. Apruébalo en Ajustes → Miembros y roles.`;
  const desde = new Date(Date.now() - 12 * 3600_000).toISOString();
  const { data: yaAvisados } = await admin.from("notificaciones").select("usuario_id")
    .in("usuario_id", ids).eq("titulo", TITULO_SOLICITUD).like("cuerpo", `%(${sol.email})%`).gte("created_at", desde);
  const saltar = new Set((yaAvisados ?? []).map((n: { usuario_id: string }) => n.usuario_id));

  let avisados = 0;
  for (const usuarioId of ids) {
    if (saltar.has(usuarioId)) continue;
    const { error } = await admin.from("notificaciones").insert({ usuario_id: usuarioId, tipo: "general", titulo: TITULO_SOLICITUD, cuerpo, iglesia_id: sol.iglesia_id });
    if (!error) { avisados++; await enviarPush(admin, usuarioId, { title: TITULO_SOLICITUD, body: cuerpo }); }
  }
  return json({ success: true, avisados }, 200);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    // Pueden generar una notificación de asignación quienes pueden asignar gente en la app: el
    // administrador, un rol con permisos de Setlist/eventos/ministerios, o el líder de un grupo
    // (asigna encargados en los bloques vinculados a su grupo — 2026-10-30).
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "No autorizado." }, 401);
    const callerClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !caller) return json({ error: "Sesión inválida." }, 401);
    const body = await req.json();
    if (body.accion === "solicitud_ingreso") return await avisarSolicitudIngreso(admin, caller.id);

    const { data: callerRow } = await admin.from("usuarios").select("rol, rol_id, iglesia_id").eq("id", caller.id).single();
    if (!callerRow) return json({ error: "No autorizado." }, 403);
    let puedeAsignar = callerRow.rol === "admin";
    if (!puedeAsignar && callerRow.rol_id) {
      const { data: rolApp } = await admin.from("roles_app").select("permisos, protegido").eq("id", callerRow.rol_id).single();
      const p = rolApp?.permisos || {};
      puedeAsignar = !!(rolApp?.protegido || p.editar_eventos_setlist || p.editar_setlist || p.gestionar_eventos || p.gestionar_ministerios);
    }
    if (!puedeAsignar) {
      const { count } = await admin.from("ministerios").select("id", { count: "exact", head: true })
        .eq("lider_id", caller.id).eq("iglesia_id", callerRow.iglesia_id);
      puedeAsignar = (count ?? 0) > 0;
    }

    // "Bosquejo listo" (2026-11-01): el predicador acaba de enviar su bosquejo y se le avisa a Multimedia.
    // Lo puede pedir el predicador asignado aunque no pueda asignar gente; los destinatarios los decide el
    // servidor (nunca el que llama), así nadie puede usar esto para mandar avisos a quien quiera.
    if (body.accion === "bosquejo_enviado") {
      const pasa = body.pasa === "predicador" || body.pasa === "multimedia" ? body.pasa : null;
      return await avisarBosquejoEnviado(admin, caller.id, callerRow.iglesia_id, String(body.bloque_id || ""), puedeAsignar, pasa);
    }
    // Revisión del pastor (2026-12-25): la puede pedir quien mandó o revisó el bosquejo, aunque no pueda asignar gente.
    if (body.accion === "bosquejo_revision") {
      return await avisarRevisionBosquejo(admin, caller.id, callerRow.iglesia_id, String(body.bloque_id || ""));
    }

    if (!puedeAsignar) return json({ error: "No tienes permiso para avisar asignaciones." }, 403);

    const usuario_id = String(body.usuario_id || "");
    const tipo = TIPOS_VALIDOS.includes(body.tipo) ? body.tipo : "general";
    const titulo = String(body.titulo || "").trim();
    const cuerpo = body.cuerpo ? String(body.cuerpo) : null;
    const evento_id = body.evento_id || null;
    if (!usuario_id) return json({ error: "Falta usuario_id." }, 400);
    if (!titulo) return json({ error: "Falta título." }, 400);

    // La notificación necesita SU iglesia_id explícito (ver el mismo problema arreglado en
    // crear-usuario) — se toma la del USUARIO QUE LA RECIBE, no la del admin que la manda, y de paso
    // sirve de chequeo: un admin no debería poder notificar a alguien de otra iglesia (no tendría
    // cómo haberlo visto en su propia app para asignarlo en primer lugar, pero por si acaso).
    const { data: destinatario } = await admin.from("usuarios").select("iglesia_id").eq("id", usuario_id).single();
    if (!destinatario || destinatario.iglesia_id !== callerRow.iglesia_id) {
      return json({ error: "Ese usuario no pertenece a tu iglesia." }, 403);
    }

    const { error: insertError } = await admin
      .from("notificaciones")
      .insert({ usuario_id, tipo, titulo, cuerpo, evento_id, iglesia_id: destinatario.iglesia_id });
    if (insertError) return json({ error: "No se pudo guardar la notificación: " + insertError.message }, 400);

    await enviarPush(admin, usuario_id, { title: titulo, body: cuerpo || "" });

    return json({ success: true }, 200);
  } catch (e) {
    return json({ error: "Error inesperado: " + (e instanceof Error ? e.message : String(e)) }, 500);
  }
});
