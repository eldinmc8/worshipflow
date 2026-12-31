// Acordes en vivo para los músicos (Eldin, 2026-12-30: "una canción no estaba bien puesta… que yo
// toque los acordes en mi pantalla y les salga en grande a los demás músicos qué acordes les estoy
// eligiendo, para que puedan seguirme o en alguna improvisación").
//
// Quien dirige a los músicos (en vivo o en un ensayo) abre "Acordes en vivo", elige la tonalidad (por
// defecto la del canto) y toca un acorde: a los demás músicos les sale en grande arriba de su canción.
// Con "Avisar el siguiente" el acorde tocado queda como "Sigue" (más pequeño) y sale con "Cambiar ya".
// Viaja por el mismo canal de Realtime del modo espejo (broadcast, sin base de datos, evento "acorde").
// La proyección y las pantallas de la congregación no lo reciben.
import { NOTES, normalizeRoot, transposeChordToken } from "./musicTheory.js";

export const TONALIDADES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B", "Cm", "C#m", "Dm", "Ebm", "Em", "Fm", "F#m", "Gm", "G#m", "Am", "Bbm", "Bm"];

// Quien dirige repite el acorde puesto cada pocos segundos (así lo ve también quien abre la canción
// después) y en cada músico se esconde solo si deja de llegar.
export const ACORDE_REPITE_MS = 4000;
export const ACORDE_CADUCA_MS = 15000;

// "Bb" → "A#m"-style interno (NOTES solo trae sostenidos). Devuelve null si no se entiende.
export function tonoInterno(tono) {
  if (!tono) return null;
  const m = String(tono).trim().match(/^([A-G])(#|b)?(m)?$/);
  if (!m) return null;
  const raiz = normalizeRoot(`${m[1]}${m[2] || ""}`);
  if (!NOTES.includes(raiz)) return null;
  return `${raiz}${m[3] || ""}`;
}

// La opción de la lista que corresponde a un tono cualquiera ("A#" → "Bb", "D#m" → "Ebm").
export function tonoDeLista(tono) {
  const interno = tonoInterno(tono);
  if (!interno) return null;
  return TONALIDADES.find((t) => tonoInterno(t) === interno) || null;
}

// Tonalidades que se escriben con bemoles: ahí se lee Bb, no A#.
const CON_BEMOLES = new Set(["F", "A#", "D#", "G#", "C#", "Dm", "Gm", "Cm", "Fm", "A#m", "D#m"]);
const A_BEMOL = { "C#": "Db", "D#": "Eb", "F#": "Gb", "G#": "Ab", "A#": "Bb" };

export function usaBemoles(tono) {
  const interno = tonoInterno(tono);
  // C# mayor casi siempre se piensa como Db; F# se queda con sostenidos.
  return !!interno && CON_BEMOLES.has(interno);
}

// Escribe un acorde como lo leería un músico en esa tonalidad: en Fa, el cuarto grado es Bb.
export function deletrear(acorde, tono) {
  if (!acorde || !usaBemoles(tono)) return acorde;
  return String(acorde).replace(/(^|\/)([A-G]#)/g, (_, pre, nota) => `${pre}${A_BEMOL[nota] || nota}`);
}

function diatonicos(tono) {
  const interno = tonoInterno(tono);
  if (!interno) return [];
  const menor = interno.endsWith("m");
  const rootIdx = NOTES.indexOf(menor ? interno.slice(0, -1) : interno);
  const intervalos = menor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const calidades = menor ? ["min", "dim", "maj", "min", "min", "maj", "maj"] : ["maj", "min", "min", "maj", "dom", "min", "dim"];
  const romanos = menor ? ["i", "ii°", "III", "iv", "v", "VI", "VII"] : ["I", "ii", "iii", "IV", "V", "vi", "vii°"];
  return intervalos.map((iv, i) => {
    const nota = NOTES[(rootIdx + iv) % 12];
    const q = calidades[i];
    const triada = q === "min" ? "m" : q === "dim" ? "dim" : "";
    const septima = q === "maj" ? "maj7" : q === "min" ? "m7" : q === "dom" ? "7" : "m7b5";
    return { roman: romanos[i], chord: `${nota}${triada}`, chord7: `${nota}${septima}` };
  });
}

// Todos los acordes útiles de una tonalidad, en grupos (la misma barra del editor de canciones):
// triadas, séptimas, suspendidos, con bajo y prestados (o dominante en menor). Sin deletrear.
export function acordesDeTonalidad(tono) {
  const diat = diatonicos(tono);
  if (diat.length === 0) return [];
  const interno = tonoInterno(tono);
  const menor = interno.endsWith("m");
  const rootIdx = NOTES.indexOf(menor ? interno.slice(0, -1) : interno);
  const n = (iv) => NOTES[(rootIdx + iv) % 12];
  const grupos = [
    { titulo: "Triadas", acordes: diat.map((c) => ({ chord: c.chord, grado: c.roman })) },
    { titulo: "Séptimas", acordes: diat.map((c) => ({ chord: c.chord7, grado: `${c.roman}7` })) },
  ];
  if (menor) {
    grupos.push(
      { titulo: "Suspendidos", acordes: [{ chord: `${n(0)}sus2`, grado: "isus2" }, { chord: `${n(0)}sus4`, grado: "isus4" }, { chord: `${n(7)}sus4`, grado: "Vsus4" }] },
      { titulo: "Con bajo", acordes: [{ chord: `${n(0)}m/${n(3)}`, grado: "i/3" }, { chord: `${n(8)}/${n(0)}`, grado: "VI/1" }, { chord: `${n(10)}/${n(2)}`, grado: "VII/2" }] },
      { titulo: "Dominante", acordes: [{ chord: n(7), grado: "V" }, { chord: `${n(7)}7`, grado: "V7" }] },
    );
  } else {
    grupos.push(
      { titulo: "Suspendidos", acordes: [{ chord: `${n(0)}sus2`, grado: "Isus2" }, { chord: `${n(0)}sus4`, grado: "Isus4" }, { chord: `${n(5)}sus2`, grado: "IVsus2" }, { chord: `${n(7)}sus4`, grado: "Vsus4" }, { chord: `${n(0)}add9`, grado: "Iadd9" }] },
      { titulo: "Con bajo", acordes: [{ chord: `${n(0)}/${n(4)}`, grado: "I/3" }, { chord: `${n(7)}/${n(11)}`, grado: "V/7" }, { chord: `${n(5)}/${n(9)}`, grado: "IV/6" }, { chord: `${n(9)}m/${n(7)}`, grado: "vi/5" }, { chord: `${n(5)}/${n(7)}`, grado: "IV/5" }] },
      { titulo: "Prestados", acordes: [{ chord: n(10), grado: "♭VII" }, { chord: n(8), grado: "♭VI" }, { chord: `${n(5)}m`, grado: "iv" }, { chord: n(2), grado: "II" }, { chord: n(4), grado: "III" }] },
    );
  }
  return grupos;
}

// Lo mismo, ya escrito como se lee en esa tonalidad (Bb y no A# en Fa), para el panel en vivo.
export function acordesParaPanel(tono) {
  return acordesDeTonalidad(tono).map((g) => ({ ...g, acordes: g.acordes.map((a) => ({ ...a, chord: deletrear(a.chord, tono) })) }));
}

// "Otro acorde": lo que escribe quien dirige (G, Bb7, F#m/C#, y también en solfeo: Sol, Sib7, Re/Fa#).
const SOLFEO = { sol: "G", do: "C", re: "D", mi: "E", fa: "F", la: "A", si: "B" };
// "Do" y "Fa" chocan con D y F: "Fadd9" es F, pero "Fa", "Fa#m" o "Fa7" son Fa.
const NOTA_SOLFEO = /^(sol|do|re|mi|la|si|fa(?!dd|ug))/i;
function notaALetra(t) {
  const m = t.match(NOTA_SOLFEO);
  return m ? `${SOLFEO[m[1].toLowerCase()]}${t.slice(m[1].length)}` : t;
}
function solfeoALetra(texto) {
  const [acorde, bajo] = texto.split("/");
  return bajo === undefined ? notaALetra(acorde) : `${notaALetra(acorde)}/${notaALetra(bajo)}`;
}
export function leerAcordeEscrito(texto) {
  if (!texto) return null;
  let t = String(texto).trim().replace(/\s+/g, "").replace(/[[\]]/g, "").replace(/♯/g, "#").replace(/♭/g, "b");
  if (!t) return null;
  t = solfeoALetra(t);
  t = t.charAt(0).toUpperCase() + t.slice(1);
  const m = t.match(/^([A-G])(#|b)?([a-zA-Z0-9#b+°ø()-]{0,10})(?:\/([A-Ga-g])(#|b)?)?$/);
  if (!m) return null;
  const bajo = m[4] ? `/${m[4].toUpperCase()}${m[5] || ""}` : "";
  return `${m[1]}${m[2] || ""}${m[3] || ""}${bajo}`;
}

// Lo que manda quien dirige. ahora = el acorde que suena; sigue = el que viene (opcional).
// seq cambia con cada acorde nuevo (para el destello), no con las repeticiones.
export function mensajeAcorde({ lider, nombre = null, ahora = null, sigue = null, seq = 0, tono = null }) {
  return { lider, nombre: nombre || null, ahora: ahora || null, sigue: sigue || null, seq, tono: tono || null };
}

export function hayAcorde(p) {
  return !!(p && (p.ahora || p.sigue));
}

// ¿Este músico lo debe ver? Solo lo de quien dirige ahora mismo, mientras siga llegando.
export function acordeVisible(p, { liderId, deviceId, recibidoEn, ahora = Date.now() }) {
  if (!hayAcorde(p) || !liderId || p.lider !== liderId || liderId === deviceId) return false;
  return ahora - (recibidoEn || 0) < ACORDE_CADUCA_MS;
}

// El acorde como lo toca este músico: su instrumento (trompeta en Si bemol, saxo…) y su cejilla.
// semitonos = lo mismo que en la canción: instrumento − cejilla. tonoLectura = el tono en que lee.
export function acordeParaMi(acorde, semitonos, tonoLectura) {
  if (!acorde) return null;
  const movido = semitonos ? transposeChordToken(acorde, semitonos) : acorde;
  return deletrear(movido, tonoLectura);
}
