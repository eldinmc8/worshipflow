// El marco de la app en el aspecto nuevo (Eldin, 2026-12-22): el encabezado de arriba y el título grande de cada pestaña
// son una sola pieza de luz. Aquí va lo que hay que medir para eso; los colores y el movimiento están en src/aspecto.css.
import { useEffect, useLayoutEffect } from "react";

// - --wf-ancho-area: el ancho real del área que se desplaza (sin la barra de desplazamiento). Con eso el título grande
//   (.wf-hero) llega de lado a lado aunque la pestaña tenga márgenes. No se usa vw: con la letra "Grande" la app va con
//   aumento y vw se pasaría de la pantalla.
// - data-bajado en el encabezado: cuando el título grande ya se fue por arriba, su nombre sube al encabezado.
export function useCabezaViva(areaRef, cabezaRef, { activo, clave }) {
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area || !activo) return undefined;
    const medir = () => {
      area.style.setProperty("--wf-ancho-area", `${area.clientWidth}px`);
      area.style.setProperty("--wf-alto-area", `${area.clientHeight}px`); // columnas que se quedan a la vista (.wf-estante)
    };
    medir();
    if (typeof ResizeObserver !== "function") { window.addEventListener("resize", medir); return () => window.removeEventListener("resize", medir); }
    const ro = new ResizeObserver(medir);
    ro.observe(area);
    return () => ro.disconnect();
  }, [areaRef, activo, clave]);

  useEffect(() => {
    const area = areaRef.current, cabeza = cabezaRef.current;
    if (!area || !cabeza || !activo) return undefined;
    let pedido = 0;
    const revisar = () => {
      pedido = 0;
      const titulo = area.querySelector(".wf-hero h1");
      const paso = titulo ? titulo.getBoundingClientRect().bottom < cabeza.getBoundingClientRect().bottom - 8 : area.scrollTop > 60;
      if (paso !== cabeza.hasAttribute("data-bajado")) cabeza.toggleAttribute("data-bajado", paso);
    };
    const alBajar = () => { if (!pedido) pedido = requestAnimationFrame(revisar); };
    area.addEventListener("scroll", alBajar, { passive: true });
    revisar();
    return () => { area.removeEventListener("scroll", alBajar); cancelAnimationFrame(pedido); };
  }, [areaRef, cabezaRef, activo, clave]);
}
