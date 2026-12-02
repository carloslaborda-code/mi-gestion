/**
 * Archivos JSON de la carpeta `privado/` (fuera de Git): plan de negocio,
 * catálogo de servicios… Vite los incluye al compilar si existen; si no hay
 * ninguno, la lista queda vacía. Cada módulo se queda con los suyos según
 * su forma (ver `ejemplos/`).
 */
const archivos = import.meta.glob<{ default: unknown }>("/privado/*.json", { eager: true });

export interface ArchivoLocal {
  archivo: string;
  datos: unknown;
}

export const ARCHIVOS_LOCALES: ArchivoLocal[] = Object.entries(archivos).map(([ruta, modulo]) => ({
  archivo: ruta.split("/").pop() ?? ruta,
  datos: modulo.default,
}));

/** Archivos que tienen una clave concreta en la raíz (p. ej. "proyecto" o "servicios"). */
export function archivosCon(clave: string): ArchivoLocal[] {
  return ARCHIVOS_LOCALES.filter((a) => typeof a.datos === "object" && a.datos !== null && clave in a.datos);
}
