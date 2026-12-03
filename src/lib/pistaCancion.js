// Pista de una canción (pedido de Eldin, 2026-12-03): algunas canciones del culto no las toca la banda
// sino un solista con pista. A la canción se le pone su pista (un MP3 subido o un enlace, también de
// YouTube) y en la consola Multimedia le da play y va pasando la letra por separado.
//
// - Se guarda en la canción: canciones.pista (jsonb) = { url, nombre, autoplay, repetir }.
//   autoplay = arranca sola cuando la canción sale al aire; repetir = en bucle.
// - Suena en la COMPUTADORA DE LA CONSOLA con el mismo reproductor de la música del culto
//   (lib/audioCulto.js). Con YouTube solo se oye: el video se ve pequeñito en la consola y NUNCA sale
//   en la pantalla del público.
// - Al pasar a otra cosa del culto, la pista se baja poco a poco sola.

const RE_YOUTUBE = /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/|music\.youtube\.com\/watch\?(?:[^#]*&)?v=)([A-Za-z0-9_-]{11})/i;

// Id del video de YouTube de un enlace, o null si no es de YouTube.
export function idDeYoutube(url) {
  const m = String(url || "").match(RE_YOUTUBE);
  return m ? m[1] : null;
}

// Segundo en el que empieza un enlace de YouTube con "?t=90" / "&t=1m30s" / "start=90" (0 si no trae).
export function inicioDeYoutube(url) {
  const m = String(url || "").match(/[?&#](?:t|start)=(\d+h)?(\d+m)?(\d+)?s?/i);
  if (!m) return 0;
  const h = parseInt(m[1] || "0", 10), min = parseInt(m[2] || "0", 10), s = parseInt(m[3] || "0", 10);
  return h * 3600 + min * 60 + s;
}

export function esYoutube(url) {
  return !!idDeYoutube(url);
}

// ¿Este enlace sirve como pista? { ok, texto } para avisar al pegarlo.
export function avisoEnlacePista(url) {
  const u = String(url || "").trim();
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) return { ok: false, texto: "Pega un enlace que empiece con https://" };
  if (esYoutube(u)) return { ok: true, texto: "Listo: de YouTube solo se oirá el sonido. La pantalla sigue mostrando la letra." };
  if (/youtu\.?be/i.test(u)) return { ok: false, texto: "Ese enlace de YouTube no trae un video. Abre el video y copia su enlace." };
  if (/spotify\.com|music\.apple|soundcloud\.com/i.test(u)) return { ok: false, texto: "Spotify, Apple Music y SoundCloud no dejan sacar su audio. Usa YouTube o sube el archivo (MP3)." };
  if (/drive\.google\.com/i.test(u)) return { ok: false, texto: "Google Drive no deja reproducir audio fuera de su página. Sube el archivo (MP3) desde tu equipo." };
  return { ok: true, texto: "Listo: se escuchará en la computadora de la consola." };
}

// Deja la pista en su forma guardable (o null si no hay una válida).
export function normalizarPista(p) {
  if (!p || typeof p !== "object") return null;
  const url = String(p.url || "").trim();
  if (!url || !avisoEnlacePista(url)?.ok) return null;
  return { url, nombre: String(p.nombre || "").trim().slice(0, 120), autoplay: !!p.autoplay, repetir: !!p.repetir };
}

// La pista de una canción de la biblioteca, o null.
export function pistaDeCancion(song) {
  return song ? normalizarPista(song.pista) : null;
}

// El elemento del culto al que pertenece una diapositiva de canción: sus ids son "<item>-<parte>-<n>".
export function itemDeDiapositivaCancion(slideId) {
  return String(slideId || "").replace(/-\d+-\d+$/, "") || null;
}

// Clave única de la pista sonando: la misma canción en dos lugares del culto son dos pistas distintas.
export function clavePista(itemId, url) {
  return `pista|${itemId}|${url}`;
}

// "1:05" a partir de segundos.
export function formatoTiempo(seg) {
  const s = Math.max(0, Math.floor(Number(seg) || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}
