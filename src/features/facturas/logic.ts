/** Reglas de facturas, cuotas recurrentes y la gráfica de facturación y MRR (sin UI ni SQL). */
import { limitesMes, mesDe, nombreMes, sumarMeses } from "../../lib/fechas";
import { sumarDias } from "../../lib/format";
import type { EstadoFactura } from "../../types";
import { totalesDeBase, totalesPresupuesto } from "../presupuestos/calculos";
import type { Linea, Presupuesto } from "../presupuestos/types";
import { RETENCIONES } from "../presupuestos/types";
import {
  DIAS_VENCIMIENTO,
  TIPOS_IVA,
  type CuotaPendiente,
  type Factura,
  type FacturaDatos,
  type RecurrenteDatos,
  type RecurrenteListado,
} from "./types";

export function totalFactura(d: Pick<FacturaDatos, "base_cent" | "iva_pct" | "retencion_pct">): number {
  return totalesDeBase(d.base_cent, d.retencion_pct, d.iva_pct).total_cent;
}

/** Fecha a partir de la cual una factura pendiente está vencida. */
export function venceEl(fecha: string): string {
  return sumarDias(fecha, DIAS_VENCIMIENTO);
}

/**
 * Estado que debe tener una factura hoy: las pendientes pasan a vencidas
 * a los 30 días, y vuelven a pendientes si se corrige la fecha.
 */
export function estadoCobro(f: Pick<Factura, "estado" | "fecha">, hoy: string): EstadoFactura {
  if (f.estado !== "pendiente" && f.estado !== "vencida") return f.estado;
  return venceEl(f.fecha) < hoy ? "vencida" : "pendiente";
}

/** Un borrador se edita libremente; una emitida mantiene el año de su número. */
export function esBorrador(f: Pick<Factura, "estado">): boolean {
  return f.estado === "borrador";
}

// ---------------------------------------------------------------- validación

export type ErroresFactura = Partial<Record<"cliente_id" | "fecha" | "concepto" | "base_cent" | "iva_pct" | "retencion_pct", string>>;

export function validarFactura(d: FacturaDatos, anioNumero?: number): ErroresFactura {
  const e: ErroresFactura = {};
  if (!d.cliente_id) e.cliente_id = "Elige un cliente.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha)) e.fecha = "Fecha no válida.";
  else if (anioNumero && Number(d.fecha.slice(0, 4)) !== anioNumero)
    e.fecha = `La fecha debe ser de ${anioNumero}, el año de su número.`;
  if (!d.concepto.trim()) e.concepto = "Escribe el concepto.";
  if (!Number.isInteger(d.base_cent) || d.base_cent <= 0) e.base_cent = "La base debe ser mayor que 0.";
  if (!(TIPOS_IVA as readonly number[]).includes(d.iva_pct)) e.iva_pct = "IVA no válido.";
  if (!(RETENCIONES as readonly number[]).includes(d.retencion_pct)) e.retencion_pct = "Retención no válida.";
  return e;
}

export type ErroresRecurrente = Partial<Record<"cliente_id" | "concepto" | "importe_mensual_cent" | "dia_cobro" | "fecha_inicio" | "fecha_fin", string>>;

export function validarRecurrente(d: RecurrenteDatos): ErroresRecurrente {
  const e: ErroresRecurrente = {};
  if (!d.cliente_id) e.cliente_id = "Elige un cliente.";
  if (!d.concepto.trim()) e.concepto = "Escribe el concepto.";
  if (!Number.isInteger(d.importe_mensual_cent) || d.importe_mensual_cent <= 0) e.importe_mensual_cent = "El importe debe ser mayor que 0.";
  if (!Number.isInteger(d.dia_cobro) || d.dia_cobro < 1 || d.dia_cobro > 28) e.dia_cobro = "Elige un día del 1 al 28.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha_inicio)) e.fecha_inicio = "Fecha no válida.";
  if (d.fecha_fin && !/^\d{4}-\d{2}-\d{2}$/.test(d.fecha_fin)) e.fecha_fin = "Fecha no válida.";
  else if (d.fecha_fin && d.fecha_fin < d.fecha_inicio) e.fecha_fin = "No puede ser anterior al inicio.";
  return e;
}

// ---------------------------------------------------------------- cuotas

/** Día de cobro de una cuota en un mes: "2027-03" + 5 → "2027-03-05". */
export function fechaCuota(periodo: string, dia: number): string {
  return `${periodo}-${String(dia).padStart(2, "0")}`;
}

/**
 * Cuotas que ya toca cobrar (su día de cobro es hoy o antes) y aún no tienen factura.
 * La primera cuota es la del primer día de cobro igual o posterior al inicio.
 */
export function cuotasPendientes(
  recurrentes: RecurrenteListado[],
  facturadas: { recurrente_id: number | null; periodo: string | null }[],
  hoy: string,
): CuotaPendiente[] {
  const hechas = new Set(facturadas.filter((f) => f.recurrente_id && f.periodo).map((f) => `${f.recurrente_id}|${f.periodo}`));
  const res: CuotaPendiente[] = [];
  for (const r of recurrentes) {
    if (!r.activo) continue;
    for (let periodo = mesDe(r.fecha_inicio); periodo <= mesDe(hoy); periodo = sumarMeses(periodo, 1)) {
      const fecha = fechaCuota(periodo, r.dia_cobro);
      if (fecha < r.fecha_inicio) continue;
      if (fecha > hoy) break;
      if (r.fecha_fin && fecha > r.fecha_fin) break;
      if (!hechas.has(`${r.id}|${periodo}`)) res.push({ recurrente: r, periodo, fecha });
    }
  }
  return res.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.recurrente.cliente_nombre.localeCompare(b.recurrente.cliente_nombre));
}

/** Borrador de factura para una cuota. */
export function facturaDeCuota(c: CuotaPendiente): FacturaDatos {
  return {
    cliente_id: c.recurrente.cliente_id,
    fecha: c.fecha,
    concepto: `${c.recurrente.concepto} · ${nombreMes(c.periodo)}`,
    base_cent: c.recurrente.importe_mensual_cent,
    iva_pct: c.recurrente.iva_pct,
    retencion_pct: c.recurrente.retencion_pct,
    presupuesto_id: c.recurrente.presupuesto_id,
    recurrente_id: c.recurrente.id,
    periodo: c.periodo,
  };
}

// ---------------------------------------------------------------- desde un presupuesto

/** Factura con la parte de pago único de un presupuesto aceptado. */
export function facturaDePresupuesto(p: Presupuesto, lineas: Linea[], hoy: string): FacturaDatos | null {
  const unicas = lineas.filter((l) => l.tipo === "unico");
  if (!unicas.length) return null;
  const t = totalesPresupuesto(lineas, p.retencion_pct, p.iva_pct);
  return {
    cliente_id: p.cliente_id,
    fecha: hoy,
    concepto: unicas.map((l) => l.concepto.trim()).join("\n"),
    proyecto_id: p.proyecto_id,
    base_cent: t.unico.base_cent,
    iva_pct: p.iva_pct,
    retencion_pct: p.retencion_pct,
    presupuesto_id: p.id,
    recurrente_id: null,
    periodo: null,
  };
}

/** Cuota recurrente con la parte mensual de un presupuesto aceptado. */
export function recurrenteDePresupuesto(p: Presupuesto, lineas: Linea[], hoy: string): RecurrenteDatos | null {
  const mensuales = lineas.filter((l) => l.tipo === "mensual");
  if (!mensuales.length) return null;
  const t = totalesPresupuesto(lineas, p.retencion_pct, p.iva_pct);
  return {
    cliente_id: p.cliente_id,
    concepto: mensuales.map((l) => l.concepto.trim()).join(" + "),
    importe_mensual_cent: t.mensual.base_cent,
    dia_cobro: Math.min(Number(hoy.slice(8, 10)), 28),
    fecha_inicio: hoy,
    fecha_fin: null,
    activo: 1,
    iva_pct: p.iva_pct,
    retencion_pct: p.retencion_pct,
    presupuesto_id: p.id,
  };
}

// ---------------------------------------------------------------- gráfica

export interface MesGrafica {
  mes: string; // aaaa-mm
  facturacion_cent: number; // base de las facturas emitidas con fecha en el mes
  mrr_cent: number; // cuotas vigentes al final del mes (o hoy, en el mes en curso)
}

/** Facturación y MRR de los últimos `n` meses, del más antiguo al actual. */
export function serieMensual(
  facturas: Pick<Factura, "fecha" | "base_cent" | "estado">[],
  recurrentes: { importe_mensual_cent: number; fecha_inicio: string; fecha_fin: string | null; activo: number }[],
  hoy: string,
  n = 12,
): MesGrafica[] {
  const actual = mesDe(hoy);
  const meses = Array.from({ length: n }, (_, i) => sumarMeses(actual, i - (n - 1)));
  return meses.map((mes) => {
    const { inicio, fin } = limitesMes(mes);
    const corte = mes === actual ? hoy : fin;
    const facturacion_cent = facturas
      .filter((f) => f.estado !== "borrador" && f.fecha.slice(0, 10) >= inicio && f.fecha.slice(0, 10) <= fin)
      .reduce((s, f) => s + f.base_cent, 0);
    const mrr_cent = recurrentes
      // Las desactivadas sin fecha de fin no se pueden situar en el tiempo: solo cuentan si siguen activas.
      .filter((r) => r.fecha_inicio.slice(0, 10) <= corte && (r.fecha_fin ? r.fecha_fin.slice(0, 10) >= corte : !!r.activo))
      .reduce((s, r) => s + r.importe_mensual_cent, 0);
    return { mes, facturacion_cent, mrr_cent };
  });
}
