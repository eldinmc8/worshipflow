// Conector de WorshipFlow para Claude: lecturas a Supabase con el token de la PERSONA (el que le dio el inicio de
// sesión de Supabase a Claude). Así la base aplica sus reglas de siempre (cada iglesia solo ve lo suyo) y el conector
// no tiene ninguna llave especial. Sin supabase-js a propósito: unas pocas lecturas por fetch y la función queda liviana.

export function configSupabase(env = globalThis.process?.env || {}) {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
  const llave = env.SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || "";
  return { url, llave };
}

export class ErrorDatos extends Error {}

export function clienteDatos({ url, llave, token, fetchImpl = fetch }) {
  const cabeceras = { apikey: llave, Authorization: `Bearer ${token}`, Accept: "application/json" };

  // Escribir también va con el token de la persona: la base decide si su rol puede (triggers de
  // permisos_en_la_base y las políticas del bosquejo). Si no puede, se le dice en palabras sencillas.
  async function escribir(metodo, ruta, cuerpo) {
    let res;
    try {
      res = await fetchImpl(`${url}/rest/v1/${ruta}`, {
        method: metodo,
        headers: { ...cabeceras, "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify(cuerpo),
      });
    } catch {
      throw new ErrorDatos("No pude conectarme con WorshipFlow. Intenta de nuevo en un momento.");
    }
    if (res.ok) return res.status === 204 ? [] : res.json();
    let detalle = {};
    try { detalle = await res.json(); } catch { /* sin cuerpo */ }
    if (detalle?.code === "42501" || res.status === 401 || res.status === 403) {
      throw new ErrorDatos("El rol de esta persona no le deja hacer este cambio en WorshipFlow. Un administrador de su iglesia se lo puede dar.");
    }
    throw new ErrorDatos("WorshipFlow no pudo guardar este cambio. Intenta de nuevo en un momento.");
  }

  async function leer(ruta) {
    let res;
    try {
      res = await fetchImpl(`${url}/rest/v1/${ruta}`, { headers: cabeceras });
    } catch {
      throw new ErrorDatos("No pude conectarme con WorshipFlow. Intenta de nuevo en un momento.");
    }
    if (!res.ok) throw new ErrorDatos("WorshipFlow no respondió bien a esta consulta. Intenta de nuevo en un momento.");
    return res.json();
  }

  return {
    // ¿De quién es este token? null si no sirve (vencido, de otro proyecto, etc.).
    async quienSoy() {
      let res;
      try {
        res = await fetchImpl(`${url}/auth/v1/user`, { headers: cabeceras });
      } catch {
        throw new ErrorDatos("No pude conectarme con WorshipFlow. Intenta de nuevo en un momento.");
      }
      if (res.status === 401 || res.status === 403) return null;
      if (!res.ok) throw new ErrorDatos("WorshipFlow no respondió bien. Intenta de nuevo en un momento.");
      const u = await res.json();
      return u?.id ? u : null;
    },

    async usuario(id) {
      const filas = await leer(`usuarios?select=id,nombre,rol,estado,iglesia_id,roles_app(nombre,permisos,protegido),iglesias(nombre,zona_horaria)&id=eq.${enc(id)}&limit=1`);
      const u = filas[0];
      if (!u) return null;
      const grupos = await leer(`ministerios?select=id,permisos_lider&lider_id=eq.${enc(id)}&iglesia_id=eq.${enc(u.iglesia_id)}`);
      return {
        ...u,
        grupos_que_lidera: grupos.map((g) => g.id),
        lider_canciones: grupos.some((g) => g.permisos_lider?.gestionar_canciones === true),
      };
    },

    async eventos({ iglesiaId, desde, hasta, id, limite = 60 }) {
      const filtros = [`iglesia_id=eq.${enc(iglesiaId)}`, "es_plantilla=is.false"];
      if (id) filtros.push(`id=eq.${enc(id)}`);
      if (desde) filtros.push(`fecha=gte.${enc(desde)}`);
      if (hasta) filtros.push(`fecha=lte.${enc(hasta)}`);
      return leer(`eventos?select=${SELECT_EVENTO}&${filtros.join("&")}&order=fecha.asc,hora.asc&limit=${limite}`);
    },

    async canciones({ iglesiaId, texto, tono, limite }) {
      const filtros = [`iglesia_id=eq.${enc(iglesiaId)}`];
      const t = limpiarBusqueda(texto);
      if (t) filtros.push(`or=(${["titulo", "artista", "temas", "categoria"].map((c) => `${c}.ilike.*${t}*`).join(",")})`);
      if (tono) filtros.push(`tonalidad=eq.${enc(String(tono).trim())}`);
      return leer(`canciones?select=titulo,artista,tonalidad,tempo,compas,temas,categoria&${filtros.join("&")}&order=titulo.asc&limit=${limite}`);
    },

    async miPlan() {
      let res;
      try {
        res = await fetchImpl(`${url}/rest/v1/rpc/mi_plan`, { method: "POST", headers: { ...cabeceras, "Content-Type": "application/json" }, body: "{}" });
      } catch {
        throw new ErrorDatos("No pude conectarme con WorshipFlow. Intenta de nuevo en un momento.");
      }
      if (!res.ok) throw new ErrorDatos("No pude revisar el plan de la iglesia. Intenta de nuevo en un momento.");
      return res.json();
    },

    async cancionesPorTitulo({ iglesiaId, texto, limite = 8 }) {
      const t = limpiarBusqueda(texto);
      if (!t) return [];
      return leer(`canciones?select=id,titulo,artista,tonalidad&iglesia_id=eq.${enc(iglesiaId)}&titulo=ilike.*${t}*&order=titulo.asc&limit=${limite}`);
    },

    async cancion({ iglesiaId, id }) {
      const filas = await leer(`canciones?select=id,titulo,artista,tonalidad&iglesia_id=eq.${enc(iglesiaId)}&id=eq.${enc(id)}&limit=1`);
      return filas[0] || null;
    },

    insertarItem: (fila) => escribir("POST", "items_servicio", fila),
    cambiarItem: (id, eventoId, cambios) => escribir("PATCH", `items_servicio?id=eq.${enc(id)}&evento_id=eq.${enc(eventoId)}`, cambios),
    insertarBosquejo: (fila) => escribir("POST", "bosquejos", fila),

    async bosquejos({ iglesiaId, eventoId }) {
      return leer(`bosquejos?select=item_servicio_id,titulo,cita_base,idea_central,puntos,conclusiones,updated_at&iglesia_id=eq.${enc(iglesiaId)}&evento_id=eq.${enc(eventoId)}`);
    },
  };
}

const SELECT_EVENTO = [
  "id,titulo,fecha,hora,ubicacion,ensayo_fecha,ensayo_hora,nota_alabanza,es_plantilla,ministerio_id,ministerios_invitados",
  "items_servicio(id,orden,tipo,titulo,descripcion,referencia,version_biblia,tonalidad_override,ministerio_id,cancion_id,canciones(titulo,artista,tonalidad),miembros_rol(nombre,usuario_id,estado))",
  "roles_evento(nombre,orden,visible_solo_admin,miembros_rol(nombre,usuario_id,estado,lead))",
].join(",");

const enc = (v) => encodeURIComponent(String(v ?? ""));

// La búsqueda va dentro de un filtro or=(...) de PostgREST: comas, paréntesis, comodines y comillas romperían el
// filtro, así que se quitan. Queda lo que una persona escribe al buscar un canto.
export function limpiarBusqueda(texto) {
  return encodeURIComponent(String(texto || "").replace(/[,()*%"'\\:.]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60));
}
