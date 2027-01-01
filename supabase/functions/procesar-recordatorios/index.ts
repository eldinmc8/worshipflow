import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";
import { avisoBosquejoQueToca, textoAvisoBosquejo } from "../_shared/avisoBosquejo.js";

function json(payload: unknown, status: number) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

// Mismo helper que notificar-asignacion (cada Edge Function es un archivo independiente, sin código
// compartido entre ellas) — inserta la notificación in-app y, si hay llaves VAPID configuradas,
// también manda el Web Push real a cada dispositivo suscrito de ese usuario.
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
      const statusCode = (e as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await admin.from("push_subscriptions").delete().eq("id", sub.id);
      } else {
        // Antes esto se tragaba en silencio -- ahora al menos queda en los logs de la función para
        // poder ver si algo está fallando de forma repetida (ej. llaves VAPID vencidas).
        console.error(`enviarPush falló para usuario ${usuarioId}:`, e);
      }
    }
  }
}

// Todos los que tienen algo que ver con este evento, y CON QUÉ tarea puntual — por ítem del Setlist
// (título del bloque, o título de la canción si es tipo "cancion"), por rol del equipo de alabanza
// (Piano, Guitarra, Dirección de cantos...), y el LÍDER de cualquier ministerio vinculado a un bloque
// del Setlist (items_servicio.ministerio_id) — antes se quedaba afuera si ese líder no tenía además
// una fila propia en miembros_rol para ese bloque, así que un líder de ministerio podía no enterarse
// nunca de un recordatorio de "su" evento. Devuelve un mapa usuario_id -> lista de tareas (una persona
// puede tener más de una en el mismo evento, ej. Piano y Dirección de cantos a la vez) para poder
// personalizar el recordatorio ("te toca: Piano, Dirección de cantos") en vez de un aviso genérico.
type ItemServicioTarea = { id: string; tipo: string; titulo: string | null; ministerio_id: string | null; canciones: { titulo: string } | null };

async function tareasPorUsuario(admin: ReturnType<typeof createClient>, eventoId: string): Promise<Map<string, string[]>> {
  const { data: items } = await admin
    .from("items_servicio").select("id, tipo, titulo, ministerio_id, canciones(titulo)").eq("evento_id", eventoId) as { data: ItemServicioTarea[] | null };
  const { data: roles } = await admin.from("roles_evento").select("id, nombre").eq("evento_id", eventoId) as { data: { id: string; nombre: string }[] | null };
  const itemIds = (items ?? []).map((i: ItemServicioTarea) => i.id);
  const roleIds = (roles ?? []).map((r: { id: string }) => r.id);
  const ministerioIds = [...new Set((items ?? []).map((i: ItemServicioTarea) => i.ministerio_id).filter((id): id is string => !!id))];

  const mapa = new Map<string, string[]>();
  const agregar = (usuarioId: string, tarea: string) => {
    const lista = mapa.get(usuarioId) ?? [];
    if (!lista.includes(tarea)) lista.push(tarea);
    mapa.set(usuarioId, lista);
  };

  if (itemIds.length) {
    const { data: m1 } = await admin.from("miembros_rol").select("usuario_id, item_servicio_id").in("item_servicio_id", itemIds).not("usuario_id", "is", null);
    const itemsPorId = new Map((items ?? []).map((i: ItemServicioTarea) => [i.id, i]));
    (m1 ?? []).forEach((m: { usuario_id: string; item_servicio_id: string }) => {
      const it = itemsPorId.get(m.item_servicio_id);
      const tarea = it?.tipo === "cancion" ? (it.canciones?.titulo || "una canción") : (it?.titulo || "un bloque del setlist");
      agregar(m.usuario_id, tarea);
    });
  }
  if (roleIds.length) {
    const { data: m2 } = await admin.from("miembros_rol").select("usuario_id, rol_id").in("rol_id", roleIds).not("usuario_id", "is", null);
    const rolesPorId = new Map((roles ?? []).map((r: { id: string; nombre: string }) => [r.id, r.nombre]));
    (m2 ?? []).forEach((m: { usuario_id: string; rol_id: string }) => agregar(m.usuario_id, rolesPorId.get(m.rol_id) || "el equipo de alabanza"));
  }
  if (ministerioIds.length) {
    const { data: ministerios } = await admin.from("ministerios").select("id, nombre, lider_id").in("id", ministerioIds);
    (ministerios ?? []).forEach((min: { id: string; nombre: string; lider_id: string | null }) => {
      if (min.lider_id) agregar(min.lider_id, `Líder de ${min.nombre}`);
    });
  }
  return mapa;
}

type Reminder = {
  id: string;
  evento_id: string;
  cantidad: number;
  unidad: "horas" | "dias";
  eventos: { fecha: string; hora: string | null; titulo: string; iglesia_id: string } | null;
};

// Fase 3 (multi-iglesia): antes esto era un offset fijo "-06:00" escrito a mano, correcto solo para
// Guatemala/El Salvador/Honduras -- ahora cada iglesia tiene su zona_horaria (Fase 2a) y este
// calculo sirve para cualquiera, tenga o no horario de verano. "YYYY-MM-DDTHH:mm:ss" + "Z" ancla una
// fecha aproximada SOLO para preguntarle a Intl qué offset rige esa zona alrededor de esa fecha (si
// tiene horario de verano, cuál de los dos le toca) -- no hace falta que el ancla sea exacta al
// segundo, un evento nunca cae justo en el instante exacto en que cambia el horario de verano.
function offsetParaZona(zonaHoraria: string, fechaHoraLocal: string): string {
  try {
    const ancla = new Date(fechaHoraLocal + "Z");
    const partes = new Intl.DateTimeFormat("en-US", { timeZone: zonaHoraria, timeZoneName: "longOffset" }).formatToParts(ancla);
    const offset = partes.find((p) => p.type === "timeZoneName")?.value; // ej. "GMT-06:00"
    if (offset && offset.startsWith("GMT") && offset.length > 3) return offset.slice(3);
  } catch {
    // zona_horaria inválida/desconocida para Intl -- cae al respaldo de abajo en vez de reventar
    // todo el procesamiento de recordatorios de todas las iglesias por una fila mal configurada.
  }
  return "-06:00"; // respaldo: la zona de Jesús El Buen Pastor, correcta mientras sea la única iglesia
}

// La llama pg_cron cada 15 minutos (no un usuario) — por eso no hay sesión que verificar, sino un
// secreto compartido en el header (ver el job jobid=2 en cron.job). Hasta 2026-10-03 se comparaba
// contra la variable de entorno CRON_SECRET, cuyo valor quedó escrito literal en el comando del
// cron job y expuesto en un chat — ahora se valida por RPC contra Supabase Vault (igual que
// enviar-push-manual con verificar_secreto_push), así el secreto vive en un solo lugar y nunca en
// el comando del cron job ni en una variable de entorno que alguien podría pegar sin querer.
Deno.serve(async (req: Request) => {
  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const secretoRecibido = req.headers.get("x-cron-secret");
    const { data: secretoValido, error: secretoError } = secretoRecibido
      ? await admin.rpc("verificar_secreto_cron", { p_secreto: secretoRecibido })
      : { data: false, error: null };
    if (secretoError) console.error("verificar_secreto_cron falló:", secretoError);
    if (secretoError || secretoValido !== true) {
      return json({ error: "No autorizado." }, 401);
    }

    // Esta función corre con la service role (no hay un usuario detrás, la llama pg_cron) y procesa
    // TODAS las iglesias de una pasada -- por eso necesita su propio mapa de zonas horarias en vez de
    // apoyarse en mi_iglesia_id() (pensada para un usuario con sesión). Son pocas iglesias, un solo
    // fetch al inicio alcanza para toda la ejecución.
    const { data: iglesiasRows } = await admin.from("iglesias").select("id, zona_horaria");
    const zonaPorIglesia = new Map((iglesiasRows ?? []).map((i: { id: string; zona_horaria: string }) => [i.id, i.zona_horaria]));

    // Ya no se filtra por "enviado" -- ver por qué en el bloque de abajo. El total de recordatorios de
    // esta iglesia es chico (unos pocos por evento), así que traerlos todos cada 15 min no pesa nada.
    const { data: pendientes, error } = await admin
      .from("recordatorios_evento")
      .select("id, evento_id, cantidad, unidad, eventos(fecha, hora, titulo, iglesia_id)")
      .returns<Reminder[]>();
    if (error) throw error;

    const ahora = Date.now();
    let procesados = 0;
    const fallos: string[] = [];
    for (const r of pendientes ?? []) {
      const ev = r.eventos;
      if (!ev?.fecha) continue;
      // Sin hora definida en el evento, un recordatorio por horas no se puede calcular con
      // precisión — se deja pendiente hasta que se le asigne una hora.
      if (r.unidad === "horas" && !ev.hora) continue;
      // Sin offset explícito, "YYYY-MM-DDTHH:mm:ss" se interpreta como hora LOCAL DEL SERVIDOR (que en
      // Supabase Edge Functions corre en UTC) — no como la hora de la iglesia de ESTE evento. Eso hacía
      // que un evento a las 10am se calculara como si fuera 10am UTC, y los recordatorios avisaran
      // mucho antes de tiempo. offsetParaZona trae la zona REAL de la iglesia dueña de este evento.
      const zona = zonaPorIglesia.get(ev.iglesia_id) || "Etc/GMT+6";
      const inicio = new Date(`${ev.fecha}T${ev.hora || "00:00:00"}${offsetParaZona(zona, `${ev.fecha}T${ev.hora || "00:00:00"}`)}`).getTime();
      // Una vez que el evento ya empezó, un recordatorio de "faltan X" ya no tiene sentido para nadie
      // más -- se le haya avisado a todos o no, no hay nada que "alcanzar a avisar" de un evento que
      // ya está pasando o pasó. Esto además acota el trabajo: sin esto, cada recordatorio de cada
      // evento de la historia se seguiría revisando cada 15 min para siempre.
      if (inicio <= ahora) continue;
      const msAntes = r.cantidad * (r.unidad === "horas" ? 3_600_000 : 86_400_000);
      if (ahora < inicio - msAntes) continue; // todavía no toca avisar

      const mapaTareas = await tareasPorUsuario(admin, r.evento_id);
      if (mapaTareas.size === 0) continue; // nadie asignado todavía -- se reintenta el próximo ciclo

      // ANTES: un solo booleano "enviado" por fila de recordatorios_evento, marcado una vez y para
      // siempre. Eso significaba que si alguien se agregaba al equipo del evento DESPUÉS de que ese
      // recordatorio ya se había disparado para los demás (muy común: roles que se van llenando en los
      // días antes del culto), esa persona se quedaba sin ese recordatorio para siempre -- no había
      // forma de "alcanzarla" en el siguiente ciclo, aunque siguiera pendiente según el reloj. Ahora se
      // rastrea A QUIÉN específicamente ya se le avisó de ESTE recordatorio puntual (recordatorio_id +
      // usuario_id), igual que ya hacía el aviso de "Confirma tu participación" más abajo con
      // avisos_confirmacion_enviados -- así, quien se agrega tarde sí recibe los recordatorios que
      // todavía sigan vigentes (el evento no haya empezado) en el próximo ciclo.
      const { data: yaNotificados } = await admin.from("recordatorio_notificados").select("usuario_id").eq("recordatorio_id", r.id);
      const yaNotificadosSet = new Set((yaNotificados ?? []).map((n: { usuario_id: string }) => n.usuario_id));
      const pendientesDeEste = [...mapaTareas.keys()].filter((id) => !yaNotificadosSet.has(id));
      if (pendientesDeEste.length === 0) continue; // ya se le avisó a todos los que hay hasta ahora

      const unidadLabel = r.unidad === "horas" ? "hora" : "día";
      const faltan = `${r.cantidad} ${unidadLabel}${r.cantidad === 1 ? "" : "s"}`;
      // El título es lo grande/bold del push, el cuerpo lo chico -- por eso la tarea puntual (lo que
      // más le importa ver de un vistazo) va en el título, y el nombre del evento como aclaración
      // abajo, en vez de al revés.
      const cuerpo = `Recordatorio: ${ev.titulo}`;

      for (const usuarioId of pendientesDeEste) {
        try {
          // Personalizado con SU tarea puntual (ej. "Piano, Dirección de cantos") en vez de un aviso
          // genérico -- así cada quien sabe de una vez qué le toca, sin tener que abrir la app.
          const tareas = mapaTareas.get(usuarioId) ?? [];
          const titulo = tareas.length
            ? `Recuerda que en ${faltan} te toca: ${tareas.join(", ")}.`
            : `Faltan ${faltan} para "${ev.titulo}".`;
          const { error: insertErr } = await admin.from("notificaciones").insert({ usuario_id: usuarioId, tipo: "recordatorio", titulo, cuerpo, evento_id: r.evento_id, iglesia_id: ev.iglesia_id });
          if (insertErr) throw insertErr;
          await enviarPush(admin, usuarioId, { title: titulo, body: cuerpo });
          await admin.from("recordatorio_notificados").insert({ recordatorio_id: r.id, usuario_id: usuarioId });
          procesados++;
        } catch (e) {
          const msg = `recordatorio ${r.id} / usuario ${usuarioId}: ${e instanceof Error ? e.message : String(e)}`;
          console.error(msg);
          fallos.push(msg);
        }
      }
    }

    // Segunda pasada, aparte de los recordatorios normales de arriba: a quien tenga un cargo en un
    // evento que empieza dentro de las próximas 24 horas y TODAVÍA no haya tocado "Te toca..." en la
    // app (sin fila en asignaciones_vistas), se le manda un aviso aparte insistiendo — una sola vez por
    // evento (se registra en avisos_confirmacion_enviados para no mandarlo de nuevo cada 15 minutos).
    // Así el admin no depende de acordarse de revisar los ojitos uno por uno.
    //
    // Si asignaciones_vistas/avisos_confirmacion_enviados todavía no existen (falta correr esa
    // migración), esta pasada se salta entera en vez de asumir "nadie ha visto nada" — sin esa tabla no
    // hay forma de recordar a quién ya se le avisó, y eso mandaría el mismo aviso cada 15 minutos.
    const VENTANA_MS = 24 * 3_600_000;
    const probe = await admin.from("avisos_confirmacion_enviados").select("evento_id").limit(1);
    const { data: eventosProximos } = probe.error
      ? { data: [] as { id: string; titulo: string; fecha: string; hora: string | null; iglesia_id: string }[] }
      : await admin.from("eventos").select("id, titulo, fecha, hora, iglesia_id").eq("es_plantilla", false).not("fecha", "is", null);

    let avisosConfirmacion = 0;
    for (const ev of eventosProximos ?? []) {
      const zonaEv = zonaPorIglesia.get(ev.iglesia_id) || "Etc/GMT+6";
      const inicio = new Date(`${ev.fecha}T${ev.hora || "00:00:00"}${offsetParaZona(zonaEv, `${ev.fecha}T${ev.hora || "00:00:00"}`)}`).getTime();
      if (inicio < ahora || inicio > ahora + VENTANA_MS) continue;

      const usuarioIds = new Set((await tareasPorUsuario(admin, ev.id)).keys());
      if (usuarioIds.size === 0) continue;

      const { data: vistos } = await admin.from("asignaciones_vistas").select("usuario_id").eq("evento_id", ev.id);
      const vistosSet = new Set((vistos ?? []).map((v: { usuario_id: string }) => v.usuario_id));
      const { data: avisados } = await admin.from("avisos_confirmacion_enviados").select("usuario_id").eq("evento_id", ev.id);
      const avisadosSet = new Set((avisados ?? []).map((v: { usuario_id: string }) => v.usuario_id));

      const titulo = `Confirma tu participación: ${ev.titulo}`;
      const cuerpo = `Todavía no has confirmado que viste tu asignación para "${ev.titulo}". Ábrela y toca "Te toca..." para avisar que ya la viste.`;
      for (const usuarioId of usuarioIds) {
        if (vistosSet.has(usuarioId) || avisadosSet.has(usuarioId)) continue;
        try {
          const { error: insertErr } = await admin.from("notificaciones").insert({ usuario_id: usuarioId, tipo: "general", titulo, cuerpo, evento_id: ev.id, iglesia_id: ev.iglesia_id });
          if (insertErr) throw insertErr;
          await enviarPush(admin, usuarioId, { title: titulo, body: cuerpo });
          await admin.from("avisos_confirmacion_enviados").insert({ evento_id: ev.id, usuario_id: usuarioId, iglesia_id: ev.iglesia_id });
          avisosConfirmacion++;
        } catch (e) {
          console.error(`aviso confirmación evento ${ev.id} / usuario ${usuarioId}:`, e);
        }
      }
    }

    // Tercera pasada (2026-11-01; dos avisos desde 2027-01-01): al predicador asignado que todavía no
    // envió su bosquejo, un aviso cuando faltan 3 días (solo iglesias que lo encendieron) y otro dentro de las 24 horas antes del culto —
    // cada uno una sola vez por bloque y persona (avisos_bosquejo_enviados.aviso; ver _shared/avisoBosquejo.js).
    // Si esa tabla todavía no existe (falta la migración del bosquejo), se salta entera. Si todavía no tiene
    // la columna "aviso" (falta 20270101000100_aviso_bosquejo_tres_dias.sql), solo sale el del día, como antes.
    let avisosBosquejo = 0;
    const probeBosquejo = await admin.from("avisos_bosquejo_enviados").select("usuario_id").limit(1);
    if (!probeBosquejo.error) {
      const probeAviso = await admin.from("avisos_bosquejo_enviados").select("aviso").limit(1);
      const conTresDias = !probeAviso.error;
      // Iglesias que encendieron el aviso de 3 días en Ajustes → Predicación (iglesias.aviso_bosquejo_tres_dias).
      const { data: conAvisoTresDias, error: errTresDias } = conTresDias
        ? await admin.from("iglesias").select("id").eq("aviso_bosquejo_tres_dias", true)
        : { data: [], error: null };
      if (errTresDias) console.error("no se pudo leer aviso_bosquejo_tres_dias:", errTresDias);
      const iglesiasTresDias = new Set((conAvisoTresDias ?? []).map((i: { id: string }) => i.id));
      const { data: eventosBosquejo } = await admin.from("eventos").select("id, titulo, fecha, hora, iglesia_id").eq("es_plantilla", false).not("fecha", "is", null);
      for (const ev of eventosBosquejo ?? []) {
        const zonaEv = zonaPorIglesia.get(ev.iglesia_id) || "Etc/GMT+6";
        const inicio = new Date(`${ev.fecha}T${ev.hora || "00:00:00"}${offsetParaZona(zonaEv, `${ev.fecha}T${ev.hora || "00:00:00"}`)}`).getTime();
        const aviso = avisoBosquejoQueToca(inicio, ahora);
        if (!aviso || (aviso === "tres_dias" && !iglesiasTresDias.has(ev.iglesia_id))) continue;

        const { data: bloques } = await admin.from("items_servicio").select("id, titulo, estructura").eq("evento_id", ev.id).eq("tipo", "bloque");
        // Mismo criterio que esBloquePredicacion (src/lib/predicacion.js): la marca manual
        // (estructura.predicacion) manda; si no hay, el nombre del bloque.
        const predicacion = (bloques ?? []).filter((b: { titulo: string | null; estructura: { predicacion?: unknown } | null }) =>
          b.estructura && !Array.isArray(b.estructura) && typeof b.estructura.predicacion === "boolean"
            ? b.estructura.predicacion
            : /pr[eé]dic|serm[oó]n|mensaje/i.test(b.titulo || ""));
        if (predicacion.length === 0) continue;
        const ids = predicacion.map((b: { id: string }) => b.id);
        const { data: enviados } = await admin.from("bosquejos").select("item_servicio_id").in("item_servicio_id", ids).not("enviado_at", "is", null);
        const conBosquejo = new Set((enviados ?? []).map((b: { item_servicio_id: string }) => b.item_servicio_id));
        const sinBosquejo = ids.filter((id: string) => !conBosquejo.has(id));
        if (sinBosquejo.length === 0) continue;

        const { data: predicadores } = await admin.from("miembros_rol").select("usuario_id, item_servicio_id").in("item_servicio_id", sinBosquejo).not("usuario_id", "is", null);
        let consultaAvisados = admin.from("avisos_bosquejo_enviados").select("usuario_id, item_servicio_id").in("item_servicio_id", sinBosquejo);
        if (conTresDias) consultaAvisados = consultaAvisados.eq("aviso", aviso);
        const { data: yaAvisados } = await consultaAvisados;
        const avisadoSet = new Set((yaAvisados ?? []).map((a: { usuario_id: string; item_servicio_id: string }) => `${a.item_servicio_id}|${a.usuario_id}`));

        const { titulo, cuerpo } = textoAvisoBosquejo(aviso, ev);
        for (const p of predicadores ?? []) {
          if (avisadoSet.has(`${p.item_servicio_id}|${p.usuario_id}`)) continue;
          try {
            const { error: insertErr } = await admin.from("notificaciones").insert({ usuario_id: p.usuario_id, tipo: "recordatorio", titulo, cuerpo, evento_id: ev.id, iglesia_id: ev.iglesia_id });
            if (insertErr) throw insertErr;
            await enviarPush(admin, p.usuario_id, { title: titulo, body: cuerpo });
            const fila = { item_servicio_id: p.item_servicio_id, usuario_id: p.usuario_id, iglesia_id: ev.iglesia_id, ...(conTresDias ? { aviso } : {}) };
            const { error: marcaErr } = await admin.from("avisos_bosquejo_enviados").insert(fila);
            if (marcaErr) console.error(`no se pudo marcar aviso bosquejo ${aviso} evento ${ev.id} / usuario ${p.usuario_id}:`, marcaErr);
            avisadoSet.add(`${p.item_servicio_id}|${p.usuario_id}`);
            avisosBosquejo++;
          } catch (e) {
            console.error(`aviso bosquejo evento ${ev.id} / usuario ${p.usuario_id}:`, e);
          }
        }
      }
    }

    return json({ success: true, procesados, fallos, avisosConfirmacion, avisosBosquejo }, 200);
  } catch (e) {
    return json({ error: "Error inesperado: " + (e instanceof Error ? e.message : String(e)) }, 500);
  }
});
