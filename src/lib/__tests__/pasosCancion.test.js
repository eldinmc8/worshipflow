import { describe, it, expect } from "vitest";
import {
  agregarParte, partesDelTipo, repetirParte, quitarDelOrden, moverEnOrden, ordenDe, partesUnicas, partesSinUsar,
  escribirLetraParte, textoDeParte, contenidoVaConLetra, pasarAcordes, lineasParaAcordes,
  palabrasDe, ponerAcorde, quitarAcorde, agregarAcordeAlFinal, tieneAcordes,
  alargarLetra, acortarLetra, puedeAlargar, revisarTextoAcordes, unirRenglones, partirRenglon,
  acordesDesdeTexto, insertarAcorde,
} from "../pasosCancion.js";
import { quitarAcordes, aAmericano } from "../textoCancion.js";

const vacia = () => ({ title: "", key: "G", artist: "", blocks: {}, letra: {}, defaultStructure: [] });
const etiquetas = (c) => ordenDe(c).map((k) => c.blocks[k].label);

describe("Estructura", () => {
  it("las estrofas se numeran solas y el coro se repite", () => {
    let c = vacia();
    c = agregarParte(c, "estrofa");
    c = agregarParte(c, "coro");
    c = agregarParte(c, "estrofa");
    c = agregarParte(c, "coro");
    expect(etiquetas(c)).toEqual(["Estrofa 1", "Coro", "Estrofa 2", "Coro"]);
    expect(Object.keys(c.blocks)).toHaveLength(3);
    expect(c.blocks[ordenDe(c)[0]].badge).toBe("V1");
  });

  it("un coro nuevo (Coro 2) además de repetir el que ya está", () => {
    let c = agregarParte(vacia(), "coro");
    c = agregarParte(c, "coro", { nuevo: true });
    c = agregarParte(c, "coro");
    c = agregarParte(c, "coro", { nuevo: true });
    expect(etiquetas(c)).toEqual(["Coro", "Coro 2", "Coro 2", "Coro 3"]);
    expect(partesDelTipo(c, "coro").map((k) => c.blocks[k].badge)).toEqual(["C", "C2", "C3"]);
    let p = agregarParte(vacia(), "puente", { nuevo: true });
    p = agregarParte(p, "puente", { nuevo: true });
    expect(etiquetas(p)).toEqual(["Puente", "Puente 2"]);
    expect(partesDelTipo(agregarParte(vacia(), "precoro"), "puente")).toEqual([]);
  });

  it("parte con nombre propio, repetir y mover", () => {
    let c = agregarParte(vacia(), null, { nombre: "Coro 2" });
    c = agregarParte(c, "intro");
    c = moverEnOrden(c, 1, 0);
    c = repetirParte(c, ordenDe(c)[1]);
    expect(etiquetas(c)).toEqual(["Intro", "Coro 2", "Coro 2"]);
  });

  it("quitar una parte vacía la borra; con letra se guarda aparte", () => {
    let c = agregarParte(agregarParte(vacia(), "estrofa"), "coro");
    const [v1, coro] = ordenDe(c);
    c = escribirLetraParte(c, coro, "Santo santo");
    c = quitarDelOrden(c, 0);
    expect(c.blocks[v1]).toBeUndefined();
    c = quitarDelOrden(c, 0);
    expect(c.blocks[coro]).toBeDefined();
    expect(partesSinUsar(c)).toEqual([coro]);
  });
});

describe("Letra", () => {
  it("renglón vacío = nueva diapositiva; los músicos ven la estrofa corrida", () => {
    let c = agregarParte(vacia(), "coro");
    const [k] = ordenDe(c);
    c = escribirLetraParte(c, k, "Porque tú eres Rey\nde reyes\n\nY por siempre\nreinarás");
    expect(c.letra[k]).toEqual([["Porque tú eres Rey", "de reyes"], ["Y por siempre", "reinarás"]]);
    expect(c.blocks[k].lines).toEqual(["Porque tú eres Rey", "de reyes", "Y por siempre", "reinarás"]);
    expect(textoDeParte(c, k)).toBe("Porque tú eres Rey\nde reyes\n\nY por siempre\nreinarás");
  });

  it("sin renglones vacíos, una diapositiva cada 2 renglones", () => {
    let c = agregarParte(vacia(), "estrofa");
    const [k] = ordenDe(c);
    c = escribirLetraParte(c, k, "uno\ndos\ntres");
    expect(c.letra[k]).toEqual([["uno", "dos"], ["tres"]]);
  });

  it("cambiar la letra conserva los acordes (también el de una palabra cambiada, 2026-12-27)", () => {
    const nuevas = pasarAcordes(["[G]Santo es el [D]Señor", "[Em]Digno de [C]honor"], ["Santo es el Señor", "Digno de gloria"]);
    expect(nuevas).toEqual(["[G]Santo es el [D]Señor", "[Em]Digno de [C]gloria"]);
  });

  it("los renglones de solo acordes se quedan en su lugar", () => {
    expect(pasarAcordes(["[G] [D]", "Santo", "Digno"], ["Santo", "Digno"])).toEqual(["[G] [D]", "Santo", "Digno"]);
  });

  it("si los acordes se escribieron con otra letra, escribir la letra no los toca", () => {
    const c = { ...vacia(), blocks: { a: { label: "Coro", badge: "C", lines: ["[G]Santo // santo"] } }, letra: { a: [["Otra cosa"]] }, defaultStructure: ["a"] };
    expect(contenidoVaConLetra(c, "a")).toBe(false);
    const d = escribirLetraParte(c, "a", "Nueva letra", false);
    expect(d.blocks.a.lines).toEqual(["[G]Santo // santo"]);
    expect(d.letra.a).toEqual([["Nueva letra"]]);
  });

  it("partes únicas: en el orden en que se cantan", () => {
    let c = agregarParte(agregarParte(agregarParte(vacia(), "coro"), "estrofa"), "coro");
    expect(partesUnicas(c).map((k) => c.blocks[k].label)).toEqual(["Coro", "Estrofa 1"]);
  });
});

describe("Corregir la letra no se lleva los acordes", () => {
  const base = ["No hay otro ami[G]go como Cri[D]sto", "Dilo tan só[A]lo a é[D]l"];
  const cancion = () => ({ blocks: { a: { lines: base } }, letra: { a: [["No hay otro amigo como Cristo", "Dilo tan sólo a él"]] } });
  const teclear = (textos) => textos.reduce((c, t) => escribirLetraParte(c, "a", t, true, base), cancion()).blocks.a.lines;
  it("borrar una letra y volver a escribirla", () => {
    expect(teclear(["No hay otro amigo como Crist\nDilo tan sólo a él", "No hay otro amigo como\nDilo tan sólo a él", "No hay otro amigo como Cristo\nDilo tan sólo a él"])).toEqual(base);
  });
  it("borrar todo y volver a pegar", () => {
    expect(teclear(["", "No hay otro amigo como Cristo\nDilo tan sólo a él"])).toEqual(base);
  });
  it("una palabra corregida o cambiada conserva su acorde", () => {
    expect(teclear(["No hay otro amigos como Cristos\nDilo tan sólo a ti"])).toEqual(["No hay otro ami[G]gos como Cri[D]stos", "Dilo tan só[A]lo a t[D]i"]);
    expect(pasarAcordes(["por s[G]u amor"], ["por el gran amor"]).join(" ")).toContain("[G]");
  });
  // (Eldin, 2026-12-30: "al editar las letras, que los acordes se queden ahí". Antes se iban.)
  it("un renglón cambiado entero por otro le deja sus acordes al nuevo, y los demás no se mueven", () => {
    expect(pasarAcordes(["C[G]risto vive hoy p[D]ara siempre"], ["Mundo bello lleno luz fuego"])).toEqual(["[G]Mundo bello lleno [D]luz fuego"]);
    expect(pasarAcordes(["[G]Santo es el Señor", "C[C]risto vive hoy p[D]ara siempre", "Digno de [Em]honor"], ["Santo es el Señor", "Mundo bello lleno luz fuego", "Digno de honor"]))
      .toEqual(["[G]Santo es el Señor", "[C]Mundo bello lleno [D]luz fuego", "Digno de [Em]honor"]);
  });
  it("quitar una palabra no se lleva su acorde: queda en la de al lado", () => {
    expect(pasarAcordes(["[G]Santo es el [D]Señor mío"], ["Santo es el mío"])).toEqual(["[G]Santo es el [D]mío"]);
    expect(pasarAcordes(["[G]Santo es el [D]Señor"], ["Santo es el"])).toEqual(["[G]Santo es el [D]"]);
    expect(pasarAcordes(["[G]Santo [C]santo [D]santo es"], ["Santo santo es"])).toEqual(["[G]Santo [C]santo [D]es"]);
  });
  it("cambiar un pedazo largo del renglón reparte ahí sus acordes", () => {
    expect(pasarAcordes(["[G]Porque tú eres [C]Rey de reyes y [D]Señor de señores"], ["Porque tú eres grande y fuerte, digno siempre"]))
      .toEqual(["[G]Porque tú eres [C]grande y [D]fuerte, digno siempre"]);
  });
  it("borrar un renglón entero sí se lleva los suyos, y nada más los suyos", () => {
    expect(pasarAcordes(["[G]Santo es el Señor", "C[C]risto vive hoy", "Digno de [Em]honor"], ["Santo es el Señor", "Digno de honor"])).toEqual(["[G]Santo es el Señor", "Digno de [Em]honor"]);
  });
  it("los acordes que se escriben o se pegan en el paso Letra se quedan (antes desaparecían)", () => {
    const c = escribirLetraParte({ blocks: { a: { lines: ["Santo es el [D]Señor"] } }, letra: {} }, "a", "[G]Santo es el Señor\n[C] [D]\n\nDigno de [Em]honor", true, ["Santo es el [D]Señor"]);
    expect(c.blocks.a.lines).toEqual(["[G]Santo es el [D]Señor", "[C] [D]", "Digno de [Em]honor"]);
    expect(c.letra.a).toEqual([["Santo es el Señor"], ["Digno de honor"]]);
  });
  it("letra pegada con sus propios acordes: quedan esos, sin mezclarles los viejos", () => {
    expect(pasarAcordes(["[G]Cristo [D]vive hoy para siempre"], ["[Am]Mundo bello lleno [E]luz fuego"])).toEqual(["[Am]Mundo bello lleno [E]luz fuego"]);
    expect(pasarAcordes(["[G]Santo [D]santo es [C]el Señor", "Digno de [Em]honor"], ["[Am]Mundo bello [E]lleno", "Digno de honor"])).toEqual(["[Am]Mundo bello [E]lleno", "Digno de [Em]honor"]);
    // Quitar una palabra al lado de otra con acorde recién escrito: quedan los dos.
    expect(pasarAcordes(["[G]Santo es [D]el Señor"], ["[G]Santo es [A]Señor"])).toEqual(["[G]Santo es [D][A]Señor"]);
    expect(pasarAcordes(["[G] [D]", "[G]Santo es el [D]Señor"], ["[G] [D]", "[A]Santo es el [E]Señor"])).toEqual(["[G] [D]", "[A]Santo es el [E]Señor"]);
  });
});

// Eldin, 2026-12-30: puso acordes escribiendo como texto, los veía en pantalla y al guardar no estaban. Con una
// coma de más en la letra (o un corchete abierto) la app dejaba de guardar todo lo que seguía.
// (Eldin, 2026-12-30) Un renglón que cambia de lugar se lleva sus acordes: antes solo los conservaba donde estaba.
describe("Mover renglones no les quita los acordes", () => {
  const v1 = ["[G]Hay una tierra", "nueva [D]para mí", "[C]Santo, santo es el Se[G]ñor", "digno de [Em]honor"];
  const cancion = (blocks) => ({ blocks: Object.fromEntries(Object.entries(blocks).map(([k, lines]) => [k, { label: k, badge: k, bars: 8, lines }])), letra: {}, defaultStructure: Object.keys(blocks) });
  const lineas = (c) => Object.fromEntries(Object.entries(c.blocks).map(([k, b]) => [k, b.lines]));
  // Escribe en una parte como lo hace el paso Letra, con los acordes como estaban al abrirlo.
  const escribir = (c, k, texto, vistos, alAbrir = c.blocks[k].lines) => escribirLetraParte(c, k, texto, true, alAbrir, vistos);

  it("cortar el coro de la estrofa y pegarlo en su propia parte", () => {
    const c = cancion({ v1, c: [""] }), vistos = [[v1, [""]]];
    const cortada = escribir(c, "v1", "Hay una tierra\nnueva para mí", vistos, v1);
    expect(lineas(cortada).v1).toEqual(v1.slice(0, 2));
    expect(lineas(escribir(cortada, "c", "Santo, santo es el Señor\ndigno de honor", vistos, [""])).c).toEqual(v1.slice(2));
    // Igual si primero se pega y después se borra de donde estaba.
    const pegada = escribir(c, "c", "Santo, santo es el Señor\ndigno de honor", vistos);
    expect(lineas(escribir(pegada, "v1", "Hay una tierra\nnueva para mí", vistos, v1))).toEqual({ v1: v1.slice(0, 2), c: v1.slice(2) });
  });

  it("también si en medio se fue a Estructura a crear la parte, y con los renglones unidos para el músico", () => {
    const unidos = ["[G]Hay una tierra nueva [D]para mí", "[C]Santo, santo es el Se[G]ñor digno de [Em]honor"];
    const vistos = [[unidos.slice(0, 1), [""]], [unidos]]; // al volver a Letra, y como estaba antes de cortar
    const c = cancion({ v1: unidos.slice(0, 1), c: [""] });
    expect(lineas(escribir(c, "c", "Santo, santo es el Señor\n\ndigno de honor", vistos)).c).toEqual(["[C]Santo, santo es el Se[G]ñor", "digno de [Em]honor"]);
  });

  it("cambiar de lugar un renglón dentro de la misma parte", () => {
    const c = cancion({ v1 });
    expect(lineas(escribir(c, "v1", "digno de honor\nHay una tierra\nnueva para mí\nSanto, santo es el Señor", [[v1]])).v1).toEqual([v1[3], v1[0], v1[1], v1[2]]);
    expect(lineas(escribir(c, "v1", "nueva para mí\nSanto, santo es el Señor\nHay una tierra\ndigno de honor", [[v1]])).v1).toEqual([v1[1], v1[2], v1[0], v1[3]]);
  });

  it("un renglón corregido se queda con sus acordes, aunque quede igual que uno de otra parte", () => {
    const v2 = ["[Am]Hay una tierra nueva [E]aquí"];
    const c = cancion({ v1: ["[G]Hay una tierra nueva [D]allá"], v2 });
    expect(lineas(escribir(c, "v1", "Hay una tierra nueva aquí", [[c.blocks.v1.lines, v2]])).v1).toEqual(["[G]Hay una tierra nueva [D]aquí"]);
  });

  it("letra nueva no recibe acordes que nadie le puso", () => {
    const c = cancion({ v1, f: [""] });
    expect(lineas(escribir(c, "f", "Santo\nAleluya al Rey", [[v1, [""]]])).f).toEqual(["Santo", "Aleluya al Rey"]); // "Santo" es solo un pedazo de otro renglón
    // Los que se quitaron a propósito no vuelven.
    const sin = v1.map((l) => quitarAcordes(l));
    expect(lineas(escribir(cancion({ v1: sin, f: [""] }), "f", "Hay una tierra", [[sin, [""]], [v1]])).f).toEqual(["Hay una tierra"]);
  });

  it("como sea que se repartan los renglones, cada uno conserva los suyos", () => {
    let s = 5;
    const azar = (n) => { s = (s * 16807) % 2147483647; return s % n; };
    const revolver = (lista) => { const out = [...lista]; for (let i = out.length - 1; i > 0; i--) { const j = azar(i + 1); [out[i], out[j]] = [out[j], out[i]]; } return out; };
    // Cada renglón tiene 3 o 4 palabras propias y hasta 2 de las que están en todos lados.
    const comunes = ["Señor", "de", "la", "el", "y", "mi", "Santo", "que"];
    const propias = "tierra nueva gloria honor Rey canta alma luz camino vida cielo mar sangre cruz perdón gracia amor paz gozo fe roca refugio pastor cordero nombre voz corazón manos ojos pies noche día sol estrella agua fuego viento río monte valle casa puerta mesa pan vino trono corona siervo hijo padre".split(" ");
    for (let vez = 0; vez < 300; vez++) {
      let n = 0;
      const bolsa = revolver(propias);
      const renglon = () => {
        const palabras = [...bolsa.splice(0, 3 + azar(2)), ...Array.from({ length: azar(3) }, () => comunes[azar(comunes.length)])];
        return revolver(palabras).map((p) => `${azar(3) ? "" : `[N${n++}]`}${p}`).join(" ");
      };
      const partes = Array.from({ length: 3 }, () => Array.from({ length: 1 + azar(4) }, renglon));
      const todas = partes.flat(), mezcladas = revolver(todas);
      const corte1 = azar(todas.length + 1), corte2 = corte1 + azar(todas.length + 1 - corte1);
      const nuevas = [mezcladas.slice(0, corte1), mezcladas.slice(corte1, corte2), mezcladas.slice(corte2)];
      let c = cancion({ a: partes[0], b: partes[1], c: partes[2] });
      const abierta = lineas(c);
      ["a", "b", "c"].forEach((k, i) => { c = escribirLetraParte(c, k, nuevas[i].map((l) => quitarAcordes(l)).join("\n"), true, abierta[k], [partes]); });
      expect(Object.values(lineas(c)).flat(), `ronda ${vez}`).toEqual(expect.arrayContaining(todas.filter((l) => l.includes("["))));
      // La letra queda tal cual se escribió.
      expect(Object.values(lineas(c)).flat().filter(Boolean).map((l) => quitarAcordes(l))).toEqual(mezcladas.map((l) => quitarAcordes(l)));
    }
  });
});

describe("Escribir los acordes como texto: todo lo que se escribe se guarda", () => {
  const letra = ["Tribulación no habrá", "Tribulación no habrá", "Donde mora Jesús", "Tribulación no habrá", "Tribulación no habrá", "Donde mora mi Salvador"];
  const bien = ["Tribulac[D]ión no habrá", "Tribulación no habrá", "Donde mora Je[Em]sús", "[A] Tribulac[Em]ión no hab[A]rá", "Tribulac[Em]ión no hab[A]rá", "Donde mo[G]ra mi Sa[A]lvad[D]or"];
  const uno = (original, texto) => acordesDesdeTexto([original], texto).lineas.join(" / ");

  it("con la letra igual queda tal cual se escribió", () => {
    expect(acordesDesdeTexto(letra, bien.join("\n"))).toEqual({ lineas: bien, aviso: null });
    expect(acordesDesdeTexto(["Jesús"], "[A]   Je[Em]sús  \n\n[G] []")).toEqual({ lineas: ["[A]   Je[Em]sús", "[G]"], aviso: null });
  });
  it("el caso de esa noche: una coma de más no se lleva los acordes que siguen", () => {
    const r = acordesDesdeTexto(letra, bien.join("\n").replace("Je[Em]sús", "Je[Em]sús,"));
    expect(r.lineas).toEqual(bien);
    expect(r.aviso).toEqual({ tipo: "letra", renglon: 3, esperado: "Jesús", escrito: "Jesús," });
  });
  it("lo que hace el teclado del celular: punto por dos espacios, mayúsculas, tildes o una palabra cambiada", () => {
    expect(uno("Santo es el Señor", "[G]. Santo es el [D]Señor")).toBe("[G]Santo es el [D]Señor");
    expect(uno("Santo es el Señor", "[G]santo es el [D]Senor")).toBe("[G]Santo es el [D]Señor");
    expect(uno("Santo es el Señor", "[G]Santos es el [D]Señorío")).toBe("[G]Santo es el [D]Señor");
  });
  it("un corchete sin cerrar o sin abrir no pierde el acorde ni los demás", () => {
    expect(uno("Tribulación no habrá", "Tribulac[Dión no hab[A]rá")).toBe("Tribulac[D]ión no hab[A]rá");
    expect(uno("Tribulación no habrá", "TribulacF#m]ión no hab[A]rá")).toBe("Tribulac[F#m]ión no hab[A]rá");
    expect(uno("Santo es el Señor", "[G[D]]Santo es el [ Em ]Señor")).toBe("[G][D]Santo es el [Em]Señor");
    // Apenas se abrió el corchete: todavía no hay acorde y la letra no se toca.
    expect(uno("Amor sin fin", "[Amor sin fin")).toBe("Amor sin fin");
    expect(acordesDesdeTexto(["Santo es"], "[GSanto es").aviso).toEqual({ tipo: "corchete", renglon: 1 });
  });
  it("una palabra que quedó partida al poner el acorde se vuelve a juntar", () => {
    expect(uno("Tribulación no habrá", "Tribulac [D] ión no habrá")).toBe("Tribulac[D]ión no habrá");
  });
  it("acordes sin corchetes, o encima de la letra como se copian de internet", () => {
    expect(uno("Santo es el Señor", "G           D/F#\nSanto es el Señor")).toBe("[G]Santo es el [D/F#]Señor");
    expect(uno("Santo es el Señor", "Santo G es el Señor")).toBe("Santo [G] es el Señor");
    expect(acordesDesdeTexto([""], "G  D  Em7").lineas).toEqual(["[G] [D] [Em7]"]);
    // "La La La" es la letra, no tres acordes; y "A" también es una palabra.
    expect(acordesDesdeTexto(["La La La", "A ti"], "La La [G]La\nA [D]ti").lineas).toEqual(["La La [G]La", "A [D]ti"]);
  });
  it("borrar letra aquí no la quita de la canción ni se lleva sus acordes", () => {
    expect(acordesDesdeTexto(bien, "").lineas).toEqual(bien);
    expect(acordesDesdeTexto(bien, bien.slice(0, 2).join("\n")).lineas).toEqual(bien);
    expect(acordesDesdeTexto(["[G] [D]", ...bien], "").lineas).toEqual(["[G] [D]", ...bien]);
    // Un renglón escrito de más: la letra no entra, sus acordes sí.
    expect(acordesDesdeTexto(["Santo es", "Digno"], "Santo es\n[G]Aleluya [D]amén\nDigno").lineas).toEqual(["Santo es", "[G] [D]", "Digno"]);
  });
  it("quitar un acorde a mano sí lo quita", () => {
    expect(uno("[G]Santo es el [D]Señor", "Santo es el [D]Señor")).toBe("Santo es el [D]Señor");
    expect(acordesDesdeTexto(["[G] [D]", "Santo"], "Santo").lineas).toEqual(["Santo"]);
  });

  it("pase lo que pase al escribir, la letra es la misma y no falta ningún acorde escrito", () => {
    let semilla = 7;
    const azar = (n) => { semilla = (semilla * 1103515245 + 12345) % 2147483648; return semilla % n; };
    const ACORDES = ["G", "D/F#", "Em7", "Asus4", "F#m", "Bb", "C#dim"];
    const palabras = (ls) => ls.flatMap((l) => quitarAcordes(l).split(/\s+/)).filter(Boolean);
    const acordes = (ls) => (ls.join("\n").match(/\[[^[\]]+\]/g) || []);
    for (let n = 0; n < 400; n++) {
      let t = letra.join("\n");
      for (let x = 0; x < 12; x++) {
        const p = azar(t.length + 1);
        const dentro = /\[[^\]]*$/.test(t.slice(0, p));
        if (dentro) continue;
        const que = azar(6);
        if (que < 3) t = `${t.slice(0, p)}[${ACORDES[azar(ACORDES.length)]}]${t.slice(p)}`;
        else if (que === 3) t = `${t.slice(0, p)}${["x", ", ", "\n", " ", ". ", "hola "][azar(6)]}${t.slice(p)}`;
        else if (que === 4) { const q = Math.min(t.length, p + 1 + azar(5)); if (!/[[\]]/.test(t.slice(p, q))) t = t.slice(0, p) + t.slice(q); }
        else t = t.slice(0, p) + t.slice(p);
      }
      const { lineas } = acordesDesdeTexto(letra, t);
      expect(palabras(lineas), t).toEqual(palabras(letra));
      expect(acordes(lineas).sort(), t).toEqual(acordes([t]).sort());
    }
  });
});

describe("La barra de acordes en el cuadro de texto", () => {
  it("pone el acorde en el cursor y nunca borra letra (tampoco con una palabra marcada)", () => {
    expect(insertarAcorde("Santo es el Señor", 12, "D")).toEqual({ texto: "Santo es el [D]Señor", cursor: 15 });
    expect(insertarAcorde("Te alabo", 8, "D")).toEqual({ texto: "Te alabo[D]", cursor: 11 });
    expect(insertarAcorde("[Gloria a Dios", 7, "D").texto).toBe("[Gloria[D] a Dios");
  });
  it("dentro de un acorde, o de uno a medio escribir, lo cambia", () => {
    expect(insertarAcorde("[Em]Santo", 2, "D")).toEqual({ texto: "[D]Santo", cursor: 3 });
    expect(insertarAcorde("San[to", 4, "D").texto).toBe("San[D]to");
    expect(insertarAcorde("San[Gto", 5, "D").texto).toBe("San[D]to");
    expect(insertarAcorde("[G]Santo", 3, "D").texto).toBe("[G][D]Santo");
  });
  it("un acorde copiado de internet no pierde su paréntesis", () => {
    expect(["C7(b9)", "(Sol", "Re)", "(Lam7)"].map(aAmericano)).toEqual(["C7(b9)", "G", "D", "Am7"]);
  });
});

describe("Acordes", () => {
  it("pone y cambia el acorde de una palabra sin cambiar la letra", () => {
    let l = "Santo es el Señor";
    l = ponerAcorde(l, 0, "G");
    l = ponerAcorde(l, 3, "D");
    expect(l).toBe("[G]Santo es el [D]Señor");
    l = ponerAcorde(l, 0, "Em");
    expect(l).toBe("[Em]Santo es el [D]Señor");
    expect(palabrasDe(l)).toHaveLength(4);
    expect(ponerAcorde("El firma[G]mento", 1, "C", 5)).toBe("El firma[C]mento");
    expect(ponerAcorde("firmamento", 0, "D", 5)).toBe("firma[D]mento");
    expect(ponerAcorde("[G]Dios", 0, "D", 3)).toBe("[G]Dio[D]s");
  });

  it("quitar acorde deja la palabra; un acorde suelto se va entero", () => {
    expect(quitarAcorde("[G]Santo es", 0)).toBe("Santo es");
    expect(quitarAcorde("[G] [D] [Em]", 1)).toBe("[G] [Em]");
  });

  it("renglón de solo acordes", () => {
    expect(agregarAcordeAlFinal("", "G")).toBe("[G]");
    expect(agregarAcordeAlFinal("[G]", "D")).toBe("[G] [D]");
  });

  it("sin texto de músicos, se usa la letra escrita", () => {
    const c = { ...vacia(), blocks: { a: { label: "Coro", badge: "C", lines: [""] } }, letra: { a: [["uno", "dos"], ["tres"]] } };
    expect(lineasParaAcordes(c, "a")).toEqual(["uno", "dos", "tres"]);
    expect(tieneAcordes(c)).toBe(false);
  });

  it("alargar una letra es solo para los músicos: la diapositiva no cambia", () => {
    let c = agregarParte(vacia(), "coro");
    const [k] = ordenDe(c);
    c = escribirLetraParte(c, k, "Santo Dios");
    let linea = c.blocks[k].lines[0];
    linea = alargarLetra(linea, 1, 2); // la "o" de Dios
    expect(linea).toBe("Santo Diooos");
    linea = ponerAcorde(linea, 1, "G", 3);
    linea = ponerAcorde(linea, 1, "D", 5);
    expect(linea).toBe("Santo Dio[G]oo[D]s");
    linea = alargarLetra(linea, 1, 3);
    expect(linea).toBe("Santo Dio[G]ooo[D]s");
    c = { ...c, blocks: { ...c.blocks, [k]: { ...c.blocks[k], lines: [linea] } } };
    expect(contenidoVaConLetra(c, k)).toBe(true);
    // Multimedia vuelve a escribir la misma letra: los acordes y el alargamiento se quedan.
    c = escribirLetraParte(c, k, "Santo Dios", true);
    expect(c.blocks[k].lines).toEqual(["Santo Dio[G]ooo[D]s"]);
    expect(c.letra[k]).toEqual([["Santo Dios"]]);
  });

  it("acortar regresa la letra; las letras dobles de verdad no se alargan", () => {
    expect(acortarLetra("Diooos", 0, 2)).toBe("Dios");
    expect(acortarLetra("Dioooos", 0, 2)).toBe("Diooos");
    expect(alargarLetra("Dios", 0, 0)).toBe("Dddios");
    expect(puedeAlargar("creer", 2)).toBe(false);
    expect(alargarLetra("Dió", 0, 2)).toBe("Dióoo");
    expect(acortarLetra("Dióoo", 0, 2)).toBe("Dió");
  });

  it("escribir como texto: se aceptan acordes y alargamientos, no cambios de letra", () => {
    const r = revisarTextoAcordes(["Santo es el Señor"], "[G]Saaanto es el [D]Señor\n[A] [E]");
    expect(r.ok).toBe(true);
    expect(r.lineas).toEqual(["[G]Saaanto es el [D]Señor", "[A] [E]"]);
    const mal = revisarTextoAcordes(["Santo es el Señor", "Digno"], "[G]Santo es mi Señor\nDigno");
    expect(mal).toMatchObject({ ok: false, renglon: 1, esperado: "el", escrito: "mi" });
    // Unir renglones en el texto sí se puede: la letra es la misma.
    expect(revisarTextoAcordes(["Prepárate para", "que sientas"], "[G]Prepárate para [Em]que sientas").ok).toBe(true);
  });

  it("unir y partir renglones solo para el músico; se conserva aunque multimedia corrija", () => {
    let c = agregarParte(vacia(), "estrofa");
    const [k] = ordenDe(c);
    c = escribirLetraParte(c, k, "Prepárate para\nque sientas,\n\nPrepárate para\nque sientas,");
    let lines = c.blocks[k].lines;
    expect(lines).toHaveLength(4);
    lines = unirRenglones(lines, 0);
    lines = unirRenglones(lines, 1);
    lines = [ponerAcorde(lines[0], 0, "G"), ponerAcorde(lines[1], 3, "D")];
    expect(lines).toEqual(["[G]Prepárate para que sientas,", "Prepárate para que [D]sientas,"]);
    c = { ...c, blocks: { ...c.blocks, [k]: { ...c.blocks[k], lines } } };
    expect(contenidoVaConLetra(c, k)).toBe(true);
    // Multimedia corrige una palabra: lo demás (renglones unidos y acordes) se queda.
    c = escribirLetraParte(c, k, "Prepárate para\nque sientas,\n\nPrepárate para\nque sientas hoy,", true);
    expect(c.blocks[k].lines).toEqual(["[G]Prepárate para que sientas,", "Prepárate para que [D]sientas hoy,"]);
    expect(c.letra[k]).toEqual([["Prepárate para", "que sientas,"], ["Prepárate para", "que sientas hoy,"]]);
    expect(partirRenglon(["[G]Prepárate para que sientas,"], 0, 2)).toEqual(["[G]Prepárate para", "que sientas,"]);
  });

  it("un acorde suelto al final del renglón y una entrada de solo acordes no se pierden", () => {
    expect(pasarAcordes(["[G] [D]", "Santo [Em]", "Digno"], ["Santo", "Digno de ti"])).toEqual(["[G] [D]", "Santo [Em]", "Digno de ti"]);
  });
});
