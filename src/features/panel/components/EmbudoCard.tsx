import { ArrowDown } from "lucide-react";
import { Card } from "../../../components/ui";
import { ESTADOS_CLIENTE, etiqueta } from "../../../types";
import type { Embudo } from "../logic";

/**
 * Embudo: la barra mide cuántos clientes han llegado al menos a cada paso
 * (una sola serie, un solo color); a la derecha, cuántos están ahí ahora.
 * Entre pasos, el porcentaje que pasó del anterior.
 */
export function EmbudoCard({ embudo }: { embudo: Embudo }) {
  const max = Math.max(1, embudo.etapas[0]?.alcanzaron ?? 0);

  return (
    <Card>
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Embudo de clientes</h2>
        <span className="text-xs text-zinc-500">{embudo.total} clientes activos</span>
      </div>

      {embudo.total === 0 ? (
        <p className="py-8 text-center text-sm text-zinc-500">Aún no hay clientes.</p>
      ) : (
        <>
          <div className="mb-2 grid grid-cols-[8.5rem_1fr_4.5rem] gap-3 text-[11px] font-medium uppercase tracking-wide text-zinc-400">
            <span>Paso</span>
            <span>Han llegado</span>
            <span className="text-right">Ahora</span>
          </div>
          <ol>
            {embudo.etapas.map((e, k) => (
              <li key={e.estado}>
                {k > 0 && (
                  <div className="grid grid-cols-[8.5rem_1fr_4.5rem] gap-3">
                    <span />
                    <span className="flex items-center gap-1 py-0.5 text-xs text-zinc-500">
                      <ArrowDown className="h-3 w-3" />
                      {e.conversion === null ? "—" : `${Math.round(e.conversion * 100)} % pasan`}
                    </span>
                  </div>
                )}
                <div
                  className="group grid grid-cols-[8.5rem_1fr_4.5rem] items-center gap-3 rounded-md py-1 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                  title={`${etiqueta(ESTADOS_CLIENTE, e.estado)}: ${e.alcanzaron} han llegado, ${e.actuales} están ahora`}
                >
                  <span className="truncate text-sm">{etiqueta(ESTADOS_CLIENTE, e.estado)}</span>
                  <span className="flex items-center gap-2">
                    <span
                      className="h-5 rounded-r bg-marca-500 transition-opacity group-hover:opacity-80"
                      style={{ width: `${(e.alcanzaron / max) * 85}%`, minWidth: e.alcanzaron ? 4 : 0 }}
                    />
                    <span className="text-sm font-medium tabular-nums">{e.alcanzaron}</span>
                  </span>
                  <span className="text-right text-sm tabular-nums text-zinc-600 dark:text-zinc-400">{e.actuales}</span>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-3 border-t border-zinc-100 pt-3 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
            Perdidos: <span className="font-medium tabular-nums">{embudo.perdidos}</span>
            <span className="ml-2 text-xs text-zinc-400">
              (cuentan como llegados hasta el último paso registrado en sus interacciones)
            </span>
          </p>
        </>
      )}
    </Card>
  );
}
