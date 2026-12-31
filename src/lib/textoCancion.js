// "Pegar canción / Editar como texto" (pedido de Eldin, 2026-10-13): una canción completa en UN
// solo texto, y de vuelta. Sirve para pegar una canción de internet (acordes encima de la letra, tipo
// LaCuerda/Cifra Club), para pegarla ya con [acordes] adentro, o solo la letra; y para editar una
// canción existente como texto.
//
// Formato del texto:
//   [Coro 1]            ← encabezado de sección (también "#Mi sección", "Coro:", "CORO", "Estrofa 2")
//   [G]Venimos ante [D]ti     ← la letra con sus acordes, igual que en la pestaña Contenido
//                       ← un renglón vacío corta la diapositiva
//   [Coro 1]            ← encabezado SIN letra = se repite esa sección (orden del culto)
//   [Coro 1] x2         ← "x2" = dos veces seguidas
//
// LO IMPORTANTE (analizado sobre las 121 canciones reales): la letra que se proyecta (pestaña Letra)
// NO siempre es igual a la del Contenido — en muchas se limpió "míiiiio"→"mío" o se quitaron "//" a
// mano. Por eso este texto edita el Contenido y el orden; las diapositivas de una sección SOLO se
// rehacen si esa sección cambió. Una sección que no se tocó conserva su letra y sus diapositivas
// exactamente como estaban.

// ---- Encabezados de sección ----
const PALABRAS_SECCION = [
  "estrofa", "verso", "coro", "pre-coro", "precoro", "pre coro", "puente", "intro", "introducción", "introduccion",
  "outro", "final", "coda", "instrumental", "interludio", "intermedio", "tag", "solo", "estribillo", "vamp",
];
const RE_PALABRA = new RegExp(`^(?:${PALABRAS_SECCION.map((p) => p.replace(/[-\s]/g, "[-\\s]?")).join("|")})(?=$|[\\s\\d:])`, "i");
const RE_REPETIR = /\s*(?:\(?\s*[x×]\s*(\d+)\s*\)?|\(\s*(\d+)\s*veces?\s*\))\s*$/i;

// ¿La línea es un encabezado? → { etiqueta, veces, resto } | null.
// veces: null = una vez; 0 = sección guardada que no está en el orden. resto: lo que venía en la
// misma línea después de "Intro:" (ej. "Intro: G D Em C").
export function leerEncabezado(linea) {
  let t = String(linea || "").trim();
  if (!t) return null;
  let veces = null;
  const rep = t.match(RE_REPETIR);
  const sinRep = rep ? t.slice(0, rep.index).trim() : t;
  if (rep) veces = Number(rep[1] ?? rep[2]);
  // #Lo que sea
  if (/^#(?!#)\s*\S/.test(sinRep)) return { etiqueta: sinRep.replace(/^#\s*/, "").trim(), veces, resto: "" };
  // [Coro 1] — solo si empieza con una palabra de sección (así nunca se confunde con un acorde [C])
  const corchete = sinRep.match(/^\[\s*([^\]]+?)\s*\]$/);
  if (corchete && RE_PALABRA.test(corchete[1])) return { etiqueta: corchete[1], veces, resto: "" };
  // [Verse 1] / Chorus / "Bridge:" (así exportan ProPresenter, OpenLP y otros en inglés) → en español.
  const enIngles = traducirEncabezado(corchete ? corchete[1] : sinRep);
  if (enIngles) return { etiqueta: enIngles.etiqueta, veces, resto: corchete ? "" : enIngles.resto };
  // Coro / CORO / Coro 2 / Coro final / "Coro 2:" / "Intro: G D Em C". Sin dos puntos solo cuenta si la
  // línea es SOLO el nombre (palabra de sección + número o "final"), para no confundir letra que
  // empiece con "Coro…".
  const dosPuntos = sinRep.indexOf(":");
  const izquierda = (dosPuntos >= 0 ? sinRep.slice(0, dosPuntos) : sinRep).trim();
  const resto = dosPuntos >= 0 ? sinRep.slice(dosPuntos + 1).trim() : "";
  if (RE_SOLO_NOMBRE.test(izquierda)) return { etiqueta: capitalizar(izquierda), veces, resto };
  return null;
}
// Nombres de partes en inglés → su nombre en español (solo al LEER un texto importado; no cambia cómo
// se escriben las partes de una canción que ya existe).
const INGLES = [
  [/^pre[-\s]?chorus/i, "Pre-coro"], [/^chorus|^refrain/i, "Coro"], [/^verse/i, "Estrofa"], [/^bridge/i, "Puente"],
  [/^ending|^end(?=$|[\s\d:])/i, "Final"], [/^interlude/i, "Interludio"],
];
const RE_INGLES_NOMBRE = /^(pre[-\s]?chorus|chorus|refrain|verse|bridge|ending|end|interlude)(?:\s*(\d+))?(?:\s+(\d+))?$/i;
function traducirEncabezado(texto) {
  const t = String(texto || "").trim();
  const dosPuntos = t.indexOf(":");
  const izquierda = (dosPuntos >= 0 ? t.slice(0, dosPuntos) : t).trim();
  const m = izquierda.match(RE_INGLES_NOMBRE);
  if (!m) return null;
  const nombre = INGLES.find(([re]) => re.test(m[1]))[1];
  const num = m[2] || m[3] || "";
  return { etiqueta: num ? `${nombre} ${num}` : nombre, resto: dosPuntos >= 0 ? t.slice(dosPuntos + 1).trim() : "" };
}
const RE_SOLO_NOMBRE = new RegExp(`^(?:${PALABRAS_SECCION.map((p) => p.replace(/[-\s]/g, "[-\\s]?")).join("|")})(?:\\s*\\d+)?(?:\\s+(?:final|\\d+))?$`, "i");
const capitalizar = (s) => (s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s.charAt(0).toUpperCase() + s.slice(1));

const escribirEncabezado = (etiqueta, veces) => {
  const base = RE_PALABRA.test(etiqueta) ? `[${etiqueta}]` : `#${etiqueta}`;
  return veces === 0 ? `${base} x0` : veces > 1 ? `${base} x${veces}` : base;
};

// ---- Acordes ----
const NOTA = "(?:[A-G](?:#|b)?|(?:Do|Re|Mi|Fa|Sol|La|Si)(?:#|b)?)";
const ACORDE = `${NOTA}(?:maj|min|m|M|dim|aug|sus|add|º|°|\\+)?\\d*(?:\\(?(?:[#b]?\\d+|sus\\d*|add\\d+|maj\\d*)\\)?)*(?:/${NOTA})?`;
const RE_ACORDE_SOLO = new RegExp(`^\\(?${ACORDE}\\)?$`);
export const esAcorde = (texto) => RE_ACORDE_SOLO.test(String(texto || ""));
const LATINAS = { Do: "C", Re: "D", Mi: "E", Fa: "F", Sol: "G", La: "A", Si: "B" };
export function aAmericano(acorde) {
  // "(G D)": el paréntesis del grupo no es del acorde; el de "C7(b9)" sí.
  let a = acorde[0] === "(" ? acorde.slice(1) : acorde;
  if (a.endsWith(")") && a.split(")").length > a.split("(").length) a = a.slice(0, -1);
  return a.replace(/(Do|Re|Mi|Fa|Sol|La|Si)/g, (n) => LATINAS[n]);
}

// ¿Es una línea SOLO de acordes sin corchetes ("G   D/F#   Em")? (las de [G] [D] ya están en formato app)
export function esLineaDeAcordes(linea) {
  const t = String(linea || "").replace(/\t/g, "    ");
  if (!t.trim() || t.includes("[")) return false;
  const tokens = t.trim().split(/\s+/).filter((x) => !/^[|/\-–]+$/.test(x));
  return tokens.length > 0 && tokens.every((x) => RE_ACORDE_SOLO.test(x));
}

// Pone los acordes de una línea de acordes ENCIMA en la letra de abajo, cada uno en su columna:
//   "G       D" + "Venimos ante ti" → "[G]Venimos [D]ante ti"
export function unirAcordesEncima(lineaAcordes, letra) {
  const acordes = [];
  const t = lineaAcordes.replace(/\t/g, "    ");
  const re = /\S+/g;
  let m;
  while ((m = re.exec(t))) { if (!/^[|/\-–]+$/.test(m[0])) acordes.push({ col: m.index, acorde: aAmericano(m[0]) }); }
  let out = (letra || "").replace(/\t/g, "    ");
  for (let i = acordes.length - 1; i >= 0; i--) {
    const { col, acorde } = acordes[i];
    if (col > out.length) out = out + " ".repeat(col - out.length);
    out = `${out.slice(0, col)}[${acorde}]${out.slice(col)}`;
  }
  return out;
}
// Una línea de acordes sin letra abajo (intro, instrumental) → "[G] [D] [Em]".
export const acordesSueltos = (linea) => linea.trim().split(/\s+/).filter((x) => !/^[|/\-–]+$/.test(x)).map((x) => `[${aAmericano(x)}]`).join(" ");

export const quitarAcordes = (l) => String(l || "").replace(/\[[^\]]*\]/g, "");

// ---- Diapositivas a partir de la letra de una sección ----
// "graciaaaas" → "gracias", "míiiio" → "mío", "//" fuera (la regla de siempre: eso solo se limpia en
// lo que se proyecta, nunca en el Contenido de los acordes).
const ACENTOS = { á: "a", é: "e", í: "i", ó: "o", ú: "u" };
export function limpiarParaProyectar(linea) {
  let t = quitarAcordes(linea).replace(/\/{2,}/g, " ");
  t = t.replace(/([A-Za-zÁÉÍÓÚáéíóúÑñ])\1{2,}/giu, "$1");
  t = t.replace(/([áéíóú])(a+|e+|i+|o+|u+)/gi, (todo, acentuada, run) => (ACENTOS[acentuada.toLowerCase()] === run[0].toLowerCase() ? acentuada : todo));
  return t.replace(/\s{2,}/g, " ").trim();
}
// Renglón vacío = nueva diapositiva. Si la sección no tiene ningún renglón vacío, se corta cada 2
// líneas (la regla de la iglesia: una diapositiva = 2 líneas). Líneas que solo tenían acordes no se
// proyectan.
export function diapositivasDeLineas(lineas) {
  const grupos = [];
  let actual = [];
  let huboVacio = false;
  lineas.forEach((l) => {
    if (!String(l).trim()) { if (actual.length) { grupos.push(actual); actual = []; } huboVacio = true; return; }
    const limpia = limpiarParaProyectar(l);
    if (limpia) actual.push(limpia);
  });
  if (actual.length) grupos.push(actual);
  if (huboVacio) return grupos;
  const todas = grupos.flat();
  const out = [];
  for (let i = 0; i < todas.length; i += 2) out.push(todas.slice(i, i + 2));
  return out;
}

// ---- Distintivo (V1, C, PC…) de una sección nueva, según su nombre ----
const PREFIJOS = [
  [/^pre[-\s]?coro/i, "PC"], [/^coro/i, "C"], [/^(estrofa|verso)/i, "V"], [/^puente/i, "P"], [/^intro/i, "IN"],
  [/^outro/i, "O"], [/^final/i, "F"], [/^coda/i, "T"], [/^instrumental/i, "INS"], [/^interludio/i, "INT"], [/^intermedio/i, "IM"],
  [/^estribillo/i, "C"], [/^tag/i, "T"], [/^solo/i, "S"],
];
export function distintivoDe(etiqueta) {
  const p = PREFIJOS.find(([re]) => re.test(etiqueta.trim()));
  const num = (etiqueta.match(/(\d+)\s*$/) || [])[1] || "";
  return (p ? p[1] : etiqueta.trim().slice(0, 2).toUpperCase()) + num;
}

// ---- Canción → texto ----
const mismoTexto = (a, b) => recortar(a).map((l) => String(l).replace(/\s+$/, "")).join("\n") === recortar(b).map((l) => String(l).replace(/\s+$/, "")).join("\n");
const recortar = (lineas) => {
  const l = [...(lineas || [])];
  while (l.length && !String(l[0]).trim()) l.shift();
  while (l.length && !String(l[l.length - 1]).trim()) l.pop();
  return l;
};
export function cancionATexto(cancion) {
  const blocks = cancion?.blocks || {};
  const orden = (cancion?.defaultStructure || []).filter((k) => blocks[k]);
  const secuencia = orden.length ? orden : Object.keys(blocks);
  const partes = [];
  const escritas = new Set();
  for (let i = 0; i < secuencia.length; ) {
    const k = secuencia[i];
    let veces = 1;
    while (secuencia[i + veces] === k) veces++;
    const b = blocks[k];
    if (!escritas.has(k)) {
      escritas.add(k);
      partes.push([escribirEncabezado(b.label || "Sección", veces), ...recortar(b.lines)].join("\n"));
    } else {
      partes.push(escribirEncabezado(b.label || "Sección", veces));
    }
    i += veces;
  }
  // Secciones guardadas que no están en el orden: al final, con "x0".
  if (orden.length) {
    Object.keys(blocks).filter((k) => !escritas.has(k)).forEach((k) => partes.push([escribirEncabezado(blocks[k].label || "Sección", 0), ...recortar(blocks[k].lines)].join("\n")));
  }
  return partes.join("\n\n");
}

// ---- Secciones automáticas (texto sin nombres de sección) ----
// Párrafo = bloque separado por renglón vacío. Los párrafos que aparecen idénticos 2+ veces son el
// coro (un tramo de párrafos repetidos seguidos = un coro); lo que queda entre coros son estrofas.
function seccionesAutomaticas(lineas, lineaInicio = 1) {
  const parrafos = [];
  let cur = [];
  lineas.forEach((l) => { if (!String(l).trim()) { if (cur.length) { parrafos.push(cur); cur = []; } } else cur.push(l); });
  if (cur.length) parrafos.push(cur);
  const llave = (p) => p.map((l) => String(l).trim().replace(/\s+/g, " ")).join("\n").toLowerCase();
  const cuenta = {};
  parrafos.forEach((p) => { cuenta[llave(p)] = (cuenta[llave(p)] || 0) + 1; });
  if (!parrafos.some((p) => cuenta[llave(p)] >= 2)) return null;
  // Tramos consecutivos de "repetidos" / "no repetidos".
  const tramos = [];
  parrafos.forEach((p) => {
    const rep = cuenta[llave(p)] >= 2;
    const ultimo = tramos[tramos.length - 1];
    if (ultimo && ultimo.rep === rep) ultimo.parrafos.push(p); else tramos.push({ rep, parrafos: [p] });
  });
  const nombreCoro = {};
  let coros = 0;
  let estrofas = 0;
  let repeticiones = 0;
  const trozos = tramos.map((t) => {
    const lineasTramo = t.parrafos.flatMap((p, i) => (i ? ["", ...p] : p));
    if (!t.rep) { estrofas++; return { etiqueta: `Estrofa ${estrofas}`, veces: null, lineas: lineasTramo, linea: lineaInicio }; }
    const k = t.parrafos.map(llave).join("\n\n");
    if (!nombreCoro[k]) { coros++; nombreCoro[k] = coros === 1 ? "Coro" : `Coro ${coros}`; } else repeticiones++;
    return { etiqueta: nombreCoro[k], veces: null, lineas: lineasTramo, linea: lineaInicio };
  });
  // Una sola estrofa: sin número.
  if (estrofas === 1) trozos.forEach((t) => { if (t.etiqueta === "Estrofa 1") t.etiqueta = "Estrofa"; });
  return { trozos, repeticiones: repeticiones + 1 };
}

// ---- Texto → canción ----
// original (opcional): la canción que se está editando — para conservar claves, distintivos, compases
// y SOBRE TODO las diapositivas de las secciones que no cambiaron.
export function textoACancion(texto, original = null) {
  const lineas = String(texto || "").replace(/\r\n?/g, "\n").split("\n");
  const avisos = [];
  // 1) Partir en secciones (en el orden en que aparecen).
  const trozos = [];
  let actual = null;
  lineas.forEach((l, n) => {
    const enc = leerEncabezado(l);
    if (enc) {
      actual = { etiqueta: enc.etiqueta, veces: enc.veces, lineas: [], linea: n + 1 };
      trozos.push(actual);
      if (enc.resto.trim()) actual.lineas.push(enc.resto);
      return;
    }
    if (!actual) {
      if (!l.trim()) return;
      actual = { etiqueta: "Estrofa", veces: null, lineas: [], linea: n + 1, implicita: true };
      trozos.push(actual);
    }
    actual.lineas.push(l);
  });
  // Lo típico al copiar de internet: el título arriba, antes del primer "Estrofa/Coro". Una sola línea
  // corta sin acordes antes de un encabezado se toma como título, no como letra.
  let tituloSugerido = null;
  const primero = trozos[0];
  if (primero?.implicita && trozos.length > 1) {
    const llenas = primero.lineas.filter((l) => l.trim());
    if (llenas.length === 1 && !/\[/.test(llenas[0]) && !esLineaDeAcordes(llenas[0]) && llenas[0].trim().split(/\s+/).length <= 8) {
      tituloSugerido = llenas[0].trim().replace(/[-–—]\s*.*$/, "").trim() || llenas[0].trim();
      trozos.shift();
    }
  }
  // Sin ningún nombre de sección: si hay párrafos que se repiten iguales, ese es el coro (pedido de
  // Eldin, 2026-10-13: "la estructura sale sola del orden en que se escribe").
  if (trozos.length === 1 && trozos[0].implicita) {
    const auto = seccionesAutomaticas(trozos[0].lineas, trozos[0].linea);
    if (auto) {
      trozos.splice(0, 1, ...auto.trozos);
      avisos.push({ tipo: "ok", texto: `Encontré el coro solo (se repite ${auto.repeticiones} veces) y armé el orden. Puedes cambiar los nombres en Estructura.` });
    } else {
      avisos.push({ tipo: "info", texto: "No traía nombres de partes, así que todo quedó en una Estrofa. Si tiene coro, escribe [Coro] encima del coro, o arréglalo después en Estructura." });
    }
  }

  // 2) Acordes encima de la letra → dentro de la letra.
  let acordesEncima = 0;
  trozos.forEach((t) => {
    const out = [];
    for (let i = 0; i < t.lineas.length; i++) {
      const l = t.lineas[i];
      if (esLineaDeAcordes(l)) {
        const sig = t.lineas[i + 1];
        if (sig !== undefined && sig.trim() && !esLineaDeAcordes(sig)) { out.push(unirAcordesEncima(l, sig)); i++; acordesEncima++; }
        else out.push(acordesSueltos(l));
      } else out.push(l);
    }
    t.lineas = recortar(out);
  });

  // 3) Armar bloques, orden y diapositivas.
  const origBlocks = original?.blocks || {};
  const porEtiqueta = {};
  Object.entries(origBlocks).forEach(([k, b]) => { porEtiqueta[(b.label || "").trim().toLowerCase()] = k; });
  const sueltos = {}; // bloques en el orden en que aparecen; abajo se ordenan
  const letraSuelta = {};
  const estructura = [];
  const claveDe = {}; // etiqueta (minúsculas) → clave en esta canción
  let n = 0;
  const base = Date.now();
  trozos.forEach((t) => {
    const id = t.etiqueta.trim().toLowerCase();
    const yaDefinida = claveDe[id];
    if (yaDefinida && t.lineas.length === 0) {
      // Repetición de una sección ya escrita.
      for (let i = 0; i < (t.veces ?? 1); i++) estructura.push(yaDefinida);
      return;
    }
    if (yaDefinida) {
      if (mismoTexto(sueltos[yaDefinida].lines, t.lineas)) { for (let i = 0; i < (t.veces ?? 1); i++) estructura.push(yaDefinida); return; }
      avisos.push({ tipo: "aviso", texto: `"${t.etiqueta}" aparece dos veces con letra distinta (línea ${t.linea}). Quedó como otra sección; cámbiale el nombre si es otra parte.` });
    }
    const claveOrig = !yaDefinida ? porEtiqueta[id] : null;
    const orig = claveOrig ? origBlocks[claveOrig] : null;
    const clave = claveOrig || `b${base}_${n++}`;
    claveDe[id] = clave;
    // Igual que antes = mismo texto (sin contar espacios al final de cada línea, que no se ven).
    const igualQueAntes = orig && mismoTexto(orig.lines, t.lineas);
    sueltos[clave] = igualQueAntes
      ? orig
      : { badge: orig?.badge || distintivoDe(t.etiqueta), label: orig?.label ?? t.etiqueta, bars: orig?.bars || 8, lines: t.lineas.length ? t.lineas : [""] };
    letraSuelta[clave] = igualQueAntes && original?.letra?.[clave] ? original.letra[clave] : diapositivasDeLineas(t.lineas);
    for (let i = 0; i < (t.veces ?? 1); i++) estructura.push(clave);
  });

  // Mismo orden de secciones que tenía la canción (es el orden de las pestañas del editor y de la
  // pestaña Letra); las nuevas al final, en el orden en que aparecen en el texto.
  const ordenBloques = [...Object.keys(origBlocks).filter((k) => k in sueltos), ...Object.keys(sueltos).filter((k) => !(k in origBlocks))];
  const blocks = Object.fromEntries(ordenBloques.map((k) => [k, sueltos[k]]));
  const ordenLetra = [...Object.keys(original?.letra || {}).filter((k) => k in letraSuelta), ...ordenBloques.filter((k) => !(k in (original?.letra || {})))];
  const letra = Object.fromEntries(ordenLetra.filter((k) => k in letraSuelta).map((k) => [k, letraSuelta[k]]));

  // Una canción vieja sin orden guardado: si el texto no cambió el orden, se deja sin orden (igual se
  // proyectan todas sus secciones en orden).
  let defaultStructure = estructura;
  if (original && (original.defaultStructure || []).length === 0) {
    const llaves = Object.keys(blocks);
    if (estructura.length === llaves.length && estructura.every((k, i) => k === llaves[i])) defaultStructure = [];
  }

  // 4) Avisos útiles.
  trozos.forEach((t) => {
    t.lineas.forEach((l) => { if (/\[[^\]]*$/.test(l) || /^[^[]*\]/.test(l)) avisos.push({ tipo: "aviso", texto: `Un acorde quedó sin cerrar en "${t.etiqueta}": ${l.trim().slice(0, 40)}` }); });
  });
  const tonalidadSugerida = sugerirTonalidad(Object.values(blocks).flatMap((b) => b.lines));
  return { blocks, letra, defaultStructure, avisos, acordesEncima, tonalidadSugerida, tituloSugerido, secciones: trozos.map((t) => t.etiqueta) };
}

// Tonalidad probable: el primer acorde de la canción (o el último si coincide más). Solo sugerencia.
export function sugerirTonalidad(lineas) {
  const acordes = [];
  lineas.forEach((l) => { for (const m of String(l).matchAll(/\[([^\]]+)\]/g)) acordes.push(m[1]); });
  if (!acordes.length) return null;
  const raiz = (a) => { const m = a.match(/^([A-G](?:#|b)?)(m(?!aj))?/); return m ? m[1] + (m[2] ? "m" : "") : null; };
  const primero = raiz(acordes[0]);
  const ultimo = raiz(acordes[acordes.length - 1]);
  return primero || ultimo;
}

// ---- Solo la letra (pestaña "Escribir" de una canción que ya existe) ----
// Pedido de Eldin (2026-10-14): "Escribir" es SOLO para la letra que se proyecta. Los acordes
// (Contenido) y el orden (Estructura) no se tocan desde aquí. Cada parte de la canción aparece UNA
// vez con su nombre; el orden en que se canta (coro x2, etc.) lo sigue diciendo la Estructura.
//   [Coro]
//   Porque tú eres Rey      ← diapositiva 1
//   de reyes y Señor
//                           ← renglón vacío = nueva diapositiva
//   Y por siempre…          ← diapositiva 2
const normalizarNombre = (s) => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
const ordenSecciones = (cancion) => {
  const blocks = cancion?.blocks || {};
  const vistos = new Set();
  const out = [];
  [...(cancion?.defaultStructure || []), ...Object.keys(blocks)].forEach((k) => { if (blocks[k] && !vistos.has(k)) { vistos.add(k); out.push(k); } });
  return out;
};
export function letraATexto(cancion) {
  const blocks = cancion?.blocks || {};
  return ordenSecciones(cancion).map((k) => {
    const slides = cancion?.letra?.[k] || [];
    const cuerpo = slides.map((s) => (s || []).join("\n")).filter((s) => s.trim()).join("\n\n");
    return [escribirEncabezado(blocks[k].label || "Sección", 1), cuerpo].filter(Boolean).join("\n");
  }).join("\n\n");
}
const slidesDeTexto = (lineas) => {
  const grupos = [];
  let actual = [];
  lineas.forEach((l) => {
    const t = String(l).replace(/\s+$/, "");
    if (!t.trim()) { if (actual.length) { grupos.push(actual); actual = []; } return; }
    actual.push(t);
  });
  if (actual.length) grupos.push(actual);
  return grupos;
};
// (Algunas diapositivas guardadas traen un renglón vacío al final: no cuenta como cambio.)
const mismasSlides = (a, b) => JSON.stringify((a || []).map((s) => (s || []).map((l) => String(l).replace(/\s+$/, "")).filter(Boolean)).filter((s) => s.length)) === JSON.stringify(b);

export function textoALetra(texto, cancion) {
  const avisos = [];
  const origBlocks = cancion?.blocks || {};
  const origLetra = cancion?.letra || {};
  const lineas = String(texto || "").replace(/\r\n?/g, "\n").split("\n");
  const trozos = [];
  let sueltas = 0;
  let actual = null;
  lineas.forEach((l) => {
    const enc = leerEncabezado(l);
    if (enc) { actual = { etiqueta: enc.etiqueta, lineas: enc.resto.trim() ? [enc.resto] : [] }; trozos.push(actual); return; }
    if (!actual) { if (l.trim()) sueltas++; return; }
    actual.lineas.push(l);
  });
  if (sueltas) avisos.push({ tipo: "aviso", texto: `Hay ${sueltas} línea${sueltas === 1 ? "" : "s"} arriba que no está${sueltas === 1 ? "" : "n"} debajo de ninguna parte. Ponles encima el nombre de la parte (ej. [Coro]) para que no se pierdan.` });

  const libres = ordenSecciones(cancion);
  const usadas = new Set();
  const blocks = { ...origBlocks };
  const letra = { ...origLetra };
  let defaultStructure = cancion?.defaultStructure || [];
  const nuevas = [];
  let acordesQuitados = 0;
  let n = 0;
  const base = Date.now();
  trozos.forEach((t) => {
    const id = normalizarNombre(t.etiqueta);
    const clave = libres.find((k) => !usadas.has(k) && normalizarNombre(origBlocks[k].label) === id);
    const yaEscrita = !clave && (libres.some((k) => usadas.has(k) && normalizarNombre(origBlocks[k].label) === id) || nuevas.some((x) => normalizarNombre(blocks[x].label) === id));
    if (yaEscrita) {
      if (t.lineas.some((l) => l.trim())) avisos.push({ tipo: "aviso", texto: `"${t.etiqueta}" está escrita dos veces; usé la primera. Cada parte va una sola vez: las repeticiones se ponen en Estructura.` });
      return;
    }
    const conAcordes = t.lineas.filter((l) => /\[[^\]]*\]/.test(l)).length;
    acordesQuitados += conAcordes;
    const slides = slidesDeTexto(t.lineas.map((l) => quitarAcordes(l)));
    if (clave) {
      usadas.add(clave);
      if (!mismasSlides(origLetra[clave], slides)) letra[clave] = slides;
      // Sección sin nada en Contenido: se llena con esta letra para que los músicos la vean (y le
      // pongan acordes después). Si ya tenía contenido, NO se toca.
      const b = origBlocks[clave];
      if (!(b.lines || []).some((l) => String(l).trim()) && slides.length) blocks[clave] = { ...b, lines: slides.flatMap((s, i) => (i ? ["", ...s] : s)) };
      return;
    }
    // Parte nueva: se crea (con su letra también en Contenido) y va al final del orden.
    const k = `b${base}_${n++}`;
    nuevas.push(k);
    blocks[k] = { badge: distintivoDe(t.etiqueta), label: t.etiqueta, bars: 8, lines: slides.length ? slides.flatMap((s, i) => (i ? ["", ...s] : s)) : [""] };
    letra[k] = slides;
    if (defaultStructure.length) defaultStructure = [...defaultStructure, k];
  });
  if (nuevas.length) avisos.push({ tipo: "info", texto: `Parte nueva: ${nuevas.map((k) => blocks[k].label).join(", ")}. La puse al final del orden; muévela en Estructura si va en otro lugar.` });
  const faltan = libres.filter((k) => !usadas.has(k));
  if (faltan.length && trozos.length) avisos.push({ tipo: "info", texto: `No están en el texto: ${faltan.map((k) => origBlocks[k].label).join(", ")}. No se borran: se quedan como estaban.` });
  if (acordesQuitados) avisos.push({ tipo: "info", texto: "Aquí va solo la letra: los acordes [ ] no se proyectan. Los acordes se ponen en el paso Acordes." });
  return { blocks, letra, defaultStructure, avisos, acordesEncima: 0, tonalidadSugerida: null, tituloSugerido: null, soloLetra: true, secciones: trozos.map((t) => t.etiqueta) };
}
