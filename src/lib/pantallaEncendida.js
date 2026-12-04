import { useEffect } from "react";

// Que la pantalla no se apague ni entre en reposo (pedido de una iglesia, 2026-12-03: con una diapositiva
// fija, a los 10 minutos la computadora apagaba la pantalla del proyector). Usa el "bloqueo de reposo"
// del navegador (Wake Lock, Chrome/Edge/Safari recientes); donde no existe no hace nada. El navegador lo
// suelta solo cuando la ventana se oculta o se minimiza, así que se vuelve a pedir al regresar y cada
// vez que se suelta. activo=false lo suelta.
export function useMantenerPantallaEncendida(activo = true) {
  useEffect(() => {
    if (!activo || typeof navigator === "undefined" || !navigator.wakeLock?.request) return undefined;
    let lock = null, vivo = true;
    const pedir = () => {
      if (!vivo || document.visibilityState !== "visible" || (lock && !lock.released)) return;
      navigator.wakeLock.request("screen").then((l) => {
        if (!vivo) { l.release?.().catch?.(() => {}); return; }
        lock = l;
        l.addEventListener?.("release", () => { lock = null; setTimeout(pedir, 1000); });
      }).catch(() => {});
    };
    pedir();
    const alVolver = () => { if (document.visibilityState === "visible") pedir(); };
    document.addEventListener("visibilitychange", alVolver);
    // Algunos navegadores lo niegan hasta que alguien toca la página: se vuelve a pedir al primer toque.
    window.addEventListener("pointerdown", pedir);
    window.addEventListener("keydown", pedir);
    return () => {
      vivo = false;
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("pointerdown", pedir);
      window.removeEventListener("keydown", pedir);
      lock?.release?.().catch?.(() => {});
    };
  }, [activo]);
}
