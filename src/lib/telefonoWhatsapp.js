// WhatsApp de quien crea la iglesia (pedido de Eldin, 2026-12-20): se pide al crear la iglesia para darle
// acompañamiento. Se guarda completo y sin espacios (+50239816407) en la tabla contactos_whatsapp, que solo ven la
// persona y el super admin (migración 20261220000000_whatsapp_al_crear_iglesia.sql).

// Países (en orden alfabético) con su código. `largos` = cuántos dígitos tiene un número de celular sin el código; si no
// se sabe con certeza (varía), no se revisa el largo. `zonas` = zonas horarias del país, para sugerirlo solo.
export const PAISES_TELEFONO = [
  { id: "DE", nombre: "Alemania", codigo: "49", zonas: ["Europe/Berlin"] },
  { id: "AR", nombre: "Argentina", codigo: "54", prefijoZona: "America/Argentina/" },
  { id: "BZ", nombre: "Belice", codigo: "501", largos: [7], zonas: ["America/Belize"] },
  { id: "BO", nombre: "Bolivia", codigo: "591", largos: [8], zonas: ["America/La_Paz"] },
  { id: "BR", nombre: "Brasil", codigo: "55", largos: [10, 11], zonas: ["America/Sao_Paulo", "America/Manaus", "America/Fortaleza", "America/Recife", "America/Bahia", "America/Belem", "America/Cuiaba", "America/Campo_Grande", "America/Porto_Velho", "America/Boa_Vista", "America/Rio_Branco", "America/Maceio", "America/Araguaina", "America/Santarem", "America/Noronha", "America/Eirunepe"] },
  { id: "CA", nombre: "Canadá", codigo: "1", largos: [10], zonas: ["America/Toronto", "America/Winnipeg", "America/Edmonton", "America/Vancouver", "America/Halifax", "America/St_Johns", "America/Regina", "America/Moncton"] },
  { id: "CL", nombre: "Chile", codigo: "56", largos: [9], zonas: ["America/Santiago", "America/Punta_Arenas", "Pacific/Easter"] },
  { id: "CO", nombre: "Colombia", codigo: "57", largos: [10], zonas: ["America/Bogota"] },
  { id: "CR", nombre: "Costa Rica", codigo: "506", largos: [8], zonas: ["America/Costa_Rica"] },
  { id: "CU", nombre: "Cuba", codigo: "53", largos: [8], zonas: ["America/Havana"] },
  { id: "EC", nombre: "Ecuador", codigo: "593", largos: [9], zonas: ["America/Guayaquil", "Pacific/Galapagos"] },
  { id: "SV", nombre: "El Salvador", codigo: "503", largos: [8], zonas: ["America/El_Salvador"] },
  { id: "ES", nombre: "España", codigo: "34", largos: [9], zonas: ["Europe/Madrid", "Atlantic/Canary", "Africa/Ceuta"] },
  { id: "US", nombre: "Estados Unidos", codigo: "1", largos: [10], zonas: ["America/New_York", "America/Chicago", "America/Denver", "America/Phoenix", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu", "America/Detroit", "America/Boise"], prefijoZona: "America/Indiana/" },
  { id: "PH", nombre: "Filipinas", codigo: "63", largos: [10], zonas: ["Asia/Manila"] },
  { id: "FR", nombre: "Francia", codigo: "33", largos: [9], zonas: ["Europe/Paris"] },
  { id: "GT", nombre: "Guatemala", codigo: "502", largos: [8], zonas: ["America/Guatemala", "Etc/GMT+6"] },
  { id: "GQ", nombre: "Guinea Ecuatorial", codigo: "240", largos: [9], zonas: ["Africa/Malabo"] },
  { id: "GY", nombre: "Guyana", codigo: "592", largos: [7], zonas: ["America/Guyana"] },
  { id: "HT", nombre: "Haití", codigo: "509", largos: [8], zonas: ["America/Port-au-Prince"] },
  { id: "HN", nombre: "Honduras", codigo: "504", largos: [8], zonas: ["America/Tegucigalpa"] },
  { id: "IT", nombre: "Italia", codigo: "39", zonas: ["Europe/Rome"] },
  { id: "JM", nombre: "Jamaica", codigo: "1", largos: [10], zonas: ["America/Jamaica"] },
  { id: "MX", nombre: "México", codigo: "52", largos: [10], zonas: ["America/Mexico_City", "America/Cancun", "America/Mazatlan", "America/Hermosillo", "America/Tijuana", "America/Ciudad_Juarez", "America/Monterrey", "America/Merida", "America/Chihuahua", "America/Matamoros", "America/Bahia_Banderas", "America/Ojinaga"] },
  { id: "NI", nombre: "Nicaragua", codigo: "505", largos: [8], zonas: ["America/Managua"] },
  { id: "PA", nombre: "Panamá", codigo: "507", largos: [7, 8], zonas: ["America/Panama"] },
  { id: "PY", nombre: "Paraguay", codigo: "595", largos: [9], zonas: ["America/Asuncion"] },
  { id: "PE", nombre: "Perú", codigo: "51", largos: [9], zonas: ["America/Lima"] },
  { id: "PT", nombre: "Portugal", codigo: "351", largos: [9], zonas: ["Europe/Lisbon", "Atlantic/Madeira", "Atlantic/Azores"] },
  { id: "PR", nombre: "Puerto Rico", codigo: "1", largos: [10], zonas: ["America/Puerto_Rico"] },
  { id: "GB", nombre: "Reino Unido", codigo: "44", largos: [10], zonas: ["Europe/London"] },
  { id: "DO", nombre: "República Dominicana", codigo: "1", largos: [10], zonas: ["America/Santo_Domingo"] },
  { id: "CH", nombre: "Suiza", codigo: "41", largos: [9], zonas: ["Europe/Zurich"] },
  { id: "SR", nombre: "Surinam", codigo: "597", largos: [7], zonas: ["America/Paramaribo"] },
  { id: "UY", nombre: "Uruguay", codigo: "598", largos: [8], zonas: ["America/Montevideo"] },
  { id: "VE", nombre: "Venezuela", codigo: "58", largos: [10], zonas: ["America/Caracas"] },
];

const POR_ID = new Map(PAISES_TELEFONO.map((p) => [p.id, p]));

export const paisTelefono = (id) => POR_ID.get(id) || null;

// País sugerido: por la zona horaria elegida para la iglesia y, si no se sabe, por el idioma del equipo ("es-MX" →
// México). "" si no hay pista: la persona lo elige.
export function paisSugerido(zona, idioma = typeof navigator !== "undefined" ? navigator.language : "") {
  if (zona) {
    const p = PAISES_TELEFONO.find((x) => x.zonas?.includes(zona) || (x.prefijoZona && zona.startsWith(x.prefijoZona)));
    if (p) return p.id;
  }
  const region = /^[a-z]{2,3}[-_]([A-Za-z]{2})\b/.exec(String(idioma || ""))?.[1]?.toUpperCase();
  return region && POR_ID.has(region) ? region : "";
}

// Arma el número completo a partir del país elegido y de lo escrito. Acepta espacios, guiones y paréntesis; si lo
// escrito empieza con + o 00 se toma como número internacional completo (manda sobre el país elegido). Quita el 0 de
// adelante que se usa dentro del país (0414… en Venezuela) y el código del país si lo repitieron (50239816407).
// Devuelve { telefono: "+50239816407" } o { error: "texto para la persona" }.
export function armarTelefono(paisId, escrito) {
  const texto = String(escrito || "").trim();
  const digitos = texto.replace(/\D/g, "");
  if (!digitos) return { error: "Escribe tu número de WhatsApp." };
  let completo;
  if (/^(\+|00)/.test(texto)) {
    completo = texto.startsWith("00") ? digitos.slice(2) : digitos;
  } else {
    const pais = paisTelefono(paisId);
    if (!pais) return { error: "Elige el país de tu número." };
    let local = digitos.replace(/^0+/, "");
    // Si repitió el código del país al principio (50239816407), se quita.
    if (pais.largos && local.startsWith(pais.codigo) && !pais.largos.includes(local.length) && pais.largos.includes(local.length - pais.codigo.length)) {
      local = local.slice(pais.codigo.length);
    }
    if (pais.largos && !pais.largos.includes(local.length)) {
      const largo = pais.largos.join(" u ");
      return { error: `En ${pais.nombre} el número tiene ${largo} dígitos (sin el +${pais.codigo}). Revísalo.` };
    }
    completo = pais.codigo + local;
  }
  if (completo.startsWith("0") || completo.length < 8 || completo.length > 15) {
    return { error: "Revisa el número: parece incompleto o tiene dígitos de más." };
  }
  return { telefono: `+${completo}` };
}

// Lo que se guarda en la base (+ y de 8 a 15 dígitos). La misma regla que la tabla.
export const telefonoValido = (t) => /^\+[1-9][0-9]{7,14}$/.test(String(t || ""));

// Separa un número guardado en país y número local, para llenar el formulario al corregirlo. Con +1 (varios países)
// se queda con el país sugerido si es uno de ellos.
export function separarTelefono(telefono, paisPreferido = "") {
  if (!telefonoValido(telefono)) return { pais: paisPreferido, numero: "" };
  const digitos = telefono.slice(1);
  const candidatos = PAISES_TELEFONO.filter((p) => digitos.startsWith(p.codigo)).sort((a, b) => b.codigo.length - a.codigo.length);
  if (!candidatos.length) return { pais: paisPreferido, numero: telefono };
  const largo = candidatos[0].codigo.length;
  const mismos = candidatos.filter((p) => p.codigo.length === largo);
  const pais = mismos.find((p) => p.id === paisPreferido) || mismos[0];
  return { pais: pais.id, numero: digitos.slice(largo) };
}

// "+502 3981 6407" para mostrarlo.
export function mostrarTelefono(telefono) {
  if (!telefonoValido(telefono)) return String(telefono || "");
  const { pais, numero } = separarTelefono(telefono);
  const p = paisTelefono(pais);
  if (!p || numero.startsWith("+")) return telefono;
  const grupos = numero.length === 8 ? [4, 4] : numero.length === 10 ? [3, 3, 4] : numero.length === 9 ? [3, 3, 3] : numero.length === 7 ? [3, 4] : numero.length === 11 ? [2, 5, 4] : [numero.length];
  let i = 0;
  const partes = grupos.map((n) => { const s = numero.slice(i, i + n); i += n; return s; }).filter(Boolean);
  return `+${p.codigo} ${partes.join(" ")}`;
}

// Enlace para abrir el chat de WhatsApp con ese número y un mensaje ya escrito.
export function enlaceWhatsApp(telefono, texto = "") {
  const numero = String(telefono || "").replace(/\D/g, "");
  return `https://wa.me/${numero}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
}

// Mensaje que Eldin manda desde la consola a una iglesia nueva.
export function mensajeBienvenidaWhatsApp(nombre, iglesia) {
  const primerNombre = String(nombre || "").trim().split(/\s+/)[0] || "";
  return `Hola${primerNombre ? ` ${primerNombre}` : ""}, soy Eldin, de WorshipFlow. Vi que creaste ${iglesia ? `"${iglesia}"` : "tu iglesia"} en la app. ¿Te ayudo a preparar tu primer culto? Si me mandas la lista de tus canciones, te ayudo a cargarlas.`;
}
