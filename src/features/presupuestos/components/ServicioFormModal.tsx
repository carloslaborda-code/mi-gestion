import { useEffect, useState } from "react";
import { Button, Field, Input, Modal, Select, Textarea, mensajeError, useAviso } from "../../../components/ui";
import { parseEuros } from "../../../lib/format";
import type { TipoCobro } from "../../../types";
import { actualizarServicio, crearServicio } from "../api";
import { centimosATexto } from "../editor";
import type { Servicio } from "../types";
import { TIPOS_COBRO } from "./comun";

interface Borrador {
  nombre: string;
  descripcion: string;
  precio: string;
  tipo: TipoCobro;
  activo: boolean;
}

export function ServicioFormModal({
  abierto,
  servicio,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  servicio?: Servicio;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const avisar = useAviso();
  const [d, setD] = useState<Borrador>({ nombre: "", descripcion: "", precio: "", tipo: "unico", activo: true });
  const [errores, setErrores] = useState<{ nombre?: string; precio?: string }>({});
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setErrores({});
    setD(
      servicio
        ? {
            nombre: servicio.nombre,
            descripcion: servicio.descripcion ?? "",
            precio: centimosATexto(servicio.precio_base_cent),
            tipo: servicio.tipo,
            activo: !!servicio.activo,
          }
        : { nombre: "", descripcion: "", precio: "", tipo: "unico", activo: true },
    );
  }, [abierto, servicio]);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const precio = parseEuros(d.precio);
    const err: typeof errores = {};
    if (!d.nombre.trim()) err.nombre = "Pon un nombre.";
    if (precio === null || precio < 0) err.precio = "Importe no válido (ej.: 900 o 45,50).";
    setErrores(err);
    if (Object.keys(err).length) return;
    const datos = {
      nombre: d.nombre.trim(),
      descripcion: d.descripcion.trim() || null,
      precio_base_cent: precio!,
      tipo: d.tipo,
      activo: d.activo ? 1 : 0,
    };
    setGuardando(true);
    try {
      if (servicio) await actualizarServicio(servicio.id, datos);
      else await crearServicio(datos);
      onGuardado();
      onCerrar();
    } catch (e) {
      avisar(mensajeError(e), "error");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={servicio ? "Editar servicio" : "Nuevo servicio"}
      ancho="sm"
      pie={
        <>
          <Button variante="fantasma" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button variante="primario" type="submit" form="form-servicio" disabled={guardando}>
            Guardar
          </Button>
        </>
      }
    >
      <form id="form-servicio" onSubmit={guardar} className="grid grid-cols-2 gap-4">
        <Field etiqueta="Nombre" error={errores.nombre} className="col-span-2">
          <Input autoFocus value={d.nombre} invalido={!!errores.nombre} onChange={(e) => setD({ ...d, nombre: e.target.value })} />
        </Field>
        <Field etiqueta="Precio sin IVA (€)" error={errores.precio}>
          <Input
            inputMode="decimal"
            value={d.precio}
            invalido={!!errores.precio}
            placeholder="0,00"
            onChange={(e) => setD({ ...d, precio: e.target.value })}
          />
        </Field>
        <Field etiqueta="Tipo">
          <Select value={d.tipo} onChange={(e) => setD({ ...d, tipo: e.target.value as TipoCobro })}>
            {TIPOS_COBRO.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.etiqueta}
              </option>
            ))}
          </Select>
        </Field>
        <Field etiqueta="Descripción (opcional)" ayuda="Se añade al concepto en el presupuesto." className="col-span-2">
          <Textarea rows={2} value={d.descripcion} onChange={(e) => setD({ ...d, descripcion: e.target.value })} />
        </Field>
        <label className="col-span-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={d.activo}
            onChange={(e) => setD({ ...d, activo: e.target.checked })}
            className="accent-marca-600"
          />
          Activo (aparece al añadir líneas)
        </label>
      </form>
    </Modal>
  );
}
