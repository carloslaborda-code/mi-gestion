import { useEffect, useState } from "react";
import { Button, Field, Input, Modal, Select, mensajeError, useAviso } from "../../../components/ui";
import { formatEuros, hoyISO, parseEuros } from "../../../lib/format";
import type { Cliente } from "../../clientes/types";
import { centimosATexto } from "../../presupuestos/editor";
import { RETENCIONES } from "../../presupuestos/types";
import { actualizarRecurrente, crearRecurrente } from "../api";
import { totalFactura, validarRecurrente, type ErroresRecurrente } from "../logic";
import { TIPOS_IVA, type Recurrente, type RecurrenteDatos } from "../types";
import { opcionesClientes } from "./comun";

interface Borrador {
  cliente_id: number;
  concepto: string;
  importe: string;
  dia_cobro: string;
  fecha_inicio: string;
  fecha_fin: string;
  iva_pct: number;
  retencion_pct: number;
}

export function RecurrenteFormModal({
  abierto,
  recurrente,
  inicial,
  clientes,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  recurrente?: Recurrente;
  inicial?: Partial<RecurrenteDatos>;
  clientes: Cliente[];
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const avisar = useAviso();
  const [d, setD] = useState<Borrador | null>(null);
  const [errores, setErrores] = useState<ErroresRecurrente>({});

  useEffect(() => {
    if (!abierto) return;
    setErrores({});
    const o = recurrente ?? inicial ?? {};
    const hoy = hoyISO();
    setD({
      cliente_id: o.cliente_id ?? 0,
      concepto: o.concepto ?? "",
      importe: o.importe_mensual_cent ? centimosATexto(o.importe_mensual_cent) : "",
      dia_cobro: String(o.dia_cobro ?? Math.min(Number(hoy.slice(8, 10)), 28)),
      fecha_inicio: o.fecha_inicio ?? hoy,
      fecha_fin: o.fecha_fin ?? "",
      iva_pct: o.iva_pct ?? 21,
      retencion_pct: o.retencion_pct ?? 0,
    });
    // Solo al abrir: `inicial` suele ser un objeto nuevo en cada render del padre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  if (!d) return null;
  const importe = parseEuros(d.importe);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const datos: RecurrenteDatos = {
      cliente_id: d.cliente_id,
      concepto: d.concepto,
      importe_mensual_cent: importe ?? NaN,
      dia_cobro: Number(d.dia_cobro),
      fecha_inicio: d.fecha_inicio,
      fecha_fin: d.fecha_fin || null,
      activo: recurrente ? recurrente.activo : 1,
      iva_pct: d.iva_pct,
      retencion_pct: d.retencion_pct,
      presupuesto_id: recurrente?.presupuesto_id ?? inicial?.presupuesto_id ?? null,
    };
    const err = validarRecurrente(datos);
    setErrores(err);
    if (Object.keys(err).length) return;
    try {
      if (recurrente) await actualizarRecurrente(recurrente.id, datos);
      else await crearRecurrente(datos);
      onGuardado();
      onCerrar();
    } catch (er) {
      avisar(mensajeError(er), "error");
    }
  };

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={recurrente ? "Editar cuota recurrente" : "Nueva cuota recurrente"}
      pie={
        <>
          <Button variante="fantasma" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button variante="primario" type="submit" form="form-recurrente">
            Guardar
          </Button>
        </>
      }
    >
      <form id="form-recurrente" onSubmit={guardar} className="grid grid-cols-2 gap-4">
        <Field etiqueta="Cliente" error={errores.cliente_id}>
          <Select value={d.cliente_id || ""} invalido={!!errores.cliente_id} onChange={(e) => setD({ ...d, cliente_id: Number(e.target.value) })}>
            <option value="">Elige un cliente…</option>
            {opcionesClientes(clientes, d.cliente_id).map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre_negocio}
              </option>
            ))}
          </Select>
        </Field>
        <Field etiqueta="Concepto" error={errores.concepto}>
          <Input value={d.concepto} invalido={!!errores.concepto} onChange={(e) => setD({ ...d, concepto: e.target.value })} placeholder="Mantenimiento web" />
        </Field>
        <Field etiqueta="Importe al mes, sin IVA (€)" error={errores.importe_mensual_cent}>
          <Input inputMode="decimal" value={d.importe} invalido={!!errores.importe_mensual_cent} onChange={(e) => setD({ ...d, importe: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field etiqueta="IVA">
            <Select value={d.iva_pct} onChange={(e) => setD({ ...d, iva_pct: Number(e.target.value) })}>
              {TIPOS_IVA.map((t) => (
                <option key={t} value={t}>
                  {t} %
                </option>
              ))}
            </Select>
          </Field>
          <Field etiqueta="Retención">
            <Select value={d.retencion_pct} onChange={(e) => setD({ ...d, retencion_pct: Number(e.target.value) })}>
              {RETENCIONES.map((r) => (
                <option key={r} value={r}>
                  {r} %
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field etiqueta="Día de cobro" error={errores.dia_cobro} ayuda="Del 1 al 28, para que exista todos los meses.">
          <Input inputMode="numeric" value={d.dia_cobro} invalido={!!errores.dia_cobro} onChange={(e) => setD({ ...d, dia_cobro: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field etiqueta="Desde" error={errores.fecha_inicio}>
            <Input type="date" value={d.fecha_inicio} invalido={!!errores.fecha_inicio} onChange={(e) => setD({ ...d, fecha_inicio: e.target.value })} />
          </Field>
          <Field etiqueta="Hasta (opcional)" error={errores.fecha_fin}>
            <Input type="date" value={d.fecha_fin} invalido={!!errores.fecha_fin} onChange={(e) => setD({ ...d, fecha_fin: e.target.value })} />
          </Field>
        </div>
        <p className="col-span-2 flex justify-between rounded-lg bg-zinc-50 px-3 py-2 text-sm dark:bg-zinc-800/60">
          <span className="text-zinc-500">Cada mes se facturará</span>
          <span className="font-semibold tabular-nums">
            {importe && importe > 0 ? formatEuros(totalFactura({ base_cent: importe, iva_pct: d.iva_pct, retencion_pct: d.retencion_pct })) : "—"}
          </span>
        </p>
      </form>
    </Modal>
  );
}
