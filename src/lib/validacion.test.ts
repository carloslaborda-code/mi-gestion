import { describe, expect, it } from "vitest";
import {
  enlaceLlamada,
  enlaceWhatsApp,
  esEmailValido,
  formatTelefono,
  normalizarTelefono,
  normalizarTexto,
  normalizarUrl,
} from "./validacion";

describe("teléfonos españoles", () => {
  it("normaliza formatos habituales a 9 cifras", () => {
    expect(normalizarTelefono("612 345 678")).toBe("612345678");
    expect(normalizarTelefono("+34 612-34-56-78")).toBe("612345678");
    expect(normalizarTelefono("0034612345678")).toBe("612345678");
    expect(normalizarTelefono("34612345678")).toBe("612345678");
    expect(normalizarTelefono("(965) 12.34.56")).toBe("965123456");
  });
  it("rechaza teléfonos no españoles o incompletos", () => {
    expect(normalizarTelefono("12345678")).toBeNull();
    expect(normalizarTelefono("512345678")).toBeNull();
    expect(normalizarTelefono("+44 7911 123456")).toBeNull();
    expect(normalizarTelefono("teléfono")).toBeNull();
  });
  it("formatea en grupos de tres", () => {
    expect(formatTelefono("612345678")).toBe("612 345 678");
    expect(formatTelefono("raro")).toBe("raro");
    expect(formatTelefono(null)).toBe("");
  });
  it("genera enlaces de WhatsApp y llamada", () => {
    expect(enlaceWhatsApp("612 345 678")).toBe("https://wa.me/34612345678");
    expect(enlaceWhatsApp("612345678", "Hola, ¿qué tal?")).toBe(
      "https://wa.me/34612345678?text=Hola%2C%20%C2%BFqu%C3%A9%20tal%3F",
    );
    expect(enlaceWhatsApp("123")).toBeNull();
    expect(enlaceLlamada("965 12 34 56")).toBe("tel:+34965123456");
    expect(enlaceLlamada(null)).toBeNull();
  });
});

describe("otros", () => {
  it("valida emails", () => {
    expect(esEmailValido("hola@bar.es")).toBe(true);
    expect(esEmailValido(" hola@bar.es ")).toBe(true);
    expect(esEmailValido("hola@bar")).toBe(false);
    expect(esEmailValido("hola bar@x.es")).toBe(false);
  });
  it("añade https a las webs", () => {
    expect(normalizarUrl("barpepe.es")).toBe("https://barpepe.es");
    expect(normalizarUrl("http://barpepe.es")).toBe("http://barpepe.es");
    expect(normalizarUrl("  ")).toBeNull();
  });
  it("normaliza texto para buscar", () => {
    expect(normalizarTexto("  Cafetería ÁNGEL ")).toBe("cafeteria angel");
  });
});

describe("NIF e IBAN", () => {
  it("valida DNI, NIE y CIF", async () => {
    const { esNifValido } = await import("./validacion");
    expect(esNifValido("12345678Z")).toBe(true);
    expect(esNifValido("12345678-z")).toBe(true);
    expect(esNifValido("12345678A")).toBe(false);
    expect(esNifValido("X1234567L")).toBe(true);
    expect(esNifValido("Y1234567X")).toBe(true);
    expect(esNifValido("B12345674")).toBe(true);
    expect(esNifValido("B12345675")).toBe(false);
    expect(esNifValido("Q2826000H")).toBe(true);
    expect(esNifValido("hola")).toBe(false);
  });
  it("valida y formatea IBAN", async () => {
    const { esIbanValido, formatIban } = await import("./validacion");
    expect(esIbanValido("ES91 2100 0418 4502 0005 1332")).toBe(true);
    expect(esIbanValido("ES9121000418450200051333")).toBe(false);
    expect(esIbanValido("ES912100041845020005133")).toBe(false);
    expect(esIbanValido("GB82 WEST 1234 5698 7654 32")).toBe(true);
    expect(formatIban("es9121000418450200051332")).toBe("ES91 2100 0418 4502 0005 1332");
  });
});
