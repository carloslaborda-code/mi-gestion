import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CircleAlert } from "lucide-react";
import { Card } from "../../../components/ui";
import { formatEuros, formatFecha } from "../../../lib/format";
import type { Cliente } from "../../clientes/types";
import { CasillaHecha, ProyectoTag } from "../../tareas/components/comun";
import type { Tarea } from "../../tareas/types";
import type { Cobro } from "../logic";
import type { DocumentoPanel, ProyectoPanel } from "../types";

function Lista({ titulo, total, enlace, children }: { titulo: string; total: number; enlace?: { a: string; texto: string }; children: ReactNode }) {
  return (
    <Card className="!p-0">
      <header className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
        <h2 className="font-semibold">
          {titulo}
          {total > 0 && <span className="ml-2 text-sm font-normal text-zinc-500">{total}</span>}
        </h2>
        {enlace && (
          <Link to={enlace.a} className="text-xs text-marca-600 hover:underline dark:text-marca-300">
            {enlace.texto}
          </Link>
        )}
      </header>
      <div className="max-h-80 overflow-y-auto p-1">{children}</div>
    </Card>
  );
}

const Vacio = ({ texto }: { texto: string }) => <p className="px-3 py-5 text-center text-sm text-zinc-500">{texto}</p>;

export function AccionesLista({ clientes, hoy }: { clientes: Cliente[]; hoy: string }) {
  const navigate = useNavigate();
  return (
    <Lista titulo="Próximas acciones" total={clientes.length} enlace={{ a: "/clientes", texto: "Clientes" }}>
      {clientes.length === 0 ? (
        <Vacio texto="Ninguna vencida ni para hoy." />
      ) : (
        clientes.map((c) => {
          const vencida = c.fecha_proxima_accion!.slice(0, 10) < hoy;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => navigate(`/clientes/${c.id}`)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{c.proxima_accion || "Próxima acción"}</p>
                <p className="truncate text-xs text-zinc-500">{c.nombre_negocio}</p>
              </div>
              <span
                className={`whitespace-nowrap text-xs font-medium ${
                  vencida ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {vencida ? `vencida · ${formatFecha(c.fecha_proxima_accion)}` : "hoy"}
              </span>
            </button>
          );
        })
      )}
    </Lista>
  );
}

export function TareasLista({ tareas, hoy, onHecha }: { tareas: Tarea[]; hoy: string; onHecha: (t: Tarea) => void }) {
  const navigate = useNavigate();
  return (
    <Lista titulo="Tareas de hoy" total={tareas.length} enlace={{ a: "/tareas", texto: "Tareas" }}>
      {tareas.length === 0 ? (
        <Vacio texto="Nada para hoy." />
      ) : (
        tareas.map((t) => {
          const atrasada = t.fecha_limite! < hoy;
          return (
            <div
              key={t.id}
              onClick={() => navigate(`/tareas?tarea=${t.id}`)}
              className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
            >
              <CasillaHecha estado={t.estado} onCambio={() => onHecha(t)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{t.titulo}</p>
                <ProyectoTag nombre={t.proyecto_nombre} color={t.proyecto_color} />
              </div>
              {atrasada && (
                <span className="whitespace-nowrap text-xs font-medium text-red-600 dark:text-red-400">
                  atrasada · {formatFecha(t.fecha_limite)}
                </span>
              )}
            </div>
          );
        })
      )}
    </Lista>
  );
}

export function CobrosLista({ cobros }: { cobros: Cobro[] }) {
  const total = cobros.reduce((s, c) => s + c.total_cent, 0);
  return (
    <Lista titulo="Cobros pendientes" total={cobros.length} enlace={{ a: "/facturas", texto: "Facturas" }}>
      {cobros.length === 0 ? (
        <Vacio texto="Sin cobros pendientes." />
      ) : (
        <>
          {cobros.map((c) => (
            <Link
              key={c.id}
              to={`/clientes/${c.cliente_id}`}
              className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">
                  {c.numero} · {c.cliente_nombre}
                </p>
                <p className="text-xs text-zinc-500">
                  {formatFecha(c.fecha)} · hace {c.dias} días
                </p>
              </div>
              {c.vencida && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400">
                  <CircleAlert className="h-3.5 w-3.5" /> Vencida
                </span>
              )}
              <span className="text-sm font-medium tabular-nums">{formatEuros(c.total_cent)}</span>
            </Link>
          ))}
          <p className="flex justify-between border-t border-zinc-100 px-3 pb-1 pt-2 text-sm dark:border-zinc-800">
            <span className="text-zinc-500">Total por cobrar</span>
            <span className="font-semibold tabular-nums">{formatEuros(total)}</span>
          </p>
        </>
      )}
    </Lista>
  );
}

export function EntregasLista({ proyectos, hoy }: { proyectos: ProyectoPanel[]; hoy: string }) {
  return (
    <Lista titulo="Entregas de proyectos" total={proyectos.length} enlace={{ a: "/proyectos", texto: "Proyectos" }}>
      {proyectos.map((p) => {
        const pasada = p.fecha_entrega! < hoy;
        return (
          <Link key={p.id} to={"/proyectos/" + p.id} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">{p.nombre}</p>
              {p.cliente_nombre && <p className="truncate text-xs text-zinc-500">{p.cliente_nombre}</p>}
            </div>
            <span className={"whitespace-nowrap text-xs font-medium " + (pasada ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400")}>
              {pasada ? "pasada · " : ""}
              {p.fecha_entrega === hoy ? "hoy" : formatFecha(p.fecha_entrega)}
            </span>
          </Link>
        );
      })}
    </Lista>
  );
}

export function DocumentosLista({ documentos, hoy }: { documentos: DocumentoPanel[]; hoy: string }) {
  return (
    <Lista titulo="Documentos que caducan" total={documentos.length} enlace={{ a: "/documentos?ver=caducan", texto: "Documentos" }}>
      {documentos.length === 0 ? (
        <Vacio texto="Ninguno en los próximos 30 días." />
      ) : (
        documentos.map((d) => {
          const caducado = d.fecha_caducidad! < hoy;
          return (
            <Link key={d.id} to={`/documentos?doc=${d.id}`} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{d.titulo}</p>
                <p className="truncate text-xs text-zinc-500">{d.categoria}</p>
              </div>
              <span className={`whitespace-nowrap text-xs font-medium ${caducado ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}`}>
                {caducado ? "caducado · " : ""}
                {d.fecha_caducidad === hoy ? "hoy" : formatFecha(d.fecha_caducidad)}
              </span>
            </Link>
          );
        })
      )}
    </Lista>
  );
}
