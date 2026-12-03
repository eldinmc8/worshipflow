import { describe, it, expect } from "vitest";
import { tituloDuplicado } from "../duplicarEvento.js";

describe("tituloDuplicado", () => {
  it("agrega (1), luego (2)", () => {
    expect(tituloDuplicado("Culto", ["Culto"])).toBe("Culto (1)");
    expect(tituloDuplicado("Culto", ["Culto", "Culto (1)"])).toBe("Culto (2)");
  });
  it("duplicar una copia no repite el paréntesis", () => {
    expect(tituloDuplicado("Culto (1)", ["Culto", "Culto (1)"])).toBe("Culto (2)");
  });
});
