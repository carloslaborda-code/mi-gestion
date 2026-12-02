import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button, Field, Input, Modal, mensajeError, useAviso } from "../../../components/ui";
import { TIPOS_INTERACCION, type EstadoCliente, type TipoInteraccion } from "../../../types";
import { actualizarProximaAccion, cambiarEstado } from "../api";
import type { Cliente } from "../types";
import { EstadoBadge, ICONO_INTERACCION } from "./comun";

/** Tipo de interacción que se propone según el estado al que se pasa. */
const TIPO_SUGERIDO: Record<EstadoCliente, TipoInteraccion> = {
  por_contactar: "llamada",
  contactado: "whatsapp",
  respondio: "whatsapp",
  demo_reunion: "demo",
  presupuesto_enviado: "email",
  ganado: "reunion",
  perdido: "llamada",
};

/**
 * Se abre al cambiar el estado de un cliente (Kanban o ficha). Registrar la
 * interacción es opcional; también deja actualizar la próxima acción.
 */
export function CambioEstadoModal({
  cliente,
  nuevoEstado,
  onCerrar,
  onHecho,
}: {
  cliente: Cliente | null;
  nuevoEstado: EstadoCliente | null;
  onCerrar: () => void;
  onHecho: () => void;
}) {
  const avisar = useAviso();
  const [registrar, setRegistrar] = useState(true);
  const [tipo, setTipo] = useState<TipoInteraccion>("llamada");
  const [resumen, setResumen] = useState("");
  const [resultado, setResultado] = useState("");
  const [accion, setAccion] = useState("");
  const [fecha, setFecha] = useState("");
  const [guardando, setGuardando] = useState(false);

  const abierto = cliente !== null && nuevoEstado !== null;

  useEffect(() => {
    if (!cliente || !nuevoEstado) return;
    setRegistrar(true);
    setTipo(TIPO_SUGERIDO[nuevoEstado]);
    setResumen("");
    setResultado("");
    setAccion(cliente.proxima_accion ?? "");
    setFecha(cliente.fecha_proxima_accion ?? "");
  }, [cliente, nuevoEstado]);

  if (!cliente || !nuevoEstado) return null;

  const guardar = async (conInteraccion: boolean) => {
    setGuardando(true);
    try {
      await cambiarEstado(
        cliente,
        nuevoEstado,
        conInteraccion ? { tipo, resumen: resumen.trim() || null, resultado: resultado.trim() || null } : undefined,
      );
      const a = accion.trim() || null;
      const f = fecha || null;
      if (a !== cliente.proxima_accion || f !== cliente.fecha_proxima_accion) {
        await actualizarProximaAccion(cliente.id, a, f);
      }
      onHecho();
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
      titulo={`Cambiar estado de ${cliente.nombre_negocio}`}
      pie={
        <>
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button onClick={() => guardar(false)} disabled={guardando}>
            Solo cambiar estado
          </Button>
          <Button variante="primario" onClick={() => guardar(registrar)} disabled={guardando}>
            {registrar ? "Cambiar y registrar" : "Cambiar estado"}
          </Button>
        </>
      }
    >
      <div className="mb-4 flex items-center gap-2">
        <EstadoBadge estado={cliente.estado} />
        <ArrowRight className="h-4 w-4 text-zinc-400" />
        <EstadoBadge estado={nuevoEstado} />
      </div>

      <label className="mb-3 flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={registrar} onChange={(e) => setRegistrar(e.target.checked)} className="accent-marca-600" />
        Registrar también una interacción
      </label>

      {registrar && (
        <div className="mb-4 space-y-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
          <div className="flex flex-wrap gap-1.5">
            {TIPOS_INTERACCION.map((t) => {
              const Icono = ICONO_INTERACCION[t.valor];
              return (
                <button
                  key={t.valor}
                  type="button"
                  onClick={() => setTipo(t.valor)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
                    tipo === t.valor
                      ? "border-marca-500 bg-marca-50 text-marca-700 dark:bg-marca-500/15 dark:text-marca-100"
                      : "border-zinc-300 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  }`}
                >
                  <Icono className="h-3.5 w-3.5" />
                  {t.etiqueta}
                </button>
              );
            })}
          </div>
          <Field etiqueta="Resumen">
            <Input autoFocus value={resumen} onChange={(e) => setResumen(e.target.value)} placeholder="Qué ha pasado" />
          </Field>
          <Field etiqueta="Resultado">
            <Input value={resultado} onChange={(e) => setResultado(e.target.value)} placeholder="Interesado, volver a llamar…" />
          </Field>
        </div>
      )}

      <div className="grid grid-cols-3 gap-3">
        <Field etiqueta="Próxima acción" className="col-span-2">
          <Input value={accion} onChange={(e) => setAccion(e.target.value)} />
        </Field>
        <Field etiqueta="Fecha">
          <Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}
