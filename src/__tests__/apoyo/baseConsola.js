// Base de mentira para la consola de iglesias: guarda y cambia en memoria, como Supabase. Todo es inventado.
const DIA = 86400000;
export const hace = (d) => new Date(Date.now() - d * DIA).toISOString();
export const en = (d) => hace(-d);

const iglesia = (id, nombre, x = {}) => ({ id, nombre, slug: id, activa: true, created_at: hace(60), logo_url: null, ayuda_enviada_en: null, limite_asistente_diario: 30, plan: "gratis", plan_periodo: "mensual", plan_vence: null, plan_nota: null, en_prueba: false, prueba_usada: true, pago_estado: null, pago_evento_en: null, grupo_beneficio: null, beneficio_plazo_hasta: null, beneficio_activado_en: null, beneficio_gratis_hasta: null, beneficio_precio_hasta: null, ...x });
const persona = (id, iglesia_id, nombre, rol, x = {}) => ({ id, iglesia_id, nombre, rol, email: `${id}@ejemplo.com`, estado: "activo", created_at: hace(60), ...x });
const actividad = { usuarios_nuevos_30d: 0, nunca_entraron: 0, ultimo_ingreso: hace(1), ingresaron_7d: 1, canciones: 30, canciones_propias: 18, canciones_nuevas_30d: 2, ultima_cancion: hace(3), eventos: 6, eventos_proximos: 1, eventos_creados_30d: 2, plantillas: 1, proximo_evento: { titulo: "Culto dominical", fecha: en(4).slice(0, 10) }, ultimo_evento: hace(5).slice(0, 10), ultimo_evento_creado: hace(6), ministerios: 2, ultima_transmision: hace(3), transmisiones_30d: 4, bosquejos_30d: 0, asistente_30d: 0 };
const SIN_USO = { ultimo_ingreso: hace(30), ingresaron_7d: 0, canciones: 5, canciones_propias: 0, ultima_cancion: null, eventos: 0, eventos_proximos: 0, proximo_evento: null, ultimo_evento: null, ultimo_evento_creado: null, ministerios: 0, ultima_transmision: null, transmisiones_30d: 0 };

export function crearBase({ conSql = true } = {}) {
  const tablas = {
    iglesias: [
      iglesia("ig-1", "Iglesia Viva", { plan: "iglesia", pago_estado: "active", plan_vence: en(20) }),
      iglesia("ig-2", "Iglesia Cobro", { plan: "iglesia", pago_estado: "past_due", plan_vence: en(4), pago_evento_en: hace(3) }),
      iglesia("ig-3", "Iglesia Fundadora", { plan: "iglesia", plan_vence: en(2), grupo_beneficio: "fase_1", beneficio_plazo_hasta: en(2) }),
      iglesia("ig-4", "Iglesia Prueba", { plan: "iglesia", en_prueba: true, plan_vence: en(1), created_at: hace(13) }),
      iglesia("ig-5", "Iglesia Transmite"),
      iglesia("ig-6", "Iglesia Vencida", { plan: "iglesia", plan_vence: hace(5), grupo_beneficio: "fase_1", beneficio_plazo_hasta: hace(5) }),
      iglesia("ig-7", "Iglesia Dormida"),
    ],
    usuarios: [
      persona("ana", "ig-1", "Ana Ruiz", "admin", { created_at: hace(20) }), persona("juan", "ig-1", "Juan Peralta", "admin"), persona("beto", "ig-1", "Beto Cruz", "miembro"),
      persona("rut", "ig-2", "Rut Gil", "admin"), persona("sara", "ig-3", "Sara Paz", "admin"), persona("leo", "ig-4", "Leo Díaz", "admin"), persona("eva", "ig-5", "Eva Sol", "admin"), persona("nora", "ig-6", "Nora Luz", "admin"), persona("omar", "ig-7", "Omar Vega", "admin"),
    ],
    cupones: [
      { id: "dsc_1", codigo: "ESPECIAL3", estado: "active", tipo: "monto", valor: 20, moneda: "USD", pagos: 3, usos: null, usados: 2, vence: null, nota: "Plan Iglesia, 3 meses a $9.99", planes: [{ plan: "iglesia", periodo: "mensual" }], otros: false },
      { id: "dsc_2", codigo: "PAUTA25", estado: "active", tipo: "porcentaje", valor: 25, moneda: null, pagos: 1, usos: 50, usados: 7, vence: en(20), nota: "", planes: [{ plan: "ministerio", periodo: null }, { plan: "crecimiento", periodo: null }], otros: false },
      { id: "dsc_3", codigo: "VIEJO10", estado: "archived", tipo: "porcentaje", valor: 10, moneda: null, pagos: null, usos: null, usados: 1, vence: null, nota: "", planes: [], otros: false },
    ],
    contactos_whatsapp: [{ usuario_id: "ana", telefono: "+50255510001" }, { usuario_id: "sara", telefono: "+50255510003" }],
    codigos_invitacion: [
      { codigo: "abc123def456", nota: "Iglesia Betel, invitada en la conferencia de líderes", creado_at: hace(1), vence_at: en(29), usado_at: null, iglesia_id: null, plan_fundadora: false },
      { codigo: "0f0f0f0f0f0f", nota: "Iglesia Sion", creado_at: hace(28), vence_at: en(2), usado_at: null, iglesia_id: null, plan_fundadora: false },
      { codigo: "999999999999", nota: "Encuentro de enero", creado_at: hace(9), vence_at: en(21), usado_at: hace(5), iglesia_id: "ig-1", plan_fundadora: true },
      { codigo: "888888888888", nota: null, creado_at: hace(9), vence_at: en(21), usado_at: hace(6), iglesia_id: null, plan_fundadora: false },
      { codigo: "777777777777", nota: "Iglesia Olvidada", creado_at: hace(40), vence_at: hace(10), usado_at: null, iglesia_id: null, plan_fundadora: false },
    ],
    opiniones: [
      { id: 1, iglesia_id: "ig-1", usuario_id: "beto", estrellas: 5, texto: "Todo el equipo la usa.", estado: "pendiente", permite_publicar: true, nombre_publico: "Beto Cruz", iglesia_publica: "Iglesia Viva", creada_en: hace(2) },
      { id: 2, iglesia_id: "ig-7", usuario_id: "omar", estrellas: 2, texto: "No encontré cómo cambiar el fondo.", estado: "pendiente", permite_publicar: false, nombre_publico: null, iglesia_publica: null, creada_en: hace(4) },
    ],
    sesiones_en_vivo: [{ iglesia_id: "ig-5", evento_id: "ev-1" }],
    consola_notas: [], consola_atendidos: [],
  };
  const base = { tablas, cambios: [], fallar: null };
  let numero = 0;
  const falla = (que) => base.fallar && (base.fallar === "todo" || base.fallar === que);
  const SIN_RED = { data: null, error: { message: "Failed to fetch" } };

  base.from = (tabla) => {
    let accion = "select", datos = null, orden = null, rango = null, desde = null, uno = false; const filtros = [];
    const q = {
      select: () => q, order: (c, o) => { orden = [c, o?.ascending === false ? -1 : 1]; return q; }, range: (a, b) => { rango = [a, b + 1]; return q; }, eq: (c, v) => { filtros.push([c, v]); return q; }, gte: (c, v) => { desde = [c, v]; return q; }, single: () => { uno = true; return q; },
      update: (d) => { accion = "update"; datos = d; return q; }, insert: (d) => { accion = "insert"; datos = d; return q; }, upsert: (d) => { accion = "upsert"; datos = d; return q; }, delete: () => { accion = "delete"; return q; },
      then: (bien, mal) => Promise.resolve().then(() => {
        if (accion !== "select") base.cambios.push({ tabla, accion, datos, ...Object.fromEntries(filtros) });
        if (falla(tabla) || falla(accion)) return SIN_RED;
        if (!conSql && tabla.startsWith("consola_")) return { data: null, error: { code: "PGRST205", message: "No existe la tabla" } };
        const cumple = (f) => filtros.every(([c, v]) => f[c] === v) && (!desde || f[desde[0]] >= desde[1]);
        let data = tablas[tabla].filter(cumple);
        if (accion === "select") { data = data.map((f) => ({ ...f })); if (orden) data.sort((a, b) => (a[orden[0]] < b[orden[0]] ? -1 : 1) * orden[1]); if (rango) data = data.slice(...rango); }
        if (accion === "update") data.forEach((f) => Object.assign(f, datos));
        if (accion === "delete") tablas[tabla] = tablas[tabla].filter((f) => !cumple(f));
        if (accion === "insert" || accion === "upsert") { data = [].concat(datos).map((d) => ({ id: `n${++numero}`, ...(tabla === "codigos_invitacion" ? { creado_at: hace(0), vence_at: en(30), usado_at: null, iglesia_id: null, plan_fundadora: false } : null), ...d })); tablas[tabla] = [...data, ...tablas[tabla].filter((f) => !data.some((d) => d.clave && d.clave === f.clave))]; }
        return { data: uno ? data[0] : data, error: null };
      }).then(bien, mal),
    };
    return q;
  };
  base.rpc = async (nombre, p) => {
    if (falla(nombre)) return SIN_RED;
    if (nombre === "resumen_plataforma") return { data: tablas.iglesias.map((i) => ({ id: i.id, nombre: i.nombre, ...actividad, usuarios: tablas.usuarios.filter((u) => u.iglesia_id === i.id).length, en_vivo_ahora: i.id === "ig-5", ...(i.id === "ig-7" ? SIN_USO : null), ...(conSql ? { uso_real: true } : null) })), error: null };
    if (nombre === "en_vivo_plataforma") return { data: tablas.sesiones_en_vivo.filter((s) => s.evento_id).map((s) => ({ iglesia_id: s.iglesia_id, evento_titulo: "Culto de prueba", libre: false, desde: new Date(Date.now() - 25 * 60000).toISOString() })), error: null };
    if (nombre === "usuarios_iglesia_plataforma") return { data: tablas.usuarios.filter((u) => u.iglesia_id === p.p_iglesia).map((u) => ({ id: u.id, ultimo_ingreso: u.id === "beto" ? null : hace(1) })), error: null };
    base.cambios.push({ rpc: nombre, ...p });
    if (nombre === "cambiar_plan_iglesia") Object.assign(tablas.iglesias.find((i) => i.id === p.p_iglesia), { plan: p.p_plan, plan_vence: p.p_vence, plan_nota: p.p_nota || null, en_prueba: false });
    if (nombre === "cambiar_limite_asistente") tablas.iglesias.find((i) => i.id === p.p_iglesia).limite_asistente_diario = p.p_limite;
    return { data: null, error: null };
  };
  base.funcion = async (nombre, d) => {
    if (nombre === "paddle-cupones") return cupones(d);
    base.cambios.push({ funcion: nombre, ...d });
    if (falla(nombre)) throw new Error("No se pudo. Intenta de nuevo.");
    if (nombre !== "eliminar-iglesia") return {};
    const i = tablas.iglesias.find((x) => x.id === d.iglesia_id), usuarios = tablas.usuarios.filter((u) => u.iglesia_id === i.id).length;
    tablas.iglesias = tablas.iglesias.filter((x) => x !== i);
    return { nombre: i.nombre, usuarios };
  };
  // Cupones de descuento (Edge Function paddle-cupones): leer la lista no cuenta como cambio.
  const cupones = async (d) => {
    if (falla("paddle-cupones")) throw new Error("La llave de Paddle del servidor no tiene permiso para descuentos.");
    if (d.accion === "listar") return { cupones: tablas.cupones.map((c) => ({ ...c })) };
    base.cambios.push({ funcion: "paddle-cupones", ...d });
    if (d.accion === "crear") {
      const c = d.cupon, nuevo = { id: `dsc_nuevo${++numero}`, codigo: c.codigo, estado: "active", tipo: c.tipo, valor: c.valor, moneda: c.tipo === "monto" ? "USD" : null, pagos: c.pagos, usos: c.usos, usados: 0, vence: c.vence ? `${c.vence}T23:59:59.000Z` : null, nota: c.nota, planes: c.planes.map((plan) => ({ plan, periodo: null })), otros: false };
      tablas.cupones.push(nuevo); return { cupon: { ...nuevo } };
    }
    const c = tablas.cupones.find((x) => x.id === d.id);
    c.estado = d.accion === "desactivar" ? "archived" : "active";
    return { cupon: { ...c } };
  };
  return base;
}
