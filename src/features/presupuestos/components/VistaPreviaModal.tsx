import { Modal } from "../../../components/ui";
import { VistaPdf } from "../../../components/VistaPdf";
import type { DatosPresupuesto } from "../diseno/contenido";
import type { Diseno } from "../diseno/esquema";
import { usePdf } from "./usePdf";

/** El PDF real del presupuesto, tal y como se exportará. */
export function VistaPreviaModal({ datos, diseno, onCerrar }: { datos: DatosPresupuesto; diseno: Diseno; onCerrar: () => void }) {
  const { bytes, error } = usePdf(datos, diseno);
  return (
    <Modal abierto onCerrar={onCerrar} titulo={`Vista previa · ${datos.presupuesto.numero}`} ancho="xl">
      <div className="-mx-5 -my-4 rounded-b-xl bg-zinc-200 p-6 dark:bg-zinc-800">
        {error ? (
          <p className="py-16 text-center text-sm text-red-600 dark:text-red-400">No se pudo generar el PDF: {error}</p>
        ) : bytes ? (
          <VistaPdf bytes={bytes} className="mx-auto max-w-3xl space-y-6" claseHoja="shadow-lg" />
        ) : (
          <p className="py-32 text-center text-sm text-zinc-500">Preparando la vista previa…</p>
        )}
      </div>
    </Modal>
  );
}
