import { createClient } from "jsr:@supabase/supabase-js@2";
import { yaLanzamos } from "../_shared/lanzamiento.js";
import { datosBeneficioDeLista } from "../_shared/beneficioPorCorreo.js";
import { enviarBienvenidaIglesia } from "../_shared/correoBienvenida.js";
import { crearCultoDemo } from "../_shared/cultoDemo.js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Misma regla que src/lib/passwordSegura.js (validarPassword), copiada aquí para que no se pueda
// saltar llamando a esta función directo. Si cambias una, cambia la otra.
const PASSWORDS_COMUNES = ["12345678", "123456789", "1234567890", "password", "password1", "contraseña", "contrasena", "qwerty123", "abc12345", "11111111", "00000000", "iloveyou", "jesus123", "jesucristo", "diosesamor", "aleluya1", "iglesia1", "admin123", "bienvenido"];
function errorPassword(p: string): string | null {
  if (p.length < 8) return "La contraseña necesita: al menos 8 caracteres.";
  if (!/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(p)) return "La contraseña necesita: al menos una letra.";
  if (!/\d/.test(p)) return "La contraseña necesita: al menos un número.";
  if (PASSWORDS_COMUNES.includes(p.toLowerCase()) || /^(.)\1+$/.test(p)) return "La contraseña necesita: que no sea una contraseña muy común.";
  return null;
}

function json(payload: unknown, status: number) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Fase 4 (SaaS): a diferencia de crear-usuario (que exige sesión de administrador, salvo el bootstrap
// de la toda la primera cuenta de toda la base), esta función es a propósito pública — no pide
// Authorization. Es la puerta de "una iglesia nueva se da de alta sola". Desde el lanzamiento (2026-11-18)
// el registro es abierto: la página web y el inicio de sesión enlazan a src/CrearIglesia.jsx (?crear-iglesia).

// Deja "iglesia", "jesús el buen pastor", "Mi Iglesia 123!" -> "jesus-el-buen-pastor", "mi-iglesia-123"
// -- mismo criterio simple que cualquier slug de URL (sin libraries: NFD + quitar diacríticos cubre
// español de sobra para esto).
function slugify(texto: string): string {
  const base = texto
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // quita acentos: é -> e
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "iglesia";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Mismo formato que src/lib/telefonoWhatsapp.js (telefonoValido) y la tabla contactos_whatsapp: + y de 8 a 15 dígitos.
const TELEFONO_RE = /^\+[1-9][0-9]{7,14}$/;
// Cualquier zona horaria válida del mundo (2026-11-09, antes solo 9 fijas: faltaba Venezuela, etc.).
// La base vuelve a comprobarla (trigger wf_validar_zona_horaria); si no es válida, la de siempre.
function zonaValida(zona: unknown): zona is string {
  if (typeof zona !== "string" || !zona || zona.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zona });
    return true;
  } catch {
    return false;
  }
}

// Sin prueba gratis (Eldin, 2026-12-28): cada iglesia nueva arranca en el plan Gratis de los planes nuevos
// (planes_version = 3 por defecto desde 2026-12-30, sin plan Gratis: nace "sin plan" en la base, migración 20261228000100_planes_2027.sql). Antes: 14 días del plan Iglesia.

// Solo estos campos, cortos y como texto: nada de la persona (src/lib/origenVisita.js).
const CAMPOS_ORIGEN = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "ttclid", "fbclid"];
function limpiarOrigen(o: unknown): Record<string, string> | null {
  if (!o || typeof o !== "object") return null;
  const limpio: Record<string, string> = {};
  for (const c of CAMPOS_ORIGEN) {
    const v = String((o as Record<string, unknown>)[c] ?? "").trim().slice(0, 100);
    if (v) limpio[c] = v;
  }
  return Object.keys(limpio).length ? limpio : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const body = await req.json();

    // Registro abierto (pedido de Eldin, 2026-11-18): cualquiera puede crear su iglesia; arranca en el plan
    // Gratis (sin prueba desde 2026-12-28). El código de invitación es OPCIONAL: si viene
    // (enlace de la consola, ?crear-iglesia&codigo=...), se valida y se gasta igual que antes, y el trigger
    // fundadora_por_codigo deja a las Fundadoras en Iglesia sin vencimiento. Un código mal escrito sí se
    // rechaza (para que nadie pierda su beneficio sin darse cuenta).
    const codigoIngresado = String(body.codigo_invitacion || "").trim().toLowerCase();
    // Cuenta regresiva (2026-11-19): hasta el lanzamiento oficial (fecha en ../_shared/lanzamiento.js) solo se
    // crea iglesia con código de invitación. Al llegar la fecha se abre solo.
    if (!codigoIngresado && !yaLanzamos()) {
      return json({ error: "Todavía no abrimos el registro. Muy pronto podrás crear tu iglesia: mira la cuenta regresiva en worshipflowapp.com." }, 403);
    }
    if (codigoIngresado) {
      const { data: invitacion } = await admin.from("codigos_invitacion").select("codigo, usado_at, vence_at").eq("codigo", codigoIngresado).maybeSingle();
      if (!invitacion) return json({ error: "Código de invitación incorrecto. Si no tienes código, deja ese campo vacío." }, 403);
      if (invitacion.usado_at) return json({ error: "Ese código de invitación ya se usó. Deja el campo vacío para crear tu iglesia sin código." }, 403);
      if (invitacion.vence_at && new Date(invitacion.vence_at).getTime() < Date.now()) {
        return json({ error: "Ese código de invitación ya venció. Deja el campo vacío para crear tu iglesia sin código." }, 403);
      }
    }

    // Con Google (2026-11-26): quien ya entró con Google (o con una cuenta sin iglesia) crea su iglesia con ESA
    // sesión: el correo sale de la sesión (no del formulario) y no hace falta contraseña. Ver src/SinIglesia.jsx.
    let usuarioSesion: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null = null;
    if (body.con_sesion) {
      const authHeader = req.headers.get("Authorization") || "";
      const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
      const callerClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHeader } } });
      const { data: { user } } = await callerClient.auth.getUser();
      if (!user?.email) return json({ error: "Tu sesión venció. Vuelve a entrar con Google e intenta de nuevo." }, 401);
      usuarioSesion = user;
    }

    const iglesiaNombre = String(body.iglesia_nombre || "").trim();
    const zonaHoraria = zonaValida(body.zona_horaria) ? body.zona_horaria : "Etc/GMT+6";
    const adminNombre = String(body.admin_nombre || "").trim();
    const adminEmail = usuarioSesion ? String(usuarioSesion.email).trim().toLowerCase() : String(body.admin_email || "").trim().toLowerCase();
    const adminPassword = String(body.admin_password || "");
    // WhatsApp de quien crea la iglesia (Eldin, 2026-12-20): la app lo pide siempre (+50239816407). Si viene mal escrito
    // se rechaza; si no viene (una versión vieja de la app guardada en el teléfono), la iglesia se crea igual. Con correo
    // confirmado también viaja en user_metadata (CrearIglesia.jsx lo pone al registrarse).
    const telefono = String(body.telefono || usuarioSesion?.user_metadata?.telefono || "").replace(/[\s()-]/g, "");
    if (telefono && !TELEFONO_RE.test(telefono)) return json({ error: "Revisa tu número de WhatsApp: escríbelo con el código de tu país." }, 400);

    if (!iglesiaNombre) return json({ error: "El nombre de la iglesia es obligatorio." }, 400);
    if (!adminNombre) return json({ error: "Tu nombre es obligatorio." }, 400);
    if (!EMAIL_RE.test(adminEmail)) return json({ error: "Correo inválido." }, 400);
    if (!usuarioSesion) {
      const errPassword = errorPassword(adminPassword);
      if (errPassword) return json({ error: errPassword }, 400);
    }

    // Los correos son únicos en TODA la base (una sola fila por email en "usuarios", sin importar la
    // iglesia) -- igual que en crear-usuario. Una persona no puede fundar dos iglesias con el mismo
    // correo, ni "robarle" sin querer el correo a alguien que ya es miembro de otra.
    const { data: yaExiste } = await admin.from("usuarios").select("email").eq("email", adminEmail).maybeSingle();
    if (yaExiste) return json({ error: "Ya existe una cuenta con ese correo." }, 400);

    // Se gasta el código AQUÍ, antes de crear nada, solo si sigue sin usar — así dos personas con el
    // mismo código al mismo tiempo no pueden crear dos iglesias. Los demás códigos pendientes no se
    // tocan. Si algo de abajo falla, se libera para que puedan reintentar con el mismo.
    if (codigoIngresado) {
      const { data: gastado } = await admin.from("codigos_invitacion").update({ usado_at: new Date().toISOString() })
        .eq("codigo", codigoIngresado).is("usado_at", null).gt("vence_at", new Date().toISOString()).select("codigo");
      if (!gastado?.length) return json({ error: "Ese código de invitación ya se usó. Deja el campo vacío para crear tu iglesia sin código." }, 403);
    }
    const fallar = async (mensaje: string, status: number) => {
      if (codigoIngresado) await admin.from("codigos_invitacion").update({ usado_at: null, iglesia_id: null }).eq("codigo", codigoIngresado);
      return json({ error: mensaje }, status);
    };

    // 1) Crear la iglesia -- reintenta con -2/-3/... si el slug generado ya existe (ej. dos iglesias
    // que se llaman "Fe y Esperanza" en ciudades distintas). 20 intentos es de sobra: si de verdad
    // chocaran tantas veces seguidas, algo más raro está pasando y es mejor fallar que reintentar para siempre.
    const base = slugify(iglesiaNombre);
    let iglesia: { id: string } | null = null;
    for (let intento = 0; intento < 20 && !iglesia; intento++) {
      const slug = intento === 0 ? base : `${base}-${intento + 1}`;
      const { data, error } = await admin
        .from("iglesias")
        // Sin prueba (Eldin, 2026-12-28): arranca en Gratis, sin vencimiento. prueba_usada = true para que no se ofrezca
        // ninguna prueba después. Si el código es de Fundadora, el trigger fundadora_por_codigo la pasa a Iglesia
        // sin vencimiento justo después.
        .insert({
          nombre: iglesiaNombre, slug, zona_horaria: zonaHoraria,
          plan: "gratis", plan_vence: null, en_prueba: false, prueba_usada: true,
        })
        .select("id").single();
      if (!error) { iglesia = data; break; }
      if (error.code !== "23505") return await fallar("No se pudo crear la iglesia: " + error.message, 400);
      // 23505 = slug duplicado -- se reintenta con el siguiente sufijo, cualquier otro error corta de una.
    }
    if (!iglesia) return await fallar("No se pudo generar un identificador único para la iglesia, intenta con otro nombre.", 400);

    // 2) Crear el acceso del administrador -- con contraseña directa (igual que el bootstrap de
    // crear-usuario): no hay a quién mandarle un correo de invitación, es quien se está dando de alta.
    // Con sesión (Google) la cuenta ya existe: se usa esa, no se crea otra.
    let userId: string;
    if (usuarioSesion) {
      userId = usuarioSesion.id;
    } else {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: adminEmail, password: adminPassword, email_confirm: true,
      });
      if (createError || !created?.user) {
        await admin.from("iglesias").delete().eq("id", iglesia.id);
        return await fallar("No se pudo crear el acceso: " + (createError?.message ?? "error"), 400);
      }
      userId = created.user.id;
    }

    // 3) Guardar la fila en usuarios, ya como admin de su propia iglesia nueva.
    const { error: insertError } = await admin.from("usuarios").insert({
      id: userId, email: adminEmail, nombre: adminNombre, rol: "admin",
      estado: "activo", perfil_completo: true, iglesia_id: iglesia.id,
    });
    if (insertError) {
      if (!usuarioSesion) await admin.auth.admin.deleteUser(userId); // la cuenta de Google es de la persona: no se borra
      await admin.from("iglesias").delete().eq("id", iglesia.id);
      return await fallar("No se pudo guardar el usuario: " + insertError.message, 400);
    }

    // 3b) Su WhatsApp, en una tabla que solo ven la persona y el super admin (no en usuarios: esa la lee toda la
    // iglesia). Si falla (por ejemplo, si todavía no se corrió la migración), la iglesia se crea igual.
    if (telefono) {
      try {
        const { error: errTelefono } = await admin.from("contactos_whatsapp")
          .upsert({ usuario_id: userId, iglesia_id: iglesia.id, telefono }, { onConflict: "usuario_id" });
        if (errTelefono) console.error(`WhatsApp no se guardó para iglesia ${iglesia.id}:`, errTelefono);
      } catch (e) {
        console.error(`WhatsApp no se guardó para iglesia ${iglesia.id}:`, e);
      }
    }

    // 3c) De dónde llegó (Eldin, 2026-12-31): utm_source / utm_medium / utm_campaign de los enlaces marcados, o el clic
    // de un anuncio de TikTok o Meta (src/lib/origenVisita.js). Va aparte y sin revertir nada: si falta la columna
    // (migración 20261231000000_origen_iglesia.sql sin correr) o falla, la iglesia se crea igual.
    const origen = limpiarOrigen(body.origen);
    if (origen) {
      try {
        const { error: errOrigen } = await admin.from("iglesias").update({ origen }).eq("id", iglesia.id);
        if (errOrigen) console.error(`Origen no se guardó para iglesia ${iglesia.id}:`, errOrigen.message);
      } catch (e) {
        console.error(`Origen no se guardó para iglesia ${iglesia.id}:`, e);
      }
    }

    // 4) Sembrar los 5 roles de fábrica para esta iglesia -- a diferencia de los 3 pasos de arriba,
    // esto NO revierte toda la alta si falla: la cuenta y la iglesia ya quedaron completas y
    // funcionando sin esto (roles_app solo hace falta para la pantalla Ajustes → Roles, nada más
    // depende de que existan estas filas). Se deja en los logs para poder sembrarlas a mano si hiciera falta.
    const { error: rolesError } = await admin.rpc("sembrar_roles_default", { p_iglesia_id: iglesia.id });
    if (rolesError) console.error(`sembrar_roles_default falló para iglesia ${iglesia.id}:`, rolesError);

    // 5) Las 5 canciones de fábrica (ver migración 20261107000000_canciones_de_fabrica.sql) -- igual que
    // los roles: si falla, la iglesia queda funcionando con el cancionero vacío y queda en los logs.
    const { error: cancionesError } = await admin.rpc("sembrar_canciones_default", { p_iglesia_id: iglesia.id });
    if (cancionesError) console.error(`sembrar_canciones_default falló para iglesia ${iglesia.id}:`, cancionesError);

    // 5b) Culto de ejemplo para el próximo domingo (2026-12-09, _shared/cultoDemo.js): bloques, esas canciones,
    // una lectura y un sermón sencillo, para proyectar el primer culto sin armar nada. Si falla, la iglesia queda igual.
    try {
      await crearCultoDemo(admin, { iglesiaId: iglesia.id, creadoPor: userId, zonaHoraria });
    } catch (e) {
      console.error(`culto de ejemplo falló para iglesia ${iglesia.id}:`, e);
    }

    // 6) Beneficio de lanzamiento por correo (2026-11-26): si el correo está en beneficios_por_correo (fase 1,
    // fase 2 o lista de espera), la iglesia queda con ese grupo y su plazo. Si la tabla no existe todavía o algo
    // falla, la iglesia queda igual (sin grupo) y se deja en los logs para ponerlo a mano.
    try {
      const { data: filaBeneficio } = await admin.from("beneficios_por_correo")
        .select("grupo, plazo_hasta, usado_en").eq("email", adminEmail).maybeSingle();
      const beneficio = datosBeneficioDeLista(filaBeneficio);
      if (beneficio) {
        const { error: errBeneficio } = await admin.from("iglesias").update(beneficio).eq("id", iglesia.id);
        if (errBeneficio) console.error(`beneficio por correo falló para iglesia ${iglesia.id}:`, errBeneficio);
        else await admin.from("beneficios_por_correo").update({ usado_en: new Date().toISOString(), iglesia_id: iglesia.id }).eq("email", adminEmail);
      }
    } catch (e) {
      console.error(`beneficio por correo falló para iglesia ${iglesia.id}:`, e);
    }

    // 7) Anotar qué iglesia usó el código (solo informativo para la consola).
    if (codigoIngresado) await admin.from("codigos_invitacion").update({ iglesia_id: iglesia.id }).eq("codigo", codigoIngresado);

    // 8) Correo de bienvenida con la guía y los tutoriales (2026-11-30), una sola vez por iglesia. Si falla, la
    // iglesia queda igual de creada y se deja en los logs (enviar-bienvenida la puede mandar después).
    try {
      const resendKey = Deno.env.get("RESEND_API_KEY");
      if (resendKey) await enviarBienvenidaIglesia(admin, iglesia.id, resendKey);
    } catch (e) {
      console.error(`correo de bienvenida falló para iglesia ${iglesia.id}:`, e);
    }

    return json({ success: true, iglesia_id: iglesia.id }, 200);
  } catch (e) {
    return json({ error: "Error inesperado: " + (e instanceof Error ? e.message : String(e)) }, 500);
  }
});
