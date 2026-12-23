import { describe, it, expect, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
vi.mock("../supabaseClient.js", () => ({ supabase: {} }));
import { ELEMENTOS, buscarElementos, urlElemento } from "../elementos.js";
import { GALERIA_DISENOS } from "../galeriaDisenos.js";
import { FONDOS_DISENO } from "../fondosDiseno.js";
import { recolectarMedios } from "../prepararSinConexion.js";

const claves = (q) => buscarElementos(q).map((e) => e.clave);
const archivo = (url) => new URL(`../../../public${url}`, import.meta.url);

describe("elementos del editor de diapositivas", () => {
  it("cada dibujo de la lista tiene su archivo, y no sobra ninguno", () => {
    expect(new Set(ELEMENTOS.map((e) => e.clave)).size).toBe(ELEMENTOS.length);
    expect(readdirSync(archivo("/elementos/")).filter((f) => f.endsWith(".svg")).sort()).toEqual(ELEMENTOS.map((e) => `${e.clave}.svg`).sort());
    for (const e of ELEMENTOS) {
      const svg = readFileSync(archivo(e.url), "utf8");
      expect(svg).toMatch(/^<svg xmlns=/);
      expect(svg).not.toMatch(/<script|href="http|undefined|NaN/);
    }
  });

  it("busca sin tildes, en plural y sin fijarse en 'de' o 'la'", () => {
    expect(claves("cruz")[0]).toBe("cross");
    expect(claves("NIÑOS").length).toBeGreaterThan(5);
    expect(claves("ninos")).toEqual(claves("niños"));
    expect(claves("flores")).toContain("flower-tulip");
    expect(claves("corona de espinas")).toEqual(["corona-espinas"]);
    expect(claves("santa cena")).toContain("santa-cena");
    for (const q of ["navidad", "jóvenes", "mujeres", "oración", "bautismo", "biblia", "guitarra", "ofrenda", "campamento", "comida"]) expect(claves(q).length, q).toBeGreaterThan(0);
    expect(claves("zzzz")).toEqual([]);
    expect(claves("  ")).toHaveLength(ELEMENTOS.length);
  });

  it("los fondos listos existen, y los diseños solo usan esos", () => {
    expect(readdirSync(archivo("/fondos-diseno/")).sort()).toEqual(FONDOS_DISENO.map((f) => `${f.clave}.jpg`).sort());
    const urls = GALERIA_DISENOS.map((d) => d.crear().fondo.url).filter(Boolean);
    expect(urls).toHaveLength(14);
    for (const u of urls) expect(FONDOS_DISENO.some((f) => f.url === u), u).toBe(true);
  });

  it("se guardan con 'Preparar para usar sin conexión'", () => {
    expect(recolectarMedios([{ slides: [{ capas: [{ tipo: "imagen", url: urlElemento("cross") }] }] }]).imagenes).toEqual(["/elementos/cross.svg"]);
  });
});
