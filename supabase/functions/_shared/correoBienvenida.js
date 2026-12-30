// Correo de bienvenida para cada iglesia nueva (pedido de Eldin, 2026-11-30).
//
// Lo arma y lo manda crear-iglesia al crear la iglesia, y enviar-bienvenida para las iglesias que ya existían
// (y para mandar una prueba). Se manda UNA sola vez por iglesia: antes de enviar se marca
// iglesias.bienvenida_enviada_en (solo si estaba vacía); si otro envío ya la marcó, no se manda.
// Va por Resend (secreto RESEND_API_KEY, el mismo de enviar-correo-auth) desde acceso@worshipflowapp.com, y las
// respuestas llegan a worshipflowiglesia@gmail.com.

export const REMITENTE_BIENVENIDA = "WorshipFlow <acceso@worshipflowapp.com>";
export const RESPONDER_A_BIENVENIDA = "worshipflowiglesia@gmail.com";
const WHATSAPP = "50239816407";

// Mismos videos que src/lib/videosTutoriales.js (una prueba revisa que los ids existan allá).
// Orden del primer culto (Eldin, 2026-12-20): el mismo camino que "Prepara tu próximo culto" en Inicio (canciones →
// culto → computadora → proyectar) y después el equipo y los grupos. Antes empezaba por instalar e invitar, y casi
// ninguna iglesia llegaba a proyectar.
export const PASOS_BIENVENIDA = [
  { titulo: "Carga tus canciones", texto: "En <b>Canciones</b> búscalas en internet (letra y acordes), impórtalas de Holyrics, ProPresenter, OpenLP o PDF, o pégalas con <b>Pegar canción completa</b>. ¿Tienes una lista? Mándanosla por WhatsApp y te ayudamos a cargarla.", videos: [["TMReTl_FJBc", "Cómo agregar canciones"]] },
  { titulo: "Arma tu primer culto", texto: "Ya tienes un <b>Culto de ejemplo</b> en <b>Eventos</b>: cámbiale las canciones por las tuyas, o crea tu culto con su orden (canciones, versículos y anuncios) y asigna a quién le toca qué.", videos: [["J98U--i1gq8", "Setlist y roles de alabanza"], ["yMcJjtS_y9k", "Plantillas de cultos"]] },
  { titulo: "Ábrelo en la computadora de la iglesia", texto: "La que está conectada al proyector o al televisor. Entra con tu misma cuenta y agrégala a la pantalla de inicio para abrirla con un toque.", videos: [["VDZtfADkb90", "Cómo instalar la app"], ["9MQxBvSmv78", "Conectando las pantallas"]] },
  { titulo: "Proyecta el domingo", texto: "En esa computadora abre tu culto, toca <b>Iniciar</b> y pon la proyección en la pantalla. Pasa las diapositivas desde la computadora o desde tu celular como control remoto.", videos: [["NPKCCjuh3ek", "Multimedia se prepara"], ["nfbdwABIyEw", "El culto en vivo"]] },
  { titulo: "Invita a tu equipo", texto: "En <b>Ajustes &rarr; Miembros</b> invita a cada persona por correo, o comparte el <b>Enlace para unirse</b> por WhatsApp. Tú apruebas a cada quien y le das su rol.", videos: [["kBFEUZ3Mimk", "Invita a tu equipo"], ["ckA4SaZcd0I", "Eventos, grupos y alertas"]] },
  { titulo: "Arma tus Grupos", texto: "Crea los grupos de tu iglesia (Alabanza, Multimedia, Jóvenes, Escuela dominical…) y nombra a su líder. Cada líder organiza a su gente y su planificación.", videos: [["UJ9j0TZZASo", "Organizar grupos ministeriales"]] },
];
export const EQUIPO_BIENVENIDA = [
  { titulo: "Para tus músicos", sub: "Acordes, tonos y ensayo", video: ["ftBr5FwkdVE", "Guía para el músico"] },
  { titulo: "Para tu predicador", sub: "Bosquejo y notas en pantalla", video: ["ItZKRjGUMSo", "Ingresar el bosquejo"] },
  { titulo: "Para tus maestros", sub: "Escuela dominical", video: ["caTOR_xYco0", "La maestra de escuela dominical"] },
];

const NOMBRE_PLAN = { ministerio: "Ministerio", crecimiento: "Crecimiento", iglesia: "Iglesia" };

export function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
const enlaceVideo = (id) => `https://www.youtube.com/shorts/${id}`;
const quitarHtml = (s) => s.replace(/<[^>]+>/g, "").replace(/&rarr;/g, "→");
const primerNombre = (n) => String(n || "").trim().split(/\s+/)[0] || "";

function pill([id, titulo]) {
  return `<a href="${enlaceVideo(id)}" style="display:inline-block;margin:6px 6px 0 0;padding:8px 12px;border-radius:999px;background:#FDF1E4;color:#B5600F;font-size:13px;font-weight:700;text-decoration:none">&#9654;&nbsp; ${esc(titulo)}</a>`;
}

// Qué dice el cuadro del plan. Beneficio: solo si está en Gratis, tiene grupo, no lo activó y el plazo no venció.
export function cuadroPlan({ plan, grupoBeneficio, beneficioActivadoEn, beneficioPlazoHasta, enPrueba, planVence, version = 1 }, ahora = Date.now()) {
  const plazoBeneficio = !beneficioPlazoHasta || new Date(beneficioPlazoHasta).getTime() > ahora;
  const beneficioDisponible = grupoBeneficio && !beneficioActivadoEn && plazoBeneficio;
  // Prueba de 14 días sin tarjeta (2026-12-07): las iglesias nuevas arrancan en el plan Iglesia con vencimiento.
  if (enPrueba && plan === "iglesia" && planVence && new Date(planVence).getTime() > ahora && !beneficioDisponible) {
    const dias = Math.max(1, Math.ceil((new Date(planVence).getTime() - ahora) / 86400000));
    return { titulo: `Tienes ${dias} días del plan Iglesia completo, gratis`, texto: "Sin tarjeta: usa todo WorshipFlow sin límites. Al terminar, tu iglesia pasa sola al plan Gratis sin perder nada, y en <b>Ajustes &rarr; Plan</b> puedes elegir un plan cuando quieras.", enlace: ["https://worshipflowapp.com/web/precios", "Ver los planes →"] };
  }
  if (plan && plan !== "gratis" && !(enPrueba && beneficioDisponible)) {
    const nombre = NOMBRE_PLAN[plan] || plan;
    return { titulo: `Tu iglesia tiene el plan ${nombre}`, texto: "Ya puedes usar todo lo que incluye tu plan. Lo ves y lo administras en <b>Ajustes &rarr; Plan</b>.", enlace: null };
  }
  if (beneficioDisponible) {
    return { titulo: "Tienes un beneficio de lanzamiento esperando", texto: "Por ser de los primeros en WorshipFlow, tu iglesia tiene meses gratis y un precio especial. Actívalo con un toque.", enlace: ["https://app.worshipflowapp.com/?suscribirse", "Activar mi beneficio →"] };
  }
  // Sin plan Gratis (planes_version 3, 2026-12-30): la iglesia nace sin plan; prepara y ensaya, y paga para transmitir.
  if (version >= 3) {
    return { titulo: "Elige tu plan para transmitir tu primer culto", texto: "Ya puedes cargar tus canciones, armar tu culto e invitar a tu equipo, y ensayar la proyección en modo práctica. Para transmitir tu culto sin la marca de agua, elige tu plan en <b>Ajustes &rarr; Plan</b>. Tienes 14 días después del pago para pedir el reembolso completo.", enlace: ["https://app.worshipflowapp.com/?planes=1", "Elegir mi plan →"] };
  }
  // Planes 2027 (iglesias nuevas, planes_version 2): Gratis = 3 miembros y 2 días en vivo al mes.
  const incluye = version >= 2
    ? "Incluye hasta 20 canciones, 3 miembros y 2 días en vivo al mes (practicar no tiene límite)."
    : "Incluye hasta 20 canciones y 5 miembros.";
  return { titulo: "Tu iglesia empieza en el plan Gratis", texto: `${incluye} Cuando quieran más (canciones ilimitadas, pantalla de escenario, salida para OBS, Modo Músico), en <b>Ajustes &rarr; Plan</b> eliges el plan que les sirva.`, enlace: ["https://worshipflowapp.com/web/precios", "Ver los planes →"] };
}

// datos: { nombre, iglesia, plan, grupoBeneficio, beneficioActivadoEn, beneficioPlazoHasta }
export function armarCorreoBienvenida(datos, ahora = Date.now()) {
  const nombre = primerNombre(datos.nombre);
  const iglesia = String(datos.iglesia || "").trim() || "Tu iglesia";
  const saludo = nombre ? `¡Te damos la bienvenida, ${esc(nombre)}!` : "¡Te damos la bienvenida!";
  const asunto = `¡Bienvenidos a WorshipFlow, ${iglesia}! Tu guía para empezar`;
  const plan = cuadroPlan(datos, ahora);

  const filas = PASOS_BIENVENIDA.map((p, i) => `<tr><td style="padding:0 0 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:14px;box-shadow:0 1px 3px rgba(22,50,79,0.08);border:1px solid #E7ECF3">
<tr><td width="56" valign="top" style="padding:18px 0 18px 18px"><div style="width:36px;height:36px;line-height:36px;border-radius:50%;background:#16324F;color:#FFFFFF;font-weight:700;font-size:16px;text-align:center">${i + 1}</div></td>
<td valign="top" style="padding:18px 18px 18px 12px">
<div style="font-size:17px;font-weight:700;color:#16324F;margin:6px 0 6px">${p.titulo}</div>
<div style="font-size:14px;line-height:1.55;color:#3D5168">${p.texto}</div>
<div style="margin-top:6px">${p.videos.map(pill).join("")}</div>
</td></tr></table></td></tr>`).join("\n");

  const equipo = EQUIPO_BIENVENIDA.map((e) => `<tr><td style="padding:12px 0;border-top:1px solid #E7ECF3">
<div style="font-size:15px;font-weight:700;color:#16324F">${e.titulo}</div><div style="font-size:13px;color:#5B6B7D;margin:2px 0 2px">${e.sub}</div>${pill(e.video)}</td></tr>`).join("\n");

  const enlacePlan = plan.enlace ? `<div style="margin-top:12px"><a href="${plan.enlace[0]}" style="color:#B5600F;font-weight:700;font-size:14px">${esc(plan.enlace[1])}</a></div>` : "";

  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bienvenidos a WorshipFlow</title></head>
<body style="margin:0;padding:0;background:#F4F6FA;font-family:Inter,Arial,Helvetica,sans-serif;color:#16324F">
<div style="display:none;max-height:0;overflow:hidden">Tu guía de 6 pasos y los videos para que tu iglesia empiece con todo.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F6FA"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="background:#16324F;border-radius:20px 20px 0 0;padding:28px 28px 34px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://worshipflowapp.com/pwa-192x192.png" width="40" height="40" alt="" style="display:block;border-radius:10px"></td>
<td style="padding-left:10px;font-size:20px;font-weight:700;color:#FFFFFF">WorshipFlow</td></tr></table>
<div style="font-size:28px;line-height:1.25;font-weight:800;color:#FFFFFF;margin:26px 0 10px">${saludo}</div>
<div style="font-size:16px;line-height:1.55;color:#C9D6E6"><b style="color:#FFFFFF">${esc(iglesia)}</b> ya tiene su lugar en WorshipFlow. Desde hoy tu equipo puede planificar los cultos, tener las canciones con letra y acordes, y proyectar el domingo, todo en un mismo lugar.</div>
<div style="margin-top:22px"><a href="https://app.worshipflowapp.com" style="display:inline-block;background:#E8821E;color:#16324F;text-decoration:none;font-weight:800;font-size:15px;padding:14px 24px;border-radius:10px">Abrir WorshipFlow</a></div>
</td></tr>
<tr><td style="background:#F4F6FA;padding:26px 4px 6px">
<div style="font-size:12px;font-weight:700;letter-spacing:1.5px;color:#E8821E;text-transform:uppercase">Tu guía para empezar</div>
<div style="font-size:22px;font-weight:800;color:#16324F;margin:4px 0 6px">Deja tu iglesia lista en 6 pasos</div>
<div style="font-size:14px;line-height:1.55;color:#5B6B7D;margin-bottom:16px">Hazlos en este orden. Cada paso tiene un video corto que te lo muestra en la app.</div>
</td></tr>
<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${filas}</table></td></tr>
<tr><td style="padding:10px 0 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:14px;border:1px solid #E7ECF3"><tr><td style="padding:20px 20px 8px">
<div style="font-size:12px;font-weight:700;letter-spacing:1.5px;color:#1F8A73;text-transform:uppercase">Comparte con tu equipo</div>
<div style="font-size:18px;font-weight:800;color:#16324F;margin:4px 0 4px">Un video para cada persona</div>
<div style="font-size:14px;line-height:1.55;color:#5B6B7D;margin-bottom:6px">Reenvía estos enlaces por WhatsApp a quien corresponda.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${equipo}</table>
</td></tr>
<tr><td style="padding:4px 20px 20px"><a href="https://worshipflowapp.com/web/tutoriales" style="display:inline-block;border:2px solid #16324F;color:#16324F;text-decoration:none;font-weight:700;font-size:14px;padding:10px 18px;border-radius:10px">Ver todos los tutoriales</a></td></tr>
</table></td></tr>
<tr><td style="padding:0 0 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FDF1E4;border-radius:14px"><tr><td style="padding:20px">
<div style="font-size:17px;font-weight:800;color:#16324F;margin-bottom:6px">${esc(plan.titulo)}</div>
<div style="font-size:14px;line-height:1.55;color:#3D5168">${plan.texto}</div>${enlacePlan}
</td></tr></table></td></tr>
<tr><td style="padding:0 0 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:14px;border:1px solid #E7ECF3"><tr><td style="padding:20px">
<div style="font-size:17px;font-weight:800;color:#16324F;margin-bottom:6px">¿Necesitas ayuda?</div>
<div style="font-size:14px;line-height:1.55;color:#3D5168">Responde a este correo o escríbenos por WhatsApp. Con gusto te ayudamos a configurar todo.</div>
<div style="margin-top:12px"><a href="https://wa.me/${WHATSAPP}" style="display:inline-block;background:#1F8A73;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:10px 18px;border-radius:10px">Escribir por WhatsApp</a></div>
</td></tr></table></td></tr>
<tr><td style="padding:10px 16px 30px;text-align:center;font-size:12px;line-height:1.6;color:#8393A6">
Bendiciones,<br><b style="color:#16324F">El equipo de WorshipFlow</b><br><br>
Recibes este correo porque ${esc(iglesia)} está registrada en WorshipFlow.<br>
<a href="https://worshipflowapp.com" style="color:#8393A6">worshipflowapp.com</a>
</td></tr>
</table></td></tr></table>
</body></html>`;

  const texto = [
    nombre ? `¡Te damos la bienvenida, ${nombre}!` : "¡Te damos la bienvenida!",
    "",
    `${iglesia} ya tiene su lugar en WorshipFlow. Abre la app: https://app.worshipflowapp.com`,
    "",
    "DEJA TU IGLESIA LISTA EN 6 PASOS",
    ...PASOS_BIENVENIDA.flatMap((p, i) => ["", `${i + 1}. ${p.titulo}`, quitarHtml(p.texto), ...p.videos.map(([id, t]) => `   Video: ${t} - ${enlaceVideo(id)}`)]),
    "",
    "UN VIDEO PARA CADA PERSONA",
    ...EQUIPO_BIENVENIDA.map((e) => `${e.titulo}: ${enlaceVideo(e.video[0])}`),
    "Todos los tutoriales: https://worshipflowapp.com/web/tutoriales",
    "",
    plan.titulo.toUpperCase(),
    quitarHtml(plan.texto) + (plan.enlace ? ` ${plan.enlace[0]}` : ""),
    "",
    `¿Necesitas ayuda? Responde a este correo o escríbenos por WhatsApp: https://wa.me/${WHATSAPP}`,
    "",
    "Bendiciones,",
    "El equipo de WorshipFlow",
  ].join("\n");

  return { asunto, html, texto };
}

export async function mandarPorResend(apiKey, destino, correo, fetchFn = fetch) {
  const r = await fetchFn("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: REMITENTE_BIENVENIDA, to: [destino], reply_to: RESPONDER_A_BIENVENIDA, subject: correo.asunto, html: correo.html, text: correo.texto }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

// Manda la bienvenida de UNA iglesia a quien la administra (el admin activo más antiguo), una sola vez.
// Devuelve "enviado", "ya_enviado", "sin_admin" o lanza error. Si el envío falla, se libera la marca para reintentar.
export async function enviarBienvenidaIglesia(admin, iglesiaId, apiKey, fetchFn = fetch) {
  const { data: iglesia, error } = await admin.from("iglesias")
    .select("*")
    .eq("id", iglesiaId).maybeSingle();
  if (error) throw error;
  if (!iglesia) return "sin_iglesia";
  if (iglesia.bienvenida_enviada_en) return "ya_enviado";
  const { data: admins } = await admin.from("usuarios").select("email, nombre")
    .eq("iglesia_id", iglesiaId).eq("rol", "admin").eq("estado", "activo").order("created_at", { ascending: true }).limit(1);
  const destino = admins?.[0];
  if (!destino?.email) return "sin_admin";
  // Marca primero (solo si sigue vacía): si dos envíos corren a la vez, solo uno la gana.
  const { data: marcada, error: errMarca } = await admin.from("iglesias").update({ bienvenida_enviada_en: new Date().toISOString() })
    .eq("id", iglesiaId).is("bienvenida_enviada_en", null).select("id");
  if (errMarca) throw errMarca;
  if (!marcada?.length) return "ya_enviado";
  const correo = armarCorreoBienvenida({
    nombre: destino.nombre, iglesia: iglesia.nombre, plan: iglesia.plan, grupoBeneficio: iglesia.grupo_beneficio,
    beneficioActivadoEn: iglesia.beneficio_activado_en, beneficioPlazoHasta: iglesia.beneficio_plazo_hasta,
    enPrueba: iglesia.en_prueba, planVence: iglesia.plan_vence, version: iglesia.planes_version ?? 1,
  });
  try {
    await mandarPorResend(apiKey, destino.email, correo, fetchFn);
  } catch (e) {
    await admin.from("iglesias").update({ bienvenida_enviada_en: null }).eq("id", iglesiaId);
    throw e;
  }
  return "enviado";
}
