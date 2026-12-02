import { Copy } from "lucide-react";
import { Button, Modal, useAviso } from "../../../components/ui";
import { copiarAlPortapapeles } from "../../../lib/sistema";

export function RevisionModal({ texto, onCerrar }: { texto: string | null; onCerrar: () => void }) {
  const avisar = useAviso();
  if (texto === null) return null;

  const copiar = async () => {
    await copiarAlPortapapeles(texto);
    avisar("Revisión copiada al portapapeles");
  };

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo="Revisión del viernes"
      ancho="lg"
      pie={
        <>
          <Button onClick={onCerrar}>Cerrar</Button>
          <Button variante="primario" icono={Copy} onClick={copiar} autoFocus>
            Copiar
          </Button>
        </>
      }
    >
      <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-lg bg-zinc-50 p-4 font-mono text-xs leading-relaxed text-zinc-800 dark:bg-zinc-950 dark:text-zinc-200">
        {texto}
      </pre>
    </Modal>
  );
}
