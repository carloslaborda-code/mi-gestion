export type EstadoProyecto = "activo" | "en_pausa" | "terminado";

export const ESTADOS_PROYECTO: { valor: EstadoProyecto; etiqueta: string }[] = [
  { valor: "activo", etiqueta: "Activo" },
  { valor: "en_pausa", etiqueta: "En pausa" },
  { valor: "terminado", etiqueta: "Terminado" },
];

export const COLORES_PROYECTO = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6", "#64748b"];

/** Carpeta de un proyecto: de la app (relativa a `archivos/`) o vinculada (ruta completa). «documentos» es el archivo de documentos. */
export interface Carpeta {
  modo: "app" | "externa" | "documentos";
  ruta: string;
}

export interface Proyecto {
  id: number;
  nombre: string;
  cliente_id: number | null;
  estado: EstadoProyecto;
  color: string;
  tipo: string | null;
  descripcion: string | null;
  fecha_inicio: string | null; // "aaaa-mm-dd"
  fecha_entrega: string | null;
  /** Lista JSON (ver `leerLista`). */
  etiquetas: string;
  carpeta_modo: "app" | "externa" | null;
  carpeta_ruta: string | null;
  creado_en: string | null;
  actualizado_en: string | null;
}

export interface ProyectoConCuentas extends Proyecto {
  cliente_nombre: string | null;
  /** Tareas. */
  total: number;
  pendientes: number;
  archivos: number;
}

type Basicos = Pick<Proyecto, "nombre" | "cliente_id" | "estado" | "color">;
/** Lo que se edita en el formulario. La carpeta se cambia aparte. */
export type ProyectoDatos = Basicos & Pick<Proyecto, "tipo" | "descripcion" | "fecha_inicio" | "fecha_entrega"> & { etiquetas: string[] };
export type ProyectoNuevo = Basicos & Partial<ProyectoDatos>;

export const TIPOS_ENLACE = [
  { valor: "web", etiqueta: "Web" },
  { valor: "figma", etiqueta: "Figma" },
  { valor: "github", etiqueta: "GitHub" },
  { valor: "drive", etiqueta: "Drive" },
  { valor: "otro", etiqueta: "Otro" },
] as const;
export type TipoEnlace = (typeof TIPOS_ENLACE)[number]["valor"];

export interface Enlace {
  id: number;
  proyecto_id: number;
  titulo: string;
  url: string;
  tipo: TipoEnlace;
}

/** Archivo o subcarpeta, tal y como está en el disco. */
export interface Entrada {
  nombre: string;
  carpeta: boolean;
  bytes: number;
  /** Milisegundos desde 1970. */
  modificado: number | null;
}

export interface ArchivoEncontrado {
  proyecto_id: number;
  proyecto_nombre: string;
  nombre: string;
  ruta_relativa: string;
}
