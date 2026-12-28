// @vitest-environment jsdom
// "Importar calendario": leer el Excel/CSV y entender fechas y horas como la gente las escribe.
import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { celdaDeNumero, crearXlsx, filasDeCsv, hojasDeArchivo, tipoDeFormato } from "../leerExcel.js";
import { actividadesDelLibro, analizarLibro, anioDelLibro, categoriasDe, leerFecha, leerHora, plantillaCalendario } from "../importarCalendario.js";

const leer = (hojas, op = {}) => { const l = analizarLibro(hojas); return actividadesDelLibro(l, l.hojas[l.elegidas[0]].columnas, { anio: 2027, ...op }); };
const csv = (t) => [{ nombre: "", filas: filasDeCsv(t) }];
const corto = (r) => r.filas.map((f) => [f.fecha, f.hora, f.titulo, f.lugar]);

describe("leerFecha", () => {
  const una = (t, op) => leerFecha(t, { anio: 2027, ...op })?.fechas;
  it("entiende las maneras comunes de escribir un día", () => {
    for (const t of ["8 ene", "8 de enero", "Viernes 8 de enero", "vie 8 ene.", "enero 8", "Jan 8", "8/1", "08/01/2027", "8-1-27", "2027-01-08", "8 de enero de 2027", "8 de enero del 2027, 7:00 pm"]) expect([t, una(t)]).toEqual([t, ["2027-01-08"]]);
    expect(una("mar 9 feb")).toEqual(["2027-02-09"]); // martes
    expect(una("9 mar")).toEqual(["2027-03-09"]);
    expect(una("15 sept")).toEqual(["2027-09-15"]);
  });
  it("con solo el número usa el mes de la fila", () => {
    expect(una("8")).toBeUndefined();
    expect(una("Viernes 8", { mes: 0 })).toEqual(["2027-01-08"]);
  });
  it("rangos y varias fechas", () => {
    expect(leerFecha("19 y 20 feb", { anio: 2027 })).toEqual({ fechas: ["2027-02-19"], hasta: "2027-02-20", conAnio: false });
    expect(leerFecha("19–21 mar", { anio: 2027 }).hasta).toBe("2027-03-21");
    expect(leerFecha("del 30 de abril al 2 de mayo", { anio: 2027 })).toMatchObject({ fechas: ["2027-04-30"], hasta: "2027-05-02" });
    expect(leerFecha("28 dic–3 ene", { anio: 2027, mes: 0 })).toMatchObject({ fechas: ["2026-12-28"], hasta: "2027-01-03" });
    expect(leerFecha("27 dic–2 ene 2028", { anio: 2027, mes: 11 })).toMatchObject({ fechas: ["2027-12-27"], hasta: "2028-01-02" });
    expect(leerFecha("19/02/2027 - 21/02/2027", { anio: 2027 })).toMatchObject({ fechas: ["2027-02-19"], hasta: "2027-02-21" });
    expect(una("8, 15 y 22 de enero")).toEqual(["2027-01-08", "2027-01-15", "2027-01-22"]);
  });
  it("lo que no dice el día no se inventa", () => {
    for (const t of ["Todo el mes", "Por definir", "Enero", "enero 2027", "31 feb", "", "pendiente"]) expect([t, leerFecha(t, { anio: 2027, mes: 0 })]).toEqual([t, null]);
  });
});

describe("leerHora", () => {
  it.each([["7:00 p.m.", "19:00"], ["7pm", "19:00"], ["7:30 PM", "19:30"], ["19:30", "19:30"], ["2:00 p.m. a 4:00 p.m.", "14:00"], ["7:00 a 9:00 pm", "19:00"], ["de 10 a 12 pm", "10:00"], ["8:00 a.m. a 12:00", "08:00"], ["12:00 m.", "12:00"], ["12:00 a.m.", "00:00"], ["7 de la noche", "19:00"], ["3:00 p.m. en adelante", "15:00"], ["Todo el día", null], ["", null], ["por definir", null]])("%s", (t, h) => { expect(leerHora(t)).toBe(h); });
});

describe("leer el archivo", () => {
  it("fechas y horas guardadas como número en Excel", () => {
    expect(tipoDeFormato(14)).toBe("fecha");
    expect(tipoDeFormato(0)).toBe(null);
    expect(tipoDeFormato(164, "[$-409]d\\-mmm;@")).toBe("fecha");
    expect(tipoDeFormato(165, "h:mm AM/PM")).toBe("hora");
    expect(tipoDeFormato(166, '#,##0.00 "dias"')).toBe(null);
    expect(celdaDeNumero(46395, "fecha").fecha).toBe("2027-01-08");
    expect(celdaDeNumero(46395.7916667, "fechahora")).toMatchObject({ fecha: "2027-01-08", hora: "19:00" });
    expect(celdaDeNumero(0.4375, "hora").hora).toBe("10:30");
  });
  it("un Excel con fechas de verdad y una fecha unida para dos actividades", () => {
    const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    const t = (r, v) => `<c r="${r}" t="inlineStr"><is><t>${v}</t></is></c>`;
    const zip = zipSync({
      "xl/workbook.xml": strToU8(`<workbook ${ns} xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Hoja1" sheetId="1" r:id="rId1"/></sheets></workbook>`),
      "xl/_rels/workbook.xml.rels": strToU8('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>'),
      "xl/styles.xml": strToU8(`<styleSheet ${ns}><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="18"/></cellXfs></styleSheet>`),
      "xl/worksheets/sheet1.xml": strToU8(`<worksheet ${ns}><sheetData><row r="1">${t("A1", "Fecha")}${t("B1", "Evento")}${t("C1", "Hora")}</row><row r="2"><c r="A2" s="1"><v>46395</v></c>${t("B2", "Conferencia")}<c r="C2" s="2"><v>0.7916666667</v></c></row><row r="3">${t("B3", "Cena")}</row></sheetData><mergeCells><mergeCell ref="A2:A3"/></mergeCells></worksheet>`),
    });
    const r = leer(hojasDeArchivo("a.xlsx", zip));
    expect(corto(r)).toEqual([["2027-01-08", "19:00", "Conferencia", ""], ["2027-01-08", null, "Cena", ""]]);
    expect(r.sinAnio).toBe(false);
  });
  it("CSV con punto y coma, comillas y otro orden de columnas", () => {
    const r = leer(csv('Sede;Actividad;Horario;Fecha\r\n"Templo; anexo";"Vigilia ""Avivamiento""";9:00 pm;12/02/2027\r\nVirtual;Reunión;;13/02/2027'));
    expect(corto(r)).toEqual([["2027-02-12", "21:00", 'Vigilia "Avivamiento"', "Templo; anexo"], ["2027-02-13", null, "Reunión", "Virtual"]]);
  });
  it("mes primero si la columna lo demuestra", () => {
    expect(leer(csv("Date,Event\n01/08/2027,Culto\n01/25/2027,Ayuno")).filas.map((f) => f.fecha)).toEqual(["2027-01-08", "2027-01-25"]);
  });
  it("sin títulos, y con renglones que solo dicen el mes", () => {
    expect(corto(leer(csv("8 ene,Conferencia Regional,Templo\n9 ene,Sesión de líderes,Salón")))[0].slice(0, 3)).toEqual(["2027-01-08", null, "Conferencia Regional"]);
    expect(leer(csv("Día,Actividad\nENERO,\n8,Culto\nFEBRERO,\nDomingo 7,Ayuno")).filas.map((f) => f.fecha)).toEqual(["2027-01-08", "2027-02-07"]);
  });
  it("una hoja por mes se leen todas", () => {
    const h = (nombre, t) => ({ nombre, filas: filasDeCsv(t) });
    expect(leer([h("Enero", "Día,Actividad\n8,Culto\n9,Ayuno"), h("Febrero", "Día,Actividad\n7,Vigilia"), h("Notas", "Hola,mundo")]).filas.map((f) => f.fecha)).toEqual(["2027-01-08", "2027-01-09", "2027-02-07"]);
  });
  it("explica lo que no se puede leer", () => {
    expect(() => hojasDeArchivo("a.xls", new Uint8Array([0xd0, 0xcf, 0x11]))).toThrow("EXCEL_VIEJO");
    expect(() => hojasDeArchivo("a.pdf", new Uint8Array([0x25, 0x50]))).toThrow("NO_ES_EXCEL");
    expect(() => hojasDeArchivo("a.xlsx", new Uint8Array([0x50, 0x4b, 1, 2]))).toThrow("DANADO");
    expect(() => hojasDeArchivo("a.csv", strToU8("\n\n"))).toThrow("VACIO");
  });
  it("la plantilla se puede volver a subir y sus ejemplos no entran", () => {
    const [h] = hojasDeArchivo("p.xlsx", plantillaCalendario());
    expect(h.filas[0].map((c) => c.t)).toEqual(["Fecha", "Hora", "Nombre", "Lugar", "Categoría"]);
    expect(leer([h]).filas).toEqual([]);
    expect(corto(leer(hojasDeArchivo("p.xlsx", crearXlsx("C", [["Fecha", "Nombre"], ["17/01/2027", "Culto & cena"]]))))).toEqual([["2027-01-17", null, "Culto & cena", ""]]);
  });
});

describe("la lista para revisar", () => {
  const t = "Tipo / Categoría,Fecha / Rango,Actividad / Descripción,Lugar,Notas\nGeneral,8 ene,Conferencia,Templo,x\nGeneral,19 y 20 feb,Retiro,,x\nTurnos,4–10 ene,Turno de Luis,,x\nVisitas,Todo el mes,Visitas,,x\nGeneral,8 ene,Conferencia,Templo,x";
  it("desmarca turnos de una semana, repetidos y lo que no tiene día", () => {
    const { filas, sinAnio } = leer(csv(t));
    expect(sinAnio).toBe(true);
    expect(filas.map((f) => [f.titulo, f.fecha, f.marcado])).toEqual([["Conferencia", "2027-01-08", true], ["Retiro (19 y 20 feb)", "2027-02-19", true], ["Turno de Luis", "2027-01-04", false], ["Visitas", null, false], ["Conferencia", "2027-01-08", false]]);
    expect(categoriasDe(filas)).toEqual([{ nombre: "General", total: 3 }, { nombre: "Turnos", total: 1 }]);
  });
  it("lo que la iglesia ya tiene sale como repetido", () => {
    expect(leer(csv(t), { eventos: [{ date: "2027-01-08", title: "CONFERENCIA" }] }).filas[0]).toMatchObject({ repetido: true, marcado: false });
  });
  it("el año sale del título o del nombre del archivo; en diciembre, el que viene", () => {
    const l = analizarLibro(csv(`CALENDARIO 2028,,,,\n${t}`));
    expect(anioDelLibro(l, "x.csv")).toBe(2028);
    expect(anioDelLibro(analizarLibro(csv(t)), "Calendario_2029.csv")).toBe(2029);
    expect(anioDelLibro(analizarLibro(csv(t)), "x.csv", new Date(2026, 11, 27))).toBe(2027);
    expect(anioDelLibro(analizarLibro(csv(t)), "x.csv", new Date(2026, 4, 1))).toBe(2026);
  });
});
