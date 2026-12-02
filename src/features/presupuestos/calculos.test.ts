import { describe, expect, it } from "vitest";
import { importeLinea, redondear, totalesDeBase, totalesPresupuesto } from "./calculos";
import type { Linea } from "./types";

const linea = (p: Partial<Linea>): Linea => ({
  servicio_id: null,
  concepto: "X",
  cantidad: 1,
  precio_unitario_cent: 0,
  descuento_pct: 0,
  tipo: "unico",
  ...p,
});

describe("redondeo a céntimos", () => {
  it("redondea medio céntimo hacia arriba sin errores de coma flotante", () => {
    expect(redondear(100.5)).toBe(101);
    expect(redondear(100.49)).toBe(100);
    expect(redondear(-100.5)).toBe(-101);
    // 1,005 € × 100 = 100,49999… en coma flotante: debe dar 101 céntimos.
    expect(redondear(1.005 * 100)).toBe(101);
  });
});

describe("importe de línea", () => {
  it("multiplica cantidad por precio", () => {
    expect(importeLinea(linea({ cantidad: 2, precio_unitario_cent: 4500 }))).toBe(9000);
  });
  it("aplica el descuento y redondea por línea", () => {
    // 900 € con 10 % = 810 €
    expect(importeLinea(linea({ precio_unitario_cent: 90000, descuento_pct: 10 }))).toBe(81000);
    // 3 × 33,33 € con 15 % = 84,9915 € → 84,99 €
    expect(importeLinea(linea({ cantidad: 3, precio_unitario_cent: 3333, descuento_pct: 15 }))).toBe(8499);
    // 1,5 h × 45,55 € = 68,325 € → 68,33 €
    expect(importeLinea(linea({ cantidad: 1.5, precio_unitario_cent: 4555 }))).toBe(6833);
  });
  it("100 % de descuento deja la línea a 0", () => {
    expect(importeLinea(linea({ precio_unitario_cent: 20000, descuento_pct: 100 }))).toBe(0);
  });
});

describe("totales", () => {
  it("IVA 21 % sin retención", () => {
    expect(totalesDeBase(90000, 0)).toEqual({
      base_cent: 90000,
      iva_pct: 21,
      iva_cent: 18900,
      retencion_pct: 0,
      retencion_cent: 0,
      total_cent: 108900,
    });
  });
  it("con retención del 15 % y del 7 %", () => {
    expect(totalesDeBase(90000, 15)).toMatchObject({ iva_cent: 18900, retencion_cent: 13500, total_cent: 95400 });
    expect(totalesDeBase(4500, 7)).toMatchObject({ iva_cent: 945, retencion_cent: 315, total_cent: 5130 });
  });
  it("redondea IVA y retención sobre la base", () => {
    // Base 33,33 €: IVA 6,9993 → 7,00; retención 15 % 4,9995 → 5,00
    expect(totalesDeBase(3333, 15)).toMatchObject({ iva_cent: 700, retencion_cent: 500, total_cent: 3533 });
  });

  it("separa el total único y el mensual", () => {
    const t = totalesPresupuesto(
      [
        linea({ concepto: "Web", precio_unitario_cent: 90000, descuento_pct: 10 }),
        linea({ concepto: "Alta tienda online", precio_unitario_cent: 20000 }),
        linea({ concepto: "Mantenimiento", precio_unitario_cent: 4500, tipo: "mensual" }),
        linea({ concepto: "Cuota tienda online", precio_unitario_cent: 5900, tipo: "mensual" }),
      ],
      0,
    );
    expect(t.unico).toMatchObject({ base_cent: 101000, iva_cent: 21210, total_cent: 122210 });
    expect(t.mensual).toMatchObject({ base_cent: 10400, iva_cent: 2184, total_cent: 12584 });
    expect(t.hayUnico && t.hayMensual).toBe(true);
  });

  it("sin líneas de un tipo, ese total es 0", () => {
    const t = totalesPresupuesto([linea({ precio_unitario_cent: 1000 })], 15);
    expect(t.hayMensual).toBe(false);
    expect(t.mensual.total_cent).toBe(0);
  });
});
