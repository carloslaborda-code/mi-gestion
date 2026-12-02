import { describe, expect, it } from "vitest";
import { decodificarTexto, detectarSeparador, generarCsv, parseCsv } from "./csv";

describe("parseCsv", () => {
  it("detecta el separador", () => {
    expect(detectarSeparador("a;b;c\n1;2;3")).toBe(";");
    expect(detectarSeparador("a,b,c")).toBe(",");
    expect(detectarSeparador('"x;y",b,c')).toBe(",");
    expect(detectarSeparador("a\tb")).toBe("\t");
  });

  it("lee comillas, comillas escapadas, saltos de línea y BOM", () => {
    const csv = '\uFEFFnombre;notas\r\n"Bar ""El Puerto""";"línea 1\nlínea 2"\r\nCafé;\r\n';
    expect(parseCsv(csv)).toEqual([
      ["nombre", "notas"],
      ['Bar "El Puerto"', "línea 1\nlínea 2"],
      ["Café", ""],
    ]);
  });

  it("ignora filas vacías y lee la última línea sin salto", () => {
    expect(parseCsv("a,b\n\n,\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

describe("generarCsv", () => {
  it("escapa lo necesario y añade BOM", () => {
    const csv = generarCsv([
      ["Nombre", "Notas"],
      ["Bar; Pepe", 'dice "hola"'],
      ["X", null],
    ]);
    expect(csv).toBe('\uFEFFNombre;Notas\r\n"Bar; Pepe";"dice ""hola"""\r\nX;\r\n');
  });

  it("ida y vuelta conserva los datos", () => {
    const filas = [
      ["a", "b;c", 'd"e'],
      ["1", "línea\nnueva", ""],
    ];
    expect(parseCsv(generarCsv(filas))).toEqual(filas);
  });
});

describe("decodificarTexto", () => {
  it("lee UTF-8 y, si no es válido, Windows-1252", () => {
    expect(decodificarTexto(new TextEncoder().encode("Cafetería"))).toBe("Cafetería");
    // "Cafetería" en Windows-1252: la í es el byte 0xED.
    const cp1252 = new Uint8Array([0x43, 0x61, 0x66, 0x65, 0x74, 0x65, 0x72, 0xed, 0x61]);
    expect(decodificarTexto(cp1252)).toBe("Cafetería");
  });
});
