import { useEffect, useState } from "react";

// Una consulta de CSS como dato ("está acostado", "está de pie"…).
export function useConsulta(consulta) {
  const leer = () => { try { return !!window.matchMedia?.(consulta)?.matches; } catch { return false; } };
  const [si, setSi] = useState(leer);
  useEffect(() => {
    let m = null;
    try { m = window.matchMedia?.(consulta); } catch { m = null; }
    if (!m) return undefined;
    const alCambiar = () => setSi(!!m.matches);
    alCambiar();
    m.addEventListener?.("change", alCambiar);
    return () => m.removeEventListener?.("change", alCambiar);
  }, [consulta]);
  return si;
}
