import { describe, expect, it } from "vitest";
import { atender, metadatosRecurso } from "../../api/_conector/protocolo.js";
import { HERRAMIENTAS, hoyEn, sumarDias } from "../../api/_conector/herramientas.js";
import { perfilDe, puedeVerEvento, vistaDelEvento, bosquejoParaMostrar } from "../../api/_conector/reglas.js";
import { limpiarBusqueda } from "../../api/_conector/datos.js";
import { baseDe } from "../../api/_conector/base.js";
import { HERRAMIENTAS_ESCRITURA, posicionPara, cambiosDeOrden, filaDeBosquejo, ordenar } from "../../api/_conector/escritura.js";
import { esPantallaDePermiso, idDeAutorizacion, nombreDeLaApp, hostDeRegreso, urlParaVolver } from "../lib/consentimientoOAuth.js";

const CONFIG = { url: "https://demo.supabase.co", llave: "pk_demo" };
const BASE = "https://app.worshipflowapp.com";
const IGLESIA = "11111111-1111-1111-1111-111111111111";
const YO = "22222222-2222-2222-2222-222222222222";
const OTRO = "33333333-3333-3333-3333-333333333333";
const EV1 = "44444444-4444-4444-4444-444444444444";
const EV2 = "55555555-5555-5555-5555-555555555555";

function evento(id, extra = {}) {
  return {
    id, titulo: "Culto dominical", fecha: "2027-01-03", hora: "10:00:00", es_plantilla: false, ministerio_id: null, ministerios_invitados: [],
    items_servicio: [
      { id: `${id}-a`, orden: 1, tipo: "bloque", titulo: "Alabanza", miembros_rol: [] },
      { id: `${id}-b`, orden: 2, tipo: "cancion", titulo: "", tonalidad_override: "A", canciones: { titulo: "Cuán grande es Él", artista: "Unknown", tonalidad: "G" }, miembros_rol: [] },
      { id: `${id}-c`, orden: 3, tipo: "slide", titulo: "Anuncios privados", miembros_rol: [] },
      { id: `${id}-d`, orden: 4, tipo: "bloque", titulo: "Predicación", miembros_rol: [] },
      { id: `${id}-e`, orden: 5, tipo: "bloque", titulo: "Limpieza", miembros_rol: [] },
    ],
    roles_evento: [
      { nombre: "Piano", visible_solo_admin: false, miembros_rol: [{ nombre: "Ana", usuario_id: OTRO, estado: "confirmado" }] },
      { nombre: "Notas del pastor", visible_solo_admin: true, miembros_rol: [{ nombre: "Pedro", usuario_id: OTRO }] },
    ],
    ...extra,
  };
}

const usuario = (rol, permisos = {}, extra = {}) => ({ id: YO, nombre: "Eldin", rol, estado: "activo", iglesia_id: IGLESIA, roles_app: { nombre: rol, permisos, protegido: rol === "admin" }, iglesias: { nombre: "Jesús el Buen Pastor", zona_horaria: "America/Guatemala" }, ...extra });

// Supabase de mentira: responde según la dirección y anota cada lectura.
function supabaseFalso({ tokenValido = "tok", fila = usuario("admin"), eventos = [evento(EV1)], canciones = [], bosquejos = [], plan = { plan: "iglesia", sin_plan: false }, negar = false } = {}) {
  const llamadas = [];
  const escrituras = [];
  const fetchImpl = async (url, opciones) => {
    llamadas.push(url);
    const metodo = opciones?.method || "GET";
    if (url.endsWith("/rest/v1/rpc/mi_plan")) return { ok: true, status: 200, json: async () => plan };
    if (metodo === "POST" || metodo === "PATCH") {
      if (negar) return { ok: false, status: 403, json: async () => ({ code: "42501", message: "No tienes permiso" }) };
      escrituras.push({ metodo, url, cuerpo: JSON.parse(opciones.body) });
      return { ok: true, status: 201, json: async () => [] };
    }
    const auth = opciones?.headers?.Authorization;
    const ok = (body) => ({ ok: true, status: 200, json: async () => body });
    if (url.endsWith("/auth/v1/user")) return auth === `Bearer ${tokenValido}` ? ok({ id: YO }) : { ok: false, status: 401, json: async () => ({}) };
    if (url.includes("/rest/v1/usuarios")) return ok(fila ? [fila] : []);
    if (url.includes("/rest/v1/ministerios")) return ok([]);
    if (url.includes("/rest/v1/eventos")) {
      const id = /[?&]id=eq\.([^&]+)/.exec(url)?.[1];
      return ok(id ? eventos.filter((e) => e.id === decodeURIComponent(id)) : eventos);
    }
    if (url.includes("/rest/v1/canciones")) return ok(canciones);
    if (url.includes("/rest/v1/bosquejos")) return ok(bosquejos);
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return { fetchImpl, llamadas, escrituras };
}

const pedir = (cuerpo, { token = "tok", ...sb } = {}) => {
  const falso = supabaseFalso(sb);
  const cabeceras = token ? { authorization: `Bearer ${token}` } : {};
  return atender({ metodo: "POST", cabeceras, cuerpo, base: BASE }, { config: CONFIG, fetchImpl: falso.fetchImpl, ahora: new Date("2027-01-02T04:00:00Z") })
    .then((r) => ({ ...r, datos: r.body ? JSON.parse(r.body) : null, llamadas: falso.llamadas, escrituras: falso.escrituras }));
};
const llamar = (name, args, opciones) => pedir({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, opciones);

describe("conector de Claude: inicio de sesión", () => {
  it("sin token contesta 401 con la dirección de los datos de inicio de sesión", async () => {
    const r = await pedir({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }, { token: null });
    expect(r.status).toBe(401);
    expect(r.headers["WWW-Authenticate"]).toContain(`resource_metadata="${BASE}/.well-known/oauth-protected-resource/mcp"`);
  });

  it("con un token vencido también contesta 401", async () => {
    const r = await pedir({ jsonrpc: "2.0", id: 1, method: "ping" }, { token: "viejo" });
    expect(r.status).toBe(401);
    expect(r.headers["WWW-Authenticate"]).toContain("invalid_token");
  });

  it("los datos de inicio de sesión apuntan al Supabase de la app y a la dirección exacta del conector", () => {
    const m = metadatosRecurso(BASE, CONFIG);
    expect(m.resource).toBe(`${BASE}/mcp`);
    expect(m.authorization_servers).toEqual(["https://demo.supabase.co/auth/v1"]);
  });

  it("solo acepta POST", async () => {
    const r = await atender({ metodo: "GET", cabeceras: {}, base: BASE }, { config: CONFIG });
    expect(r.status).toBe(405);
  });
});

describe("conector de Claude: el idioma MCP", () => {
  it("initialize devuelve la versión pedida si la conoce", async () => {
    const r = await pedir({ jsonrpc: "2.0", id: 7, method: "initialize", params: { protocolVersion: "2025-06-18" } });
    expect(r.datos.id).toBe(7);
    expect(r.datos.result.protocolVersion).toBe("2025-06-18");
    expect(r.datos.result.capabilities.tools).toBeTruthy();
  });

  it("una notificación no lleva respuesta", async () => {
    const r = await pedir({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(r.status).toBe(202);
  });

  it("cada herramienta tiene título y dice si lee o cambia (lo pide el directorio de Anthropic)", async () => {
    const r = await pedir({ jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(r.datos.result.tools.length).toBe(HERRAMIENTAS.length + HERRAMIENTAS_ESCRITURA.length);
    const deEscritura = new Set(HERRAMIENTAS_ESCRITURA.map((h) => h.name));
    for (const h of r.datos.result.tools) {
      expect(h.title).toBeTruthy();
      expect(h.annotations.title).toBeTruthy();
      expect(h.annotations.readOnlyHint).toBe(!deEscritura.has(h.name));
      expect(typeof h.annotations.destructiveHint).toBe("boolean");
    }
    expect([...deEscritura].some((n) => /borrar|eliminar|quitar|asignar/.test(n))).toBe(false);
  });

  it("un método desconocido da error de JSON-RPC", async () => {
    const r = await pedir({ jsonrpc: "2.0", id: 1, method: "tools/borrar_todo" });
    expect(r.datos.error.code).toBe(-32601);
  });
});

describe("conector de Claude: cada quien ve lo suyo", () => {
  it("toda lectura de eventos va filtrada por la iglesia de la persona", async () => {
    const r = await llamar("ver_proximos_cultos", {});
    expect(r.llamadas.filter((u) => u.includes("/rest/v1/eventos")).every((u) => u.includes(`iglesia_id=eq.${IGLESIA}`))).toBe(true);
    expect(r.datos.result.isError).toBeUndefined();
    expect(r.datos.result.structuredContent.cultos[0].evento_id).toBe(EV1);
  });

  it("un Miembro solo ve los cultos donde le asignaron algo", async () => {
    const mio = evento(EV2);
    mio.roles_evento[0].miembros_rol.push({ nombre: "Eldin", usuario_id: YO, estado: "pendiente" });
    const r = await llamar("ver_proximos_cultos", {}, { fila: usuario("miembro"), eventos: [evento(EV1), mio] });
    expect(r.datos.result.structuredContent.cultos.map((c) => c.evento_id)).toEqual([EV2]);
    expect(r.datos.result.structuredContent.cultos[0].me_toca).toEqual(["Piano"]);
  });

  it("las diapositivas nunca salen y los puestos solo-admin solo los ve el admin", () => {
    const admin = vistaDelEvento(evento(EV1), perfilDe(usuario("admin")));
    expect(admin.orden.some((i) => i.titulo === "Anuncios privados")).toBe(false);
    expect(admin.equipo.map((e) => e.puesto)).toContain("Notas del pastor");
    const sup = vistaDelEvento(evento(EV1), perfilDe(usuario("supervisor")));
    expect(sup.equipo.map((e) => e.puesto)).not.toContain("Notas del pastor");
  });

  it("quien está en el equipo ve los cantos pero no los otros bloques ni el bosquejo", () => {
    const ev = evento(EV1);
    ev.roles_evento[0].miembros_rol.push({ nombre: "Eldin", usuario_id: YO });
    const p = perfilDe(usuario("musico", { ver_canciones: true }));
    expect(puedeVerEvento(ev, p)).toBe(true);
    const v = vistaDelEvento(ev, p);
    expect(v.orden.map((i) => i.tipo)).toEqual(["canto"]);
    expect(v.orden[0]).toMatchObject({ titulo: "Cuán grande es Él", tono: "A" });
    expect(v.puede_ver_bosquejo).toBe(false);
  });

  it("quien predica ese día puede leer el bosquejo", async () => {
    const ev = evento(EV1);
    ev.items_servicio[3].miembros_rol.push({ nombre: "Eldin", usuario_id: YO });
    const bosquejos = [{ item_servicio_id: `${EV1}-d`, titulo: "La grandeza de Dios", cita_base: { ref: "Salmos 145:3", text: "..." }, idea_central: "Dios es grande", puntos: [{ titulo: "Grande en su creación", nota: "", versiculos: [{ ref: "Salmos 19:1" }], subpuntos: [] }], conclusiones: ["Adorémosle"] }];
    const r = await llamar("ver_bosquejo", { evento_id: EV1 }, { fila: usuario("miembro"), eventos: [ev], bosquejos });
    expect(r.datos.result.structuredContent.bosquejo).toMatchObject({ titulo: "La grandeza de Dios", cita_base: "Salmos 145:3" });
    expect(r.datos.result.structuredContent.bosquejo.puntos[0].versiculos).toEqual(["Salmos 19:1"]);
  });

  it("sin permiso de cancionero, buscar cantos responde que no puede", async () => {
    const r = await llamar("buscar_cantos", { texto: "grande" }, { fila: usuario("miembro") });
    expect(r.datos.result.isError).toBe(true);
    expect(r.llamadas.some((u) => u.includes("/rest/v1/canciones"))).toBe(false);
  });

  it("una cuenta sin iglesia no puede usar las herramientas", async () => {
    const r = await llamar("ver_proximos_cultos", {}, { fila: null });
    expect(r.datos.result.isError).toBe(true);
  });

  it("la búsqueda no puede romper el filtro de la base", () => {
    expect(decodeURIComponent(limpiarBusqueda("a),titulo.eq.x,(b*"))).not.toMatch(/[(),*]/);
  });

  it("un evento_id raro se rechaza sin consultar", async () => {
    const r = await llamar("ver_culto", { evento_id: "1 or 1=1" });
    expect(r.datos.result.isError).toBe(true);
  });
});

describe("conector de Claude: detalles", () => {
  it("hoy y sumar días en la zona de la iglesia", () => {
    expect(hoyEn("America/Guatemala", new Date("2027-01-02T04:00:00Z"))).toBe("2027-01-01");
    expect(sumarDias("2027-01-30", 3)).toBe("2027-02-02");
  });

  it("el bosquejo vacío no trae puntos en blanco", () => {
    expect(bosquejoParaMostrar({ titulo: "X", puntos: [{ titulo: "" }], conclusiones: ["", "Fin"] })).toMatchObject({ puntos: [], conclusiones: ["Fin"] });
  });

  it("la dirección base sale del pedido", () => {
    expect(baseDe({ host: "app.worshipflowapp.com" })).toBe("https://app.worshipflowapp.com");
    expect(baseDe({ host: "mal host/<x>" })).toBe("https://app.worshipflowapp.com");
  });
});

describe("pantalla de permiso", () => {
  it("se reconoce por la ruta de Supabase o al volver de Google", () => {
    expect(esPantallaDePermiso({ pathname: "/oauth/consent", search: "?authorization_id=abc" })).toBe(true);
    expect(esPantallaDePermiso({ pathname: "/", search: "?autorizar-app=abc" })).toBe(true);
    expect(esPantallaDePermiso({ pathname: "/", search: "" })).toBe(false);
    expect(idDeAutorizacion({ search: "?autorizar-app=abc-123" })).toBe("abc-123");
    expect(idDeAutorizacion({ search: "?authorization_id=<script>" })).toBe("");
    expect(urlParaVolver("https://app.worshipflowapp.com", "abc")).toBe("https://app.worshipflowapp.com/?autorizar-app=abc");
  });

  it("nombre de la app y a dónde regresa", () => {
    const det = { client: { client_name: "Claude" }, redirect_uri: "https://claude.ai/api/mcp/auth_callback" };
    expect(nombreDeLaApp(det)).toBe("Claude");
    expect(hostDeRegreso(det)).toBe("claude.ai");
    expect(nombreDeLaApp({})).toBe("Una app");
  });
});

describe("conector de Claude: armar el culto", () => {
  const canto = { id: "66666666-6666-6666-6666-666666666666", titulo: "Digno es el Señor", artista: "Unknown", tonalidad: "D" };

  it("también arma en Gratis y sin plan (2027-01-02: abierto a todas)", async () => {
    for (const plan of [{ plan: "gratis", sin_plan: false }, { plan: "gratis", sin_plan: true }]) {
      const r = await llamar("agregar_canto", { evento_id: EV1, cancion: "Digno" }, { plan, canciones: [canto] });
      expect(r.datos.result.isError).toBeUndefined();
      expect(r.escrituras.some((w) => w.metodo === "POST")).toBe(true);
    }
  });

  it("agrega un canto al final de la parte de Alabanza y reacomoda el orden", async () => {
    const r = await llamar("agregar_canto", { evento_id: EV1, cancion: "Digno es el señor", tono: "E" }, { canciones: [canto] });
    expect(r.datos.result.isError).toBeUndefined();
    const alta = r.escrituras.find((w) => w.metodo === "POST");
    expect(alta.url).toContain("/rest/v1/items_servicio");
    expect(alta.cuerpo).toMatchObject({ evento_id: EV1, tipo: "cancion", cancion_id: canto.id, tonalidad_override: "E", orden: 3, estructura: [] });
    // Entra antes de Predicación (la diapositiva es parte de Alabanza) y el orden queda 0, 1, 2… sin huecos.
    expect(r.escrituras.filter((w) => w.metodo === "PATCH").map((w) => w.cuerpo.orden)).toEqual([0, 1, 2]);
    expect(r.datos.result.content[0].text).toContain("Digno es el Señor");
  });

  it("si la base dice que el rol no puede, se explica sin tecnicismos", async () => {
    const r = await llamar("agregar_parte", { evento_id: EV1, titulo: "Ofrenda" }, { negar: true });
    expect(r.datos.result.isError).toBe(true);
    expect(r.datos.result.content[0].text).toMatch(/rol/);
  });

  it("no agrega cantos que no están en el cancionero", async () => {
    const r = await llamar("agregar_canto", { evento_id: EV1, cancion: "Inventado" }, { canciones: [] });
    expect(r.datos.result.content[0].text).toMatch(/cancionero/);
    expect(r.escrituras).toEqual([]);
  });

  it("cambiar el tono solo toca ese canto en ese culto", async () => {
    const r = await llamar("cambiar_tono", { evento_id: EV1, canto: "cuan grande", tono: "Bb" });
    expect(r.escrituras).toHaveLength(1);
    expect(r.escrituras[0]).toMatchObject({ metodo: "PATCH", cuerpo: { tonalidad_override: "Bb" } });
    expect(r.escrituras[0].url).toContain(`evento_id=eq.${EV1}`);
  });

  it("un tono raro se rechaza", async () => {
    const r = await llamar("cambiar_tono", { evento_id: EV1, canto: "cuan grande", tono: "H7" });
    expect(r.datos.result.isError).toBe(true);
  });

  it("no pisa un bosquejo que ya existe", async () => {
    const r = await llamar("preparar_bosquejo", { evento_id: EV1, titulo: "Fe" }, { bosquejos: [{ item_servicio_id: `${EV1}-d`, titulo: "Otro" }] });
    expect(r.datos.result.isError).toBe(true);
    expect(r.escrituras).toEqual([]);
  });

  it("guarda el bosquejo como borrador, con las citas como texto", async () => {
    const r = await llamar("preparar_bosquejo", { evento_id: EV1, titulo: "Esperanza", cita_base: "Juan 5:1-9", puntos: [{ titulo: "Dios ve", versiculos: ["Salmos 33:18"], subpuntos: [{ titulo: "A", ideas: ["uno", "dos"] }] }], conclusiones: ["Confía"] });
    const alta = r.escrituras[0];
    expect(alta.url).toContain("/rest/v1/bosquejos");
    expect(alta.cuerpo).toMatchObject({ item_servicio_id: `${EV1}-d`, titulo: "Esperanza", cita_base: null, mostrar_idea: false, conclusiones: ["Confía"] });
    expect(alta.cuerpo.enviado_at).toBeUndefined();
    expect(alta.cuerpo.puntos[0].nota).toContain("Salmos 33:18");
    expect(alta.cuerpo.puntos[0].versiculos).toEqual([]);
    expect(alta.cuerpo.puntos[0].subpuntos[0].ideas).toBe("uno\ndos");
  });

  it("posiciones: después de una parte va al final de esa parte; 'inicio' va primero", () => {
    const lista = ordenar(evento(EV1).items_servicio.map((it, i) => ({ ...it, orden: i })));
    expect(posicionPara(lista, "Alabanza", { tipo: "bloque" })).toBe(3);
    expect(posicionPara(lista, "inicio", { tipo: "bloque" })).toBe(0);
    expect(posicionPara(lista, undefined, { tipo: "bloque" })).toBe(lista.length);
    expect(() => posicionPara(lista, "No existe", { tipo: "bloque" })).toThrow();
  });

  it("solo se guardan las filas cuyo orden cambia", () => {
    expect(cambiosDeOrden([{ id: "a", orden: 0 }, { id: "c", orden: 2 }, { id: "b", orden: 1 }])).toEqual([{ id: "c", orden: 1 }, { id: "b", orden: 2 }]);
  });

  it("el bosquejo vacío de puntos no guarda puntos en blanco", () => {
    expect(filaDeBosquejo(EV1, "b", { puntos: [{ titulo: "" }] }, "T").puntos).toEqual([]);
  });
});
