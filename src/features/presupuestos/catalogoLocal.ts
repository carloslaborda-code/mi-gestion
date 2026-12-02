/** Catálogos de servicios en `privado/*.json` (los que tienen "servicios"). Formato: `ejemplos/catalogo-ejemplo.json`. */
import { archivosCon } from "../../lib/datosLocales";
import { validarCatalogo } from "./logic";
import type { ServicioDatos } from "./types";

export interface CatalogoLocal {
  archivo: string;
  servicios: ServicioDatos[] | null;
  error: string | null;
}

export const CATALOGOS_LOCALES: CatalogoLocal[] = archivosCon("servicios").map(({ archivo, datos }) => {
  try {
    return { archivo, servicios: validarCatalogo(datos), error: null };
  } catch (e) {
    return { archivo, servicios: null, error: e instanceof Error ? e.message : String(e) };
  }
});
