import { Check, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { Card } from "../../../components/ui";
import { formatFecha, hoyISO } from "../../../lib/format";
import { mesDe, nombreDia, nombreMes } from "../../../lib/fechas";
import { agendaSemana, type AccionCliente, type ElementoAgenda } from "../logic";
import type { Tarea } from "../types";
import { FilaTarea } from "./comun";

/** "Hoy / Esta semana": tareas con fecha y próximas acciones de clientes juntas. */
export function VistaAgenda({
  tareas,
  acciones,
  onAbrir,
  onHecha,
  onAccionHecha,
}: {
  tareas: Tarea[];
  acciones: AccionCliente[];
  onAbrir: (t: Tarea) => void;
  onHecha: (t: Tarea, hecha: boolean) => void;
  onAccionHecha: (c: AccionCliente) => void;
}) {
  const hoy = hoyISO();
  const ag = agendaSemana(tareas, acciones, hoy);

  const fila = (e: ElementoAgenda, mostrarFecha: boolean) =>
    e.tipo === "tarea" ? (
      <FilaTarea key={`t${e.tarea.id}`} tarea={e.tarea} onAbrir={() => onAbrir(e.tarea)} onHecha={(h) => onHecha(e.tarea, h)} />
    ) : (
      <div key={`c${e.cliente.id}`} className="group flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
          <UserRound className="h-3 w-3" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">{e.cliente.proxima_accion || "Próxima acción"}</p>
          <Link to={`/clientes/${e.cliente.id}`} className="text-xs text-zinc-500 hover:text-marca-600 hover:underline">
            {e.cliente.nombre_negocio}
          </Link>
        </div>
        <button
          type="button"
          onClick={() => onAccionHecha(e.cliente)}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-zinc-500 opacity-0 hover:bg-zinc-100 hover:text-emerald-700 group-hover:opacity-100 dark:hover:bg-zinc-800"
          title="Marcar la próxima acción como hecha (la quita del cliente)"
        >
          <Check className="h-3.5 w-3.5" /> Hecha
        </button>
        {mostrarFecha && (
          <span
            className={`whitespace-nowrap text-xs ${
              e.fecha < hoy ? "font-medium text-red-600 dark:text-red-400" : "text-zinc-500"
            }`}
          >
            {formatFecha(e.fecha)}
          </span>
        )}
      </div>
    );

  const vacioTotal =
    !ag.atrasado.length && !ag.hoy.length && ag.semana.every((d) => !d.elementos.length) && !ag.mesSinFecha.length;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        {ag.atrasado.length > 0 && (
          <Card className="!border-red-200 !p-0 dark:!border-red-500/30">
            <h2 className="border-b border-red-100 px-4 py-3 font-semibold text-red-700 dark:border-red-500/20 dark:text-red-400">
              Atrasado · {ag.atrasado.length}
            </h2>
            <div className="p-1">{ag.atrasado.map((e) => fila(e, true))}</div>
          </Card>
        )}
        <Card className="!p-0">
          <h2 className="border-b border-zinc-100 px-4 py-3 font-semibold dark:border-zinc-800">
            Hoy <span className="ml-1 text-sm font-normal text-zinc-500">{nombreDia(hoy)}</span>
          </h2>
          <div className="p-1">
            {ag.hoy.length ? ag.hoy.map((e) => fila(e, false)) : <p className="px-3 py-4 text-sm text-zinc-500">Nada para hoy.</p>}
          </div>
        </Card>
        {ag.mesSinFecha.length > 0 && (
          <Card className="!p-0">
            <h2 className="border-b border-zinc-100 px-4 py-3 font-semibold dark:border-zinc-800">
              {nombreMes(mesDe(hoy))} <span className="ml-1 text-sm font-normal text-zinc-500">sin fecha concreta</span>
            </h2>
            <div className="p-1">
              {ag.mesSinFecha.map((t) => (
                <FilaTarea key={t.id} tarea={t} onAbrir={() => onAbrir(t)} onHecha={(h) => onHecha(t, h)} />
              ))}
            </div>
          </Card>
        )}
      </div>

      <Card className="!p-0 self-start">
        <h2 className="border-b border-zinc-100 px-4 py-3 font-semibold dark:border-zinc-800">Resto de la semana</h2>
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {ag.semana.length === 0 && <p className="px-4 py-4 text-sm text-zinc-500">Hoy es domingo: la semana termina hoy.</p>}
          {ag.semana.map(({ dia, elementos }) => (
            <div key={dia} className="px-1 py-2">
              <p className="px-3 pb-1 text-xs font-semibold capitalize text-zinc-500">{nombreDia(dia)}</p>
              {elementos.length ? (
                elementos.map((e) => fila(e, false))
              ) : (
                <p className="px-3 text-xs text-zinc-400">—</p>
              )}
            </div>
          ))}
        </div>
      </Card>

      {vacioTotal && (
        <p className="text-sm text-zinc-500 lg:col-span-2">
          No tienes nada con fecha esta semana. Pon fecha límite a tus tareas o próximas acciones a tus clientes para verlas aquí.
        </p>
      )}
    </div>
  );
}
