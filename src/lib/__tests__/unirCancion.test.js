import { describe, expect, it } from "vitest";
import { juntarLista, juntarRenglones, juntarDiapositivas, unirCancion } from "../unirCancion.js";
import { pasarAcordes, ponerAcorde, palabrasDe, unirRenglones, partirRenglon, partirPalabra } from "../pasosCancion.js";
import { transposeLine, semitoneShift } from "../musicTheory.js";

const base = ["Santo es el Señor Dios", "digno de adorar", "por la eternidad"];

describe("dos personas cambian la misma parte: se juntan los cambios de las dos", () => {
  it("una corrige la letra mientras la otra pone los acordes: quedan los acordes y la letra corregida", () => {
    const mia = ["Santo es el Señor Jesús", "digno de adorar", "por la eternidad"];
    const otra = ["[G]Santo es el [D]Señor Dios", "[Em]digno de ado[C]rar", "por [G]la eternidad"];
    const final = ["[G]Santo es el [D]Señor Jesús", "[Em]digno de ado[C]rar", "por [G]la eternidad"];
    expect(juntarRenglones(base, mia, otra)).toEqual(final);
    expect(juntarRenglones(base, otra, mia)).toEqual(final); // da igual quién guarde de último
  });

  it("cada quien pone acordes distintos en el mismo renglón: quedan todos", () => {
    expect(juntarRenglones(base, ["[G]Santo es el Señor Dios", ...base.slice(1)], ["Santo es el [D]Señor Dios", ...base.slice(1)])).toEqual(["[G]Santo es el [D]Señor Dios", ...base.slice(1)]);
    expect(juntarRenglones(["Santo es"], ["[G]Santo es"], ["San[D]to es"])).toEqual(["[G]San[D]to es"]); // la misma palabra, en otra letra
    // En la misma letra pero otro acorde: queda el de quien guarda de último.
    expect(juntarRenglones(["Santo"], ["[G]Santo"], ["[A]Santo"])).toEqual(["[G]Santo"]);
    // Uno quitó el acorde y la otra persona lo cambió: el cambiado se queda.
    expect(juntarRenglones(["[G]Santo es"], ["Santo es"], ["[A]Santo es"])).toEqual(["[A]Santo es"]);
  });

  it("un acorde que se quitó a propósito no vuelve porque otra persona trabajó el mismo renglón", () => {
    expect(juntarRenglones(["[G]Santo es [D]el Señor"], ["[G]Santo es el Señor"], ["[G]Santo es [D]el Se[C]ñor"])).toEqual(["[G]Santo es el Se[C]ñor"]);
  });

  it("si se quitó la palabra donde la otra persona puso el acorde, el acorde se queda en ese renglón", () => {
    expect(juntarRenglones(base, ["Santo el Señor Dios", ...base.slice(1)], ["Santo [Am]es el Señor Dios", ...base.slice(1)])).toEqual(["Santo [Am]el Señor Dios", ...base.slice(1)]);
    expect(juntarRenglones(["Santo es el Señor Dios"], ["Santo es el Señor"], ["[G]Santo es el Señor [Am]Dios"])).toEqual(["[G]Santo es el Señor [Am]"]);
    // Quitó "tú" (su acorde pasó a "luz") y la otra persona le puso otro a "luz": quedan los dos.
    expect(juntarRenglones(["eres [G]tú luz eterna"], ["eres [G]luz eterna"], ["eres [G]tú [C]luz eterna"])).toEqual(["eres [G][C]luz eterna"]);
  });

  it("renglones unidos o partidos por el músico, y renglones nuevos o borrados, se respetan", () => {
    expect(juntarRenglones(base, ["Santo es el Señor Dios digno de adorar", base[2]], ["[G]Santo es el Señor Dios", "[D]digno de adorar", base[2]])).toEqual(["[G]Santo es el Señor Dios [D]digno de adorar", base[2]]);
    expect(juntarRenglones(base, ["Santo es", "el Señor Dios", ...base.slice(1)], ["[G]Santo es el Señor Dios", ...base.slice(1)])).toEqual(["[G]Santo es", "el Señor Dios", ...base.slice(1)]);
    // Yo borré el segundo renglón y la otra persona agregó uno al final.
    expect(juntarRenglones(base, [base[0], base[2]], [...base.slice(0, 2), "por [G]la eternidad", "aleluya amén"])).toEqual([base[0], "por [G]la eternidad", "aleluya amén"]);
    // La otra persona borró un renglón que yo estaba trabajando: se queda.
    expect(juntarRenglones(base, [base[0], "digno de [C]adorar", base[2]], ["[G]Santo es el Señor Dios", base[2]])).toEqual(["[G]Santo es el Señor Dios", "digno de [C]adorar", base[2]]);
    // Los dos agregaron un renglón distinto en el mismo lugar: quedan los dos.
    expect(juntarRenglones(base, [...base, "gloria a Dios"], [...base, "[G]aleluya amén"])).toEqual([...base, "gloria a Dios", "[G]aleluya amén"]);
    // Los dos agregaron el mismo: queda uno, con los acordes.
    expect(juntarRenglones(base, [...base, "gloria a Dios"], [...base, "[G]gloria a [C]Dios"])).toEqual([...base, "[G]gloria a [C]Dios"]);
  });

  it("entradas de puros acordes", () => {
    expect(juntarRenglones(["Santo es"], ["[G] [D]", "Santo es"], ["[Am]Santo es"])).toEqual(["[G] [D]", "[Am]Santo es"]);
    expect(juntarRenglones([""], ["[G] [D]"], ["[G] [D]"])).toEqual(["[G] [D]"]);
    expect(juntarRenglones(["[G] [D]"], ["[G] [D]", "[C] [D]"], ["[Em]", "[G] [D]"])).toEqual(["[Em]", "[G] [D]", "[C] [D]"]);
  });

  it("las diapositivas: cada quien corrige lo suyo y los cortes se conservan", () => {
    const b = [["Santo es el Señor", "digno de adorar"], ["por la eternidad", "cantaré"]];
    expect(juntarDiapositivas(b, [["Santo es el Rey", "digno de adorar"], b[1]], [b[0], ["por la eternidad", "cantaremos"]])).toEqual([["Santo es el Rey", "digno de adorar"], ["por la eternidad", "cantaremos"]]);
    // La otra persona partió la segunda en dos.
    expect(juntarDiapositivas(b, [["Santo es el Rey", "digno de adorar"], b[1]], [b[0], ["por la eternidad"], ["cantaré"]])).toEqual([["Santo es el Rey", "digno de adorar"], ["por la eternidad"], ["cantaré"]]);
  });

  it("el orden en que se canta", () => {
    expect(juntarLista(["v", "c", "v2", "c"], ["v", "c", "v2", "c", "c"], ["i", "v", "c", "v2", "c"])).toEqual(["i", "v", "c", "v2", "c", "c"]);
    expect(juntarLista(["v", "c"], ["v", "c", "p"], ["v", "c", "p"])).toEqual(["v", "c", "p"]);
    expect(juntarLista(["v", "c", "p"], ["v", "x"], ["v", "z"])).toEqual(["v", "x"]);
  });
});

// Todo lo que una persona puede hacer en el editor, al azar, contra lo que hace otra al mismo tiempo.
function azar(semilla) { let s = semilla; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
const VOCES = ["Santo", "es", "el", "Señor", "Dios", "gloria", "a", "tu", "nombre", "eterno", "cantaré", "por", "siempre", "Rey", "de", "amor", "tú", "eres", "mi", "luz", "vida", "fuerte", "torre", "y", "paz"];
const acordesDe = (lineas) => lineas.flatMap((l) => partirPalabra(l).acordes.map((a) => a.acorde)).sort();
const palabras = (lineas) => lineas.join(" ").replace(/\[[^\]]*\]/g, "").split(/\s+/).filter(Boolean);
const cancionAlAzar = (r) => Array.from({ length: 2 + Math.floor(r() * 4) }, () => Array.from({ length: 3 + Math.floor(r() * 5) }, () => VOCES[Math.floor(r() * VOCES.length)]).join(" "));
let numero = 0;
const ponerAlgunos = (lineas, r, cuantos, prefijo) => {
  let out = [...lineas];
  for (let n = 0; n < cuantos; n++) {
    const i = Math.floor(r() * out.length);
    const ps = palabrasDe(out[i]);
    const libres = ps.map((_, x) => x).filter((x) => !/\[/.test(ps[x].texto));
    if (libres.length) out[i] = ponerAcorde(out[i], libres[Math.floor(r() * libres.length)], `${prefijo}${numero++}`, 0);
  }
  return out;
};

describe("al azar: ningún acorde de nadie se pierde", () => {
  it("las dos ponen acordes (y juntan o parten renglones): quedan todos los de las dos", () => {
    for (let s = 1; s <= 1500; s++) {
      const r = azar(s * 7919);
      const b = ponerAlgunos(cancionAlAzar(r), r, Math.floor(r() * 4), "B");
      let a = ponerAlgunos(b, r, 1 + Math.floor(r() * 5), "A");
      if (r() < 0.5) a = unirRenglones(a, Math.floor(r() * (a.length - 1)));
      if (r() < 0.5) a = partirRenglon(a, 0, 1);
      const c = ponerAlgunos(b, r, 1 + Math.floor(r() * 5), "C");
      const final = juntarRenglones(b, a, c);
      expect(palabras(final), `semilla ${s}`).toEqual(palabras(b));
      // Si las dos usaron la misma palabra queda uno de los dos: nunca menos acordes que palabras con acorde.
      const conAcorde = new Set([a, c].flatMap((v) => v.join(" ").split(/\s+/).map((t, i) => (/\[/.test(t) ? i : -1)))); conAcorde.delete(-1);
      expect(final.join(" ").split(/\s+/).filter((t) => /\[/.test(t)).length, `semilla ${s}`).toBe(conAcorde.size);
      expect(final.length, `renglones ${s}`).toBe(a.length);
    }
  });

  it("una corrige la letra y la otra pone acordes: la letra es la corregida y están todos los acordes", () => {
    for (let s = 1; s <= 2500; s++) {
      const r = azar(s * 104729);
      const b = ponerAlgunos(cancionAlAzar(r), r, Math.floor(r() * 5), "B");
      const letra = b.map((l) => l.replace(/\[[^\]]*\]/g, ""));
      const nueva = letra.map((l) => l.split(" "));
      const i = Math.floor(r() * nueva.length), j = Math.floor(r() * nueva[i].length);
      const cual = r();
      if (cual < 0.35) nueva[i][j] = `${nueva[i][j]}x`; else if (cual < 0.6) nueva[i].splice(j, 1); else if (cual < 0.8) nueva[i].splice(j, 0, "nuevo"); else nueva.push(["otro", "renglón", "más"]);
      const corregida = pasarAcordes(b, nueva.map((x) => x.join(" ")).filter(Boolean));
      const conAcordes = ponerAlgunos(b, r, 1 + Math.floor(r() * 6), "C");
      for (const final of [juntarRenglones(b, corregida, conAcordes), juntarRenglones(b, conAcordes, corregida)]) {
        expect(palabras(final), `semilla ${s}`).toEqual(palabras(corregida));
        expect(acordesDe(final), `semilla ${s}`).toEqual([...new Set([...acordesDe(corregida), ...acordesDe(conAcordes)])].sort());
      }
    }
  });
});

const cancion = (extra = {}) => ({
  id: "s1", title: "Tierra nueva", key: "D", tempo: 72, compas: "", artist: "Unknown", themes: "", category: "corito", favorite: false, hasAttachment: false,
  defaultStructure: ["v1", "c", "v2", "c"],
  blocks: { v1: { badge: "V1", label: "Estrofa 1", bars: 8, lines: ["[D]Hay una tierra", "nueva [G]para mí"] }, c: { badge: "C", label: "Coro", bars: 8, lines: ["Aleluya"] }, v2: { badge: "V2", label: "Estrofa 2", bars: 8, lines: ["Donde el sol", "no se apaga"] } },
  letra: { v1: [["Hay una tierra", "nueva para mí"]], c: [["Aleluya"]], v2: [["Donde el sol", "no se apaga"]] },
  ...extra,
});
const con = (c, cambios) => { const n = JSON.parse(JSON.stringify(c)); cambios(n); return n; };

describe("la canción entera", () => {
  it("lo que cambió cada persona se queda: datos, acordes, letra, partes y orden", () => {
    const b = cancion();
    const mia = con(b, (c) => { c.title = "Hay una tierra nueva"; c.blocks.v2.lines[0] = "[D]Donde el [A]sol"; c.defaultStructure.push("c"); });
    const otra = con(b, (c) => { c.tempo = 80; c.blocks.v2.lines[1] = "no se [G]apaga"; c.blocks.c.lines = ["Ale[D]luya"]; c.blocks.p = { badge: "P", label: "Puente", bars: 8, lines: ["[Em]Gloria"] }; c.letra.p = [["Gloria"]]; c.defaultStructure = ["v1", "c", "p", "v2", "c"]; });
    const r = unirCancion(b, mia, otra);
    expect([r.title, r.tempo]).toEqual(["Hay una tierra nueva", 80]);
    expect(r.blocks.v2.lines).toEqual(["[D]Donde el [A]sol", "no se [G]apaga"]);
    expect(r.blocks.c.lines).toEqual(["Ale[D]luya"]);
    expect(r.blocks.p.lines).toEqual(["[Em]Gloria"]);
    expect(r.letra.p).toEqual([["Gloria"]]);
    expect(r.defaultStructure).toEqual(["v1", "c", "p", "v2", "c", "c"]);
  });

  it("una parte que la otra persona borró se va, salvo que yo la haya trabajado; la que yo borré se queda si la otra persona le puso acordes", () => {
    const b = cancion();
    const sinV2 = con(b, (c) => { delete c.blocks.v2; delete c.letra.v2; c.defaultStructure = ["v1", "c"]; });
    const conAcordes = con(b, (c) => { c.blocks.v2.lines[0] = "[D]Donde el sol"; });
    expect(Object.keys(unirCancion(b, con(b, (c) => { c.title = "X"; }), sinV2).blocks)).toEqual(["v1", "c"]);
    expect(unirCancion(b, conAcordes, sinV2).blocks.v2.lines[0]).toBe("[D]Donde el sol");
    expect(unirCancion(b, sinV2, conAcordes).blocks.v2.lines[0]).toBe("[D]Donde el sol");
    expect(unirCancion(b, sinV2, b).blocks.v2).toBeUndefined();
    expect(unirCancion(b, sinV2, b).letra.v2).toBeUndefined();
  });

  it("si un guardado viejo se cortó y dejó la canción sin orden, sin diapositivas o sin partes, se repone", () => {
    const b = cancion();
    const mia = con(b, (c) => { c.title = "X"; });
    expect(unirCancion(b, mia, { ...b, defaultStructure: [] }).defaultStructure).toEqual(b.defaultStructure);
    expect(unirCancion(b, mia, { ...b, letra: { v1: [["Hay una tierra", "nueva para mí", "otra"]] }, sinDiapositivas: true }).letra).toEqual(b.letra);
    const vacia = unirCancion(b, mia, { ...b, blocks: {}, letra: {}, defaultStructure: [] });
    expect(vacia.blocks).toEqual(b.blocks);
    expect(vacia.letra).toEqual(b.letra);
  });

  it("si la otra persona la subió de tono mientras yo ponía acordes, los míos pasan al tono nuevo", () => {
    const b = cancion();
    const n = semitoneShift("D", "E");
    const otra = con(b, (c) => { c.key = "E"; Object.values(c.blocks).forEach((x) => { x.lines = x.lines.map((l) => transposeLine(l, n)); }); });
    const mia = con(b, (c) => { c.blocks.v2.lines[0] = "[D]Donde el [A]sol"; });
    const r = unirCancion(b, mia, otra);
    expect(r.key).toBe("E");
    expect(r.blocks.v1.lines).toEqual(["[E]Hay una tierra", "nueva [A]para mí"]);
    expect(r.blocks.v2.lines[0]).toBe("[E]Donde el [B]sol");
    // Y al revés: yo la subo y la otra persona puso acordes.
    const alReves = unirCancion(b, otra, mia);
    expect([alReves.key, alReves.blocks.v2.lines[0]]).toEqual(["E", "[E]Donde el [B]sol"]);
  });

  it("no inventa cambios: si nadie tocó nada, queda igual", () => {
    const b = cancion();
    expect(unirCancion(b, b, b)).toEqual(b);
    expect(unirCancion(null, b, cancion({ title: "Otra" }))).toBe(b);
  });
});
