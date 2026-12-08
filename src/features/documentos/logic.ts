/** Lógica de documentos sin UI, disco ni base de datos. */
import { slugify } from "../../lib/archivos";
import { sumarDias, toISODate } from "../../lib/format";
import { normalizarTexto } from "../../lib/validacion";
import { extension, leerLista, mimeVistaPrevia } from "../proyectos/logic";
import type { Carpeta } from "../proyectos/types";
import type { ArchivoNuevo, Documento, DocumentoDatos, DocumentoListado } from "./types";

export const CATEGORIAS_SERIE = [
  "Hacienda",
  "Seguridad Social",
  "Contratos",
  "Clientes",
  "Seguros",
  "Banco",
  "Formación y títulos",
  "Personal",
  "Otros",
];

/** Días de antelación con los que se avisa de una caducidad. */
export const DIAS_AVISO = 30;

// ---------------------------------------------------------------- archivo

export const CARPETA_DOCUMENTOS: Carpeta = { modo: "documentos", ruta: "" };

/** Ruta dentro de la carpeta de documentos. */
export const rutaEnCarpeta = (d: Pick<Documento, "ruta">) => d.ruta.replace(/^documentos\//, "");

/** Windows reserva algunos nombres: «con» no puede ser una carpeta ni un archivo. */
const sinReservados = (s: string) => (/^(con|prn|aux|nul|com\d|lpt\d)$/.test(s) ? `${s}-1` : s);

export const carpetaCategoria = (categoria: string) => sinReservados(slugify(categoria));

/** Nombre en disco: el título limpio y la extensión del original. */
export function nombreEnDisco(titulo: string, original: string): string {
  const ext = extension(original).replace(/[^a-z0-9]/g, "");
  return sinReservados(slugify(titulo, 60)) + (ext && `.${ext}`);
}

const MIME: Record<string, string> = {
  txt: "text/plain",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  xml: "application/xml",
  zip: "application/zip",
};

export const mimeDe = (nombre: string) => mimeVistaPrevia(nombre) ?? MIME[extension(nombre)] ?? "application/octet-stream";

// ---------------------------------------------------------------- formulario

/** "Póliza_coche.pdf" → "Póliza coche". */
export function tituloPropuesto(nombre: string): string {
  const ext = extension(nombre);
  const base = (ext ? nombre.slice(0, -ext.length - 1) : nombre).replace(/[_\s]+/g, " ").trim();
  return base ? base[0].toUpperCase() + base.slice(1) : nombre;
}

/** Fecha que se propone: la última modificación del archivo. */
export const fechaPropuesta = (a: Pick<ArchivoNuevo, "modificado">, hoy: string) => (a.modificado ? toISODate(new Date(a.modificado)) : hoy);

export type ErroresDocumento = Partial<Record<"titulo" | "categoria" | "fecha_documento" | "fecha_caducidad", string>>;

export function validarDocumento(d: Pick<DocumentoDatos, "titulo" | "categoria" | "fecha_documento" | "fecha_caducidad">): ErroresDocumento {
  const e: ErroresDocumento = {};
  if (!d.titulo.trim()) e.titulo = "Pon un título.";
  if (!d.categoria.trim()) e.categoria = "Elige una categoría.";
  if (!d.fecha_documento) e.fecha_documento = "Pon la fecha del documento.";
  else if (d.fecha_caducidad && d.fecha_caducidad < d.fecha_documento) e.fecha_caducidad = "Es anterior a la fecha del documento.";
  return e;
}

// ---------------------------------------------------------------- caducidad

/** El día de la caducidad todavía vale. */
export function estadoCaducidad(d: Pick<Documento, "fecha_caducidad">, hoy: string): "caducado" | "pronto" | null {
  if (!d.fecha_caducidad) return null;
  return d.fecha_caducidad < hoy ? "caducado" : d.fecha_caducidad <= sumarDias(hoy, DIAS_AVISO) ? "pronto" : null;
}

/** Caducados o a punto, sin los que tienen el aviso quitado. Primero el más urgente. */
export function queCaducan<T extends Pick<Documento, "fecha_caducidad" | "avisar_caducidad">>(lista: T[], hoy: string): T[] {
  return lista
    .filter((d) => d.avisar_caducidad && estadoCaducidad(d, hoy))
    .sort((a, b) => a.fecha_caducidad!.localeCompare(b.fecha_caducidad!));
}

// ---------------------------------------------------------------- lista

export type OrdenDocumentos = "recientes" | "titulo" | "caducidad";

export interface FiltrosDocumento {
  texto: string;
  categoria: string;
  anio: string;
  cliente: number | null;
  proyecto: number | null;
}

export const FILTROS_DOCUMENTO: FiltrosDocumento = { texto: "", categoria: "", anio: "", cliente: null, proyecto: null };

/** Busca en título, etiquetas, notas y nombre original, sin mirar mayúsculas ni tildes. */
export function filtrarDocumentos<T extends Documento>(lista: T[], f: FiltrosDocumento): T[] {
  const palabras = normalizarTexto(f.texto).split(/\s+/).filter(Boolean);
  return lista.filter((d) => {
    if (f.categoria && d.categoria !== f.categoria) return false;
    if (f.anio && !d.fecha_documento.startsWith(f.anio)) return false;
    if (f.cliente && d.cliente_id !== f.cliente) return false;
    if (f.proyecto && d.proyecto_id !== f.proyecto) return false;
    if (!palabras.length) return true;
    const t = normalizarTexto([d.titulo, d.nombre_original, d.notas, ...leerLista(d.etiquetas)].join(" "));
    return palabras.every((p) => t.includes(p));
  });
}

const alfabetico = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

export function ordenarDocumentos(lista: DocumentoListado[], orden: OrdenDocumentos): DocumentoListado[] {
  const porTitulo = (a: Documento, b: Documento) => alfabetico.compare(a.titulo, b.titulo);
  return [...lista].sort((a, b) => {
    if (orden === "titulo") return porTitulo(a, b);
    if (orden === "caducidad") {
      // Los que no caducan, al final.
      return (a.fecha_caducidad ?? "9999").localeCompare(b.fecha_caducidad ?? "9999") || porTitulo(a, b);
    }
    return b.fecha_documento.localeCompare(a.fecha_documento) || b.id - a.id;
  });
}

// ---------------------------------------------------------------- categorías

/** Las guardadas y, detrás, las que solo aparecen en algún documento (por ejemplo, tras importar una copia). */
export function todasLasCategorias(guardadas: string[], docs: Pick<Documento, "categoria">[]): string[] {
  return [...new Set([...guardadas, ...docs.map((d) => d.categoria)])];
}

/** Fila del editor. `antes` es el nombre guardado, o null si es nueva. */
export interface FilaCategoria {
  antes: string | null;
  nombre: string;
}

export function errorCategorias(filas: FilaCategoria[]): string | null {
  if (!filas.length) return "Deja al menos una categoría.";
  const vistas = new Set<string>();
  for (const { nombre } of filas) {
    const n = normalizarTexto(nombre);
    if (!n) return "Hay una categoría sin nombre.";
    if (vistas.has(n)) return `«${nombre.trim()}» está repetida.`;
    vistas.add(n);
  }
  return null;
}
