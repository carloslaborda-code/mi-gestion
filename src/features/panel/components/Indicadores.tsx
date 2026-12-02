import { CircleCheck } from "lucide-react";
import { formatIndicador, type Indicador } from "../logic";

/** Fila de indicadores: valor, objetivo y barra de progreso con la marca del ritmo esperado. */
export function Indicadores({ indicadores }: { indicadores: Indicador[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {indicadores.map((i) => (
        <Tarjeta key={i.clave} i={i} />
      ))}
    </div>
  );
}

function Tarjeta({ i }: { i: Indicador }) {
  const conseguido = i.progreso !== null && i.progreso >= 1;
  const relleno = Math.min(1, i.progreso ?? 0);
  // Lo que "tocaría" llevar a estas alturas del periodo.
  const esperado = i.ritmo !== null ? i.objetivo * i.ritmo : null;
  const redondeo = (v: number) => (i.formato === "euros" ? Math.round(v) : Math.ceil(v));
  const porDetras = esperado !== null && !conseguido && i.valor < redondeo(esperado);

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <h3 className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{i.titulo}</h3>
      <p className="text-xs text-zinc-500">{i.periodo}</p>

      <p className="mt-3 text-2xl font-semibold tracking-tight">{formatIndicador(i, i.valor)}</p>
      <p className="text-xs text-zinc-500">
        {i.objetivo > 0 ? <>de {formatIndicador(i, i.objetivo)}</> : "sin objetivo"}
        {i.progreso !== null && <span className="ml-1">· {Math.round(i.progreso * 100)} %</span>}
      </p>

      {i.objetivo > 0 && (
        <div
          className="relative mt-3 h-2 rounded-full bg-marca-100 dark:bg-marca-500/15"
          role="meter"
          aria-label={`${i.titulo}: ${formatIndicador(i, i.valor)} de ${formatIndicador(i, i.objetivo)}`}
          aria-valuemin={0}
          aria-valuemax={i.objetivo}
          aria-valuenow={i.valor}
        >
          <div
            className={`h-full rounded-full transition-[width] ${conseguido ? "bg-emerald-500" : "bg-marca-500"}`}
            style={{ width: `${relleno * 100}%` }}
          />
          {esperado !== null && !conseguido && (
            <div
              className="absolute -top-1 h-4 w-0.5 rounded-full bg-zinc-500 dark:bg-zinc-400"
              style={{ left: `calc(${Math.min(1, i.ritmo!) * 100}% - 1px)` }}
              title={`A estas alturas tocaría llevar unos ${formatIndicador(i, redondeo(esperado))}`}
            />
          )}
        </div>
      )}

      <p className="mt-2 min-h-4 text-xs">
        {conseguido ? (
          <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
            <CircleCheck className="h-3.5 w-3.5" /> Objetivo conseguido
          </span>
        ) : porDetras ? (
          <span className="text-zinc-500">Tocaría llevar {formatIndicador(i, redondeo(esperado!))}</span>
        ) : esperado !== null && i.objetivo > 0 ? (
          <span className="text-zinc-500">Vas al ritmo</span>
        ) : null}
      </p>
    </section>
  );
}
