import { describe, expect, it } from "vitest";
import { estaCaducado, estadoClienteTras, validarCatalogo, validarPresupuesto, validoHasta } from "./logic";
import type { PresupuestoDatos } from "./types";

describe("validez y caducidad", () => {
  it("calcula la fecha de validez y caduca solo si está enviado", () => {
    const p = { fecha: "2027-01-10", validez_dias: 30 };
    expect(validoHasta(p)).toBe("2027-02-09");
    expect(estaCaducado({ ...p, estado: "enviado" }, "2027-02-09")).toBe(false);
    expect(estaCaducado({ ...p, estado: "enviado" }, "2027-02-10")).toBe(true);
    expect(estaCaducado({ ...p, estado: "borrador" }, "2027-12-31")).toBe(false);
    expect(estaCaducado({ ...p, estado: "aceptado" }, "2027-12-31")).toBe(false);
  });
});

describe("estado del cliente al cambiar el presupuesto", () => {
  it("al enviar, avanza a «Presupuesto enviado» solo si estaba antes", () => {
    expect(estadoClienteTras("contactado", "enviado")).toBe("presupuesto_enviado");
    expect(estadoClienteTras("demo_reunion", "enviado")).toBe("presupuesto_enviado");
    expect(estadoClienteTras("presupuesto_enviado", "enviado")).toBeNull();
    expect(estadoClienteTras("ganado", "enviado")).toBeNull();
    expect(estadoClienteTras("perdido", "enviado")).toBeNull();
  });
  it("al aceptar, el cliente pasa a Ganado", () => {
    expect(estadoClienteTras("presupuesto_enviado", "aceptado")).toBe("ganado");
    expect(estadoClienteTras("perdido", "aceptado")).toBe("ganado");
    expect(estadoClienteTras("ganado", "aceptado")).toBeNull();
  });
  it("rechazar no cambia al cliente", () => {
    expect(estadoClienteTras("presupuesto_enviado", "rechazado")).toBeNull();
  });
});

describe("validación del presupuesto", () => {
  const ok: PresupuestoDatos = {
    cliente_id: 1,
    fecha: "2027-01-10",
    validez_dias: 30,
    retencion_pct: 0,
    notas: null,
    condiciones: null,
    lineas: [{ servicio_id: null, concepto: "Web", cantidad: 1, precio_unitario_cent: 90000, descuento_pct: 0, tipo: "unico" }],
  };
  it("acepta un presupuesto correcto", () => {
    expect(validarPresupuesto(ok)).toEqual({});
  });
  it("detecta errores generales y por línea", () => {
    const e = validarPresupuesto({
      ...ok,
      cliente_id: 0,
      retencion_pct: 10,
      lineas: [
        { ...ok.lineas[0], concepto: " " },
        { ...ok.lineas[0], cantidad: 0 },
        { ...ok.lineas[0], descuento_pct: 120 },
        ok.lineas[0],
      ],
    });
    expect(e.cliente_id).toBeTruthy();
    expect(e.retencion_pct).toBeTruthy();
    expect(Object.keys(e.linea ?? {})).toEqual(["0", "1", "2"]);
  });
  it("exige al menos una línea", () => {
    expect(validarPresupuesto({ ...ok, lineas: [] }).lineas).toBeTruthy();
  });
  it("la fecha debe ser del año del número", () => {
    expect(validarPresupuesto(ok, 2027)).toEqual({});
    expect(validarPresupuesto({ ...ok, fecha: "2028-01-02" }, 2027).fecha).toMatch(/2027/);
  });
});

describe("catálogo desde archivo", () => {
  it("convierte euros a céntimos y valida", () => {
    expect(validarCatalogo({ servicios: [{ nombre: " Web ", precio: 900, tipo: "unico" }] })).toEqual([
      { nombre: "Web", descripcion: null, precio_base_cent: 90000, tipo: "unico", activo: 1 },
    ]);
    expect(() => validarCatalogo({ servicios: [{ nombre: "X", precio: "9", tipo: "unico" }] })).toThrow(/precio/);
    expect(() => validarCatalogo({ servicios: [{ nombre: "X", precio: 9, tipo: "anual" }] })).toThrow(/tipo/);
    expect(() => validarCatalogo({})).toThrow();
  });
});
