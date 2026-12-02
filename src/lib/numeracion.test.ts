import { describe, expect, it } from "vitest";
import { esUltimoNumero, formatNumero, huecos, parseNumero, siguienteNumero } from "./numeracion";

describe("numeración correlativa por año", () => {
  it("formatea y lee números", () => {
    expect(formatNumero("P", 2027, 1)).toBe("P-2027-001");
    expect(formatNumero("F", 2027, 1234)).toBe("F-2027-1234");
    expect(parseNumero("P-2027-042")).toEqual({ serie: "P", anio: 2027, n: 42 });
    expect(parseNumero("P-27-1")).toBeNull();
  });

  it("empieza en 001 y sigue al mayor del año, por serie", () => {
    expect(siguienteNumero([], "P", 2027)).toBe("P-2027-001");
    const usados = ["P-2026-007", "P-2027-001", "P-2027-002", "F-2027-009"];
    expect(siguienteNumero(usados, "P", 2027)).toBe("P-2027-003");
    expect(siguienteNumero(usados, "P", 2026)).toBe("P-2026-008");
    expect(siguienteNumero(usados, "F", 2027)).toBe("F-2027-010");
    expect(siguienteNumero(usados, "P", 2028)).toBe("P-2028-001");
  });

  it("supera el 999 sin repetir", () => {
    expect(siguienteNumero(["P-2027-999"], "P", 2027)).toBe("P-2027-1000");
  });

  it("solo el último del año se puede borrar sin dejar hueco", () => {
    const usados = ["P-2027-001", "P-2027-002", "P-2028-001"];
    expect(esUltimoNumero("P-2027-002", usados)).toBe(true);
    expect(esUltimoNumero("P-2027-001", usados)).toBe(false);
    expect(esUltimoNumero("P-2028-001", usados)).toBe(true);
  });

  it("detecta huecos", () => {
    expect(huecos(["P-2027-001", "P-2027-003", "P-2027-004"], "P", 2027)).toEqual(["P-2027-002"]);
    expect(huecos([], "P", 2027)).toEqual([]);
  });
});
