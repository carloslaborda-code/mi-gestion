/** Planes de tareas en `privado/*.json` (los que tienen "proyecto"). Formato: `ejemplos/plan-ejemplo.json`. */
import { archivosCon } from "../../lib/datosLocales";
import { validarPlan } from "./logic";
import type { PlanArchivo } from "./types";

export interface PlanLocal {
  archivo: string;
  plan: PlanArchivo | null;
  error: string | null;
}

export const PLANES_LOCALES: PlanLocal[] = archivosCon("proyecto").map(({ archivo, datos }) => {
  try {
    return { archivo, plan: validarPlan(datos), error: null };
  } catch (e) {
    return { archivo, plan: null, error: e instanceof Error ? e.message : String(e) };
  }
});
