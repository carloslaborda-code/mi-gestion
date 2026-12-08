import type { EstadoTarea, Prioridad } from "../../types";
import type { EstadoProyecto } from "../proyectos/types";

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
