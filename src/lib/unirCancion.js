// Juntar lo que dos personas (o dos equipos) cambiaron en la misma canción (Eldin, 2026-12-30: "que al momento
// de que la gente guarde sus canciones, que los acordes queden fijos"). Antes mandaba entera la última que se
// guardaba: si alguien corregía la letra de una estrofa mientras otra persona le ponía los acordes, los acordes
// se borraban sin avisar. Aquí siempre hay tres versiones:
//   base = como estaba la canción al abrirla, mia = lo que se está guardando, otra = lo que hay en la base de datos.
// Lo que cambió una sola persona queda como lo dejó ella; si las dos cambiaron lo mismo, queda lo mío (soy
// quien guarda de último). Es lógica pura: no toca la pantalla ni la base (eso está en canciones.js).
import { palabrasDeContenido, emparejar, parear, conAcordesDe, partirPalabra, armarPalabra } from "./pasosCancion.js";
import { semitoneShift, transposeLine } from "./musicTheory.js";

const ordenarClaves = (x) => (Array.isArray(x) ? x.map(ordenarClaves)
  : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordenarClaves(x[k])])) : x);
// Iguales sin importar el orden de las claves (la base las devuelve en otro orden que como se mandaron).
export const igual = (a, b) => a === b || JSON.stringify(ordenarClaves(a ?? null)) === JSON.stringify(ordenarClaves(b ?? null));
// Datos sueltos (título, tempo…): "", null y sin dato son lo mismo, y 72 es igual a "72".
export const mismoDato = (a, b) => (typeof (a ?? "") === "object" || typeof (b ?? "") === "object" ? igual(a, b) : String(a ?? "") === String(b ?? ""));
const alReves = (mapa) => new Map([...mapa].map(([a, b]) => [b, a]));

// Lo que los dos agregaron en el mismo lugar: primero lo mío; lo que está en las dos listas va una sola vez.
function sumar(mias, suyas) {
  const par = emparejar(suyas, mias);
  const out = [];
  let j = 0;
  mias.forEach((x, i) => { if (par.has(i)) { out.push(...suyas.slice(j, par.get(i))); j = par.get(i) + 1; } out.push(x); });
  return [...out, ...suyas.slice(j)];
}
// Una lista (el orden en que se canta): lo que agregó, quitó o movió cada quien.
export function juntarLista(base, mia, otra) {
  if (igual(mia, base)) return otra;
  if (igual(otra, base) || igual(otra, mia)) return mia;
  const enMia = alReves(emparejar(base, mia)), enOtra = alReves(emparejar(base, otra));
  const out = [];
  let m = 0, o = 0, cambiaronLosDos = false;
  for (let i = 0; i <= base.length; i++) {
    const im = i < base.length ? enMia.get(i) : mia.length;
    const io = i < base.length ? enOtra.get(i) : otra.length;
    const nuevasM = im === undefined ? [] : mia.slice(m, im);
    const nuevasO = io === undefined ? [] : otra.slice(o, io);
    out.push(...(nuevasM.length && cambiaronLosDos ? nuevasM : sumar(nuevasM, nuevasO)));
    if (im !== undefined) m = im + 1;
    if (io !== undefined) o = io + 1;
    if (i === base.length) break;
    if (im !== undefined && io !== undefined) { out.push(base[i]); cambiaronLosDos = false; }
    else if (im === undefined && io === undefined) cambiaronLosDos = true;
  }
  return out;
}

// ---- Una parte, palabra por palabra ----
const nombresDeAcordes = (p) => [...p.prefijo, p.token, ...p.sufijos].flatMap((t) => partirPalabra(t).acordes.map((a) => a.acorde));
const cambioPalabra = (a, b) => a.token !== b.token || !igual(a.prefijo, b.prefijo) || !igual(a.sufijos, b.sufijos);
const planoDe = (p) => partirPalabra(p.token).plano;

// grupos: una lista de renglones por diapositiva (lo que ven los músicos es un solo grupo). Cada palabra sabe en
// qué renglón y en qué diapositiva va.
function leer(grupos) {
  const palabras = [], solos = []; // solos: renglones sin letra (una entrada de puros acordes)
  let renglon = 0;
  grupos.forEach((lineas, grupo) => {
    const r = palabrasDeContenido(lineas);
    r.soloAcordes.forEach((x) => solos.push({ antes: palabras.length + x.antes, linea: x.linea.trim(), grupo }));
    r.palabras.forEach((p) => { palabras.push({ ...p, renglon, grupo }); if (p.fin) renglon++; });
  });
  return { palabras, solos };
}

// Qué hizo una versión con cada palabra y cada renglón de la base.
function comparar(B, X) {
  const deBase = parear(B.palabras, X.palabras); // palabra de X → palabra de la base
  const enX = alReves(deBase);
  // De qué renglón de la base es cada palabra. Una nueva es del renglón de sus vecinas (lado: si va antes o después
  // de ellas); null = está en un renglón nuevo.
  const lugar = X.palabras.map((p, x) => {
    if (deBase.has(x)) return { renglon: B.palabras[deBase.get(x)].renglon, lado: 0 };
    for (let y = x - 1; y >= 0 && X.palabras[y].renglon === p.renglon; y--) if (deBase.has(y)) return { renglon: B.palabras[deBase.get(y)].renglon, lado: -1 };
    for (let y = x + 1; y < X.palabras.length && X.palabras[y].renglon === p.renglon; y++) if (deBase.has(y)) return { renglon: B.palabras[deBase.get(y)].renglon, lado: 1 };
    return { renglon: null, lado: 0 };
  });
  const quedan = new Set(), tocados = new Set();
  B.palabras.forEach((b, i) => {
    const x = enX.get(i);
    if (x !== undefined) quedan.add(b.renglon);
    if (x === undefined || cambioPalabra(b, X.palabras[x])) tocados.add(b.renglon);
  });
  lugar.forEach((l, x) => { if (!deBase.has(x) && l.renglon !== null) tocados.add(l.renglon); });
  // Al quitar una palabra, su acorde pasa a la que sigue (ver acordesHuerfanos en pasosCancion.js): ese acorde llegó
  // de la vecina, no es que esa persona cambiara el de esta palabra.
  const mudados = X.palabras.map(() => []), propias = [...X.palabras]; // mudados: { de: palabra de la base, acorde }
  enX.forEach((x, i) => {
    const vecinas = [];
    for (let n = i - 1; n >= 0 && !enX.has(n) && B.palabras[n].renglon === B.palabras[i].renglon; n--) vecinas.unshift(...nombresDeAcordes(B.palabras[n]).map((acorde) => ({ de: n, acorde })));
    const { plano, acordes } = partirPalabra(X.palabras[x].token);
    if (!vecinas.length || !vecinas.every((a, n) => acordes[n]?.pos === 0 && acordes[n].acorde === a.acorde)) return;
    mudados[x] = vecinas;
    propias[x] = { ...X.palabras[x], token: armarPalabra(plano, acordes.slice(vecinas.length)) };
  });
  return { propias, mudados, enX, lugar, quito: (r) => !quedan.has(r), toco: (r) => tocados.has(r) };
}

// Una palabra que sigue en las dos versiones: su letra, de quien la corrigió; los acordes, letra por letra, de quien
// los puso, los cambió o los quitó.
function unirPalabra(b, m, o) {
  const pb = planoDe(b), pm = planoDe(m), po = planoDe(o);
  const plano = pm === pb ? po : pm;
  const porLetra = (p, texto) => {
    const lugares = new Map();
    partirPalabra(texto === plano ? p.token : conAcordesDe(p.token, plano)).acordes.forEach((a) => lugares.set(a.pos, [...(lugares.get(a.pos) || []), a.acorde]));
    return lugares;
  };
  const enB = porLetra(b, pb), enM = porLetra(m, pm), enO = porLetra(o, po);
  const acordes = [];
  new Set([...enB.keys(), ...enM.keys(), ...enO.keys()]).forEach((pos) => {
    const [x, y, z] = [enB, enM, enO].map((v) => v.get(pos) || []);
    (igual(y, x) || (!y.length && !igual(z, x)) ? z : y).forEach((acorde) => acordes.push({ pos, acorde }));
  });
  // Lo que va suelto al lado de la palabra: si las dos agregaron algo, queda lo de las dos.
  const lado = (campo) => (igual(m[campo], b[campo]) ? o[campo] : igual(o[campo], b[campo]) ? m[campo] : [...m[campo], ...o[campo].filter((t) => !m[campo].includes(t) && !b[campo].includes(t))]);
  return { token: armarPalabra(plano, acordes), prefijo: lado("prefijo"), sufijos: lado("sufijos") };
}

function juntarPalabras(B, M, O) {
  const mia = comparar(B, M), otra = comparar(B, O);
  const out = []; // { token, prefijo, sufijos, renglon (de la base), ib, im, io, antes, despues }
  const sueltos = []; // acordes puestos en una palabra que la otra persona quitó
  const poner = (p, renglon, ib, im, io, antes = []) => out.push({ token: p.token, prefijo: p.prefijo, sufijos: p.sufijos, renglon, ib, im, io, antes: [...antes], despues: [] });
  const soltar = (acordes, renglon) => { if (acordes.length) sueltos.push({ en: out.length, renglon, acordes }); };
  // Acordes que esa versión puso y que la base no tenía. Si cambió uno por otro no cuenta: quien quitó la
  // palabra ya acomodó el que había.
  const puestos = (b, p) => { const antes = nombresDeAcordes(b), ahora = nombresDeAcordes(p); return antes.every((a) => ahora.includes(a)) ? ahora.filter((a) => !antes.includes(a)) : []; };

  // Palabras nuevas de los dos en el mismo lugar. Lo que está en las dos versiones va una sola vez, con los acordes de ambas:
  // así, repetir un guardado que se había cortado (y que otra persona siguió trabajando) no duplica ni quita nada.
  const ponerNuevas = (ms, os, cambiaronLosDos) => {
    // Lo que se agregó dentro de un renglón que yo borré se va con él.
    const vivas = os.filter((y) => otra.lugar[y].renglon === null || !mia.quito(otra.lugar[y].renglon));
    const deLado = (xs, v, renglonNuevo, lado) => xs.filter((x) => (v.lugar[x].renglon === null) === renglonNuevo && v.lugar[x].lado === lado);
    [[false, -1], [true, 0], [false, 1]].forEach(([renglonNuevo, lado]) => {
      const a = deLado(ms, mia, renglonNuevo, lado), b = deLado(vivas, otra, renglonNuevo, lado);
      const miRenglon = (x) => mia.lugar[x].renglon ?? `m${M.palabras[x].renglon}`;
      const inicia = (V, xs, n) => n === 0 || V.palabras[xs[n]].renglon !== V.palabras[xs[n - 1]].renglon;
      const par = new Map([...emparejar(b.map((y) => O.palabras[y].suelta), a.map((x) => M.palabras[x].suelta), (k, n) => inicia(O, b, k) && inicia(M, a, n))].map(([n, k]) => [b[k], a[n]])); // suya → mía
      // Un renglón suyo es el mismo que escribí yo si al menos la mitad de sus palabras son las mías; si no, es otro.
      const suyos = new Map();
      b.forEach((y) => { const r = O.palabras[y].renglon; suyos.set(r, [...(suyos.get(r) || []), y]); });
      const mismo = new Map(); // renglón suyo → los míos con los que hace pareja
      suyos.forEach((ys, r) => {
        const conPar = ys.filter((y) => par.has(y));
        if (conPar.length * 2 >= ys.length) mismo.set(r, conPar.map((y) => miRenglon(par.get(y)))); else conPar.forEach((y) => par.delete(y));
      });
      const mias = new Set(par.values());
      const seQueda = (y) => {
        const r = O.palabras[y].renglon;
        if (!a.length) return true;
        // Si ya trae todo lo mío, también se queda lo que le agregó; si no, manda lo que escribí yo.
        if (mismo.has(r)) return a.every((x) => mias.has(x) || !mismo.get(r).includes(miRenglon(x)));
        return renglonNuevo && (!cambiaronLosDos || mismo.size > 0);
      };
      const tramo = (xs, ys) => {
        xs.forEach((x) => poner(M.palabras[x], miRenglon(x), null, x, null));
        ys.forEach((y) => {
          const r = O.palabras[y].renglon;
          if (seQueda(y)) poner(O.palabras[y], otra.lugar[y].renglon ?? (mismo.has(r) ? mismo.get(r)[0] : `o${r}`), null, null, y);
          else if (!renglonNuevo || mismo.has(r)) soltar(nombresDeAcordes(O.palabras[y]), renglonNuevo ? mismo.get(r)[0] : otra.lugar[y].renglon);
        });
      };
      let n = 0, k = 0;
      par.forEach((x, y) => {
        const hastaM = a.indexOf(x), hastaO = b.indexOf(y), suya = O.palabras[y];
        tramo(a.slice(n, hastaM), b.slice(k, hastaO));
        poner(unirPalabra({ token: planoDe(suya), prefijo: [], sufijos: [] }, M.palabras[x], suya), miRenglon(x), null, x, y);
        n = hastaM + 1; k = hastaO + 1;
      });
      tramo(a.slice(n), b.slice(k));
    });
  };

  const seQuedaron = new Set(); // palabras de la base que una persona quitó y la otra cambió: se quedan
  let m0 = 0, o0 = 0, cambiaronLosDos = false;
  const rango = (a, b) => Array.from({ length: Math.max(b - a, 0) }, (_, x) => a + x);
  for (let i = 0; i <= B.palabras.length; i++) {
    const b = B.palabras[i];
    const im = b ? mia.enX.get(i) : M.palabras.length;
    const io = b ? otra.enX.get(i) : O.palabras.length;
    ponerNuevas(im === undefined ? [] : rango(m0, im), io === undefined ? [] : rango(o0, io), cambiaronLosDos);
    if (im !== undefined) m0 = im + 1;
    if (io !== undefined) o0 = io + 1;
    if (!b) break;
    if (im !== undefined && io !== undefined) {
      // Si las dos quitaron la misma palabra, su acorde llega una vez; si la palabra al final se quedó, no llega.
      const llegan = [...mia.mudados[im], ...otra.mudados[io].filter((x) => !mia.mudados[im].some((y) => y.de === x.de))].filter((x) => !seQuedaron.has(x.de)).sort((x, y) => x.de - y.de);
      poner(unirPalabra(b, mia.propias[im], otra.propias[io]), b.renglon, i, im, io, llegan.map((x) => x.acorde));
      cambiaronLosDos = false;
    }
    else if (im !== undefined) {
      // La otra persona la quitó. Si borró el renglón entero pero yo lo estaba trabajando, el renglón se queda.
      const p = M.palabras[im];
      if (otra.quito(b.renglon) ? mia.toco(b.renglon) : p.clave !== b.clave) { poner(p, b.renglon, i, im, null); seQuedaron.add(i); }
      else if (!otra.quito(b.renglon)) soltar(puestos(b, p), b.renglon);
    } else if (io !== undefined) {
      if (!mia.quito(b.renglon)) soltar(puestos(b, O.palabras[io]), b.renglon);
    } else cambiaronLosDos = true;
  }
  // Un acorde cuya palabra se quitó se queda en su renglón: en la palabra que sigue o en la de antes.
  sueltos.forEach(({ en, renglon, acordes }) => {
    const sigue = out.findIndex((p, n) => n >= en && p.renglon === renglon);
    if (sigue >= 0) { out[sigue].antes.push(...acordes); return; }
    for (let n = Math.min(en, out.length) - 1; n >= 0; n--) if (out[n].renglon === renglon) { out[n].despues.push(...acordes); return; }
  });

  // Qué va entre una palabra y la que sigue: 0 = mismo renglón, 1 = otro renglón, 2 = otra diapositiva.
  const corteEn = (V, a, b) => (a == null || b == null ? null : V.palabras[a].grupo !== V.palabras[b].grupo ? 2 : V.palabras[a].renglon !== V.palabras[b].renglon ? 1 : 0);
  const corte = (p, q) => {
    const enM = corteEn(M, p.im, q.im), enO = corteEn(O, p.io, q.io), enB = corteEn(B, p.ib, q.ib);
    if (enM === null && enO === null) return M.palabras[p.im]?.grupo === undefined && O.palabras[p.io]?.grupo === undefined ? 1 : 2;
    if (enM === null || enO === null) return enM ?? enO;
    return enM === enB ? enO : enM;
  };
  return { out, corte, solos: juntarSolos(B, M, O, out) };
}

// Renglones de puros acordes (entradas, instrumentales), cada uno antes de la palabra que le sigue.
function juntarSolos(B, M, O, out) {
  const textos = (V) => V.solos.map((x) => x.linea);
  const quedan = juntarLista(textos(B), textos(M), textos(O));
  const usados = { M: new Set(), O: new Set() };
  const buscar = (V, nombre, linea) => { const n = V.solos.findIndex((x, i) => x.linea === linea && !usados[nombre].has(i)); if (n >= 0) usados[nombre].add(n); return n >= 0 ? V.solos[n] : null; };
  let minimo = 0;
  return quedan.map((linea) => {
    const enM = buscar(M, "M", linea), enO = buscar(O, "O", linea);
    const n = enM ? out.findIndex((p) => p.im != null && p.im >= enM.antes) : enO ? out.findIndex((p) => p.io != null && p.io >= enO.antes) : -1;
    minimo = Math.max(minimo, n < 0 ? out.length : n);
    return { linea, en: minimo };
  });
}

const entreCorchetes = (acordes) => acordes.map((a) => `[${a}]`);
// Vuelve a armar los renglones, por diapositiva.
function armar({ out, corte, solos }) {
  const grupos = [[]];
  let actual = [];
  const cerrar = () => { if (actual.length) grupos[grupos.length - 1].push(actual.join(" ")); actual = []; };
  const pendientes = [...solos];
  out.forEach((p, n) => {
    const c = n ? corte(out[n - 1], p) : 0;
    if (c) cerrar();
    if (c === 2 && grupos[grupos.length - 1].length) grupos.push([]);
    while (pendientes.length && pendientes[0].en <= n) { cerrar(); grupos[grupos.length - 1].push(pendientes.shift().linea); }
    actual.push(...p.prefijo, entreCorchetes(p.antes).join("") + p.token, ...p.sufijos, ...entreCorchetes(p.despues));
  });
  cerrar();
  pendientes.forEach((x) => grupos[grupos.length - 1].push(x.linea));
  return grupos.filter((g) => g.length);
}

// Lo que ven los músicos (renglones con acordes) de una parte.
export function juntarRenglones(base, mia, otra) {
  if (igual(mia, base)) return otra;
  if (igual(otra, base) || igual(otra, mia)) return mia;
  const lineas = armar(juntarPalabras(leer([base]), leer([mia]), leer([otra]))).flat();
  return lineas.length ? lineas : [""];
}
// Las diapositivas de una parte (lista de renglones por diapositiva).
export function juntarDiapositivas(base, mia, otra) {
  if (igual(mia, base)) return otra;
  if (igual(otra, base) || igual(otra, mia)) return mia;
  return armar(juntarPalabras(leer(base), leer(mia), leer(otra)));
}

// ---- La canción entera ----
const contenido = (bloque) => (bloque?.lines || []).join("\n");
export const mismaParte = (a, b) => !!a && !!b && mismoDato(a.label, b.label) && mismoDato(a.badge, b.badge) && (a.bars || 8) === (b.bars || 8) && contenido(a) === contenido(b);

// Si alguien subió o bajó la canción de tono, todos sus acordes son otros aunque sea la misma canción: las tres versiones
// se pasan a ese tono antes de comparar (al mío, si los dos la cambiaron).
function alMismoTono(base, mia, otra) {
  const transportar = (c, n) => ({ ...c, blocks: Object.fromEntries(Object.entries(c.blocks || {}).map(([k, b]) => [k, { ...b, lines: (b.lines || []).map((l) => transposeLine(String(l), n)) }])) });
  // Se mira en los acordes y no solo en la tonalidad: se puede corregir la tonalidad sin mover los acordes, o pueden haber
  // llegado a la base los acordes nuevos y todavía no la tonalidad.
  const subio = (x, n) => {
    if (!n) return 0;
    let nuevas = 0, iguales = 0;
    Object.entries(base.blocks || {}).forEach(([k, b]) => (b.lines || []).forEach((l, i) => {
      const linea = String(l), enX = x.blocks?.[k]?.lines?.[i], subida = transposeLine(linea, n);
      if (subida === linea) return;
      if (enX === subida) nuevas++; else if (enX === linea) iguales++;
    }));
    return nuevas > iguales ? n : 0;
  };
  const nMia = subio(mia, semitoneShift(base.key, mia.key));
  const nOtra = subio(otra, nMia) || subio(otra, semitoneShift(base.key, otra.key));
  if (nMia) return [transportar(base, nMia), mia, nOtra === nMia ? otra : transportar(otra, (nMia - nOtra + 12) % 12)];
  if (nOtra) return [transportar(base, nOtra), transportar(mia, nOtra), otra];
  return [base, mia, otra];
}

const DATOS = ["title", "artist", "key", "tempo", "compas", "themes", "category", "favorite", "animacion", "pista"];

export function unirCancion(base0, mia0, otra0) {
  if (!base0 || !otra0) return mia0;
  const [base, mia, otra] = alMismoTono(base0, mia0, otra0);
  const out = { ...mia };
  delete out.sinDiapositivas;
  DATOS.forEach((d) => {
    if (!mismoDato(mia[d], base[d])) return;
    if (otra[d] === undefined) delete out[d]; else out[d] = otra[d];
  });

  const deBase = base.blocks || {}, deMia = mia.blocks || {};
  // Una canción que se quedó sin partes, sin orden o sin diapositivas no es que alguien las quitara: fue un guardado
  // que se cortó a la mitad (versiones anteriores borraban primero y escribían después).
  const deOtra = Object.keys(otra.blocks || {}).length ? otra.blocks : deBase;
  const letraBase = base.letra || {}, letraMia = mia.letra || {};
  const letraOtra = otra.sinDiapositivas || !Object.keys(otra.blocks || {}).length ? letraBase : otra.letra || {};
  const ordenBase = base.defaultStructure || [], ordenMio = mia.defaultStructure || [];
  const ordenOtro = (otra.defaultStructure || []).some((k) => otra.blocks?.[k]) ? otra.defaultStructure : ordenBase;

  const partes = {};
  const sinCambios = (bloque, letra, k) => mismaParte(bloque, deBase[k]) && igual(letra[k] || [], letraBase[k] || []);
  new Set([...Object.keys(deBase), ...Object.keys(deMia), ...Object.keys(deOtra)]).forEach((k) => {
    const b = deBase[k], m = deMia[k], o = deOtra[k];
    if (m && o && b) {
      const dato = (d) => (mismoDato(m[d], b[d]) ? o[d] : m[d]);
      partes[k] = { ...o, ...m, label: dato("label"), badge: dato("badge"), bars: dato("bars"), lines: juntarRenglones(b.lines || [], m.lines || [], o.lines || []) };
    } else if (m && o) partes[k] = { ...m, lines: juntarRenglones([], m.lines || [], o.lines || []) }; // los dos la agregaron
    else if (m) { if (!b || !sinCambios(m, letraMia, k)) partes[k] = m; } // la otra persona la quitó: se va si yo no la toqué
    else if (o && (!b || !sinCambios(o, letraOtra, k))) partes[k] = o; // la agregó la otra persona, o la siguió trabajando
  });
  const ordenar = (claves) => [...new Set([...claves, ...Object.keys(partes)])].filter((k) => partes[k]);
  out.blocks = Object.fromEntries(ordenar(juntarLista(Object.keys(deBase), Object.keys(deMia), Object.keys(deOtra))).map((k) => [k, partes[k]]));

  const letra = unirLetra(letraBase, letraMia, letraOtra);
  const claves = [...Object.keys(out.blocks), ...Object.keys(letra).filter((k) => !deBase[k] && !deMia[k] && !deOtra[k])];
  out.letra = Object.fromEntries(claves.map((k) => [k, letra[k] || []]));

  // Una parte que nadie conoce es de alguien que la está agregando en este momento (su letra viene en camino): su lugar se respeta.
  const enCamino = (k) => ordenOtro.includes(k) && !deBase[k] && !deMia[k] && !deOtra[k];
  const orden = juntarLista(ordenBase, ordenMio, ordenOtro).filter((k) => out.blocks[k] || enCamino(k));
  // Una parte nueva de la otra persona que iba en el orden no se queda sin cantar.
  ordenOtro.forEach((k) => { if (out.blocks[k] && !deBase[k] && !deMia[k] && !orden.includes(k)) orden.push(k); });
  out.defaultStructure = orden;
  return out;
}

// Las diapositivas de toda la canción: { parte: [[renglón, …], …] }.
export function unirLetra(base, mia, otra) {
  const out = {};
  new Set([...Object.keys(mia || {}), ...Object.keys(otra || {}), ...Object.keys(base || {})]).forEach((k) => { out[k] = juntarDiapositivas(base?.[k] || [], mia?.[k] || [], otra?.[k] || []); });
  return out;
}

// Al repetir un guardado que se cortó a la mitad, parte de lo que hay en la base ya es lo que mandó este equipo: esa parte
// se compara contra el borrador de aquella vez y no contra la canción como estaba al abrirla. Si no, un acorde puesto en
// el primer intento y quitado antes del segundo parecería de otra persona y volvería; y lo que otra persona corrigió
// después de que llegó, se regresaría.
// intentos: [{ borrador, escrita, hecho }], del más viejo al más nuevo. escrita = el borrador ya junto con lo que había en la
// base; hecho = lo que la base confirmó: { datos, partes: [claves], borradas, orden, letra }. Si la señal se cortó antes de
// la confirmación, se sabe que llegó porque la base (enBase) tiene justo lo que se mandó.
export function baseAlDia(base, intentos, enBase = null) {
  const out = { ...base, blocks: { ...base.blocks }, letra: { ...base.letra } };
  intentos.forEach(({ borrador, escrita, hecho }) => {
    DATOS.forEach((d) => { if (hecho.datos || (enBase && mismoDato(enBase[d], escrita[d]))) out[d] = borrador[d]; });
    new Set([...Object.keys(out.blocks), ...Object.keys(escrita.blocks)]).forEach((k) => {
      const mande = escrita.blocks[k], hay = enBase?.blocks[k];
      if (!(mande ? hecho.partes.includes(k) || mismaParte(hay, mande) : hecho.borradas || (enBase && !hay))) return;
      if (borrador.blocks[k]) out.blocks[k] = borrador.blocks[k]; else delete out.blocks[k];
    });
    if (hecho.letra) out.letra = { ...borrador.letra };
    else if (enBase) Object.keys(escrita.letra || {}).forEach((k) => { if (igual(enBase.letra[k] || [], escrita.letra[k] || [])) out.letra[k] = borrador.letra?.[k] || []; });
    if (hecho.orden || (enBase && igual(enBase.defaultStructure, escrita.defaultStructure))) out.defaultStructure = borrador.defaultStructure;
  });
  return out;
}

// La canción sigue como estaba: no hay nada que guardar.
export function sinCambios(base, mia) {
  const claves = new Set([...Object.keys(base.blocks || {}), ...Object.keys(mia.blocks || {})]);
  const slides = (c, k) => c.letra?.[k] || [];
  return DATOS.every((d) => mismoDato(base[d], mia[d])) && [...claves].every((k) => mismaParte(base.blocks?.[k], mia.blocks?.[k]))
    && [...claves, ...Object.keys(mia.letra || {})].every((k) => igual(slides(base, k), slides(mia, k)))
    && igual(Object.keys(base.blocks || {}), Object.keys(mia.blocks || {})) && igual(base.defaultStructure || [], mia.defaultStructure || []);
}
