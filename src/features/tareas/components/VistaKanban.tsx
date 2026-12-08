import { Link2 } from "lucide-react";
import type { EstadoTarea } from "../../../types";
import { useArrastre } from "../../../lib/arrastre";
import { nombreMes } from "../../../lib/fechas";
import { columnaKanban } from "../logic";
import { ESTADOS_TAREA, type Tarea } from "../types";
import { FechaLimite, PrioridadBadge, ProyectoTag } from "./comun";

interface Destino {
  estado: EstadoTarea;
  antesDe: number | null;
}

/** Kanban de tareas: arrastra entre columnas o dentro de una para reordenar. */
export function VistaKanban({
  tareas,
  onAbrir,
  onMover,
}: {
  tareas: Tarea[];
  onAbrir: (t: Tarea) => void;
  onMover: (id: number, estado: EstadoTarea, antesDe: number | null) => void;
}) {
  const { arrastrado, destino, iniciar } = useArrastre<number, Destino>({
    destinoEn: (bajo, { clientY }) => {
      const estado = bajo.closest<HTMLElement>("[data-columna]")?.dataset.columna as EstadoTarea | undefined;
      if (!estado) return null;
      const tarjeta = bajo.closest<HTMLElement>("[data-tarea]");
      // Sobre el hueco de la columna (no sobre una tarjeta): al final.
      if (!tarjeta) return { estado, antesDe: null };
      const columna = columnaKanban(tareas, estado);
      const i = columna.findIndex((t) => t.id === Number(tarjeta.dataset.tarea));
      const r = tarjeta.getBoundingClientRect();
      return { estado, antesDe: columna[clientY < r.top + r.height / 2 ? i : i + 1]?.id ?? null };
    },
    onSoltar: (id, d) => onMover(id, d.estado, d.antesDe),
  });

  return (
    <div className="grid grid-cols-3 gap-4">
      {ESTADOS_TAREA.map(({ valor, etiqueta }) => {
        const columna = columnaKanban(tareas, valor);
        const linea = (antesDe: number | null) =>
          destino?.estado === valor && destino.antesDe === antesDe ? (
            <div className="h-0.5 rounded bg-marca-500" />
          ) : null;

        return (
          <section
            key={valor}
            data-columna={valor}
            className={`flex min-h-64 flex-col rounded-xl border p-2 transition-colors ${
              destino?.estado === valor
                ? "border-marca-400 bg-marca-50/60 dark:border-marca-500/60 dark:bg-marca-500/5"
                : "border-zinc-200 bg-zinc-100/70 dark:border-zinc-800 dark:bg-zinc-900/50"
            }`}
          >
            <header className="mb-2 flex items-center justify-between px-1.5 pt-1">
              <h3 className="text-sm font-semibold">{etiqueta}</h3>
              <span className="rounded-full bg-white px-2 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                {columna.length}
              </span>
            </header>
            <div className="flex flex-1 flex-col gap-2">
              {columna.map((t) => (
                <div key={t.id} className="flex flex-col gap-2">
                  {linea(t.id)}
                  <article
                    data-tarea={t.id}
                    onPointerDown={(e) => iniciar(e, t.id)}
                    onClick={() => onAbrir(t)}
                    className={`cursor-grab rounded-lg border border-zinc-200 bg-white p-3 shadow-sm transition hover:border-zinc-300 hover:shadow active:cursor-grabbing dark:border-zinc-700 dark:bg-zinc-800 dark:hover:border-zinc-600 ${
                      arrastrado === t.id ? "opacity-40" : ""
                    }`}
                  >
                    <p className={`text-sm ${t.estado === "hecha" ? "text-zinc-400 line-through" : "font-medium"}`}>{t.titulo}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <ProyectoTag nombre={t.proyecto_nombre} color={t.proyecto_color} />
                      {t.cliente_nombre && (
                        <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                          <Link2 className="h-3 w-3" />
                          {t.cliente_nombre}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <PrioridadBadge prioridad={t.prioridad} />
                      {t.mes && !t.fecha_limite && <span className="text-xs text-zinc-400">{nombreMes(t.mes)}</span>}
                      <FechaLimite tarea={t} />
                    </div>
                  </article>
                </div>
              ))}
              {linea(null)}
              <div className="min-h-8 flex-1" />
            </div>
          </section>
        );
      })}
    </div>
  );
}
