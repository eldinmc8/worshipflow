// Conector de WorshipFlow para Claude (Eldin, 2027-01-01): el "idioma" de los conectores (MCP) hecho a mano, sin
// paquetes. Cada pedido llega solo (sin sesión que recordar entre pedidos) y se contesta con JSON. Sin el token de
// la persona se contesta 401 con la dirección de los datos de inicio de sesión: así Claude sabe que debe mandar a
// la persona a entrar con su cuenta de WorshipFlow (Supabase, OAuth) y volver con su token.

import { ErrorDatos, clienteDatos } from "./datos.js";
import { ErrorHerramienta, HERRAMIENTAS, usarHerramienta } from "./herramientas.js";
import { perfilDe } from "./reglas.js";
import { ErrorEscritura, HERRAMIENTAS_ESCRITURA, esHerramientaDeEscritura, usarHerramientaDeEscritura } from "./escritura.js";

const TODAS = [...HERRAMIENTAS, ...HERRAMIENTAS_ESCRITURA];

export const VERSIONES = ["2025-11-25", "2025-06-18", "2025-03-26"];
const SERVIDOR = { name: "worshipflow", title: "WorshipFlow", version: "1.1.0" };
const INSTRUCCIONES =
  "WorshipFlow es la app donde la iglesia de esta persona arma sus cultos. Con estas herramientas puedes ver sus próximos " +
  "cultos, el orden de cada culto, el equipo, dónde le toca servir, el cancionero y el bosquejo de la prédica, según lo que " +
  "su rol le deja ver en la app. En los planes Ministerio, Crecimiento e Iglesia también puedes armar el orden del culto " +
  "(agregar y mover cantos y partes, cambiar el tono de un canto para ese culto) y dejar un bosquejo como borrador, si su rol " +
  "lo permite. Antes de cambiar algo, confirma con la persona qué vas a hacer. No puedes borrar nada ni asignar personas: eso se " +
  "hace en la app (app.worshipflowapp.com). Las fechas van en la zona horaria de la iglesia. Los datos son de la iglesia: trátalos con cuidado.";

// base = "https://app.worshipflowapp.com" (o la de una vista previa). La dirección del conector es base + "/mcp".
export function metadatosRecurso(base, config) {
  return {
    resource: `${base}/mcp`,
    authorization_servers: [`${config.url}/auth/v1`],
    bearer_methods_supported: ["header"],
    resource_name: "WorshipFlow",
    resource_documentation: "https://worshipflowapp.com",
  };
}

const json = (status, body, extra = {}) => ({ status, headers: { "Content-Type": "application/json", ...extra }, body: body === undefined ? "" : JSON.stringify(body) });
const respuesta = (id, result) => ({ jsonrpc: "2.0", id, result });
const falla = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

function pedirInicioDeSesion(base, motivo) {
  const meta = `${base}/.well-known/oauth-protected-resource/mcp`;
  const extra = motivo ? `, error="invalid_token", error_description="${motivo}"` : "";
  return json(401, { error: "unauthorized", error_description: "Inicia sesión con tu cuenta de WorshipFlow." }, {
    "WWW-Authenticate": `Bearer resource_metadata="${meta}"${extra}`,
  });
}

export async function atender({ metodo, cabeceras = {}, cuerpo, base }, { config, fetchImpl = fetch, ahora = new Date() } = {}) {
  if (metodo === "OPTIONS") return { status: 204, headers: {}, body: "" };
  if (metodo !== "POST") return json(405, { error: "Este conector solo acepta POST." }, { Allow: "POST, OPTIONS" });
  if (!config?.url || !config?.llave) return json(500, { error: "El conector no está configurado." });

  const auth = String(cabeceras.authorization || "");
  const token = /^Bearer\s+(.+)$/i.exec(auth)?.[1]?.trim();
  if (!token) return pedirInicioDeSesion(base);

  const datos = clienteDatos({ url: config.url, llave: config.llave, token, fetchImpl });
  let yo;
  try {
    yo = await datos.quienSoy();
  } catch {
    return json(503, { error: "WorshipFlow no responde ahora. Intenta de nuevo en un momento." });
  }
  if (!yo) return pedirInicioDeSesion(base, "La sesión venció o no es válida.");

  let mensaje = cuerpo;
  if (typeof mensaje === "string") {
    try { mensaje = JSON.parse(mensaje); } catch { return json(400, falla(null, -32700, "JSON inválido.")); }
  }
  const lote = Array.isArray(mensaje);
  const mensajes = lote ? mensaje : [mensaje];
  if (!mensajes.length || mensajes.some((m) => !m || typeof m !== "object")) return json(400, falla(null, -32600, "Pedido inválido."));

  // El perfil (iglesia, rol) solo se busca si algún mensaje lo necesita.
  let perfilPromesa = null;
  const perfil = () => {
    perfilPromesa ??= datos.usuario(yo.id).then((u) => (u && u.estado !== "inactivo" ? { ...perfilDe(u), zona: u.iglesias?.zona_horaria, iglesia: u.iglesias?.nombre } : null));
    return perfilPromesa;
  };

  const salidas = [];
  for (const m of mensajes) {
    const r = await unMensaje(m, { datos, perfil, ahora });
    if (r) salidas.push(r);
  }
  if (!salidas.length) return { status: 202, headers: {}, body: "" };
  return json(200, lote ? salidas : salidas[0]);
}

async function unMensaje(m, { datos, perfil, ahora }) {
  const { id, method, params } = m;
  const esNotificacion = id === undefined || id === null;
  if (m.jsonrpc !== "2.0" || typeof method !== "string") return esNotificacion ? null : falla(id, -32600, "Pedido inválido.");
  if (esNotificacion) return null; // notifications/initialized, cancelled, etc.: nada que contestar

  switch (method) {
    case "initialize": {
      const pedida = params?.protocolVersion;
      return respuesta(id, {
        protocolVersion: VERSIONES.includes(pedida) ? pedida : VERSIONES[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVIDOR,
        instructions: INSTRUCCIONES,
      });
    }
    case "ping":
      return respuesta(id, {});
    case "tools/list":
      return respuesta(id, { tools: TODAS });
    case "resources/list":
      return respuesta(id, { resources: [] });
    case "prompts/list":
      return respuesta(id, { prompts: [] });
    case "tools/call": {
      const nombre = params?.name;
      if (!TODAS.some((h) => h.name === nombre)) return falla(id, -32602, `No conozco la herramienta ${nombre}.`);
      let p;
      try {
        p = await perfil();
      } catch {
        return respuesta(id, resultadoError("No pude leer tu cuenta de WorshipFlow. Intenta de nuevo en un momento."));
      }
      if (!p || !p.iglesiaId) return respuesta(id, resultadoError("Esta cuenta no pertenece a ninguna iglesia en WorshipFlow, o está inactiva."));
      try {
        const ctx = { datos, perfil: p, zona: p.zona, ahora };
        const resultado = esHerramientaDeEscritura(nombre)
          ? await usarHerramientaDeEscritura(nombre, params?.arguments || {}, ctx)
          : await usarHerramienta(nombre, params?.arguments || {}, ctx);
        return respuesta(id, { content: [{ type: "text", text: JSON.stringify({ iglesia: p.iglesia, ...resultado }, null, 1) }], structuredContent: { iglesia: p.iglesia, ...resultado } });
      } catch (e) {
        if (e instanceof ErrorHerramienta || e instanceof ErrorDatos || e instanceof ErrorEscritura) return respuesta(id, resultadoError(e.message));
        return respuesta(id, resultadoError("Algo falló al leer WorshipFlow. Intenta de nuevo en un momento."));
      }
    }
    default:
      return falla(id, -32601, `Método no disponible: ${method}`);
  }
}

const resultadoError = (texto) => ({ content: [{ type: "text", text: texto }], isError: true });
