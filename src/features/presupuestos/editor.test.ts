import { describe, expect, it } from "vitest";
import { aLinea, centimosATexto, desdeLinea, lineaDeServicio, mover, parseNumeroDecimal } from "./editor";

describe("editor de líneas", () => {
  it("interpreta números con coma decimal", () => {
    expect(parseNumeroDecimal("1,5")).toBe(1.5);
    expect(parseNumeroDecimal(" 2 ")).toBe(2);
    expect(parseNumeroDecimal("")).toBeNaN();
    expect(parseNumeroDecimal("dos")).toBeNaN();
  });

  it("muestra los céntimos como texto editable", () => {
    expect(centimosATexto(90000)).toBe("900");
    expect(centimosATexto(4555)).toBe("45,55");
    expect(centimosATexto(123450)).toBe("1234,50");
  });

  it("convierte ida y vuelta sin perder datos", () => {
    const l = { servicio_id: 3, concepto: "Web", cantidad: 1.5, precio_unitario_cent: 4555, descuento_pct: 10, tipo: "mensual" as const };
    expect(aLinea(desdeLinea(l))).toEqual(l);
  });

  it("descuento vacío es 0 y precio no válido queda como NaN", () => {
    const l = aLinea({ clave: 1, servicio_id: null, concepto: "X", cantidad: "1", precio: "abc", descuento: "", tipo: "unico" });
    expect(l.descuento_pct).toBe(0);
    expect(l.precio_unitario_cent).toBeNaN();
  });

  it("crea una línea desde un servicio del catálogo", () => {
    const l = lineaDeServicio({ id: 2, nombre: "Mantenimiento", descripcion: null, precio_base_cent: 4500, tipo: "mensual", activo: 1 });
    expect(aLinea(l)).toEqual({
      servicio_id: 2,
      concepto: "Mantenimiento",
      cantidad: 1,
      precio_unitario_cent: 4500,
      descuento_pct: 0,
      tipo: "mensual",
    });
  });

  it("mueve líneas sin salirse de los bordes", () => {
    expect(mover(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
    expect(mover(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
  });
});
