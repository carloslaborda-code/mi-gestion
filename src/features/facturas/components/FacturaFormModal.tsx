import { useEffect, useState } from "react";
import { Button, Field, Input, Modal, Select, Textarea, mensajeError, useAviso } from "../../../components/ui";
import { formatEuros, hoyISO, parseEuros } from "../../../lib/format";
import { parseNumero } from "../../../lib/numeracion";
import type { Cliente } from "../../clientes/types";
import { centimosATexto } from "../../presupuestos/editor";
import { RETENCIONES } from "../../presupuestos/types";
import { SelectorProyecto } from "../../proyectos/components/SelectorProyecto";
import { actualizarFactura, crearFactura, emitirFactura } from "../api";
import { totalFactura, validarFactura, type ErroresFactura } from "../logic";
import { TIPOS_IVA, type Factura, type FacturaDatos } from "../types";
import { opcionesClientes } from "./comun";

interface Borrador {
  cliente_id: number;
  proyecto_id: number | null;
  fecha: string;
  concepto: string;
  base: string;
  iva_pct: number;
  retencion_pct: number;
}

export function FacturaFormModal({
  abierto,
  factura,
  inicial,
  clientes,
  titulo,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  factura?: Factura;
  /** Valores para una factura nueva (desde un presupuesto, un cliente…). */
  inicial?: Partial<FacturaDatos>;
  clientes: Cliente[];
  titulo?: string;
  onCerrar: () => void;
  onGuardado: (r: { id: number; numero: string | null }) => void;
}) {
  const avisar = useAviso();
  const [d, setD] = useState<Borrador>({ cliente_id: 0, proyecto_id: null, fecha: hoyISO(), concepto: "", base: "", iva_pct: 21, retencion_pct: 0 });
  const [errores, setErrores] = useState<ErroresFactura>({});
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setErrores({});
    const origen = factura ?? inicial;
    setD({
      cliente_id: origen?.cliente_id ?? 0,
      proyecto_id: origen?.proyecto_id ?? null,
      fecha: origen?.fecha ?? hoyISO(),
      concepto: origen?.concepto ?? "",
      base: origen?.base_cent ? centimosATexto(origen.base_cent) : "",
      iva_pct: origen?.iva_pct ?? 21,
      retencion_pct: origen?.retencion_pct ?? 0,
    });
    // Solo al abrir: `inicial` suele ser un objeto nuevo en cada render del padre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const base = parseEuros(d.base);
  const datos: FacturaDatos = {
    cliente_id: d.cliente_id,
    proyecto_id: d.proyecto_id,
    fecha: d.fecha,
    concepto: d.concepto,
    base_cent: base ?? NaN,
    iva_pct: d.iva_pct,
    retencion_pct: d.retencion_pct,
    presupuesto_id: factura?.presupuesto_id ?? inicial?.presupuesto_id ?? null,
    recurrente_id: factura?.recurrente_id ?? inicial?.recurrente_id ?? null,
    periodo: factura?.periodo ?? inicial?.periodo ?? null,
  };
  const emitida = !!factura?.numero;

  const guardar = async (emitir: boolean) => {
    const e = validarFactura(datos, factura?.numero ? parseNumero(factura.numero)?.anio : undefined);
    setErrores(e);
    if (Object.keys(e).length) return;
    setGuardando(true);
    try {
      if (factura) {
        await actualizarFactura(factura.id, datos);
        let numero = factura.numero;
        if (emitir && !factura.numero) numero = await emitirFactura(factura.id);
        onGuardado({ id: factura.id, numero });
      } else {
        onGuardado(await crearFactura(datos, emitir));
      }
      onCerrar();
    } catch (err) {
      avisar(mensajeError(err), "error");
    } finally {
      setGuardando(false);
    }
  };

  const total = base !== null && base > 0 ? totalFactura({ base_cent: base, iva_pct: d.iva_pct, retencion_pct: d.retencion_pct }) : null;

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={titulo ?? (factura ? (factura.numero ? `Factura ${factura.numero}` : "Borrador de factura") : "Nueva factura")}
      pie={
        <>
          <Button variante="fantasma" onClick={onCerrar}>
            Cancelar
          </Button>
          {emitida ? (
            <Button variante="primario" onClick={() => guardar(false)} disabled={guardando}>
              Guardar
            </Button>
          ) : (
            <>
              <Button onClick={() => guardar(false)} disabled={guardando}>
                Guardar borrador
              </Button>
              <Button variante="primario" onClick={() => guardar(true)} disabled={guardando} title="Le asigna el siguiente número">
                Emitir
              </Button>
            </>
          )}
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          guardar(false);
        }}
        className="grid grid-cols-2 gap-4"
      >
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
        <Field etiqueta="Fecha" error={errores.fecha} ayuda={emitida ? "Debe seguir en el año de su número." : undefined}>
          <Input type="date" value={d.fecha} invalido={!!errores.fecha} onChange={(e) => setD({ ...d, fecha: e.target.value })} />
        </Field>
        <SelectorProyecto clienteId={d.cliente_id} valor={d.proyecto_id} onCambio={(proyecto_id) => setD({ ...d, proyecto_id })} className="col-span-2" />
        <Field etiqueta="Concepto" error={errores.concepto} className="col-span-2">
          <Textarea rows={3} value={d.concepto} invalido={!!errores.concepto} onChange={(e) => setD({ ...d, concepto: e.target.value })} />
        </Field>
        <Field etiqueta="Base imponible (€)" error={errores.base_cent}>
          <Input
            inputMode="decimal"
            value={d.base}
            invalido={!!errores.base_cent}
            placeholder="0,00"
            onChange={(e) => setD({ ...d, base: e.target.value })}
          />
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
        <p className="col-span-2 flex justify-between rounded-lg bg-zinc-50 px-3 py-2 text-sm dark:bg-zinc-800/60">
          <span className="text-zinc-500">Total (base + IVA − retención)</span>
          <span className="font-semibold tabular-nums">{total === null ? "—" : formatEuros(total)}</span>
        </p>
        {!emitida && (
          <p className="col-span-2 text-xs text-zinc-500">
            Un borrador no tiene número. Al emitirla recibe el siguiente número de su año (F-aaaa-nnn) y queda pendiente de cobro.
          </p>
        )}
      </form>
    </Modal>
  );
}
