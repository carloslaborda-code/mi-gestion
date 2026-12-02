/**
 * Planes en JSON guardados en la carpeta `privado/` (fuera de Git).
 * Vite los incluye al compilar si existen; si no hay ninguno, la lista queda
 * vacía y la app no muestra el botón de cargar plan.
 * Formato: ver `ejemplos/plan-ejemplo.json`.
 */
import { validarPlan } from "./logic";
import type { PlanArchivo } from "./types";

const archivos = import.meta.glob<{ default: unknown }>("/privado/*.json", { eager: true });

export interface PlanLocal {
  archivo: string;
  plan: PlanArchivo | null;
  error: string | null;
}

export const PLANES_LOCALES: PlanLocal[] = Object.entries(archivos).map(([ruta, modulo]) => {
  const archivo = ruta.split("/").pop() ?? ruta;
  try {
    return { archivo, plan: validarPlan(modulo.default), error: null };
  } catch (e) {
    return { archivo, plan: null, error: e instanceof Error ? e.message : String(e) };
  }
});
