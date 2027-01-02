import { formatoMonto as formatoMontoApp, diaDe, firmasDeEntrega, sacadoAlCerrar } from "./finanzas.js";
import { parseIsoDateLocal, MONTH_NAMES_FULL } from "./dates.js";

// PDF de Finanzas (Eldin, 2026-12-16: "reportes en PDF súper claros instantáneamente"). Se arma en el
// mismo teléfono/computadora con jsPDF (se carga solo al pedir un PDF), sin servidor: informe de un período
// y comprobante de un movimiento o de un conteo con sus dos firmas.

// Las letras de jsPDF (WinAnsi) no traen el signo menos tipográfico ni algunas monedas: se cambian por equivalentes.
export const textoPdf = (s) => String(s ?? "").replace(/\u2212/g, "-").replace(/₡/g, "CRC").replace(/₲/g, "PYG").replace(/[^ -ÿ€\n]/g, "");
const formatoMonto = (v, m) => textoPdf(formatoMontoApp(v, m));

const AZUL = [22, 50, 79], VERDE = [31, 138, 115], ROJO = [194, 59, 50], GRIS = [107, 122, 144], LINEA = [228, 232, 239];

export function fechaLarga(iso) {
  const d = parseIsoDateLocal(iso);
  return d ? `${d.getDate()} de ${MONTH_NAMES_FULL[d.getMonth()].toLowerCase()} de ${d.getFullYear()}` : iso || "";
}

async function imagenComoDataUrl(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const b = await r.blob();
    return await new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = () => res(null); f.readAsDataURL(b); });
  } catch { return null; }
}

async function nuevoDoc() {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const texto = doc.text.bind(doc);
  doc.text = (t, ...resto) => texto(Array.isArray(t) ? t.map(textoPdf) : textoPdf(t), ...resto); // nombres y notas con emojis
  return doc;
}

// Encabezado: logo (si hay), nombre de la iglesia y el título. Devuelve la y donde sigue el contenido.
async function encabezado(doc, { iglesia, logoUrl, titulo, subtitulo }) {
  const W = doc.internal.pageSize.getWidth();
  doc.setFillColor(...AZUL); doc.rect(0, 0, W, 92, "F");
  let x = 40;
  if (logoUrl) {
    const img = await imagenComoDataUrl(logoUrl);
    if (img) { try { doc.addImage(img, 40, 20, 52, 52, undefined, "FAST"); x = 106; } catch { /* formato no soportado: sin logo */ } }
  }
  doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(18);
  doc.text(iglesia || "Mi iglesia", x, 44);
  doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.setTextColor(214, 222, 233);
  doc.text(`${titulo}${subtitulo ? ` · ${subtitulo}` : ""}`, x, 64);
  return 122;
}

function pie(doc) {
  const n = doc.getNumberOfPages();
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const hoy = new Date();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...GRIS);
    doc.text(`Hecho con WorshipFlow · ${hoy.getDate()}/${hoy.getMonth() + 1}/${hoy.getFullYear()}`, 40, H - 24);
    doc.text(`Página ${i} de ${n}`, W - 40, H - 24, { align: "right" });
  }
}

function saltoSiHaceFalta(doc, y, alto) {
  if (y + alto > doc.internal.pageSize.getHeight() - 50) { doc.addPage(); return 50; }
  return y;
}

function tarjetasTotales(doc, y, items, moneda) {
  const W = doc.internal.pageSize.getWidth();
  const ancho = (W - 80 - 10 * (items.length - 1)) / items.length;
  items.forEach(([etq, valor, color], i) => {
    const x = 40 + i * (ancho + 10);
    doc.setFillColor(244, 246, 250); doc.roundedRect(x, y, ancho, 58, 8, 8, "F");
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...GRIS);
    doc.text(etq.toUpperCase(), x + 12, y + 20);
    doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(...(color || AZUL));
    doc.text(formatoMonto(valor, moneda), x + 12, y + 42);
  });
  return y + 78;
}

function tabla(doc, y, titulo, filas, moneda, { total, colorTotal } = {}) {
  const W = doc.internal.pageSize.getWidth();
  y = saltoSiHaceFalta(doc, y, 40 + 20 * Math.min(filas.length, 3));
  doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...AZUL);
  doc.text(titulo, 40, y); y += 10;
  doc.setFontSize(10.5);
  if (!filas.length) {
    doc.setFont("helvetica", "normal"); doc.setTextColor(...GRIS); doc.text("Sin movimientos", 40, y + 16); return y + 34;
  }
  filas.forEach(([izq, der]) => {
    y = saltoSiHaceFalta(doc, y, 22);
    doc.setDrawColor(...LINEA); doc.line(40, y + 22, W - 40, y + 22);
    doc.setFont("helvetica", "normal"); doc.setTextColor(...AZUL);
    doc.text(String(izq), 40, y + 16, { maxWidth: W - 200 });
    doc.text(formatoMonto(der, moneda), W - 40, y + 16, { align: "right" });
    y += 22;
  });
  if (total != null) {
    y = saltoSiHaceFalta(doc, y, 24);
    doc.setFont("helvetica", "bold"); doc.setTextColor(...AZUL); doc.text("Total", 40, y + 18);
    doc.setTextColor(...(colorTotal || AZUL)); doc.text(formatoMonto(total, moneda), W - 40, y + 18, { align: "right" });
    y += 26;
  }
  return y + 16;
}

function firmas(doc, y, nombres) {
  const W = doc.internal.pageSize.getWidth();
  y = saltoSiHaceFalta(doc, y, 80);
  y += 46;
  const ancho = (W - 80 - 40) / nombres.length;
  nombres.forEach((n, i) => {
    const x = 40 + i * (ancho + 40);
    doc.setDrawColor(...GRIS); doc.line(x, y, x + ancho, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...GRIS);
    doc.text(n, x + ancho / 2, y + 14, { align: "center" });
  });
  return y + 30;
}

// Dos firmas lado a lado con su imagen (si hay) y "Entregó: nombre" / "Recibió: nombre".
function firmasConImagen(doc, y, lados) {
  const W = doc.internal.pageSize.getWidth();
  y = saltoSiHaceFalta(doc, y + 14, 130);
  const ancho = (W - 120) / 2;
  lados.forEach(({ titulo, nombre, firma }, i) => {
    const x = 40 + i * (ancho + 40);
    if (firma) { try { doc.addImage(firma, "PNG", x, y, ancho, ancho / 3); } catch { /* firma ilegible */ } }
    doc.setDrawColor(...GRIS); doc.line(x, y + ancho / 3 + 4, x + ancho, y + ancho / 3 + 4);
    doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...GRIS);
    doc.text(`${titulo}${nombre ? `: ${nombre}` : ""}`, x + ancho / 2, y + ancho / 3 + 18, { align: "center", maxWidth: ancho });
  });
  return y + ancho / 3 + 30;
}

// Datos en dos columnas (Fecha, Caja, Detalles…). Un texto largo baja a los renglones que necesite sin encimarse.
function filasDeDatos(doc, y, datos) {
  const W = doc.internal.pageSize.getWidth();
  doc.setFontSize(11);
  datos.filter(([, v]) => v).forEach(([k, v]) => {
    const renglones = doc.splitTextToSize(textoPdf(v), W - 190);
    const alto = 12 + renglones.length * 14;
    y = saltoSiHaceFalta(doc, y, alto);
    doc.setFont("helvetica", "normal"); doc.setTextColor(...GRIS); doc.text(k, 40, y + 14);
    doc.setTextColor(...(k === "ANULADO" ? ROJO : AZUL)); doc.text(renglones, 150, y + 14);
    doc.setDrawColor(...LINEA); doc.line(40, y + alto - 4, W - 40, y + alto - 4);
    y += alto;
  });
  return y;
}

const ladosDeEntrega = (entrega) => {
  const f = firmasDeEntrega(entrega);
  return [{ titulo: "Entregó", ...f.entrega }, { titulo: "Recibió", ...f.recibe }];
};

// Informe de un período. resumen = resumenPeriodo(...). cajas: [{ id, nombre }].
export async function pdfInforme({ iglesia, logoUrl, moneda, titulo, periodo, resumen, cajas, conDetalle = true }) {
  const doc = await nuevoDoc();
  let y = await encabezado(doc, { iglesia, logoUrl, titulo: titulo || "Informe financiero", subtitulo: periodo });
  y = tarjetasTotales(doc, y, [["Saldo anterior", resumen.saldoAnterior], ["Entró", resumen.entro, VERDE], ["Salió", resumen.salio, ROJO], ["Saldo final", resumen.saldoFinal, AZUL]], moneda);
  if (resumen.entreCajas > 0) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(...GRIS);
    doc.text(`Además, ${formatoMonto(resumen.entreCajas, moneda)} pasaron de una caja a otra: no se cuentan como que entraron ni salieron.`, 40, y + 2, { maxWidth: doc.internal.pageSize.getWidth() - 80 });
    y += 18;
  }
  y = tabla(doc, y, "Ingresos", resumen.ingresos.map((x) => [x.categoria, x.total]), moneda, { total: resumen.entro, colorTotal: VERDE });
  y = tabla(doc, y, "Gastos", resumen.gastos.map((x) => [x.categoria, x.total]), moneda, { total: resumen.salio, colorTotal: ROJO });
  if ((cajas || []).length > 1) y = tabla(doc, y, "Saldo de cada caja al final del período", cajas.map((c) => [c.nombre, resumen.porCaja[c.id] || 0]), moneda);
  if (conDetalle && resumen.movimientos.length) {
    const W = doc.internal.pageSize.getWidth();
    y = saltoSiHaceFalta(doc, y, 60);
    doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.setTextColor(...AZUL); doc.text("Detalle", 40, y); y += 10;
    const nombreCaja = Object.fromEntries((cajas || []).map((c) => [c.id, c.nombre]));
    resumen.movimientos.slice().reverse().forEach((m) => {
      y = saltoSiHaceFalta(doc, y, 30);
      doc.setDrawColor(...LINEA); doc.line(40, y + 28, W - 40, y + 28);
      doc.setFontSize(9.5); doc.setFont("helvetica", "normal"); doc.setTextColor(...GRIS);
      const d = parseIsoDateLocal(m.fecha);
      doc.text(`#${m.numero ?? ""}  ${d ? `${d.getDate()}/${d.getMonth() + 1}` : m.fecha}`, 40, y + 12);
      doc.setTextColor(...AZUL); doc.setFontSize(10);
      doc.text(`${m.categoria || (m.tipo === "ingreso" ? "Ingreso" : "Gasto")}${(cajas || []).length > 1 ? ` · ${nombreCaja[m.caja_id] || ""}` : ""}`, 110, y + 12, { maxWidth: W - 260 });
      if (m.nota) { doc.setFontSize(8.5); doc.setTextColor(...GRIS); doc.text(String(m.nota).slice(0, 90), 110, y + 24, { maxWidth: W - 260 }); }
      doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...(m.tipo === "ingreso" ? VERDE : ROJO));
      doc.text(`${m.tipo === "ingreso" ? "+" : "-"} ${formatoMonto(m.monto, moneda)}`, W - 40, y + 12, { align: "right" });
      y += 30;
    });
    y += 10;
  }
  firmas(doc, y, ["Pastor", "Tesorero"]);
  pie(doc);
  return doc.output("blob");
}

// Comprobante de un movimiento (o del conteo de la ofrenda, con sus firmas).
export async function pdfComprobante({ iglesia, logoUrl, moneda, movimiento, caja, anotadoPor, conteo = null, entrega = null }) {
  const doc = await nuevoDoc();
  const W = doc.internal.pageSize.getWidth();
  const esConteo = !!conteo;
  let y = await encabezado(doc, { iglesia, logoUrl, titulo: esConteo ? "Conteo de la ofrenda" : "Comprobante", subtitulo: esConteo ? fechaLarga(conteo.fecha) : `No. ${movimiento.numero ?? ""}` });
  const filas = esConteo
    ? (conteo.lineas || []).filter((l) => Number(l.monto) > 0).map((l) => [l.categoria + (caja?.[l.caja_id] ? ` · ${caja[l.caja_id]}` : ""), Number(l.monto)])
    : null;
  if (esConteo) {
    y = tarjetasTotales(doc, y, [["Total contado", conteo.total ?? filas.reduce((s, f) => s + f[1], 0), VERDE]], moneda);
    y = tabla(doc, y, "Detalle", filas, moneda);
  } else {
    const ingreso = movimiento.tipo === "ingreso";
    y = tarjetasTotales(doc, y, [[ingreso ? "Ingreso" : "Gasto", movimiento.monto, ingreso ? VERDE : ROJO]], moneda);
    const datos = [["Fecha", fechaLarga(movimiento.fecha)], ["Caja", caja?.nombre || ""], ["Categoría", movimiento.categoria || ""], ["Nota", movimiento.nota || ""], ["Anotado por", anotadoPor || ""]];
    if (movimiento.anulado_en) datos.push(["ANULADO", movimiento.motivo_anulacion || ""]);
    y = filasDeDatos(doc, y, datos) + 10;
  }
  if (esConteo) {
    y = saltoSiHaceFalta(doc, y, 130);
    const ancho = (W - 120) / 2;
    [[conteo.contador1, conteo.firma1], [conteo.contador2, conteo.firma2]].forEach(([n, f], i) => {
      const x = 40 + i * (ancho + 40);
      if (f) { try { doc.addImage(f, "PNG", x, y, ancho, ancho / 3); } catch { /* firma ilegible */ } }
      doc.setDrawColor(...GRIS); doc.line(x, y + ancho / 3 + 4, x + ancho, y + ancho / 3 + 4);
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...GRIS);
      doc.text(`Contó: ${n || ""}`, x + ancho / 2, y + ancho / 3 + 18, { align: "center" });
    });
    // Quién se llevó la ofrenda ya contada (2026-12-23).
    if (conteo.lo_lleva) firmasConImagen(doc, y + ancho / 3 + 30, [{ titulo: "Se llevó el dinero", nombre: conteo.lo_lleva, firma: conteo.firma3 }]);
  } else if (entrega) {
    firmasConImagen(doc, y, ladosDeEntrega(entrega));
  } else {
    firmas(doc, y, ["Entregó", "Recibió"]);
  }
  pie(doc);
  return doc.output("blob");
}

// Recibo de una entrega con sus firmas (ver firmasDeEntrega). cajaDestino: a dónde entró, si pasó a otra caja.
const TITULO_ENTREGA = {
  tesorero: "Entrega al tesorero", mesa: "Cierre de la mesa", inversion: "Dinero para invertir", devolucion: "Devolución de lo que sobró",
  reembolso: "Devolución de inversión", diezmo: "Diezmo de la venta", traspaso: "Paso entre cajas", salida: "Dinero entregado",
};
export async function pdfReciboEntrega({ iglesia, logoUrl, moneda, entrega, venta, caja, cajaDestino = "" }) {
  const doc = await nuevoDoc();
  const mesa = entrega.tipo === "mesa";
  const fecha = diaDe(entrega.creado_en);
  const sacado = mesa ? sacadoAlCerrar(venta?.cierre) : 0;
  let y = await encabezado(doc, { iglesia, logoUrl, titulo: TITULO_ENTREGA[entrega.tipo] || "Recibo", subtitulo: `No. ${entrega.numero ?? ""}` });
  y = tarjetasTotales(doc, y, mesa && venta?.cierre
    ? [["Vendido", venta.cierre.vendido, AZUL], ...(sacado > 0 ? [["En compras", sacado, ROJO]] : []), ["Dinero contado", venta.cierre.hay ?? venta.cierre.contado, VERDE], ...(sacado <= 0 && Number(venta.cierre.gasto) ? [["Ingredientes", venta.cierre.gasto, ROJO]] : [])]
    : [[entrega.tipo === "hermano" || entrega.tipo === "inversion" || mesa ? "Recibido" : "Entregado", entrega.monto, VERDE]], moneda);
  if (mesa) {
    const lineas = (venta?.productos || []).map((p) => [`${p.nombre} × ${Number(venta.vendido?.[p.id]) || 0}`, (Number(venta.vendido?.[p.id]) || 0) * Number(p.precio)]).filter((l) => l[1] > 0);
    if (lineas.length) y = tabla(doc, y, "Lo que se vendió", lineas, moneda);
  }
  const datos = [
    ["Fecha", fecha ? fechaLarga(fecha) : ""], [mesa ? "Cobró" : "Entregó", entrega.de_nombre], ["Recibió", entrega.para_nombre], ["Venta", venta?.nombre || ""], ["Caja", caja?.nombre || ""],
    ["Pasó a", entrega.tipo === "diezmo" ? "Caja general" : entrega.tipo === "tesorero" ? "" : cajaDestino], // el dinero entregado sigue siendo de su caja
    ["Cómo", entrega.forma === "banco" ? "Depósito o transferencia" : entrega.forma === "cuentas" ? "Ya lo tenía el tesorero: solo cambió de caja" : ""],
    ["Diezmo", Number(entrega.diezmo) > 0 ? `${formatoMonto(entrega.diezmo, moneda)} de esta entrega pasaron a la Caja general` : ""],
    ["Por confirmar", entrega.por_confirmar && !entrega.anulada_en ? `Falta que ${entrega.para_nombre} confirme que lo recibió` : ""],
    ["Detalles", entrega.nota || ""], ["ANULADO", entrega.anulada_en ? entrega.motivo_anulacion || "Sí" : ""],
  ];
  y = filasDeDatos(doc, y, datos);
  firmasConImagen(doc, y, ladosDeEntrega(entrega));
  pie(doc);
  return doc.output("blob");
}

// Comparte el PDF (WhatsApp, correo…) donde el teléfono lo permite; si no, lo descarga.
export async function compartirODescargar(blob, nombre, { compartir = false } = {}) {
  const archivo = typeof File !== "undefined" ? new File([blob], nombre, { type: "application/pdf" }) : null;
  if (compartir && archivo && navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo], title: nombre }); return "compartido"; } catch (e) { if (e?.name === "AbortError") return "cancelado"; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return "descargado";
}

// Resumen de una venta con su inversión: lo que entró, lo gastado y la ganancia (Eldin, 2026-12-18).
// resumen = resumenInversion(...). nombreCaja(id) da el nombre de la caja de donde salió el dinero.
export async function pdfResumenVenta({ iglesia, logoUrl, moneda, venta, caja, resumen, nombreCaja = () => "" }) {
  const doc = await nuevoDoc();
  let y = await encabezado(doc, { iglesia, logoUrl, titulo: venta?.nombre || "Venta", subtitulo: `Resumen de la venta${caja?.nombre ? ` · ${caja.nombre}` : ""}` });
  y = tarjetasTotales(doc, y, [["Entró de la venta", resumen.entro, VERDE], ["Gastado", resumen.gastado + resumen.ingredientes, ROJO], ["Ganancia", resumen.ganancia, resumen.ganancia >= 0 ? AZUL : ROJO]], moneda);
  const gastos = resumen.gastos.map((g) => [g.descripcion, Number(g.monto)]);
  if (resumen.ingredientes) gastos.push(["Ingredientes (al cerrar la mesa)", resumen.ingredientes]);
  if (gastos.length) y = tabla(doc, y, "Gastos", gastos, moneda, { total: resumen.gastado + resumen.ingredientes, colorTotal: ROJO });
  if (resumen.origenes.length) {
    const filas = [];
    resumen.origenes.forEach((o) => {
      const quien = o.cajaId ? nombreCaja(o.cajaId) : o.persona;
      filas.push([`Recibido de ${quien}`, o.puso]);
      if (o.devuelto) filas.push([`Devuelto a ${quien} (sobró)`, -o.devuelto]);
      if (o.reembolsado) filas.push([`Devuelto a ${quien} (lo que puso)`, -o.reembolsado]);
    });
    y = tabla(doc, y, "Dinero para invertir", filas, moneda);
    if (resumen.enManos) y = tabla(doc, y, "Falta devolver", [["Sobra del dinero para invertir", resumen.enManos]], moneda);
    if (resumen.seDebe.length) y = tabla(doc, y, "Se debe", resumen.seDebe.map((o) => [o.persona, o.puedeVolver]), moneda);
  }
  firmas(doc, y, ["Encargada", "Tesorero"]);
  pie(doc);
  return doc.output("blob");
}

// ---------- Exportar TODAS las finanzas (Eldin, 2027-01-02: "un botón de exportar información en un documento PDF limpio,
// para que la gente, si alguna vez va a borrar su iglesia, pueda exportar también su tema financiero") ----------
// Todo lo guardado, sin filtro de fechas: cada caja con sus movimientos y el saldo después de cada uno (los anulados se
// ven, con su motivo, pero no cuentan), los recibos de entrega y las ventas. Las fotos de los recibos no van en el PDF.
const TIPO_ENTREGA = {
  hermano: "Recibido de un hermano", tesorero: "Entregado al tesorero", mesa: "Cierre de mesa", inversion: "Dinero para invertir",
  devolucion: "Devolución de inversión", reembolso: "Reembolso", diezmo: "Diezmo", traspaso: "Paso entre cajas", salida: "Dinero a una persona",
};
const ESTADO_VENTA = { abierta: "Abierta", cerrada: "Cerrada", anulada: "Anulada" };
export const nombreArchivoExportar = (iglesia, hoy = new Date()) =>
  `Finanzas ${iglesia || "de la iglesia"} ${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}.pdf`.replace(/[\\/:*?"<>|]/g, "-");

// Lo que va en el PDF, sin jsPDF (así se puede probar): cajas con saldo y movimientos en orden, recibos y ventas.
export function datosParaExportar({ cajas = [], movimientos = [], entregas = [], ventas = [] }) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const orden = { general: 0, ayuda: 1, grupo: 2, otra: 3 };
  const lista = cajas.slice().sort((a, b) => (a.archivada ? 1 : 0) - (b.archivada ? 1 : 0) || (orden[a.tipo] ?? 9) - (orden[b.tipo] ?? 9) || String(a.nombre).localeCompare(String(b.nombre), "es"));
  const nombreCaja = Object.fromEntries(cajas.map((c) => [c.id, c.nombre]));
  const porCaja = lista.map((c) => {
    let saldo = 0;
    const movs = movimientos.filter((m) => m.caja_id === c.id)
      .slice().sort((a, b) => (a.fecha === b.fecha ? (a.numero || 0) - (b.numero || 0) : a.fecha < b.fecha ? -1 : 1))
      .map((m) => {
        if (!m.anulado_en) saldo = r2(saldo + (m.tipo === "ingreso" ? 1 : -1) * Number(m.monto || 0));
        return { ...m, saldo };
      });
    return { caja: c, saldo, movimientos: movs };
  });
  const vivos = movimientos.filter((m) => !m.anulado_en);
  const suma = (tipo) => r2(vivos.filter((m) => m.tipo === tipo).reduce((s, m) => s + Number(m.monto || 0), 0));
  const entroDeVenta = (v) => r2(entregas.filter((e) => e.venta_id === v.id && !e.anulada_en && (e.tipo === "hermano" || e.tipo === "mesa")).reduce((s, e) => s + Number(e.monto || 0), 0));
  return {
    total: r2(porCaja.filter((x) => !x.caja.archivada).reduce((s, x) => s + x.saldo, 0)),
    entro: suma("ingreso"), salio: suma("gasto"),
    porCaja,
    entregas: entregas.slice().sort((a, b) => (a.numero || 0) - (b.numero || 0)).map((e) => ({ ...e, tipoTexto: TIPO_ENTREGA[e.tipo] || e.tipo, cajaTexto: nombreCaja[e.caja_id] || "" })),
    ventas: ventas.slice().sort((a, b) => String(a.creado_en).localeCompare(String(b.creado_en))).map((v) => ({ ...v, cajaTexto: nombreCaja[v.caja_id] || "", estadoTexto: ESTADO_VENTA[v.estado] || v.estado || "", entro: entroDeVenta(v) })),
  };
}

export async function pdfTodasLasFinanzas({ iglesia, logoUrl, moneda, cajas, movimientos, entregas = [], ventas = [], hoy = new Date() }) {
  const d = datosParaExportar({ cajas, movimientos, entregas, ventas });
  const doc = await nuevoDoc();
  const W = doc.internal.pageSize.getWidth();
  const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  let y = await encabezado(doc, { iglesia, logoUrl, titulo: "Todas las finanzas", subtitulo: `al ${fechaLarga(iso)}` });
  y = tarjetasTotales(doc, y, [["Dinero en las cajas", d.total], ["Entró (todo)", d.entro, VERDE], ["Salió (todo)", d.salio, ROJO]], moneda);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(...GRIS);
  doc.text("Incluye todo lo anotado desde el inicio. Lo anulado aparece en gris, con su motivo, y no cuenta. Entró y Salió incluyen los pasos entre cajas. Las fotos de los recibos no van en este documento.", 40, y - 4, { maxWidth: W - 80 });
  y += 26;
  y = tabla(doc, y, "Saldo de cada caja", d.porCaja.map((x) => [`${x.caja.nombre}${x.caja.archivada ? " (archivada)" : ""}`, x.saldo]), moneda, { total: d.total });

  const fechaCorta = (f) => { const p = parseIsoDateLocal(String(f || "").slice(0, 10)); return p ? `${p.getDate()}/${p.getMonth() + 1}/${p.getFullYear()}` : ""; };
  d.porCaja.forEach(({ caja, saldo, movimientos: movs }) => {
    y = saltoSiHaceFalta(doc, y, 70);
    doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(...AZUL);
    doc.text(`${caja.nombre}${caja.archivada ? " (archivada)" : ""}`, 40, y);
    doc.setFontSize(10.5); doc.text(`Saldo: ${formatoMonto(saldo, moneda)}`, W - 40, y, { align: "right" });
    y += 8;
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...GRIS);
    doc.text("N.º   FECHA", 40, y + 12); doc.text("CONCEPTO", 130, y + 12); doc.text("MONTO", W - 120, y + 12, { align: "right" }); doc.text("SALDO", W - 40, y + 12, { align: "right" });
    y += 18;
    if (!movs.length) { doc.setFontSize(10); doc.text("Sin movimientos", 40, y + 14); y += 30; return; }
    movs.forEach((m) => {
      const detalle = [m.nota, m.anulado_en ? `Anulado: ${m.motivo_anulacion || "sin motivo"}` : ""].filter(Boolean).join(" · ");
      const renglones = detalle ? doc.splitTextToSize(textoPdf(detalle), W - 330).slice(0, 3) : [];
      const alto = 20 + renglones.length * 11;
      y = saltoSiHaceFalta(doc, y, alto);
      doc.setDrawColor(...LINEA); doc.line(40, y + alto, W - 40, y + alto);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...GRIS);
      doc.text(`#${m.numero ?? ""}  ${fechaCorta(m.fecha)}`, 40, y + 13);
      doc.setFontSize(10); doc.setTextColor(...(m.anulado_en ? GRIS : AZUL));
      doc.text(m.categoria || (m.tipo === "ingreso" ? "Ingreso" : "Gasto"), 130, y + 13, { maxWidth: W - 330 });
      if (renglones.length) { doc.setFontSize(8.5); doc.setTextColor(...(m.anulado_en ? ROJO : GRIS)); doc.text(renglones, 130, y + 25); }
      doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...(m.anulado_en ? GRIS : m.tipo === "ingreso" ? VERDE : ROJO));
      const monto = `${m.tipo === "ingreso" ? "+" : "-"} ${formatoMonto(m.monto, moneda)}`;
      doc.text(monto, W - 120, y + 13, { align: "right" });
      if (m.anulado_en) { const ancho = doc.getTextWidth(textoPdf(monto)); doc.setDrawColor(...GRIS); doc.line(W - 120 - ancho, y + 10, W - 120, y + 10); }
      doc.setFont("helvetica", "normal"); doc.setTextColor(...AZUL);
      doc.text(formatoMonto(m.saldo, moneda), W - 40, y + 13, { align: "right" });
      y += alto;
    });
    y += 18;
  });

  if (d.entregas.length) {
    y = saltoSiHaceFalta(doc, y, 70);
    doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(...AZUL); doc.text("Recibos de entrega", 40, y); y += 8;
    d.entregas.forEach((e) => {
      const linea2 = [e.de_nombre && `De: ${e.de_nombre}`, e.para_nombre && `A: ${e.para_nombre}`, e.cajaTexto, e.nota, e.anulada_en ? `Anulado: ${e.motivo_anulacion || "sin motivo"}` : ""].filter(Boolean).join(" · ");
      const renglones = doc.splitTextToSize(textoPdf(linea2), W - 260).slice(0, 3);
      const alto = 20 + renglones.length * 11;
      y = saltoSiHaceFalta(doc, y, alto);
      doc.setDrawColor(...LINEA); doc.line(40, y + alto, W - 40, y + alto);
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...GRIS);
      doc.text(`#${e.numero ?? ""}  ${fechaCorta(e.creado_en)}`, 40, y + 13);
      doc.setFontSize(10); doc.setTextColor(...(e.anulada_en ? GRIS : AZUL)); doc.text(e.tipoTexto, 130, y + 13, { maxWidth: W - 260 });
      doc.setFontSize(8.5); doc.setTextColor(...(e.anulada_en ? ROJO : GRIS)); doc.text(renglones, 130, y + 25);
      doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...(e.anulada_en ? GRIS : AZUL));
      doc.text(formatoMonto(e.monto, moneda), W - 40, y + 13, { align: "right" });
      y += alto;
    });
    y += 18;
  }

  if (d.ventas.length) {
    y = saltoSiHaceFalta(doc, y, 70);
    doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(...AZUL); doc.text("Ventas", 40, y); y += 8;
    d.ventas.forEach((v) => {
      y = saltoSiHaceFalta(doc, y, 32);
      doc.setDrawColor(...LINEA); doc.line(40, y + 30, W - 40, y + 30);
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...AZUL);
      doc.text(v.nombre || "Venta", 40, y + 13, { maxWidth: W - 220 });
      doc.setFontSize(8.5); doc.setTextColor(...GRIS);
      doc.text([fechaCorta(v.creado_en), v.cajaTexto, v.estadoTexto].filter(Boolean).join(" · "), 40, y + 25, { maxWidth: W - 220 });
      doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(...VERDE);
      doc.text(`Entró ${formatoMonto(v.entro, moneda)}`, W - 40, y + 13, { align: "right" });
      y += 30;
    });
  }
  pie(doc);
  return doc.output("blob");
}
