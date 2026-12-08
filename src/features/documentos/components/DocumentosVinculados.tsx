import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { Card, mensajeError, useAviso } from "../../../components/ui";
import { formatFecha } from "../../../lib/format";
import { listarDocumentos } from "../api";
import type { DocumentoListado } from "../types";
import { Caducidad, elegirDocumentos } from "./comun";
import { SubirDocumentos } from "./SubirDocumentos";

/** Documentos de un cliente o de un proyecto, con un botón para guardar más. */
export function DocumentosVinculados({ clienteId, proyectoId }: { clienteId?: number; proyectoId?: number }) {
  const avisar = useAviso();
  const [docs, setDocs] = useState<DocumentoListado[]>([]);
  const [rutas, setRutas] = useState<string[] | null>(null);

  const cargar = useCallback(
    // En un proyecto, `clienteId` es solo el que se propone al guardar.
    () =>
      listarDocumentos(proyectoId ? { proyecto_id: proyectoId } : { cliente_id: clienteId })
        .then(setDocs)
        .catch((e) => avisar(mensajeError(e), "error")),
    [clienteId, proyectoId, avisar],
  );
  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <Card className="!p-4">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Documentos</h2>
        <button
          type="button"
          onClick={() =>
            elegirDocumentos()
              .then(setRutas)
              .catch((e) => avisar(mensajeError(e), "error"))
          }
          className="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          aria-label="Guardar un documento aquí"
          title="Guardar un documento aquí"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
      {docs.length === 0 ? (
        <p className="text-xs text-zinc-500">Sin documentos.</p>
      ) : (
        <ul className="space-y-1.5 text-xs">
          {docs.map((d) => (
            <li key={d.id} className="flex justify-between gap-2">
              <Link to={`/documentos?doc=${d.id}`} className="truncate font-medium hover:text-marca-600 hover:underline">
                {d.titulo}
              </Link>
              <span className="shrink-0 text-zinc-500">{d.fecha_caducidad ? <Caducidad documento={d} prefijo="Caduca " /> : formatFecha(d.fecha_documento)}</span>
            </li>
          ))}
        </ul>
      )}
      {rutas && (
        <SubirDocumentos
          rutas={rutas}
          inicial={{ cliente_id: clienteId ?? null, proyecto_id: proyectoId ?? null }}
          onGuardado={cargar}
          onCerrar={() => setRutas(null)}
        />
      )}
    </Card>
  );
}
