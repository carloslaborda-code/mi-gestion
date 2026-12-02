import type { EstadoFactura } from "../../../types";
import { etiqueta } from "../../../types";
import { ESTADOS_FACTURA } from "../types";

const COLOR: Record<EstadoFactura, { badge: string; punto: string }> = {
  borrador: { badge: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300", punto: "bg-zinc-400" },
  pendiente: { badge: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300", punto: "bg-amber-500" },
  vencida: { badge: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300", punto: "bg-red-500" },
  cobrada: { badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300", punto: "bg-emerald-500" },
};

export function EstadoFacturaBadge({ estado }: { estado: EstadoFactura }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${COLOR[estado].badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${COLOR[estado].punto}`} />
      {etiqueta(ESTADOS_FACTURA, estado)}
    </span>
  );
}

/** Opciones de cliente para los formularios: los no archivados y el ya elegido. */
export function opcionesClientes<T extends { id: number; archivado: number; nombre_negocio: string }>(clientes: T[], actual?: number) {
  return clientes.filter((c) => !c.archivado || c.id === actual);
}
