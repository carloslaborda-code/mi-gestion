import { useState, type DragEvent } from "react";
import { Link2 } from "lucide-react";
import type { EstadoTarea } from "../../../types";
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
  const [arrastrando, setArrastrando] = useState<number | null>(null);
  const [destino, setDestino] = useState<Destino | null>(null);

  const terminar = () => {
    setArrastrando(null);
    setDestino(null);
  };

  const soltar = (e: DragEvent) => {
    e.preventDefault();
    if (arrastrando !== null && destino) onMover(arrastrando, destino.estado, destino.antesDe);
    terminar();
  };

  return (
    <div className="grid grid-cols-3 gap-4">
      {ESTADOS_TAREA.map(({ valor, etiqueta }) => {
        const columna = columnaKanban(tareas, valor);
        const marcar = (antesDe: number | null) => {
          if (destino?.estado !== valor || destino.antesDe !== antesDe) setDestino({ estado: valor, antesDe });
        };
        const linea = (antesDe: number | null) =>
          arrastrando !== null && destino?.estado === valor && destino.antesDe === antesDe ? (
            <div className="h-0.5 rounded bg-marca-500" />
          ) : null;

        return (
          <section
            key={valor}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              // Sobre el hueco de la columna (no sobre una tarjeta): al final.
              if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.huecoColumna) marcar(null);
            }}
            onDrop={soltar}
            className={`flex min-h-64 flex-col rounded-xl border p-2 transition-colors ${
              arrastrando !== null && destino?.estado === valor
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
            <div className="flex flex-1 flex-col gap-2" data-hueco-columna="1">
              {columna.map((t, i) => (
                <div key={t.id} className="flex flex-col gap-2">
                  {linea(t.id)}
                  <article
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", String(t.id));
                      setArrastrando(t.id);
                    }}
                    onDragEnd={terminar}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const r = e.currentTarget.getBoundingClientRect();
                      const arriba = e.clientY < r.top + r.height / 2;
                      marcar(arriba ? t.id : (columna[i + 1]?.id ?? null));
                    }}
                    onClick={() => onAbrir(t)}
                    className={`cursor-grab rounded-lg border border-zinc-200 bg-white p-3 shadow-sm transition hover:border-zinc-300 hover:shadow active:cursor-grabbing dark:border-zinc-700 dark:bg-zinc-800 dark:hover:border-zinc-600 ${
                      arrastrando === t.id ? "opacity-40" : ""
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
              <div className="min-h-8 flex-1" data-hueco-columna="1" />
            </div>
          </section>
        );
      })}
    </div>
  );
}
