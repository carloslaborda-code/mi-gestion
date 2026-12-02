import { ArrowDown, ArrowUp } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { SECTORES, etiqueta } from "../../../types";
import { formatEuros } from "../../../lib/format";
import { formatTelefono } from "../../../lib/validacion";
import type { CampoOrden, Direccion } from "../logic";
import type { Cliente } from "../types";
import { EstadoBadge, ProximaAccion } from "./comun";

export function TablaClientes({
  clientes,
  orden,
  onOrden,
}: {
  clientes: Cliente[];
  orden: { campo: CampoOrden; dir: Direccion };
  onOrden: (o: { campo: CampoOrden; dir: Direccion }) => void;
}) {
  const navigate = useNavigate();

  const Cab = ({ campo, children, className = "" }: { campo?: CampoOrden; children: string; className?: string }) => {
    if (!campo) return <th className={`px-4 py-2.5 font-medium ${className}`}>{children}</th>;
    const activo = orden.campo === campo;
    const Flecha = orden.dir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th className={`px-4 py-2.5 font-medium ${className}`} aria-sort={activo ? (orden.dir === "asc" ? "ascending" : "descending") : "none"}>
        <button
          type="button"
          className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
          onClick={() => onOrden({ campo, dir: activo && orden.dir === "asc" ? "desc" : "asc" })}
        >
          {children}
          {activo && <Flecha className="h-3 w-3" />}
        </button>
      </th>
    );
  };

  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
          <tr>
            <Cab campo="nombre">Negocio</Cab>
            <Cab>Sector</Cab>
            <Cab campo="zona">Zona</Cab>
            <Cab campo="estado">Estado</Cab>
            <Cab campo="proxima">Próxima acción</Cab>
            <Cab campo="valor" className="text-right">
              Valor
            </Cab>
            <Cab>Teléfono</Cab>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {clientes.map((c) => (
            <tr
              key={c.id}
              onClick={() => navigate(`/clientes/${c.id}`)}
              className={`cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${c.archivado ? "opacity-55" : ""}`}
            >
              <td className="max-w-64 px-4 py-2.5">
                <p className="truncate font-medium">
                  {c.nombre_negocio}
                  {!!c.archivado && <span className="ml-2 text-xs font-normal text-zinc-500">(archivado)</span>}
                </p>
                {c.persona_contacto && <p className="truncate text-xs text-zinc-500">{c.persona_contacto}</p>}
              </td>
              <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">{etiqueta(SECTORES, c.sector)}</td>
              <td className="px-4 py-2.5 text-zinc-600 dark:text-zinc-400">{c.zona}</td>
              <td className="px-4 py-2.5">
                <EstadoBadge estado={c.estado} />
              </td>
              <td className="max-w-72 px-4 py-2.5">
                <ProximaAccion accion={c.proxima_accion} fecha={c.fecha_proxima_accion} compacto />
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                {c.valor_estimado_cent ? formatEuros(c.valor_estimado_cent) : ""}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-zinc-600 dark:text-zinc-400">{formatTelefono(c.telefono)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
