import { Plus } from "lucide-react";
import { mesDe, nombreMes } from "../../../lib/fechas";
import { hoyISO } from "../../../lib/format";
import { agruparPorMes } from "../logic";
import type { Tarea } from "../types";
import { FilaTarea } from "./comun";

export function VistaMes({
  tareas,
  ocultarHechas,
  onAbrir,
  onHecha,
  onNueva,
}: {
  tareas: Tarea[];
  ocultarHechas: boolean;
  onAbrir: (t: Tarea) => void;
  onHecha: (t: Tarea, hecha: boolean) => void;
  onNueva: (mes: string | null) => void;
}) {
  const mesActual = mesDe(hoyISO());
  const grupos = agruparPorMes(tareas, ocultarHechas);

  if (grupos.length === 0)
    return <p className="py-12 text-center text-sm text-zinc-500">No hay tareas{ocultarHechas ? " pendientes" : ""}.</p>;

  return (
    <div className="space-y-6">
      {grupos.map((g) => {
        const actual = g.mes === mesActual;
        const atrasado = g.mes !== null && g.mes < mesActual && g.pendientes > 0;
        return (
          <section
            key={g.mes ?? "sin-mes"}
            className={`rounded-xl border bg-white shadow-sm dark:bg-zinc-900 ${
              actual ? "border-marca-300 dark:border-marca-500/50" : "border-zinc-200 dark:border-zinc-800"
            }`}
          >
            <header className="flex items-center gap-3 border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
              <h2 className="font-semibold">{g.mes ? nombreMes(g.mes) : "Sin mes"}</h2>
              {actual && (
                <span className="rounded-full bg-marca-50 px-2 py-0.5 text-xs font-medium text-marca-700 dark:bg-marca-500/15 dark:text-marca-200">
                  este mes
                </span>
              )}
              {atrasado && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                  con pendientes
                </span>
              )}
              <span className="ml-auto text-xs text-zinc-500">
                {g.pendientes} pendientes · {g.tareas.length - g.pendientes} hechas
              </span>
              <button
                type="button"
                onClick={() => onNueva(g.mes)}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                aria-label={`Nueva tarea en ${g.mes ? nombreMes(g.mes) : "sin mes"}`}
                title="Nueva tarea en este mes"
              >
                <Plus className="h-4 w-4" />
              </button>
            </header>
            <div className="p-1">
              {g.tareas.map((t) => (
                <FilaTarea key={t.id} tarea={t} onAbrir={() => onAbrir(t)} onHecha={(h) => onHecha(t, h)} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
