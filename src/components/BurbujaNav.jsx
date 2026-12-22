import { useLayoutEffect, useRef } from "react";

// La burbuja naranja de la barra de abajo (aspecto nuevo): una sola que se desliza hasta la pestaña que se toca. Mide el
// botón que tiene aria-current="page", así sirve con cualquier cantidad de pestañas, con la letra grande y en computadora.
export default function BurbujaNav({ activa }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const burbuja = ref.current;
    const isla = burbuja?.parentElement;
    if (!isla) return undefined;
    const acomodar = () => {
      const boton = isla.querySelector('[aria-current="page"]');
      burbuja.style.opacity = boton ? "1" : "0";
      if (!boton) return;
      burbuja.style.width = `${boton.offsetWidth}px`;
      burbuja.style.transform = `translateX(${boton.offsetLeft}px)`;
      // La primera vez aparece ya en su lugar; desde ahí, se desliza.
      if (!burbuja.hasAttribute("data-lista")) { void burbuja.offsetWidth; burbuja.setAttribute("data-lista", ""); }
    };
    acomodar();
    if (typeof ResizeObserver !== "function") return undefined;
    const ro = new ResizeObserver(acomodar);
    ro.observe(isla);
    return () => ro.disconnect();
  }, [activa]);
  return <span ref={ref} className="wf-burbuja" aria-hidden="true" />;
}
