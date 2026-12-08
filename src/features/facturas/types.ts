import type { EstadoFactura } from "../../types";

export const ESTADOS_FACTURA: { valor: EstadoFactura; etiqueta: string }[] = [
  { valor: "borrador", etiqueta: "Borrador" },
  { valor: "pendiente", etiqueta: "Pendiente" },
  { valor: "vencida", etiqueta: "Vencida" },
  { valor: "cobrada", etiqueta: "Cobrada" },
];

/** Tipos de IVA que se pueden elegir (el general es el habitual). */
export const TIPOS_IVA = [21, 10, 4, 0] as const;

/** Una factura pendiente pasa a vencida a los 30 días de su fecha. */
export const DIAS_VENCIMIENTO = 30;

export interface Factura {
  id: number;
  numero: string | null; // null mientras es borrador
  cliente_id: number;
  presupuesto_id: number | null;
  recurrente_id: number | null;
  periodo: string | null; // aaaa-mm, en facturas de cuotas
  fecha: string;
  concepto: string | null;
  base_cent: number;
  iva_pct: number;
  retencion_pct: number;
  total_cent: number;
  estado: EstadoFactura;
  fecha_cobro: string | null;
  creado_en: string | null;
  proyecto_id: number | null;
}

export interface FacturaListado extends Factura {
  cliente_nombre: string;
  presupuesto_numero: string | null;
}

/** Datos editables de una factura (el total se calcula). */
export interface FacturaDatos {
  cliente_id: number;
  fecha: string;
  concepto: string;
  base_cent: number;
  iva_pct: number;
  retencion_pct: number;
  presupuesto_id: number | null;
  recurrente_id: number | null;
  periodo: string | null;
  /** Sin indicar: al crear, el de su presupuesto; al editar, se queda como está. */
  proyecto_id?: number | null;
}

export interface Recurrente {
  id: number;
  cliente_id: number;
  concepto: string;
  importe_mensual_cent: number; // base, sin IVA
  dia_cobro: number; // 1–28
  fecha_inicio: string;
  fecha_fin: string | null;
  activo: number; // 0 | 1
  iva_pct: number;
  retencion_pct: number;
  presupuesto_id: number | null;
  creado_en: string | null;
}

export type RecurrenteDatos = Omit<Recurrente, "id" | "creado_en">;

export interface RecurrenteListado extends Recurrente {
  cliente_nombre: string;
}

/** Una cuota mensual que ya toca cobrar y aún no tiene factura. */
export interface CuotaPendiente {
  recurrente: RecurrenteListado;
  periodo: string; // aaaa-mm
  fecha: string; // día de cobro
}
