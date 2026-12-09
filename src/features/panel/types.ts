import type { Documento } from "../documentos/types";
import type { EstadoCliente, EstadoFactura, EstadoPresupuesto, TipoInteraccion } from "../../types";
import type { Cliente } from "../clientes/types";
import type { Proyecto } from "../proyectos/types";
import type { Tarea } from "../tareas/types";

export interface Objetivos {
  objetivo_contactos_semana: number;
  objetivo_demos_semana: number;
  objetivo_presupuestos_mes: number;
  objetivo_facturacion_mes_cent: number;
  objetivo_mrr_cent: number;
}

export interface InteraccionPanel {
  id: number;
  cliente_id: number;
  cliente_nombre: string;
  fecha: string;
  tipo: TipoInteraccion;
  estado_cliente: EstadoCliente | null;
}

export interface PresupuestoPanel {
  id: number;
  numero: string;
  cliente_id: number;
  fecha: string;
  estado: EstadoPresupuesto;
  /** Fecha y hora de envío; los presupuestos anteriores a la Fase 4 no la tienen. */
  enviado_en: string | null;
}

export interface FacturaPanel {
  id: number;
  numero: string | null; // null en borradores
  cliente_id: number;
  cliente_nombre: string;
  fecha: string;
  base_cent: number;
  total_cent: number;
  estado: EstadoFactura;
}

export interface RecurrentePanel {
  importe_mensual_cent: number;
  activo: number;
  fecha_inicio: string;
  fecha_fin: string | null;
}

export type DocumentoPanel = Pick<Documento, "id" | "titulo" | "categoria" | "fecha_caducidad" | "avisar_caducidad">;

export type ProyectoPanel = Pick<Proyecto, "id" | "nombre" | "color" | "estado" | "fecha_entrega"> & { cliente_nombre: string | null };

/** Todo lo que necesita el panel, leído de la base de datos de una vez. */
export interface DatosPanel {
  objetivos: Objetivos;
  clientes: Cliente[];
  interacciones: InteraccionPanel[];
  presupuestos: PresupuestoPanel[];
  facturas: FacturaPanel[];
  recurrentes: RecurrentePanel[];
  tareas: Tarea[];
  /** Documentos con fecha de caducidad. */
  documentos: DocumentoPanel[];
  /** Proyectos con fecha de entrega. */
  proyectos: ProyectoPanel[];
}
