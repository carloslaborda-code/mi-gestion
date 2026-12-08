import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import { Button, Card, mensajeError, useAviso } from "../../../components/ui";
import { formatEuros, formatFecha } from "../../../lib/format";
import { listarFacturas } from "../../facturas/api";
import { EstadoFacturaBadge } from "../../facturas/components/comun";
import type { FacturaListado } from "../../facturas/types";
import { listarPresupuestos } from "../../presupuestos/api";
import { EstadoPresupuestoBadge } from "../../presupuestos/components/comun";
import type { PresupuestoListado } from "../../presupuestos/types";
import { asignarFactura, asignarPresupuesto } from "../api";
import { totalesDinero } from "../logic";
import type { ProyectoConCuentas } from "../types";

interface Fila {
  clave: string;
  titulo: string;
  detalle: string;
  importe: string;
  estado: ReactNode;
  enlace: string;
  mover: (proyectoId: number | null) => Promise<void>;
}

const filaPresupuesto = (p: PresupuestoListado): Fila => ({
  clave: `p${p.id}`,
  titulo: p.numero,
  detalle: `Presupuesto · ${formatFecha(p.fecha)}`,
  importe:
    [p.total_unico_cent > 0 && formatEuros(p.total_unico_cent), p.total_mensual_cent > 0 && `${formatEuros(p.total_mensual_cent)}/mes`]
      .filter(Boolean)
      .join(" + ") || formatEuros(0),
  estado: <EstadoPresupuestoBadge estado={p.estado} />,
  enlace: `/presupuestos/${p.id}`,
  mover: (id) => asignarPresupuesto(p.id, id),
});

const filaFactura = (f: FacturaListado): Fila => ({
  clave: `f${f.id}`,
  titulo: f.numero ?? "Borrador",
  detalle: ["Factura", formatFecha(f.fecha), f.concepto?.split("\n")[0]].filter(Boolean).join(" · "),
  importe: formatEuros(f.total_cent),
  estado: <EstadoFacturaBadge estado={f.estado} />,
  enlace: `/facturas?factura=${f.id}`,
  mover: (id) => asignarFactura(f.id, id),
});

/** Presupuestos y facturas del proyecto, y los del cliente que aún no están en ninguno. */
export function Dinero({ proyecto: p }: { proyecto: ProyectoConCuentas }) {
  const avisar = useAviso();
  const navigate = useNavigate();
  const [datos, setDatos] = useState<{ presupuestos: PresupuestoListado[]; facturas: FacturaListado[] } | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [presupuestos, facturas] = await Promise.all([listarPresupuestos(), listarFacturas()]);
      setDatos({ presupuestos, facturas });
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  }, [avisar]);
  useEffect(() => {
    cargar();
  }, [cargar]);

  if (!datos) return <p className="text-sm text-zinc-500">Cargando…</p>;

  const filas = (es: (x: { proyecto_id: number | null; cliente_id: number }) => boolean) => [
    ...datos.presupuestos.filter(es).map(filaPresupuesto),
    ...datos.facturas.filter(es).map(filaFactura),
  ];
  const delProyecto = filas((x) => x.proyecto_id === p.id);
  const otras = filas((x) => x.proyecto_id === null && x.cliente_id === p.cliente_id);
  const t = totalesDinero(datos.facturas.filter((f) => f.proyecto_id === p.id));

  const mover = async (f: Fila, id: number | null) => {
    try {
      await f.mover(id);
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
    cargar();
  };
  const nuevo = new URLSearchParams({ ...(p.cliente_id ? { cliente: String(p.cliente_id) } : {}), proyecto: String(p.id) });

  return (
    <div className="space-y-6">
      <div>
        <div className="grid grid-cols-3 gap-4">
          {(
            [
              ["Facturado", t.facturado],
              ["Cobrado", t.cobrado],
              ["Por cobrar", t.facturado - t.cobrado],
            ] as const
          ).map(([nombre, cent]) => (
            <Card key={nombre} className="!p-4">
              <p className="text-xs text-zinc-500">{nombre}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{formatEuros(cent)}</p>
            </Card>
          ))}
        </div>
        <p className="mt-2 text-xs text-zinc-500">Facturas emitidas de este proyecto, con IVA y descontada la retención.</p>
      </div>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">De este proyecto</h2>
          <div className="flex gap-2">
            <Button tamano="sm" icono={Plus} onClick={() => navigate(`/presupuestos/nuevo?${nuevo}`)}>
              Presupuesto
            </Button>
            <Button tamano="sm" icono={Plus} onClick={() => navigate(`/facturas?nueva=1&${nuevo}`)}>
              Factura
            </Button>
          </div>
        </div>
        {delProyecto.length ? (
          <Filas filas={delProyecto} boton="Quitar" onBoton={(f) => mover(f, null)} />
        ) : (
          <p className="text-sm text-zinc-500">Aún no hay presupuestos ni facturas en este proyecto.</p>
        )}
      </Card>

      {p.cliente_id ? (
        otras.length > 0 && (
          <Card>
            <h2 className="mb-1 font-semibold">Otros de {p.cliente_nombre}</h2>
            <p className="mb-3 text-xs text-zinc-500">No están en ningún proyecto. Al añadir un presupuesto vienen también sus facturas.</p>
            <Filas filas={otras} boton="Añadir al proyecto" onBoton={(f) => mover(f, p.id)} />
          </Card>
        )
      ) : (
        <p className="text-sm text-zinc-500">Asigna un cliente al proyecto para ver aquí también sus otros presupuestos y facturas.</p>
      )}
    </div>
  );
}

function Filas({ filas, boton, onBoton }: { filas: Fila[]; boton: string; onBoton: (f: Fila) => void }) {
  return (
    <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
      {filas.map((f) => (
        <li key={f.clave} className="flex items-center gap-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            <Link to={f.enlace} className="font-medium hover:text-marca-600 hover:underline">
              {f.titulo}
            </Link>
            <span className="block truncate text-xs text-zinc-500">{f.detalle}</span>
          </span>
          {f.estado}
          <span className="whitespace-nowrap text-right tabular-nums">{f.importe}</span>
          <Button tamano="sm" variante="fantasma" onClick={() => onBoton(f)} className="whitespace-nowrap">
            {boton}
          </Button>
        </li>
      ))}
    </ul>
  );
}
