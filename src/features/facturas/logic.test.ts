import { describe, expect, it } from "vitest";
import {
  cuotasPendientes,
  estadoCobro,
  facturaDeCuota,
  facturaDePresupuesto,
  recurrenteDePresupuesto,
  serieMensual,
  totalFactura,
  validarFactura,
  validarRecurrente,
} from "./logic";
import type { FacturaDatos, RecurrenteListado } from "./types";
import type { Linea, Presupuesto } from "../presupuestos/types";

const rec = (p: Partial<RecurrenteListado> = {}): RecurrenteListado => ({
  id: 1,
  cliente_id: 1,
  cliente_nombre: "Bar Pepe",
  concepto: "Mantenimiento web",
  importe_mensual_cent: 4500,
  dia_cobro: 5,
  fecha_inicio: "2027-01-10",
  fecha_fin: null,
  activo: 1,
  iva_pct: 21,
  retencion_pct: 0,
  presupuesto_id: null,
  creado_en: null,
  ...p,
});

describe("cobro y vencimiento", () => {
  it("una pendiente vence a los 30 días", () => {
    expect(estadoCobro({ estado: "pendiente", fecha: "2027-01-01" }, "2027-01-31")).toBe("pendiente");
    expect(estadoCobro({ estado: "pendiente", fecha: "2027-01-01" }, "2027-02-01")).toBe("vencida");
  });
  it("una vencida vuelve a pendiente si se corrige la fecha; borradores y cobradas no cambian", () => {
    expect(estadoCobro({ estado: "vencida", fecha: "2027-03-01" }, "2027-03-05")).toBe("pendiente");
    expect(estadoCobro({ estado: "cobrada", fecha: "2020-01-01" }, "2027-03-05")).toBe("cobrada");
    expect(estadoCobro({ estado: "borrador", fecha: "2020-01-01" }, "2027-03-05")).toBe("borrador");
  });
  it("total = base + IVA − retención", () => {
    expect(totalFactura({ base_cent: 90000, iva_pct: 21, retencion_pct: 15 })).toBe(95400);
    expect(totalFactura({ base_cent: 4500, iva_pct: 21, retencion_pct: 0 })).toBe(5445);
  });
});

describe("validación", () => {
  const ok: FacturaDatos = {
    cliente_id: 1,
    fecha: "2027-02-01",
    concepto: "Web",
    base_cent: 90000,
    iva_pct: 21,
    retencion_pct: 0,
    presupuesto_id: null,
    recurrente_id: null,
    periodo: null,
  };
  it("factura correcta y errores", () => {
    expect(validarFactura(ok)).toEqual({});
    const e = validarFactura({ ...ok, cliente_id: 0, concepto: " ", base_cent: 0, iva_pct: 7, retencion_pct: 10 });
    expect(Object.keys(e).sort()).toEqual(["base_cent", "cliente_id", "concepto", "iva_pct", "retencion_pct"]);
    expect(validarFactura({ ...ok, fecha: "2028-01-01" }, 2027).fecha).toMatch(/2027/);
  });
  it("recurrente: día de cobro 1–28 y fin posterior al inicio", () => {
    expect(validarRecurrente(rec())).toEqual({});
    expect(validarRecurrente(rec({ dia_cobro: 31 })).dia_cobro).toBeTruthy();
    expect(validarRecurrente(rec({ fecha_fin: "2026-12-31" })).fecha_fin).toBeTruthy();
  });
});

describe("cuotas pendientes", () => {
  it("la primera cuota es el primer día de cobro desde el inicio, y solo las ya vencidas", () => {
    // Inicio el 10/01 con cobro el día 5: la primera cuota es el 05/02.
    const c = cuotasPendientes([rec()], [], "2027-04-04");
    expect(c.map((x) => x.periodo)).toEqual(["2027-02", "2027-03"]);
    expect(c[0].fecha).toBe("2027-02-05");
    expect(cuotasPendientes([rec()], [], "2027-04-05").map((x) => x.periodo)).toEqual(["2027-02", "2027-03", "2027-04"]);
  });
  it("omite las ya facturadas, las inactivas y las posteriores al fin", () => {
    const facturadas = [{ recurrente_id: 1, periodo: "2027-02" }];
    expect(cuotasPendientes([rec()], facturadas, "2027-03-10").map((x) => x.periodo)).toEqual(["2027-03"]);
    expect(cuotasPendientes([rec({ activo: 0 })], [], "2027-03-10")).toEqual([]);
    expect(cuotasPendientes([rec({ fecha_fin: "2027-02-28" })], [], "2027-06-10").map((x) => x.periodo)).toEqual(["2027-02"]);
  });
  it("genera el borrador de la cuota con el mes en el concepto", () => {
    const [c] = cuotasPendientes([rec({ retencion_pct: 15 })], [], "2027-02-05");
    expect(facturaDeCuota(c)).toMatchObject({
      fecha: "2027-02-05",
      concepto: "Mantenimiento web · Febrero 2027",
      base_cent: 4500,
      retencion_pct: 15,
      recurrente_id: 1,
      periodo: "2027-02",
    });
  });
});

describe("desde un presupuesto aceptado", () => {
  const p: Presupuesto = {
    id: 7,
    numero: "P-2027-001",
    cliente_id: 3,
    fecha: "2027-01-10",
    validez_dias: 30,
    estado: "aceptado",
    retencion_pct: 15,
    iva_pct: 21,
    notas: null,
    condiciones: null,
    enviado_en: null,
    creado_en: null,
    plantilla_id: null,
    portada_imagen_ruta: null,
    intro: null,
    paginas_json: null, proyecto_id: null,
  };
  const l = (concepto: string, cent: number, tipo: Linea["tipo"], descuento_pct = 0): Linea => ({
    servicio_id: null,
    concepto,
    cantidad: 1,
    precio_unitario_cent: cent,
    descuento_pct,
    tipo,
  });
  const lineas = [l("Web", 90000, "unico", 10), l("Alta tienda online", 20000, "unico"), l("Mantenimiento", 4500, "mensual"), l("Cuota tienda online", 5900, "mensual")];

  it("la factura recoge solo la parte única", () => {
    expect(facturaDePresupuesto(p, lineas, "2027-01-31")).toMatchObject({
      cliente_id: 3,
      fecha: "2027-01-31",
      concepto: "Web\nAlta tienda online",
      base_cent: 101000,
      retencion_pct: 15,
      presupuesto_id: 7,
    });
  });
  it("la recurrente recoge la parte mensual", () => {
    expect(recurrenteDePresupuesto(p, lineas, "2027-01-31")).toMatchObject({
      concepto: "Mantenimiento + Cuota tienda online",
      importe_mensual_cent: 10400,
      dia_cobro: 28,
      fecha_inicio: "2027-01-31",
      presupuesto_id: 7,
    });
  });
  it("sin líneas de un tipo no hay nada que crear", () => {
    expect(facturaDePresupuesto(p, [lineas[2]], "2027-01-31")).toBeNull();
    expect(recurrenteDePresupuesto(p, [lineas[0]], "2027-01-31")).toBeNull();
  });
});

describe("serie mensual para la gráfica", () => {
  it("suma la base emitida por mes y el MRR vigente", () => {
    const s = serieMensual(
      [
        { fecha: "2027-02-03", base_cent: 90000, estado: "cobrada" },
        { fecha: "2027-03-01", base_cent: 4500, estado: "pendiente" },
        { fecha: "2027-03-02", base_cent: 9999, estado: "borrador" },
      ],
      [
        { importe_mensual_cent: 4500, fecha_inicio: "2027-02-10", fecha_fin: null, activo: 1 },
        { importe_mensual_cent: 5900, fecha_inicio: "2027-01-01", fecha_fin: "2027-02-15", activo: 0 },
        { importe_mensual_cent: 1000, fecha_inicio: "2026-01-01", fecha_fin: null, activo: 0 },
      ],
      "2027-03-15",
      3,
    );
    expect(s).toEqual([
      { mes: "2027-01", facturacion_cent: 0, mrr_cent: 5900 },
      { mes: "2027-02", facturacion_cent: 90000, mrr_cent: 4500 },
      { mes: "2027-03", facturacion_cent: 4500, mrr_cent: 4500 },
    ]);
  });
});
