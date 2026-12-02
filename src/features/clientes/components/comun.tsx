import { CalendarClock, Mail, MessageCircle, Phone, Presentation, Users, Footprints, type LucideIcon } from "lucide-react";
import { ESTADOS_CLIENTE, etiqueta, type EstadoCliente, type TipoInteraccion } from "../../../types";
import { formatFecha, hoyISO } from "../../../lib/format";
import { estadoProximaAccion } from "../logic";

export const COLOR_ESTADO: Record<EstadoCliente, { badge: string; punto: string }> = {
  por_contactar: { badge: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300", punto: "bg-zinc-400" },
  contactado: { badge: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300", punto: "bg-sky-500" },
  respondio: { badge: "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-300", punto: "bg-indigo-500" },
  demo_reunion: { badge: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300", punto: "bg-violet-500" },
  presupuesto_enviado: { badge: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300", punto: "bg-amber-500" },
  ganado: { badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300", punto: "bg-emerald-500" },
  perdido: { badge: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300", punto: "bg-rose-500" },
};

export function EstadoBadge({ estado }: { estado: EstadoCliente }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${COLOR_ESTADO[estado].badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${COLOR_ESTADO[estado].punto}`} />
      {etiqueta(ESTADOS_CLIENTE, estado)}
    </span>
  );
}

export const ICONO_INTERACCION: Record<TipoInteraccion, LucideIcon> = {
  visita: Footprints,
  llamada: Phone,
  whatsapp: MessageCircle,
  email: Mail,
  demo: Presentation,
  reunion: Users,
};

/** Próxima acción con la fecha coloreada: rojo si está vencida, ámbar si es hoy. */
export function ProximaAccion({
  accion,
  fecha,
  compacto = false,
}: {
  accion: string | null;
  fecha: string | null;
  compacto?: boolean;
}) {
  if (!accion && !fecha) return <span className="text-zinc-400">—</span>;
  const estado = estadoProximaAccion(fecha, hoyISO());
  const color =
    estado === "vencida"
      ? "text-red-600 dark:text-red-400 font-medium"
      : estado === "hoy"
        ? "text-amber-600 dark:text-amber-400 font-medium"
        : "text-zinc-500 dark:text-zinc-400";
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${compacto ? "text-xs" : "text-sm"}`}>
      <CalendarClock className={`h-3.5 w-3.5 shrink-0 ${color}`} />
      {accion && <span className="truncate">{accion}</span>}
      {fecha && (
        <span className={`shrink-0 ${color}`}>
          {estado === "hoy" ? "hoy" : formatFecha(fecha)}
          {estado === "vencida" && " · vencida"}
        </span>
      )}
    </span>
  );
}
