import type { EstadoPresupuesto, TipoCobro } from "../../../types";
import { etiqueta } from "../../../types";
import { ESTADOS_PRESUPUESTO } from "../types";

const COLOR: Record<EstadoPresupuesto, { badge: string; punto: string }> = {
  borrador: { badge: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300", punto: "bg-zinc-400" },
  enviado: { badge: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300", punto: "bg-amber-500" },
  aceptado: { badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300", punto: "bg-emerald-500" },
  rechazado: { badge: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300", punto: "bg-rose-500" },
  caducado: { badge: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400", punto: "bg-zinc-300 dark:bg-zinc-600" },
};

export function EstadoPresupuestoBadge({ estado }: { estado: EstadoPresupuesto }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${COLOR[estado].badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${COLOR[estado].punto}`} />
      {etiqueta(ESTADOS_PRESUPUESTO, estado)}
    </span>
  );
}

export const TIPOS_COBRO: { valor: TipoCobro; etiqueta: string }[] = [
  { valor: "unico", etiqueta: "Pago único" },
  { valor: "mensual", etiqueta: "Mensual" },
];

export function TipoBadge({ tipo }: { tipo: TipoCobro }) {
  return tipo === "mensual" ? (
    <span className="rounded bg-marca-50 px-1.5 py-0.5 text-xs font-medium text-marca-700 dark:bg-marca-500/15 dark:text-marca-100">
      /mes
    </span>
  ) : (
    <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">único</span>
  );
}
