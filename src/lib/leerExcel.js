// Lee un Excel (.xlsx) o un CSV y devuelve sus hojas como texto simple (Importar calendario, 2026-12-27).
// Un .xlsx es un zip con archivos XML: aquí solo se leen los valores (nada de fórmulas ni formatos),
// para no cargar una librería grande. Las fechas de Excel son números: el formato de la celda dice
// cuáles son fecha u hora.
//
// Resultado: [{ nombre, filas: [[celda|null]] }], celda = { t: texto, fecha?: "2027-01-08", hora?: "19:00" }
import { strToU8, unzipSync, zipSync } from "fflate";
import { decodificarTexto } from "./importarArchivosCancion.js";

const dos = (n) => String(n).padStart(2, "0");
const MAX_FILAS = 5000;

const etiquetas = (nodo, nombre) => [...nodo.getElementsByTagNameNS("*", nombre)];
const hijos = (nodo, nombre) => [...nodo.children].filter((h) => h.localName === nombre);

// "BC12" → { col: 54, fila: 11 }
export function posicion(ref) {
  const m = /^([A-Z]+)(\d+)$/.exec(String(ref || "").replace(/\$/g, "").toUpperCase());
  if (!m) return null;
  let col = 0;
  for (const c of m[1]) col = col * 26 + c.charCodeAt(0) - 64;
  return { col: col - 1, fila: Number(m[2]) - 1 };
}

// Un formato de Excel ("dd/mm/yyyy", "h:mm AM/PM", "[$-409]d-mmm") ¿es de fecha, de hora o de ninguno?
export function tipoDeFormato(id, codigo) {
  if (codigo == null) {
    if ((id >= 14 && id <= 17) || (id >= 27 && id <= 31) || id === 36 || (id >= 50 && id <= 58)) return "fecha";
    if (id >= 18 && id <= 21) return "hora";
    if (id === 22) return "fechahora";
    return null;
  }
  const limpio = codigo.split(";")[0].replace(/"[^"]*"/g, "").replace(/\\./g, "").replace(/\[(?!h|m|s)[^\]]*\]/gi, "").toLowerCase();
  const hora = /h/.test(limpio) || /am\/pm/.test(limpio);
  const fecha = /[dy]/.test(limpio) || (!hora && /m/.test(limpio) && !/s/.test(limpio));
  if (fecha && hora) return "fechahora";
  return fecha ? "fecha" : hora ? "hora" : null;
}

export function celdaDeNumero(n, tipo, desde1904 = false) {
  const minutos = Math.round((n - Math.floor(n)) * 1440);
  const hora = minutos > 0 && minutos < 1440 ? `${dos(Math.floor(minutos / 60))}:${dos(minutos % 60)}` : null;
  if (tipo === "hora") return { t: hora || "", ...(hora ? { hora } : {}) };
  const d = new Date(Date.UTC(1899, 11, 30) + (Math.floor(n) + (desde1904 ? 1462 : 0)) * 86400000);
  if (Number.isNaN(d.getTime())) return { t: String(n) };
  const fecha = `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}`;
  return { t: fecha, fecha, ...(hora ? { hora } : {}) };
}

function hojasDeXlsx(bytes) {
  let zip;
  try { zip = unzipSync(bytes, { filter: (f) => /\.(xml|rels)$/i.test(f.name) }); } catch { throw new Error("DANADO"); }
  const nombres = new Map(Object.keys(zip).map((k) => [k.toLowerCase().replace(/^\//, ""), k]));
  const xml = (ruta) => {
    const clave = nombres.get(ruta.toLowerCase().replace(/^\//, ""));
    return clave ? new DOMParser().parseFromString(new TextDecoder().decode(zip[clave]), "application/xml") : null;
  };
  const libro = xml("xl/workbook.xml");
  if (!libro) throw new Error("NO_ES_EXCEL");
  const desde1904 = /^(1|true)$/.test(etiquetas(libro, "workbookPr")[0]?.getAttribute("date1904") || "");
  const relaciones = new Map(etiquetas(xml("xl/_rels/workbook.xml.rels") || libro, "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target")]));
  // Los textos con pronunciación (rPh) traen el mismo texto dos veces: esa parte se salta.
  const textoDe = (n) => etiquetas(n, "t").filter((t) => t.parentNode.localName !== "rPh").map((t) => t.textContent).join("");
  const textos = etiquetas(xml("xl/sharedStrings.xml") || libro, "si").map(textoDe);
  const estilos = xml("xl/styles.xml");
  const propios = new Map((estilos ? etiquetas(estilos, "numFmt") : []).map((f) => [Number(f.getAttribute("numFmtId")), f.getAttribute("formatCode") || ""]));
  const formatos = (estilos ? etiquetas(estilos, "cellXfs").flatMap((x) => hijos(x, "xf")) : [])
    .map((x) => { const id = Number(x.getAttribute("numFmtId")); return tipoDeFormato(id, propios.get(id)); });

  return etiquetas(libro, "sheet").map((h) => {
    const destino = relaciones.get(h.getAttribute("r:id") || h.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id")) || "";
    const doc = destino ? xml(destino.startsWith("/") ? destino : `xl/${destino}`) : null;
    const filas = [];
    if (!doc) return { nombre: h.getAttribute("name") || "", filas };
    let siguienteFila = 0;
    etiquetas(doc, "row").forEach((r) => {
      const nf = r.getAttribute("r") ? Number(r.getAttribute("r")) - 1 : siguienteFila;
      siguienteFila = nf + 1;
      if (nf >= MAX_FILAS) return;
      const fila = [];
      hijos(r, "c").forEach((c) => {
        const col = posicion(c.getAttribute("r"))?.col ?? fila.length;
        const tipo = c.getAttribute("t");
        const v = hijos(c, "v")[0]?.textContent ?? "";
        let celda = null;
        if (tipo === "s") celda = { t: textos[Number(v)] || "" };
        else if (tipo === "inlineStr") celda = { t: textoDe(c) };
        else if (tipo === "d" && /^\d{4}-\d{2}-\d{2}/.test(v)) celda = { t: v.slice(0, 10), fecha: v.slice(0, 10) };
        else if (tipo === "str" || tipo === "b" || tipo === "d") celda = { t: v };
        else if (v !== "" && tipo !== "e") {
          const formato = formatos[Number(c.getAttribute("s") || 0)];
          celda = formato && Number(v) >= 0 ? celdaDeNumero(Number(v), formato, desde1904) : { t: v };
        }
        if (celda && celda.t.trim()) fila[col] = { ...celda, t: celda.t.trim() };
      });
      filas[nf] = fila;
    });
    for (let i = 0; i < filas.length; i++) filas[i] = Array.from(filas[i] || [], (c) => c || null);
    // Celdas unidas hacia abajo (una fecha para varias actividades): el valor vale para todas sus filas.
    etiquetas(doc, "mergeCell").forEach((m) => {
      const [a, b] = (m.getAttribute("ref") || "").split(":").map(posicion);
      if (!a || !b || a.col !== b.col || b.fila - a.fila > 60) return;
      const valor = filas[a.fila]?.[a.col];
      if (valor) for (let f = a.fila + 1; f <= Math.min(b.fila, filas.length - 1); f++) {
        while (filas[f].length <= a.col) filas[f].push(null);
        filas[f][a.col] = valor;
      }
    });
    return { nombre: h.getAttribute("name") || "", filas };
  });
}

export function filasDeCsv(texto) {
  const t = String(texto || "").replace(/^\uFEFF/, "");
  // El separador depende del idioma del Excel: coma, punto y coma o tabulador.
  const muestra = t.slice(0, 4000).replace(/"[^"]*"/g, "");
  const cuantos = (c) => muestra.split(c).length;
  const sep = [";", "\t", ","].reduce((a, b) => (cuantos(b) > cuantos(a) ? b : a));
  const filas = [];
  let fila = [], campo = "", comillas = false;
  const cerrarCampo = () => { fila.push(campo.trim() ? { t: campo.trim() } : null); campo = ""; };
  for (let i = 0; i < t.length && filas.length < MAX_FILAS; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') comillas = false; else campo += c;
    } else if (c === '"' && !campo.trim()) { comillas = true; campo = ""; }
    else if (c === sep) cerrarCampo();
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; cerrarCampo(); filas.push(fila); fila = []; }
    else campo += c;
  }
  if (campo || fila.length) { cerrarCampo(); filas.push(fila); }
  return filas;
}

// Errores (la pantalla los explica): EXCEL_VIEJO, NO_ES_EXCEL, DANADO, VACIO.
export function hojasDeArchivo(nombre, bytes) {
  let hojas;
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) hojas = hojasDeXlsx(bytes);
  else if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error("EXCEL_VIEJO"); // .xls, o un Excel con contraseña
  else if (/\.(csv|tsv|txt)$/i.test(nombre || "")) hojas = [{ nombre: "", filas: filasDeCsv(decodificarTexto(bytes)) }];
  else throw new Error("NO_ES_EXCEL");
  hojas = hojas.filter((h) => h.filas.some((f) => f.some(Boolean)));
  if (!hojas.length) throw new Error("VACIO");
  return hojas;
}

// Crea un .xlsx sencillo de una hoja (la plantilla para llenar). filas: [[texto]]; la primera va en negrita.
export function crearXlsx(nombreHoja, filas, anchos = []) {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const main = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const paquete = "http://schemas.openxmlformats.org/package/2006";
  const celdas = filas.map((f, i) => `<row r="${i + 1}">${f.map((v, c) => `<c r="${String.fromCharCode(65 + c)}${i + 1}" s="${i ? 0 : 1}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`).join("")}</row>`).join("");
  const cols = anchos.length ? `<cols>${anchos.map((a, i) => `<col min="${i + 1}" max="${i + 1}" width="${a}" customWidth="1"/>`).join("")}</cols>` : "";
  const partes = {
    "[Content_Types].xml": `${x}<Types xmlns="${paquete}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": `${x}<Relationships xmlns="${paquete}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${x}<workbook ${main} xmlns:r="${rel}"><sheets><sheet name="${esc(nombreHoja)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${x}<Relationships xmlns="${paquete}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `${x}<styleSheet ${main}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`,
    "xl/worksheets/sheet1.xml": `${x}<worksheet ${main}>${cols}<sheetData>${celdas}</sheetData></worksheet>`,
  };
  return zipSync(Object.fromEntries(Object.entries(partes).map(([k, v]) => [k, strToU8(v)])));
}
