import { useEffect, useState } from "react";
import { Button, Field, Input, Modal, mensajeError, useAviso } from "../../../components/ui";
import { formatEuros, hoyISO } from "../../../lib/format";
import { marcarCobrada } from "../api";
import type { FacturaListado } from "../types";

export function CobroModal({
  factura,
  onCerrar,
  onCobrada,
}: {
  factura: FacturaListado | null;
  onCerrar: () => void;
  onCobrada: () => void;
}) {
  const avisar = useAviso();
  const [fecha, setFecha] = useState(hoyISO());

  useEffect(() => {
    if (factura) setFecha(hoyISO());
  }, [factura]);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!factura) return;
    try {
      await marcarCobrada(factura.id, fecha);
      avisar(`${factura.numero} cobrada`);
      onCobrada();
      onCerrar();
    } catch (err) {
      avisar(mensajeError(err), "error");
    }
  };

  return (
    <Modal
      abierto={factura !== null}
      onCerrar={onCerrar}
      titulo="Marcar como cobrada"
      ancho="sm"
      pie={
        <>
          <Button variante="fantasma" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button variante="primario" type="submit" form="form-cobro">
            Cobrada
          </Button>
        </>
      }
    >
      {factura && (
        <form id="form-cobro" onSubmit={guardar} className="space-y-4">
          <p className="text-sm">
            {factura.numero} · {factura.cliente_nombre} · <strong className="tabular-nums">{formatEuros(factura.total_cent)}</strong>
          </p>
          <Field etiqueta="Fecha de cobro">
            <Input type="date" autoFocus value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </Field>
        </form>
      )}
    </Modal>
  );
}
