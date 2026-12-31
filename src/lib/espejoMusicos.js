import { useCallback, useEffect, useMemo, useRef } from "react";
import { supabase } from "./supabaseClient.js";

// Modo espejo (Eldin, 2026-12-10): mientras alguien dirige a los músicos, cuando arrastra la pantalla a
// los que se unieron se les mueve igual. No se copia "cuántos píxeles bajó" (cada celular tiene otro
// tamaño) sino el punto de lectura: en qué aparición del orden va (idx) y qué tanto de ella (frac, 0-1).
// Viaja por un canal de Realtime aparte (broadcast, sin base de datos), en vivo y en ensayos.

const limitar = (x, a, b) => Math.min(b, Math.max(a, x));

// rects: [{ top, height }] de cada aparición del orden, en coordenadas de la ventana. lineaY: la línea de
// lectura (arriba de lo que se ve). Devuelve { idx, frac } o null si no hay partes.
export function puntoDeLectura(rects, lineaY) {
  const validos = rects.map((r, i) => (r ? { ...r, i } : null)).filter(Boolean);
  if (!validos.length) return null;
  let elegido = validos[0];
  for (const r of validos) { if (r.top <= lineaY) elegido = r; else break; }
  const frac = elegido.height > 0 ? limitar((lineaY - elegido.top) / elegido.height, 0, 1) : 0;
  return { idx: elegido.i, frac: Math.round(frac * 1000) / 1000 };
}

// Cuánto hay que desplazar (positivo = bajar) para que el punto { idx, frac } quede en la línea de lectura.
export function desplazamientoPara(rects, punto, lineaY) {
  const r = punto && rects[punto.idx];
  if (!r) return 0;
  return r.top + limitar(punto.frac || 0, 0, 1) * r.height - lineaY;
}

// El ancestro que de verdad hace scroll (o la página entera).
export function contenedorDeScroll(el) {
  let p = el?.parentElement;
  while (p && p !== document.body && p !== document.documentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight) return p;
    p = p.parentElement;
  }
  return document.scrollingElement || document.documentElement;
}

// Canal del espejo: vive en el componente principal (no en la canción) para no abrir y cerrar el canal
// cada vez que se pasa de canción. Por el mismo canal viajan los acordes en vivo (evento "acorde",
// src/lib/acordesEnVivo.js); el último que pasó se guarda aquí para que una canción recién abierta lo
// muestre de una vez, sin esperar la siguiente repetición.
export function useEspejo(canal) {
  const canalRef = useRef(null);
  const oyentesRef = useRef(new Set());
  const oyentesAcordeRef = useRef(new Set());
  const ultimoAcordeRef = useRef(null);
  useEffect(() => {
    ultimoAcordeRef.current = null;
    if (!canal) return undefined;
    const ch = supabase.channel(canal, { config: { broadcast: { self: false } } });
    ch.on("broadcast", { event: "pos" }, ({ payload }) => oyentesRef.current.forEach((fn) => fn(payload)));
    ch.on("broadcast", { event: "acorde" }, ({ payload }) => {
      ultimoAcordeRef.current = { payload, recibidoEn: Date.now() };
      oyentesAcordeRef.current.forEach((fn) => fn(payload));
    });
    ch.subscribe();
    canalRef.current = ch;
    return () => { supabase.removeChannel(ch); if (canalRef.current === ch) canalRef.current = null; };
  }, [canal]);
  const enviar = useCallback((payload) => { canalRef.current?.send({ type: "broadcast", event: "pos", payload }); }, []);
  const escuchar = useCallback((fn) => { oyentesRef.current.add(fn); return () => oyentesRef.current.delete(fn); }, []);
  const enviarAcorde = useCallback((payload) => {
    ultimoAcordeRef.current = { payload, recibidoEn: Date.now() };
    canalRef.current?.send({ type: "broadcast", event: "acorde", payload });
  }, []);
  const escucharAcorde = useCallback((fn) => { oyentesAcordeRef.current.add(fn); return () => oyentesAcordeRef.current.delete(fn); }, []);
  const ultimoAcorde = useCallback(() => ultimoAcordeRef.current, []);
  return useMemo(() => (canal ? { enviar, escuchar, enviarAcorde, escucharAcorde, ultimoAcorde } : null), [canal, enviar, escuchar, enviarAcorde, escucharAcorde, ultimoAcorde]);
}
