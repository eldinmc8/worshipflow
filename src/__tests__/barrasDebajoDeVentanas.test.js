import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

// Las barras de arriba (días de prueba, reto, beneficio) tapaban la X del control remoto, de "Nuevo evento" y del
// Modo Predicar, y al querer cerrar se tocaba "Ver planes" (2026-12-22). Ninguna ventana puede quedar debajo de ellas.
const leer = (f) => readFileSync(`src/${f}`, "utf8");
const CAPA = Number(/export const CAPA_BARRAS = (\d+);/.exec(leer("pantallas/compartido.jsx"))[1]);

describe("las barras de arriba quedan debajo de las ventanas", () => {
  it("las tres barras usan la misma altura", () => {
    for (const f of ["components/PruebaPlan.jsx", "components/RetoDiciembre.jsx", "PrototipoWorshipFlow.jsx"]) expect(leer(f)).toMatch(/position: "sticky", top: 0, zIndex: CAPA_BARRAS/);
  });
  it.each(["components/ControlRemoto.jsx", "components/AsistentePasos.jsx", "components/ModoPredicar.jsx", "components/BosquejoWizard.jsx", "components/Finanzas.jsx", "pantallas/compartido.jsx"])("%s se abre encima", (f) => {
    const alturas = [...leer(f).matchAll(/position: "fixed", inset: 0[^}]*?zIndex: ?(\d+)/g)].map((m) => Number(m[1]));
    expect(alturas.length).toBeGreaterThan(0);
    alturas.forEach((z) => expect(z).toBeGreaterThan(CAPA));
  });
  it("las pantallas completas del teléfono dejan libre la hora y la batería", () => {
    for (const f of ["components/ControlRemoto.jsx", "components/AsistentePasos.jsx", "components/ModoPredicar.jsx"]) expect(leer(f)).toMatch(/env\(safe-area-inset-top\)/);
  });
});
