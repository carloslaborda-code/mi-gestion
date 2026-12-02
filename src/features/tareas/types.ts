import type { EstadoTarea, Prioridad } from "../../types";

export type EstadoProyecto = "activo" | "en_pausa" | "terminado";

export const ESTADOS_PROYECTO: { valor: EstadoProyecto; etiqueta: string }[] = [
  { valor: "activo", etiqueta: "Activo" },
  { valor: "en_pausa", etiqueta: "En pausa" },
  { valor: "terminado", etiqueta: "Terminado" },
];

export const ESTADOS_TAREA: { valor: EstadoTarea; etiqueta: string }[] = [
  { valor: "pendiente", etiqueta: "Pendiente" },
  { valor: "en_curso", etiqueta: "En curso" },
  { valor: "hecha", etiqueta: "Hecha" },
];

export const PRIORIDADES: { valor: Prioridad; etiqueta: string }[] = [
  { valor: "alta", etiqueta: "Alta" },
  { valor: "media", etiqueta: "Media" },
  { valor: "baja", etiqueta: "Baja" },
];

/** Colores para proyectos. */
export const COLORES_PROYECTO = [
  "#6366f1",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#ec4899",
  "#8b5cf6",
  "#64748b",
];

export interface Proyecto {
  id: number;
  nombre: string;
  cliente_id: number | null;
  estado: EstadoProyecto;
  color: string;
}

export interface ProyectoConCuentas extends Proyecto {
  cliente_nombre: string | null;
  total: number;
  pendientes: number;
}

export type ProyectoDatos = Omit<Proyecto, "id">;

export interface Tarea {
  id: number;
  proyecto_id: number;
  cliente_id: number | null;
  titulo: string;
  descripcion: string | null;
  mes: string | null; // "aaaa-mm"
  fecha_limite: string | null; // "aaaa-mm-dd"
  prioridad: Prioridad;
  estado: EstadoTarea;
  orden: number;
  completada_en: string | null;
  creado_en: string | null;
  // Datos unidos para mostrar
  proyecto_nombre: string;
  proyecto_color: string;
  proyecto_estado: EstadoProyecto;
  cliente_nombre: string | null;
}

export type TareaDatos = Pick<
  Tarea,
  "proyecto_id" | "cliente_id" | "titulo" | "descripcion" | "mes" | "fecha_limite" | "prioridad" | "estado"
>;

/** Formato del archivo de plan (Importar plan…, ver ejemplos/plan-ejemplo.json). */
export interface PlanArchivo {
  proyecto: { nombre: string; color?: string };
  tareas: { mes: string; titulo: string; prioridad?: Prioridad; descripcion?: string }[];
}
