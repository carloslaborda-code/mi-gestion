import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FileText, Package, Palette, Plus, Search } from "lucide-react";
import { Button, Card, Chip, Input, PageHeader, mensajeError, useAviso } from "../../components/ui";
import { useAtajoNuevo } from "../../lib/atajos";
import { formatEuros, formatFecha } from "../../lib/format";
import { normalizarTexto } from "../../lib/validacion";
import type { EstadoPresupuesto } from "../../types";
import { listarPresupuestos, listarServicios } from "./api";
import { CatalogoServicios } from "./components/CatalogoServicios";
import { PlantillasPresupuesto } from "./components/PlantillasPresupuesto";
import { EstadoPresupuestoBadge } from "./components/comun";
import { ESTADOS_PRESUPUESTO, type PresupuestoListado, type Servicio } from "./types";

type Pestana = "presupuestos" | "catalogo" | "plantillas";

export function PresupuestosPage() {
  const avisar = useAviso();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const ver = params.get("ver");
  const pestana: Pestana = ver === "catalogo" || ver === "plantillas" ? ver : "presupuestos";
  const [presupuestos, setPresupuestos] = useState<PresupuestoListado[] | null>(null);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [estado, setEstado] = useState<EstadoPresupuesto | null>(null);
  const [texto, setTexto] = useState("");

  const cargar = useCallback(async () => {
    try {
      const [p, s] = await Promise.all([listarPresupuestos(), listarServicios()]);
      setPresupuestos(p);
      setServicios(s);
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  }, [avisar]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useAtajoNuevo(() => navigate("/presupuestos/nuevo"));

  const visibles = useMemo(() => {
    const q = normalizarTexto(texto);
    return (presupuestos ?? []).filter(
      (p) =>
        (!estado || p.estado === estado) &&
        (!q || normalizarTexto(`${p.numero} ${p.cliente_nombre}`).includes(q)),
    );
  }, [presupuestos, estado, texto]);

  const cuenta = (e: EstadoPresupuesto) => (presupuestos ?? []).filter((p) => p.estado === e).length;

  return (
    <>
      <PageHeader
        titulo="Presupuestos"
        descripcion="Presupuestos para tus clientes, tu catálogo de servicios y el diseño del PDF."
        acciones={
          <Button variante="primario" icono={Plus} onClick={() => navigate("/presupuestos/nuevo")} title="Ctrl+N">
            Nuevo presupuesto
          </Button>
        }
      />

      <div className="mb-5 flex rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-800 w-fit" role="tablist">
        {(
          [
            { valor: "presupuestos", nombre: "Presupuestos", icono: FileText },
            { valor: "catalogo", nombre: `Catálogo (${servicios.length})`, icono: Package },
            { valor: "plantillas", nombre: "Plantillas", icono: Palette },
          ] as const
        ).map(({ valor, nombre, icono: Icono }) => (
          <button
            key={valor}
            role="tab"
            aria-selected={pestana === valor}
            onClick={() => setParams(valor === "presupuestos" ? {} : { ver: valor }, { replace: true })}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium ${
              pestana === valor
                ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-100"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <Icono className="h-4 w-4" />
            {nombre}
          </button>
        ))}
      </div>

      {pestana === "plantillas" ? (
        <PlantillasPresupuesto />
      ) : pestana === "catalogo" ? (
        <CatalogoServicios servicios={servicios} onCambio={cargar} />
      ) : presupuestos && presupuestos.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-16 text-center">
          <FileText className="h-10 w-10 text-zinc-400" />
          <p className="font-medium">Aún no has hecho presupuestos</p>
          <p className="max-w-md text-sm text-zinc-500">
            {servicios.length === 0
              ? "Empieza por tu catálogo de servicios: así cada presupuesto se monta con dos clics."
              : "Elige un cliente, añade servicios del catálogo y descarga el PDF."}
          </p>
          <div className="mt-2 flex gap-2">
            {servicios.length === 0 && (
              <Button icono={Package} onClick={() => setParams({ ver: "catalogo" })}>
                Ir al catálogo
              </Button>
            )}
            <Button variante="primario" icono={Plus} onClick={() => navigate("/presupuestos/nuevo")}>
              Nuevo presupuesto
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="relative mr-2 w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <Input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Número o cliente…"
                className="pl-9"
                aria-label="Buscar presupuestos"
              />
            </div>
            <Chip activo={estado === null} onClick={() => setEstado(null)}>
              Todos
            </Chip>
            {ESTADOS_PRESUPUESTO.map((e) => (
              <Chip key={e.valor} activo={estado === e.valor} onClick={() => setEstado(estado === e.valor ? null : e.valor)}>
                {e.etiqueta}
                <span className="text-xs opacity-60">{cuenta(e.valor)}</span>
              </Chip>
            ))}
          </div>

          <TablaPresupuestos presupuestos={visibles} />
        </>
      )}
    </>
  );
}

export function TablaPresupuestos({ presupuestos, sinCliente = false }: { presupuestos: PresupuestoListado[]; sinCliente?: boolean }) {
  const navigate = useNavigate();
  if (presupuestos.length === 0) return <p className="py-6 text-center text-sm text-zinc-500">No hay presupuestos que mostrar.</p>;
  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
          <tr>
            <th className="px-4 py-2.5 font-medium">Número</th>
            {!sinCliente && <th className="px-4 py-2.5 font-medium">Cliente</th>}
            <th className="px-4 py-2.5 font-medium">Fecha</th>
            <th className="px-4 py-2.5 font-medium">Estado</th>
            <th className="px-4 py-2.5 text-right font-medium">Pago único</th>
            <th className="px-4 py-2.5 text-right font-medium">Mensual</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {presupuestos.map((p) => (
            <tr
              key={p.id}
              onClick={() => navigate(`/presupuestos/${p.id}`)}
              className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
            >
              <td className="whitespace-nowrap px-4 py-2.5 font-medium tabular-nums">{p.numero}</td>
              {!sinCliente && <td className="max-w-64 truncate px-4 py-2.5">{p.cliente_nombre}</td>}
              <td className="whitespace-nowrap px-4 py-2.5 text-zinc-600 tabular-nums dark:text-zinc-400">{formatFecha(p.fecha)}</td>
              <td className="px-4 py-2.5">
                <EstadoPresupuestoBadge estado={p.estado} />
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                {p.total_unico_cent ? formatEuros(p.total_unico_cent) : <span className="text-zinc-400">—</span>}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                {p.total_mensual_cent ? (
                  <>
                    {formatEuros(p.total_mensual_cent)}
                    <span className="text-zinc-500">/mes</span>
                  </>
                ) : (
                  <span className="text-zinc-400">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
