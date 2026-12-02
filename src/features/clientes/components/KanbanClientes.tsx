import { useState, type DragEvent } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin } from "lucide-react";
import { ESTADOS_CLIENTE, SECTORES, etiqueta, type EstadoCliente } from "../../../types";
import { formatEuros } from "../../../lib/format";
import { agruparPorEstado } from "../logic";
import type { Cliente } from "../types";
import { COLOR_ESTADO, ProximaAccion } from "./comun";

/** Embudo en columnas. Arrastra una tarjeta a otra columna para cambiar su estado. */
export function KanbanClientes({
  clientes,
  onMover,
}: {
  clientes: Cliente[];
  onMover: (cliente: Cliente, estado: EstadoCliente) => void;
}) {
  const navigate = useNavigate();
  const grupos = agruparPorEstado(clientes);
  const [arrastrando, setArrastrando] = useState<Cliente | null>(null);
  const [sobre, setSobre] = useState<EstadoCliente | null>(null);

  const soltar = (e: DragEvent, estado: EstadoCliente) => {
    e.preventDefault();
    setSobre(null);
    const c = arrastrando;
    setArrastrando(null);
    if (c && c.estado !== estado) onMover(c, estado);
  };

  return (
    <div className="flex gap-3 overflow-x-auto pb-4">
      {ESTADOS_CLIENTE.map(({ valor, etiqueta: nombre }) => {
        const lista = grupos.get(valor) ?? [];
        const total = lista.reduce((s, c) => s + c.valor_estimado_cent, 0);
        const destino = sobre === valor && arrastrando?.estado !== valor;
        return (
          <section
            key={valor}
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (sobre !== valor) setSobre(valor);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setSobre(null);
            }}
            onDrop={(e) => soltar(e, valor)}
            className={`flex w-64 shrink-0 flex-col rounded-xl border p-2 transition-colors ${
              destino
                ? "border-marca-400 bg-marca-50 dark:border-marca-500/60 dark:bg-marca-500/10"
                : "border-zinc-200 bg-zinc-100/70 dark:border-zinc-800 dark:bg-zinc-900/50"
            }`}
          >
            <header className="mb-2 flex items-center gap-2 px-1.5 pt-1">
              <span className={`h-2 w-2 rounded-full ${COLOR_ESTADO[valor].punto}`} />
              <h3 className="flex-1 truncate text-sm font-semibold">{nombre}</h3>
              <span className="rounded-full bg-white px-2 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                {lista.length}
              </span>
            </header>
            {total > 0 && <p className="mb-2 px-1.5 text-xs text-zinc-500">{formatEuros(total)}</p>}

            <div className="flex min-h-24 flex-1 flex-col gap-2">
              {lista.map((c) => (
                <article
                  key={c.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", String(c.id));
                    setArrastrando(c);
                  }}
                  onDragEnd={() => {
                    setArrastrando(null);
                    setSobre(null);
                  }}
                  onClick={() => navigate(`/clientes/${c.id}`)}
                  className={`cursor-grab rounded-lg border border-zinc-200 bg-white p-3 shadow-sm transition hover:border-zinc-300 hover:shadow active:cursor-grabbing dark:border-zinc-700 dark:bg-zinc-800 dark:hover:border-zinc-600 ${
                    arrastrando?.id === c.id ? "opacity-40" : ""
                  } ${c.archivado ? "opacity-55" : ""}`}
                >
                  <p className="truncate text-sm font-medium">{c.nombre_negocio}</p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-zinc-500">
                    {etiqueta(SECTORES, c.sector)}
                    {c.zona && (
                      <>
                        <MapPin className="ml-1 h-3 w-3 shrink-0" />
                        <span className="truncate">{c.zona}</span>
                      </>
                    )}
                  </p>
                  {(c.proxima_accion || c.fecha_proxima_accion) && (
                    <div className="mt-2 flex">
                      <ProximaAccion accion={c.proxima_accion} fecha={c.fecha_proxima_accion} compacto />
                    </div>
                  )}
                  {c.valor_estimado_cent > 0 && (
                    <p className="mt-1.5 text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
                      {formatEuros(c.valor_estimado_cent)}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
