/** Importar un plan de tareas desde un .json elegido por el usuario. Formato: `ejemplos/plan-ejemplo.json`. */
import { abrirJson } from "../../lib/abrirJson";
import { cargarPlan } from "./api";
import { validarPlan } from "./logic";
import type { PlanArchivo } from "./types";

/** Pide el archivo, lo valida y crea el proyecto con sus tareas. Devuelve null si se cancela. */
export async function importarPlan(): Promise<PlanArchivo | null> {
  const json = await abrirJson("Importar plan de tareas");
  if (!json) return null;
  let plan: PlanArchivo;
  try {
    plan = validarPlan(json.datos);
  } catch (e) {
    throw new Error(`«${json.archivo}» no es un plan válido: ${e instanceof Error ? e.message : String(e)}`);
  }
  await cargarPlan(plan);
  return plan;
}
