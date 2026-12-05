import { describe, it, expect } from "vitest";
import { clavesDeOrden } from "../clavesNota.js";

describe("clavesDeOrden: notas por aparición", () => {
  it("una parte que aparece una sola vez conserva su clave de siempre", () => {
    expect(clavesDeOrden(["V1", "C"]).map((x) => x.clave)).toEqual(["V1", "C"]);
  });

  it("cada repetición tiene su propia clave (el coro después de V1 no es el de después de V2)", () => {
    const r = clavesDeOrden(["V1", "C", "V2", "C"]);
    expect(r.map((x) => x.clave)).toEqual(["V1", "C", "V2", "C@2"]);
    expect(r[1].clave).not.toBe(r[3].clave);
    expect(r[3]).toEqual({ clave: "C@2", parte: "C", vez: 2 });
  });

  it("la primera aparición conserva la clave, así las notas ya guardadas no se pierden", () => {
    const r = clavesDeOrden(["C", "V1", "C", "C"]);
    expect(r[0].clave).toBe("C");
    expect(r.map((x) => x.clave)).toEqual(["C", "V1", "C@2", "C@3"]);
  });

  it("orden vacío o sin definir no revienta", () => {
    expect(clavesDeOrden([])).toEqual([]);
    expect(clavesDeOrden()).toEqual([]);
  });
});
