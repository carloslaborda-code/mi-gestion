import { describe, expect, it } from "vitest";
import { diasSemana, esMesValido, finSemana, inicioSemana, limitesMes, mesDe, nombreDia, nombreMes, sumarMeses } from "./fechas";

describe("semanas de lunes a domingo", () => {
  it("calcula el lunes y el domingo", () => {
    // 2 de diciembre de 2026 es miércoles.
    expect(inicioSemana("2026-12-02")).toBe("2026-11-30");
    expect(finSemana("2026-12-02")).toBe("2026-12-06");
    // Un lunes y un domingo son su propio inicio y fin.
    expect(inicioSemana("2026-11-30")).toBe("2026-11-30");
    expect(inicioSemana("2026-12-06")).toBe("2026-11-30");
    // Semana que cruza de año.
    expect(inicioSemana("2027-01-01")).toBe("2026-12-28");
    expect(finSemana("2027-01-01")).toBe("2027-01-03");
  });
  it("lista los 7 días", () => {
    const d = diasSemana("2026-12-02");
    expect(d).toHaveLength(7);
    expect(d[0]).toBe("2026-11-30");
    expect(d[6]).toBe("2026-12-06");
  });
  it("nombra los días", () => {
    expect(nombreDia("2026-12-02")).toBe("miércoles 2");
    expect(nombreDia("2026-12-06")).toBe("domingo 6");
  });
});

describe("meses", () => {
  it("nombra, suma y limita meses", () => {
    expect(nombreMes("2027-01")).toBe("Enero 2027");
    expect(nombreMes("2026-12")).toBe("Diciembre 2026");
    expect(sumarMeses("2026-12", 1)).toBe("2027-01");
    expect(sumarMeses("2027-01", -13)).toBe("2025-12");
    expect(limitesMes("2028-02")).toEqual({ inicio: "2028-02-01", fin: "2028-02-29" });
    expect(mesDe("2027-03-15")).toBe("2027-03");
  });
  it("valida el formato aaaa-mm", () => {
    expect(esMesValido("2027-01")).toBe(true);
    expect(esMesValido("2027-13")).toBe(false);
    expect(esMesValido("2027-1")).toBe(false);
  });
});
