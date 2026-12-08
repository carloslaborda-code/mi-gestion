import type { EstadoPresupuesto, TipoCobro } from "../../types";

export const ESTADOS_PRESUPUESTO: { valor: EstadoPresupuesto; etiqueta: string }[] = [
  { valor: "borrador", etiqueta: "Borrador" },
  { valor: "enviado", etiqueta: "Enviado" },
  { valor: "aceptado", etiqueta: "Aceptado" },
  { valor: "rechazado", etiqueta: "Rechazado" },
  { valor: "caducado", etiqueta: "Caducado" },
];

export const RETENCIONES = [0, 7, 15] as const;
export type Retencion = (typeof RETENCIONES)[number];
export const IVA_GENERAL = 21;

export interface Servicio {
  id: number;
  nombre: string;
  descripcion: string | null;
  precio_base_cent: number;
  tipo: TipoCobro;
  activo: number; // 0 | 1
}

export type ServicioDatos = Omit<Servicio, "id">;

export interface Presupuesto {
  id: number;
  numero: string;
  cliente_id: number;
  fecha: string;
  validez_dias: number;
  estado: EstadoPresupuesto;
  retencion_pct: number;
  iva_pct: number;
  notas: string | null;
  condiciones: string | null;
  enviado_en: string | null;
  creado_en: string | null;
  /** Plantilla de diseño del PDF; null = la predeterminada. */
  plantilla_id: number | null;
  /** Imagen propia para la portada, relativa a `archivos/`. */
  portada_imagen_ruta: string | null;
  /** Texto antes de la tabla. Admite variables. */
  intro: string | null;
  /** Hojas opcionales que cambian respecto a la plantilla (ver diseno/paginas.ts). */
  paginas_json: string | null;
  proyecto_id: number | null;
}

/** Línea tal y como se edita y se calcula (sin ids de base de datos). */
export interface Linea {
  servicio_id: number | null;
  concepto: string;
  cantidad: number;
  precio_unitario_cent: number;
  descuento_pct: number;
  tipo: TipoCobro;
}

export interface LineaGuardada extends Linea {
  id: number;
  presupuesto_id: number;
  orden: number;
}

/** Lo que se guarda al crear o editar un presupuesto. */
export interface PresupuestoDatos {
  cliente_id: number;
  fecha: string;
  validez_dias: number;
  retencion_pct: number;
  notas: string | null;
  condiciones: string | null;
  plantilla_id?: number | null;
  portada_imagen_ruta?: string | null;
  intro?: string | null;
  paginas_json?: string | null;
  /** Sin indicar: al editar, se queda como está. */
  proyecto_id?: number | null;
  lineas: Linea[];
}

export interface PresupuestoListado extends Presupuesto {
  cliente_nombre: string;
  total_unico_cent: number;
  total_mensual_cent: number;
}

/** Formato del archivo de catálogo (Importar catálogo…, ver ejemplos/catalogo-ejemplo.json). Precio en euros. */
export interface CatalogoArchivo {
  servicios: { nombre: string; descripcion?: string; precio: number; tipo: TipoCobro }[];
}
