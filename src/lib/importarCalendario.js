// "Importar calendario" (Eldin, 2026-12-27, pedido de la iglesia Ebenezer): de un Excel con las actividades
// del año a la lista de eventos por crear. Aquí se reconocen las columnas, las fechas y las horas como la
// gente las escribe; nada se guarda. El archivo lo lee src/lib/leerExcel.js y la pantalla es
// src/components/ImportarCalendario.jsx.
import { crearXlsx } from "./leerExcel.js";

const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const plano = (s) => sinTildes(s).replace(/[^a-z0-9]+/g, " ").trim();
const dos = (n) => String(n).padStart(2, "0");

export const CAMPOS = [
  { id: "fecha", nombre: "Fecha", obligatorio: true },
  { id: "nombre", nombre: "Nombre", obligatorio: true },
  { id: "hora", nombre: "Hora" },
  { id: "lugar", nombre: "Lugar" },
  { id: "categoria", nombre: "Categoría" },
];

// Títulos de columna que se reconocen, del más claro al menos claro.
const TITULOS = {
  fecha: ["fecha", "fechas", "date", "fecha rango", "fecha de inicio", "inicio", "dia y fecha", "cuando", "dia"],
  nombre: ["actividad", "evento", "nombre", "nombre del evento", "titulo", "actividades", "eventos", "event", "subject", "culto", "servicio", "descripcion", "programa", "tema"],
  hora: ["hora", "horario", "hora de inicio", "hora inicio", "time", "start time", "horas"],
  lugar: ["lugar", "ubicacion", "sede", "location", "donde", "direccion", "templo", "sitio", "hogar"],
  categoria: ["categoria", "tipo", "tipo de evento", "tipo de actividad", "clase", "category", "ministerio", "grupo", "departamento"],
  mes: ["mes", "month"],
};

function puntosDeTitulo(campo, texto) {
  const t = plano(texto);
  if (!t || t.length > 45) return 0;
  const i = TITULOS[campo].indexOf(t);
  if (i >= 0) return 100 - i;
  const palabras = t.split(" ");
  const j = TITULOS[campo].findIndex((x) => !x.includes(" ") && palabras.includes(x));
  if (j < 0) return 0;
  return 60 - j - palabras.indexOf(TITULOS[campo][j]) * 3; // "Actividad / Descripción" gana a "Notas de la actividad"
}

// ---- Fechas ----
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const INGLES = { jan: 0, apr: 3, aug: 7, dec: 11, january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };
export function mesDe(palabra) {
  const p = sinTildes(palabra).replace(/[^a-z]/g, "");
  if (p.length < 3) return -1;
  if (p === "set" || p === "setiembre" || p === "sept") return 8;
  if (p in INGLES) return INGLES[p];
  return MESES.findIndex((m) => m === p || m.slice(0, 3) === p || (p.length === 4 && m.startsWith(p)));
}
const isoValido = (a, m, d) => {
  const f = new Date(a, m, d);
  return a >= 1900 && f.getFullYear() === a && f.getMonth() === m && f.getDate() === d ? `${a}-${dos(m + 1)}-${dos(d)}` : null;
};
const anioLargo = (s) => (s.length === 2 ? 2000 + Number(s) : Number(s));
const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

// Lee una fecha escrita por una persona. Devuelve null (no se entiende o no dice el día) o
// { fechas: ["2027-01-08"], hasta: null | iso, conAnio }. hasta = dura varios días ("19 y 20 feb").
// Varias fechas sueltas ("8, 15 y 22 de enero") son varios eventos.
export function leerFecha(texto, { anio, mes = null, mesPrimero = false } = {}) {
  const t = sinTildes(texto).replace(/\s+/g, " ").trim();
  if (!t) return null;
  const uno = (iso, conAnio) => (iso ? { fechas: [iso], hasta: null, conAnio } : null);
  let m = t.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) return uno(isoValido(Number(m[1]), Number(m[2]) - 1, Number(m[3])), true);
  // 08/01/2027, 8-1-27, 8/1. Con rango: 19/02/2027 - 21/02/2027.
  const nums = [...t.matchAll(/\b(\d{1,2})\s?[/.-]\s?(\d{1,2})(?:\s?[/.-]\s?(\d{4}|\d{2}))?(?!\d)/g)];
  if (nums.length && !/[a-z]{3,}/.test(t.replace(/\b(lun|mar|mie|jue|vie|sab|dom)[a-z]*/g, "")) && (/[/.]/.test(t) || nums[0][3])) {
    const leidas = nums.slice(0, 2).map((n) => {
      const [a, b] = [Number(n[1]), Number(n[2])];
      const [d, me] = (mesPrimero && a <= 12) || b > 12 ? [b, a] : [a, b];
      return isoValido(n[3] ? anioLargo(n[3]) : anio, me - 1, d);
    });
    if (!leidas[0]) return null;
    const conAnio = !!nums[0][3];
    if (leidas[1] && leidas[1] > leidas[0]) return { fechas: [leidas[0]], hasta: leidas[1], conAnio };
    return uno(leidas[0], conAnio);
  }

  // Con el mes escrito: se leen en orden días, meses y años.
  const piezas = [];
  for (const p of t.matchAll(/\d+|[a-z]+|[–—-]|,/g)) {
    const s = p[0];
    if (/^\d+$/.test(s)) {
      const n = Number(s);
      // "7:00" es la hora, no un día.
      if (t[p.index + s.length] === ":" || t[p.index - 1] === ":") continue;
      if (s.length === 4 && n >= 1900) piezas.push({ anio: n });
      else if (n >= 1 && n <= 31) piezas.push({ dia: n });
    } else if (/^[–—-]$/.test(s) || s === "al" || s === "hasta") piezas.push({ rango: true });
    else if (s === "mar" && !piezas.some((x) => x.dia) && /\d/.test(t.slice(p.index)) && /[a-z]{3}/.test(t.slice(p.index + 3))) continue; // "mar 9 feb": martes
    else { const me = mesDe(s); if (me >= 0) piezas.push({ mes: me }); }
  }
  const meses = piezas.filter((p) => "mes" in p).map((p) => p.mes);
  const anios = piezas.filter((p) => p.anio).map((p) => p.anio);
  const dias = [];
  let hayRango = false;
  piezas.forEach((p, i) => {
    if (p.rango && dias.length) hayRango = true;
    if (!p.dia) return;
    // El mes de un día es el que viene después ("8 ene"); si no hay, el de antes ("enero 8") o el de la fila.
    const despues = piezas.slice(i + 1).find((x) => "mes" in x);
    const antes = piezas.slice(0, i).reverse().find((x) => "mes" in x);
    dias.push({ dia: p.dia, mes: despues?.mes ?? antes?.mes ?? mes });
  });
  if (!dias.length || dias.some((d) => d.mes == null) || (!meses.length && dias.length > 6)) return null;
  const conAnio = anios.length > 0;
  let base = conAnio ? anios[0] : anio;
  const [a, b] = [dias[0], dias[dias.length - 1]];
  const cruza = dias.length > 1 && b.mes < a.mes; // 28 dic–3 ene
  // El año escrito al final es el del final; sin año, manda el mes de la fila (enero: empezó el año pasado).
  if (cruza && (anios.length === 1 || (!conAnio && mes != null && mes === b.mes))) base -= 1;
  const isos = dias.map((d) => isoValido(base + (cruza && d.mes <= b.mes ? 1 : 0), d.mes, d.dia));
  if (isos.some((x) => !x)) return null;
  if (isos.length === 1) return uno(isos[0], conAnio);
  const seguidas = isos.every((x, i) => !i || diasEntre(isos[i - 1], x) === 1);
  if ((hayRango && isos.length === 2) || seguidas) {
    return isos[isos.length - 1] > isos[0] ? { fechas: [isos[0]], hasta: isos[isos.length - 1], conAnio } : uno(isos[0], conAnio);
  }
  return { fechas: [...new Set(isos)], hasta: null, conAnio };
}

// ---- Horas ---- "7:00 p.m.", "2:00 p.m. a 4:00 p.m.", "de 7 a 9 pm", "19:30", "12:00 m.", "7 de la noche"
export function leerHora(texto) {
  const t = sinTildes(texto).replace(/\s+/g, " ").trim();
  if (!t) return null;
  const re = /\b(\d{1,2})(?:[:.h](\d{2}))?(?!\d)\s*(?:hrs?\.?|horas)?\s*(a\.? ?m\b|p\.? ?m\b|m\.? ?d\b|m\b|de la (?:manana|tarde|noche|madrugada)|del mediodia)?/g;
  const horas = [...t.matchAll(re)].map((m) => ({ h: Number(m[1]), m: Number(m[2] || 0), conMin: m[2] != null, s: (m[3] || "").replace(/[. ]/g, "") })).filter((x) => x.h < 24 && x.m < 60);
  const a = horas[0];
  if (!a || (!a.conMin && !a.s && !horas[1]?.s)) return null;
  const mitad = (s) => (!s ? null : /^(pm|m|md|delatarde|delanoche|delmediodia)$/.test(s) ? "pm" : "am");
  let parte = mitad(a.s);
  // "7:00 a 9:00 pm": la primera es de la misma mitad del día, si no queda después de la segunda.
  if (!parte && a.h <= 12 && horas[1] && mitad(horas[1].s)) {
    const otra = mitad(horas[1].s);
    parte = a.h % 12 <= horas[1].h % 12 ? otra : otra === "pm" ? "am" : "pm";
  }
  let h = a.h;
  if (parte === "pm" && h < 12) h += 12;
  if (parte === "am" && h === 12) h = 0;
  return `${dos(h)}:${dos(a.m)}`;
}

// ---- Columnas ----
const texto = (c) => c?.t || "";
const celdaConFecha = (c, op) => (c?.fecha ? true : !!leerFecha(texto(c), op));

// Analiza una hoja: en qué fila están los títulos, qué columna es cada cosa y cuántas filas traen fecha.
export function analizarHoja(hoja) {
  const { filas } = hoja;
  let mejor = null;
  filas.slice(0, 40).forEach((fila, i) => {
    if (fila.filter(Boolean).length < 2) return;
    const usadas = new Set();
    const columnas = {};
    // Primero la pareja más segura, para que "Tipo de actividad" no se quede con el nombre.
    const opciones = Object.keys(TITULOS).flatMap((campo) => fila.map((c, col) => ({ campo, col, p: puntosDeTitulo(campo, texto(c)) }))).filter((o) => o.p > 0).sort((a, b) => b.p - a.p);
    let total = 0;
    opciones.forEach((o) => { if (columnas[o.campo] == null && !usadas.has(o.col)) { columnas[o.campo] = o.col; usadas.add(o.col); total += o.p; } });
    if (columnas.fecha != null && columnas.nombre != null && total > (mejor?.total || 0)) mejor = { fila: i, columnas, total };
  });
  const ancho = Math.max(0, ...filas.map((f) => f.length));
  const op = { anio: 2024, mes: 0 };
  if (!mejor) {
    // Sin títulos que se entiendan: la fecha es la columna con más fechas y el nombre la de más texto.
    let fecha = null, conFecha = 0, nombre = null, letras = 0;
    for (let c = 0; c < ancho; c++) {
      const n = filas.filter((f) => f[c] && (f[c].fecha || (/[a-z]{3}|[/.-]/i.test(texto(f[c])) && texto(f[c]).length < 40 && leerFecha(texto(f[c]), op)))).length;
      if (n > conFecha) { conFecha = n; fecha = c; }
    }
    for (let c = 0; c < ancho; c++) {
      if (c === fecha) continue;
      const n = filas.reduce((s, f) => s + (fecha != null && f[fecha] && f[c] && !f[c].fecha && !f[c].hora ? Math.min(60, texto(f[c]).replace(/[^a-záéíóúñ]/gi, "").length) : 0), 0);
      if (n > letras) { letras = n; nombre = c; }
    }
    const primera = fecha == null ? 0 : filas.findIndex((f) => celdaConFecha(f[fecha], op));
    const titulos = primera > 0 && filas[primera - 1].filter(Boolean).length > 1 ? primera - 1 : -1;
    mejor = { fila: titulos, columnas: { fecha, nombre } };
  }
  const titulos = Array.from({ length: ancho }, (_, c) => texto(filas[mejor.fila]?.[c]).replace(/\s+/g, " ") || `Columna ${letraDe(c)}`);
  const datos = filas.slice(mejor.fila + 1);
  const conFecha = mejor.columnas.fecha == null ? 0 : datos.filter((f) => f[mejor.columnas.nombre] && celdaConFecha(f[mejor.columnas.fecha], op)).length;
  return { nombre: hoja.nombre, filaTitulos: mejor.fila, titulos, columnas: mejor.columnas, conFecha, filas };
}
function letraDe(c) { return c < 26 ? String.fromCharCode(65 + c) : letraDe(Math.floor(c / 26) - 1) + letraDe(c % 26); }

// Qué hojas se leen: la que trae más fechas; si el libro tiene una hoja por mes, todas esas.
export function analizarLibro(hojas) {
  const analizadas = hojas.map(analizarHoja);
  const conDatos = analizadas.map((h, i) => ({ h, i })).filter(({ h }) => h.conFecha > 0);
  if (!conDatos.length) {
    const grande = analizadas.reduce((a, h, i) => (h.filas.length > analizadas[a].filas.length ? i : a), 0);
    return { hojas: analizadas, elegidas: [grande] };
  }
  const deMes = conDatos.filter(({ h }) => mesDeHoja(h.nombre) != null);
  const mejor = conDatos.reduce((a, b) => (b.h.conFecha > a.h.conFecha ? b : a));
  const elegidas = deMes.length > 1 && deMes.includes(mejor) ? deMes.map(({ i }) => i) : [mejor.i];
  return { hojas: analizadas, elegidas };
}
function mesDeHoja(nombre) {
  for (const p of plano(nombre).split(" ")) { const m = mesDe(p); if (m >= 0) return m; }
  return null;
}

// El año del calendario si las fechas no lo dicen: el que aparece en el título, la hoja o el archivo.
export function anioDelLibro(libro, nombreArchivo, hoy = new Date()) {
  const h = libro.hojas[libro.elegidas[0]];
  const arriba = h.filas.slice(0, Math.max(1, h.filaTitulos)).flatMap((f) => f.map(texto));
  for (const t of [...arriba, h.nombre, nombreArchivo]) {
    const m = String(t || "").match(/(?:^|\D)(20\d{2})(?!\d)/);
    if (m) return Number(m[1]);
  }
  // En noviembre y diciembre lo normal es estar cargando el año que viene.
  return hoy.getMonth() >= 10 ? hoy.getFullYear() + 1 : hoy.getFullYear();
}

const claveTitulo = (s) => plano(s);
const claveEvento = (e) => `${e.fecha}|${claveTitulo(e.titulo)}|${e.hora || ""}|${plano(e.lugar)}`;
const LARGO_DIAS = 5; // de 6 días en adelante (una semana de turno) no es un evento de un día: sale desmarcado

// De las hojas elegidas y las columnas, a la lista para revisar:
// { filas: [{ id, fecha|null, hora, titulo, lugar, categoria, texto, largo, repetido, marcado }], sinAnio }
// eventos: los que la iglesia ya tiene, para no repetirlos.
export function actividadesDelLibro(libro, columnas, { anio, eventos = [] } = {}) {
  const principal = libro.hojas[libro.elegidas[0]];
  const salida = [];
  let sinAnio = false;
  libro.elegidas.forEach((iHoja) => {
    const hoja = libro.hojas[iHoja];
    // Las demás hojas se leen por el título de la columna, por si traen otro orden.
    const col = (campo) => {
      const c = columnas[campo];
      if (c == null || hoja === principal) return c ?? null;
      const j = hoja.titulos.findIndex((t) => plano(t) === plano(principal.titulos[c]));
      return j >= 0 ? j : hoja.columnas[campo] ?? null;
    };
    const c = Object.fromEntries([...CAMPOS.map((x) => x.id), "mes"].map((k) => [k, col(k)]));
    const datos = hoja.filas.slice(hoja.filaTitulos + 1);
    // 08/01 es 8 de enero, salvo que la columna traiga algo como 01/25 (mes primero, Excel en inglés).
    const mesPrimero = c.fecha != null && datos.some((f) => { const m = texto(f[c.fecha]).match(/^\s*(\d{1,2})[/-](\d{1,2})[/-]\d{2,4}/); return m && Number(m[1]) <= 12 && Number(m[2]) > 12; });
    let mes = mesDeHoja(hoja.nombre);
    datos.forEach((f, n) => {
      const llenas = f.filter(Boolean);
      if (!llenas.length) return;
      // Un renglón que solo dice "ENERO" manda en los de abajo.
      if (llenas.length === 1) {
        const m = mesDe(plano(llenas[0].t).split(" ")[0]);
        if (m >= 0 && plano(llenas[0].t).split(" ").length <= 2) { mes = m; return; }
      }
      const titulo = texto(f[c.nombre]).replace(/\s+/g, " ");
      if (!titulo || /^ejemplo:/i.test(titulo)) return;
      const celda = c.fecha == null ? null : f[c.fecha];
      if (!celda && llenas.length < 3) return; // totales, notas al pie
      const mesFila = c.mes != null && f[c.mes] ? mesDe(texto(f[c.mes])) : -1;
      const leida = celda?.fecha ? { fechas: [celda.fecha], hasta: null, conAnio: true } : leerFecha(texto(celda), { anio, mes: mesFila >= 0 ? mesFila : mes, mesPrimero });
      if (leida && !leida.conAnio) sinAnio = true;
      const horaCelda = c.hora == null ? null : f[c.hora];
      const hora = (horaCelda && (horaCelda.hora || leerHora(horaCelda.t))) || celda?.hora || null;
      const dura = leida?.hasta ? diasEntre(leida.fechas[0], leida.hasta) + 1 : 1;
      const largo = dura > LARGO_DIAS;
      const base = {
        hora, lugar: texto(f[c.lugar]).replace(/\s+/g, " "), categoria: texto(f[c.categoria]).replace(/\s+/g, " "),
        texto: texto(celda), largo,
        // Un evento es de un día: si dura varios, las fechas van en el nombre.
        titulo: dura > 1 && !largo ? `${titulo} (${texto(celda)})` : titulo,
      };
      (leida?.fechas || [null]).forEach((fecha, k) => salida.push({ ...base, id: `${iHoja}-${n}-${k}`, fecha }));
    });
  });
  const vistas = new Set();
  const yaEstan = new Set(eventos.filter((e) => e.date && !e.esPlantilla).map((e) => `${e.date}|${claveTitulo(e.title)}`));
  salida.forEach((a) => {
    const clave = claveEvento(a);
    a.repetido = !!a.fecha && (vistas.has(clave) || yaEstan.has(`${a.fecha}|${claveTitulo(a.titulo)}`));
    vistas.add(clave);
    a.marcado = !!a.fecha && !a.largo && !a.repetido;
  });
  return { filas: salida, sinAnio };
}

// Categorías con cuántas actividades tienen día. Con una sola, o si casi cada fila trae una distinta, no ayudan.
export function categoriasDe(filas) {
  const mapa = new Map();
  filas.filter((f) => f.fecha).forEach((f) => { const k = f.categoria || "Sin categoría"; mapa.set(k, (mapa.get(k) || 0) + 1); });
  if (mapa.size < 2 || mapa.size > 20) return [];
  return [...mapa].map(([nombre, total]) => ({ nombre, total })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export function plantillaCalendario() {
  return crearXlsx("Calendario", [
    ["Fecha", "Hora", "Nombre", "Lugar", "Categoría"],
    ["17/01/2027", "10:00 am", "Ejemplo: Culto de adoración (borra estas dos filas)", "Templo", "Culto"],
    ["20/01/2027", "7:00 pm", "Ejemplo: Reunión de líderes", "Salón", "Reunión"],
  ], [16, 12, 50, 24, 20]);
}
