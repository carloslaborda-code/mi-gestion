export interface Documento {
  id: number;
  titulo: string;
  categoria: string;
  /** Relativa a `archivos/`: documentos/<categoría>/<nombre>. */
  ruta: string;
  nombre_original: string;
  mime: string;
  bytes: number;
  sha256: string;
  fecha_documento: string; // "aaaa-mm-dd"
  fecha_caducidad: string | null;
  /** 0: no sale en el Panel aunque caduque (por ejemplo, un seguro ya renovado). */
  avisar_caducidad: number;
  /** Lista JSON (ver `leerLista`). */
  etiquetas: string;
  cliente_id: number | null;
  proyecto_id: number | null;
  notas: string | null;
  creado_en: string;
  actualizado_en: string;
}

export interface DocumentoListado extends Documento {
  cliente_nombre: string | null;
  proyecto_nombre: string | null;
}

/** Lo que se edita en el formulario. */
export interface DocumentoDatos {
  titulo: string;
  categoria: string;
  fecha_documento: string;
  fecha_caducidad: string | null;
  avisar_caducidad: boolean;
  etiquetas: string[];
  cliente_id: number | null;
  proyecto_id: number | null;
  notas: string | null;
}

/** Archivo del ordenador que se va a guardar. */
export interface ArchivoNuevo {
  origen: string;
  nombre: string;
  bytes: number;
  sha256: string;
  /** Milisegundos desde 1970. */
  modificado: number | null;
}
