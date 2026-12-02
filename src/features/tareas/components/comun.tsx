import { Check, Link2 } from "lucide-react";
import { Link } from "react-router-dom";
import type { EstadoTarea, Prioridad } from "../../../types";
import { formatFecha, hoyISO } from "../../../lib/format";
import { nombreMes } from "../../../lib/fechas";
import { tareaVencida } from "../logic";
import type { Tarea } from "../types";

const COLOR_PRIORIDAD: Record<Prioridad, string> = {
  alta: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  media: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
  baja: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300",
};

export function PrioridadBadge({ prioridad }: { prioridad: Prioridad }) {
  if (prioridad === "media") return null;
  return (
    <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${COLOR_PRIORIDAD[prioridad]}`}>
      {prioridad}
    </span>
  );
}

export function ProyectoTag({ nombre, color }: { nombre: string; color: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="truncate">{nombre}</span>
    </span>
  );
}

export function FechaLimite({ tarea }: { tarea: Pick<Tarea, "estado" | "fecha_limite"> }) {
  if (!tarea.fecha_limite) return null;
  const hoy = hoyISO();
  const vencida = tareaVencida(tarea, hoy);
  const esHoy = tarea.fecha_limite === hoy && tarea.estado !== "hecha";
  return (
    <span
      className={`whitespace-nowrap text-xs ${
        vencida ? "font-medium text-red-600 dark:text-red-400" : esHoy ? "font-medium text-amber-600 dark:text-amber-400" : "text-zinc-500"
      }`}
    >
      {esHoy ? "hoy" : formatFecha(tarea.fecha_limite)}
      {vencida && " · vencida"}
    </span>
  );
}

/** Casilla para marcar una tarea como hecha (o devolverla a pendiente). */
export function CasillaHecha({ estado, onCambio }: { estado: EstadoTarea; onCambio: (hecha: boolean) => void }) {
  const hecha = estado === "hecha";
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={hecha}
      aria-label={hecha ? "Marcar como pendiente" : "Marcar como hecha"}
      onClick={(e) => {
        e.stopPropagation();
        onCambio(!hecha);
      }}
      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
        hecha
          ? "border-emerald-500 bg-emerald-500 text-white"
          : estado === "en_curso"
            ? "border-marca-500 bg-marca-50 hover:bg-marca-100 dark:bg-marca-500/15"
            : "border-zinc-300 hover:border-emerald-500 dark:border-zinc-600"
      }`}
    >
      {hecha && <Check className="h-3 w-3" strokeWidth={3} />}
    </button>
  );
}

/** Fila de tarea para listas (vista por mes y agenda). */
export function FilaTarea({
  tarea,
  onAbrir,
  onHecha,
  mostrarMes = false,
}: {
  tarea: Tarea;
  onAbrir: () => void;
  onHecha: (hecha: boolean) => void;
  mostrarMes?: boolean;
}) {
  const hecha = tarea.estado === "hecha";
  return (
    <div
      onClick={onAbrir}
      className="group flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
    >
      <CasillaHecha estado={tarea.estado} onCambio={onHecha} />
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm ${hecha ? "text-zinc-400 line-through" : ""}`}>
          {tarea.titulo}
          {tarea.estado === "en_curso" && (
            <span className="ml-2 rounded bg-marca-50 px-1.5 py-0.5 text-[10px] font-medium text-marca-700 dark:bg-marca-500/15 dark:text-marca-200">
              en curso
            </span>
          )}
        </p>
        <div className="mt-0.5 flex items-center gap-3">
          <ProyectoTag nombre={tarea.proyecto_nombre} color={tarea.proyecto_color} />
          {tarea.cliente_id && tarea.cliente_nombre && (
            <Link
              to={`/clientes/${tarea.cliente_id}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 truncate text-xs text-zinc-500 hover:text-marca-600 hover:underline"
            >
              <Link2 className="h-3 w-3" />
              {tarea.cliente_nombre}
            </Link>
          )}
          {mostrarMes && tarea.mes && <span className="text-xs text-zinc-400">{nombreMes(tarea.mes)}</span>}
        </div>
      </div>
      <PrioridadBadge prioridad={tarea.prioridad} />
      <FechaLimite tarea={tarea} />
    </div>
  );
}
