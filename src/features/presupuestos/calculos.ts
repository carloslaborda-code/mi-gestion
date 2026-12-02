/**
 * Cálculo de importes de presupuestos (y, más adelante, facturas).
 * Todo en céntimos enteros. Reglas:
 *   - Importe de línea = cantidad × precio × (1 − descuento), redondeado a céntimos.
 *   - Base = suma de líneas. IVA y retención se calculan sobre la base y se redondean.
 *   - Total = base + IVA − retención.
 *   - Las líneas de pago único y las mensuales se calculan por separado.
 */
import type { TipoCobro } from "../../types";
import { IVA_GENERAL, type Linea } from "./types";

/** Redondeo a céntimos, "half up" y sin errores de coma flotante (1,005 → 1,01). */
export function redondear(cent: number): number {
  return Math.sign(cent) * Math.round(Math.abs(cent) + 1e-9);
}

export function importeLinea(l: Pick<Linea, "cantidad" | "precio_unitario_cent" | "descuento_pct">): number {
  return redondear((l.cantidad * l.precio_unitario_cent * (100 - l.descuento_pct)) / 100);
}

export interface Totales {
  base_cent: number;
  iva_pct: number;
  iva_cent: number;
  retencion_pct: number;
  retencion_cent: number;
  total_cent: number;
}

export function totalesDeBase(base_cent: number, retencion_pct: number, iva_pct = IVA_GENERAL): Totales {
  const iva_cent = redondear((base_cent * iva_pct) / 100);
  const retencion_cent = redondear((base_cent * retencion_pct) / 100);
  return { base_cent, iva_pct, iva_cent, retencion_pct, retencion_cent, total_cent: base_cent + iva_cent - retencion_cent };
}

export function totalesDe(lineas: Linea[], tipo: TipoCobro, retencion_pct: number, iva_pct = IVA_GENERAL): Totales {
  const base = lineas.filter((l) => l.tipo === tipo).reduce((s, l) => s + importeLinea(l), 0);
  return totalesDeBase(base, retencion_pct, iva_pct);
}

export interface TotalesPresupuesto {
  unico: Totales;
  mensual: Totales;
  hayUnico: boolean;
  hayMensual: boolean;
}

export function totalesPresupuesto(lineas: Linea[], retencion_pct: number, iva_pct = IVA_GENERAL): TotalesPresupuesto {
  return {
    unico: totalesDe(lineas, "unico", retencion_pct, iva_pct),
    mensual: totalesDe(lineas, "mensual", retencion_pct, iva_pct),
    hayUnico: lineas.some((l) => l.tipo === "unico"),
    hayMensual: lineas.some((l) => l.tipo === "mensual"),
  };
}
