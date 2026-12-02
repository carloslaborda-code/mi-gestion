import { describe, expect, it } from "vitest";
import {
  eurosACentimos,
  fechaHoraLocal,
  formatEuros,
  formatFecha,
  formatFechaHora,
  parseEuros,
  parseFecha,
  sumarDias,
  toISODate,
} from "./format";

describe("formatEuros", () => {
  it("agrupa miles con punto y usa coma decimal", () => {
    expect(formatEuros(123456)).toBe("1.234,56 €");
    expect(formatEuros(150000)).toBe("1.500,00 €");
    expect(formatEuros(123456789)).toBe("1.234.567,89 €");
  });
  it("formatea importes pequeños, cero y negativos", () => {
    expect(formatEuros(0)).toBe("0,00 €");
    expect(formatEuros(5)).toBe("0,05 €");
    expect(formatEuros(4500)).toBe("45,00 €");
    expect(formatEuros(-123456)).toBe("-1.234,56 €");
  });
  it("muestra un guion si el valor no es un número", () => {
    expect(formatEuros(NaN)).toBe("—");
  });
});

describe("eurosACentimos", () => {
  it("redondea a céntimos", () => {
    expect(eurosACentimos(12.34)).toBe(1234);
    expect(eurosACentimos(1.005)).toBe(101);
    expect(eurosACentimos(0.1 + 0.2)).toBe(30);
  });
});

describe("parseEuros", () => {
  it("acepta formato español y con punto decimal", () => {
    expect(parseEuros("1.234,56")).toBe(123456);
    expect(parseEuros("1234,5")).toBe(123450);
    expect(parseEuros("1234.56")).toBe(123456);
    expect(parseEuros("1.500")).toBe(150000);
    expect(parseEuros("45 €")).toBe(4500);
  });
  it("rechaza textos no válidos", () => {
    expect(parseEuros("")).toBeNull();
    expect(parseEuros("abc")).toBeNull();
    expect(parseEuros("12,345")).toBeNull();
  });
});

describe("fechas", () => {
  it("formatea ISO como dd/mm/aaaa", () => {
    expect(formatFecha("2027-01-05")).toBe("05/01/2027");
    expect(formatFecha("2027-12-31T23:59:00")).toBe("31/12/2027");
    expect(formatFecha(new Date(2027, 1, 3))).toBe("03/02/2027");
    expect(formatFecha(null)).toBe("");
  });
  it("interpreta dd/mm/aaaa y valida fechas imposibles", () => {
    expect(parseFecha("5/1/2027")).toBe("2027-01-05");
    expect(parseFecha("29/02/2028")).toBe("2028-02-29");
    expect(parseFecha("29/02/2027")).toBeNull();
    expect(parseFecha("2027-01-05")).toBeNull();
  });
  it("toISODate usa la hora local", () => {
    expect(toISODate(new Date(2027, 0, 1, 23, 30))).toBe("2027-01-01");
  });
});

describe("fecha y hora", () => {
  it("formatea fecha con hora", () => {
    expect(formatFechaHora("2027-01-05 10:30")).toBe("05/01/2027 10:30");
    expect(formatFechaHora("2027-01-05T09:05:00")).toBe("05/01/2027 09:05");
    expect(formatFechaHora("2027-01-05")).toBe("05/01/2027");
    expect(formatFechaHora(null)).toBe("");
  });
  it("genera la fecha y hora local", () => {
    expect(fechaHoraLocal(new Date(2027, 0, 5, 9, 7))).toBe("2027-01-05 09:07");
  });
  it("suma días cruzando meses y años", () => {
    expect(sumarDias("2027-01-30", 3)).toBe("2027-02-02");
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(sumarDias("2027-03-01", -1)).toBe("2027-02-28");
  });
});
