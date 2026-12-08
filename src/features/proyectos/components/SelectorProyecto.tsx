import { useEffect, useState } from "react";
import { Field, Select } from "../../../components/ui";
import { listarProyectos } from "../api";
import type { Proyecto } from "../types";

/** Proyecto de un presupuesto o factura: los abiertos del cliente y los que no tienen cliente. No sale si no hay ninguno. */
export function SelectorProyecto({
  clienteId,
  valor,
  onCambio,
  className,
}: {
  clienteId: number;
  valor: number | null;
  onCambio: (id: number | null) => void;
  className?: string;
}) {
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  useEffect(() => {
    listarProyectos()
      .then(setProyectos)
      .catch(() => setProyectos([]));
  }, []);
  const opciones = proyectos.filter(
    (p) => p.id === valor || (p.estado !== "terminado" && (p.cliente_id === null || p.cliente_id === clienteId)),
  );
  if (!opciones.length) return null;
  return (
    <Field etiqueta="Proyecto" className={className}>
      <Select value={valor ?? ""} onChange={(e) => onCambio(Number(e.target.value) || null)}>
        <option value="">— Ninguno —</option>
        {opciones.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nombre}
          </option>
        ))}
      </Select>
    </Field>
  );
}
