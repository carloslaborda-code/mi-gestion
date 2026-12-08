import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { BellRing, CircleCheck, FileText, Pencil, Plus, Repeat, RotateCcw, Search, Send, Trash2 } from "lucide-react";
import { Button, Card, Chip, Input, PageHeader, mensajeError, useAviso, useConfirmar } from "../../components/ui";
import { useAtajoNuevo } from "../../lib/atajos";
import { formatEuros, formatFecha, hoyISO } from "../../lib/format";
import { nombreMes } from "../../lib/fechas";
import { normalizarTexto } from "../../lib/validacion";
import type { EstadoFactura } from "../../types";
import { listarClientes } from "../clientes/api";
import type { Cliente } from "../clientes/types";
import {
  borrarFactura,
  borrarRecurrente,
  cuotasPorGenerar,
  deshacerCobro,
  emitirFactura,
  finalizarRecurrente,
  generarCuotas,
  listarFacturas,
  listarRecurrentes,
  reactivarRecurrente,
  sePuedeBorrarFactura,
} from "./api";
import { AvisoVerifactu } from "./AvisoVerifactu";
import { CobroModal } from "./components/CobroModal";
import { EstadoFacturaBadge } from "./components/comun";
import { FacturaFormModal } from "./components/FacturaFormModal";
import { RecurrenteFormModal } from "./components/RecurrenteFormModal";
import { totalFactura } from "./logic";
import { ESTADOS_FACTURA, type CuotaPendiente, type FacturaListado, type RecurrenteListado } from "./types";

type Pestana = "facturas" | "cuotas";

export function FacturasPage() {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [params, setParams] = useSearchParams();
  const pestana: Pestana = params.get("ver") === "cuotas" ? "cuotas" : "facturas";
  const [facturas, setFacturas] = useState<FacturaListado[] | null>(null);
  const [recurrentes, setRecurrentes] = useState<RecurrenteListado[]>([]);
  const [cuotas, setCuotas] = useState<CuotaPendiente[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [estado, setEstado] = useState<EstadoFactura | null>(null);
  const [texto, setTexto] = useState("");
  const [form, setForm] = useState<{ factura?: FacturaListado; clienteId?: number; proyectoId?: number } | null>(null);
  const [formRec, setFormRec] = useState<{ recurrente?: RecurrenteListado; clienteId?: number } | null>(null);
  const [cobrar, setCobrar] = useState<FacturaListado | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [f, r, c, cl] = await Promise.all([listarFacturas(), listarRecurrentes(), cuotasPorGenerar(), listarClientes()]);
      setFacturas(f);
      setRecurrentes(r);
      setCuotas(c);
      setClientes(cl);
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  }, [avisar]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Enlaces: ?factura=ID abre una factura; ?nueva=1&cliente=ID&proyecto=ID crea una.
  useEffect(() => {
    if (!facturas) return;
    const id = Number(params.get("factura"));
    const nueva = params.get("nueva");
    if (!id && !nueva) return;
    if (id) {
      const f = facturas.find((x) => x.id === id);
      if (f) setForm({ factura: f });
    } else setForm({ clienteId: Number(params.get("cliente")) || undefined, proyectoId: Number(params.get("proyecto")) || undefined });
    const resto = new URLSearchParams(params);
    ["factura", "nueva", "cliente", "proyecto"].forEach((k) => resto.delete(k));
    setParams(resto, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facturas, params]);

  const nueva = () => (pestana === "cuotas" ? setFormRec({}) : setForm({}));
  useAtajoNuevo(nueva);

  const accion = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn();
      if (ok) avisar(ok);
      cargar();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const emitir = (f: FacturaListado) =>
    accion(async () => {
      const n = await emitirFactura(f.id);
      avisar(`Factura emitida: ${n}`);
    });

  const borrar = async (f: FacturaListado) => {
    if (!(await sePuedeBorrarFactura(f))) {
      avisar("Solo se puede borrar la última factura emitida del año, para no dejar huecos en la numeración. Corrige sus datos.", "error");
      return;
    }
    const ok = await confirmar({
      titulo: f.numero ? `Borrar ${f.numero}` : "Borrar borrador",
      mensaje: f.numero
        ? "La factura se borrará y su número lo reutilizará la siguiente que emitas."
        : `¿Borrar el borrador «${f.concepto ?? ""}»?${f.recurrente_id ? " La cuota de ese mes volverá a aparecer como pendiente de generar." : ""}`,
      confirmar: "Borrar",
      peligro: true,
    });
    if (ok) accion(() => borrarFactura(f.id), "Factura borrada");
  };

  const deshacer = async (f: FacturaListado) => {
    const ok = await confirmar({ titulo: "Deshacer cobro", mensaje: `${f.numero} volverá a estar pendiente de cobro.`, confirmar: "Deshacer" });
    if (ok) accion(() => deshacerCobro(f.id), "Cobro deshecho");
  };

  const generar = (lista: CuotaPendiente[]) =>
    accion(async () => {
      const n = await generarCuotas(lista);
      avisar(n === 1 ? "Borrador generado: revísalo y emítelo" : `${n} borradores generados: revísalos y emítelos`);
    });

  const visibles = useMemo(() => {
    const q = normalizarTexto(texto);
    return (facturas ?? []).filter(
      (f) =>
        (!estado || f.estado === estado) &&
        (!q || normalizarTexto(`${f.numero ?? "borrador"} ${f.cliente_nombre} ${f.concepto ?? ""}`).includes(q)),
    );
  }, [facturas, estado, texto]);

  const resumen = useMemo(() => {
    const anio = hoyISO().slice(0, 4);
    const fs = facturas ?? [];
    return {
      pendiente: fs.filter((f) => f.estado === "pendiente" || f.estado === "vencida").reduce((s, f) => s + f.total_cent, 0),
      vencidas: fs.filter((f) => f.estado === "vencida").length,
      anio: fs.filter((f) => f.estado !== "borrador" && f.fecha.startsWith(anio)).reduce((s, f) => s + f.base_cent, 0),
      mrr: recurrentes.filter((r) => r.activo).reduce((s, r) => s + r.importe_mensual_cent, 0),
      anioTexto: anio,
    };
  }, [facturas, recurrentes]);

  const cuenta = (e: EstadoFactura) => (facturas ?? []).filter((f) => f.estado === e).length;

  return (
    <>
      <PageHeader
        titulo="Facturas"
        descripcion="Lo que facturas y cobras, y tus cuotas recurrentes."
        acciones={
          <Button variante="primario" icono={Plus} onClick={nueva} title="Ctrl+N">
            {pestana === "cuotas" ? "Nueva cuota" : "Nueva factura"}
          </Button>
        }
      />
      <AvisoVerifactu />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Resumen titulo="Pendiente de cobro" valor={formatEuros(resumen.pendiente)} detalle={resumen.vencidas ? `${resumen.vencidas} vencida${resumen.vencidas > 1 ? "s" : ""}` : "IVA incluido"} alerta={resumen.vencidas > 0} />
        <Resumen titulo={`Facturado en ${resumen.anioTexto}`} valor={formatEuros(resumen.anio)} detalle="Base imponible, emitidas" />
        <Resumen titulo="MRR" valor={`${formatEuros(resumen.mrr)}/mes`} detalle={`${recurrentes.filter((r) => r.activo).length} cuotas activas, sin IVA`} />
      </div>

      {cuotas.length > 0 && (
        <Card className="mb-6 border-marca-200 bg-marca-50/60 dark:border-marca-500/30 dark:bg-marca-500/10">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold">
              <BellRing className="h-4 w-4 text-marca-600 dark:text-marca-300" />
              Cuotas que toca cobrar ({cuotas.length})
            </h2>
            {cuotas.length > 1 && (
              <Button tamano="sm" variante="primario" onClick={() => generar(cuotas)}>
                Generar todos los borradores
              </Button>
            )}
          </div>
          <ul className="divide-y divide-marca-100 text-sm dark:divide-marca-500/20">
            {cuotas.map((c) => (
              <li key={`${c.recurrente.id}-${c.periodo}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="font-medium">{c.recurrente.cliente_nombre}</span>
                  <span className="text-zinc-600 dark:text-zinc-400"> · {c.recurrente.concepto} · {nombreMes(c.periodo)}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-xs text-zinc-500">cobro el {formatFecha(c.fecha)}</span>
                  <span className="tabular-nums">{formatEuros(totalFactura({ base_cent: c.recurrente.importe_mensual_cent, iva_pct: c.recurrente.iva_pct, retencion_pct: c.recurrente.retencion_pct }))}</span>
                  <Button tamano="sm" onClick={() => generar([c])}>
                    Generar borrador
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mb-5 flex w-fit rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-800" role="tablist">
        {(
          [
            { valor: "facturas", nombre: "Facturas", icono: FileText },
            { valor: "cuotas", nombre: `Cuotas recurrentes (${recurrentes.filter((r) => r.activo).length})`, icono: Repeat },
          ] as const
        ).map(({ valor, nombre, icono: Icono }) => (
          <button
            key={valor}
            role="tab"
            aria-selected={pestana === valor}
            onClick={() => setParams(valor === "cuotas" ? { ver: "cuotas" } : {}, { replace: true })}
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

      {pestana === "cuotas" ? (
        <TablaRecurrentes
          recurrentes={recurrentes}
          onEditar={(r) => setFormRec({ recurrente: r })}
          onBaja={async (r) => {
            const ok = await confirmar({
              titulo: "Dar de baja la cuota",
              mensaje: `«${r.concepto}» de ${r.cliente_nombre} dejará de generar cobros y de contar en el MRR desde hoy. Sus facturas se conservan.`,
              confirmar: "Dar de baja",
            });
            if (ok) accion(() => finalizarRecurrente(r.id), "Cuota dada de baja");
          }}
          onReactivar={(r) => accion(() => reactivarRecurrente(r.id), "Cuota reactivada")}
          onBorrar={async (r) => {
            const ok = await confirmar({ titulo: "Borrar cuota", mensaje: `¿Borrar «${r.concepto}» de ${r.cliente_nombre}?`, confirmar: "Borrar", peligro: true });
            if (ok) accion(() => borrarRecurrente(r.id), "Cuota borrada");
          }}
        />
      ) : facturas && facturas.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-16 text-center">
          <FileText className="h-10 w-10 text-zinc-400" />
          <p className="font-medium">Aún no hay facturas</p>
          <p className="max-w-md text-sm text-zinc-500">
            Créalas desde un presupuesto aceptado («Convertir en factura»), desde las cuotas del mes o a mano.
          </p>
          <Button variante="primario" icono={Plus} onClick={() => setForm({})} className="mt-2">
            Nueva factura
          </Button>
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="relative mr-2 w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Número, cliente o concepto…" className="pl-9" aria-label="Buscar facturas" />
            </div>
            <Chip activo={estado === null} onClick={() => setEstado(null)}>
              Todas
            </Chip>
            {ESTADOS_FACTURA.map((e) => (
              <Chip key={e.valor} activo={estado === e.valor} onClick={() => setEstado(estado === e.valor ? null : e.valor)}>
                {e.etiqueta}
                <span className="text-xs opacity-60">{cuenta(e.valor)}</span>
              </Chip>
            ))}
          </div>
          <TablaFacturas
            facturas={visibles}
            onAbrir={(f) => setForm({ factura: f })}
            onEmitir={emitir}
            onCobrar={setCobrar}
            onDeshacerCobro={deshacer}
            onBorrar={borrar}
          />
        </>
      )}

      <FacturaFormModal
        abierto={form !== null}
        factura={form?.factura}
        inicial={{ cliente_id: form?.clienteId, proyecto_id: form?.proyectoId }}
        clientes={clientes}
        onCerrar={() => setForm(null)}
        onGuardado={(r) => {
          avisar(r.numero ? `Factura ${r.numero} guardada` : "Borrador guardado");
          cargar();
        }}
      />
      <RecurrenteFormModal
        abierto={formRec !== null}
        recurrente={formRec?.recurrente}
        inicial={formRec?.clienteId ? { cliente_id: formRec.clienteId } : undefined}
        clientes={clientes}
        onCerrar={() => setFormRec(null)}
        onGuardado={() => {
          avisar("Cuota guardada");
          cargar();
        }}
      />
      <CobroModal factura={cobrar} onCerrar={() => setCobrar(null)} onCobrada={cargar} />
    </>
  );
}

function Resumen({ titulo, valor, detalle, alerta = false }: { titulo: string; valor: string; detalle: string; alerta?: boolean }) {
  return (
    <Card className="!p-4">
      <p className="text-sm text-zinc-500 dark:text-zinc-400">{titulo}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{valor}</p>
      <p className={`mt-0.5 text-xs ${alerta ? "font-medium text-red-600 dark:text-red-400" : "text-zinc-500"}`}>{detalle}</p>
    </Card>
  );
}

const CABECERA = "border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400";
const TABLA = "overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900";

function TablaFacturas({
  facturas,
  onAbrir,
  onEmitir,
  onCobrar,
  onDeshacerCobro,
  onBorrar,
}: {
  facturas: FacturaListado[];
  onAbrir: (f: FacturaListado) => void;
  onEmitir: (f: FacturaListado) => void;
  onCobrar: (f: FacturaListado) => void;
  onDeshacerCobro: (f: FacturaListado) => void;
  onBorrar: (f: FacturaListado) => void;
}) {
  if (facturas.length === 0) return <p className="py-6 text-center text-sm text-zinc-500">No hay facturas que mostrar.</p>;
  return (
    <div className={TABLA}>
      <table className="w-full text-left text-sm">
        <thead className={CABECERA}>
          <tr>
            <th className="px-4 py-2.5 font-medium">Número</th>
            <th className="px-4 py-2.5 font-medium">Cliente y concepto</th>
            <th className="px-4 py-2.5 font-medium">Fecha</th>
            <th className="px-4 py-2.5 font-medium">Estado</th>
            <th className="px-4 py-2.5 text-right font-medium">Base</th>
            <th className="px-4 py-2.5 text-right font-medium">Total</th>
            <th className="px-4 py-2.5" />
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {facturas.map((f) => (
            <tr key={f.id} className="group hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
              <td className="whitespace-nowrap px-4 py-2.5 font-medium tabular-nums">
                {f.numero ?? <span className="font-normal italic text-zinc-500">sin número</span>}
              </td>
              <td className="max-w-80 px-4 py-2.5">
                <button type="button" onClick={() => onAbrir(f)} className="block max-w-full text-left hover:text-marca-600">
                  <span className="block truncate font-medium">{f.cliente_nombre}</span>
                  <span className="block truncate text-xs text-zinc-500">
                    {(f.concepto ?? "").split("\n").join(" · ")}
                    {f.presupuesto_numero && !f.recurrente_id && ` · de ${f.presupuesto_numero}`}
                  </span>
                </button>
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-zinc-600 dark:text-zinc-400">
                {formatFecha(f.fecha)}
                {f.estado === "cobrada" && f.fecha_cobro && <span className="block text-xs text-zinc-500">cobrada {formatFecha(f.fecha_cobro)}</span>}
              </td>
              <td className="px-4 py-2.5">
                <EstadoFacturaBadge estado={f.estado} />
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{formatEuros(f.base_cent)}</td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right font-medium tabular-nums">{formatEuros(f.total_cent)}</td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right">
                <div className="flex justify-end gap-1">
                  {f.estado === "borrador" && (
                    <Button tamano="sm" icono={Send} onClick={() => onEmitir(f)} title="Asignarle número">
                      Emitir
                    </Button>
                  )}
                  {(f.estado === "pendiente" || f.estado === "vencida") && (
                    <Button tamano="sm" icono={CircleCheck} onClick={() => onCobrar(f)}>
                      Cobrada
                    </Button>
                  )}
                  {f.estado === "cobrada" && (
                    <Button tamano="sm" variante="fantasma" icono={RotateCcw} onClick={() => onDeshacerCobro(f)} aria-label="Deshacer cobro" title="Deshacer cobro" />
                  )}
                  <Button tamano="sm" variante="fantasma" icono={Pencil} onClick={() => onAbrir(f)} aria-label="Editar" title="Editar" />
                  <Button tamano="sm" variante="fantasma" icono={Trash2} onClick={() => onBorrar(f)} aria-label="Borrar" title="Borrar" />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TablaRecurrentes({
  recurrentes,
  onEditar,
  onBaja,
  onReactivar,
  onBorrar,
}: {
  recurrentes: RecurrenteListado[];
  onEditar: (r: RecurrenteListado) => void;
  onBaja: (r: RecurrenteListado) => void;
  onReactivar: (r: RecurrenteListado) => void;
  onBorrar: (r: RecurrenteListado) => void;
}) {
  if (recurrentes.length === 0)
    return (
      <Card className="flex flex-col items-center gap-3 py-14 text-center">
        <Repeat className="h-10 w-10 text-zinc-400" />
        <p className="font-medium">Sin cuotas recurrentes</p>
        <p className="max-w-md text-sm text-zinc-500">
          Mantenimientos, suscripciones, igualas… Se crean desde un presupuesto aceptado con líneas mensuales, o a mano. Cada mes la app te avisa de las que toca cobrar.
        </p>
      </Card>
    );
  return (
    <div className={TABLA}>
      <table className="w-full text-left text-sm">
        <thead className={CABECERA}>
          <tr>
            <th className="px-4 py-2.5 font-medium">Cliente y concepto</th>
            <th className="px-4 py-2.5 font-medium">Cobro</th>
            <th className="px-4 py-2.5 font-medium">Vigencia</th>
            <th className="px-4 py-2.5 text-right font-medium">Al mes (sin IVA)</th>
            <th className="px-4 py-2.5" />
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {recurrentes.map((r) => (
            <tr key={r.id} className={r.activo ? "" : "opacity-55"}>
              <td className="max-w-80 px-4 py-2.5">
                <Link to={`/clientes/${r.cliente_id}`} className="block truncate font-medium hover:text-marca-600">
                  {r.cliente_nombre}
                </Link>
                <span className="block truncate text-xs text-zinc-500">
                  {r.concepto}
                  {!r.activo && " · de baja"}
                </span>
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-zinc-600 dark:text-zinc-400">día {r.dia_cobro}</td>
              <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-zinc-600 dark:text-zinc-400">
                desde {formatFecha(r.fecha_inicio)}
                {r.fecha_fin && <span className="block text-xs">hasta {formatFecha(r.fecha_fin)}</span>}
              </td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right font-medium tabular-nums">{formatEuros(r.importe_mensual_cent)}</td>
              <td className="whitespace-nowrap px-4 py-2.5 text-right">
                <div className="flex justify-end gap-1">
                  {r.activo ? (
                    <Button tamano="sm" onClick={() => onBaja(r)}>
                      Dar de baja
                    </Button>
                  ) : (
                    <Button tamano="sm" onClick={() => onReactivar(r)}>
                      Reactivar
                    </Button>
                  )}
                  <Button tamano="sm" variante="fantasma" icono={Pencil} onClick={() => onEditar(r)} aria-label="Editar" title="Editar" />
                  <Button tamano="sm" variante="fantasma" icono={Trash2} onClick={() => onBorrar(r)} aria-label="Borrar" title="Borrar" />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
