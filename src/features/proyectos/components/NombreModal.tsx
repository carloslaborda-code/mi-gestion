import { useEffect, useRef, useState } from "react";
import { Button, Field, Input, Modal, mensajeError } from "../../../components/ui";
import { errorNombreArchivo } from "../logic";
import type { Entrada } from "../types";

/** Nombre de una carpeta nueva, o cambio de nombre de `inicial`. */
export function NombreModal({
  inicial,
  onCerrar,
  onGuardar,
}: {
  inicial: Entrada | null;
  onCerrar: () => void;
  onGuardar: (nombre: string) => Promise<void>;
}) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? "");
  const [error, setError] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Como en el Explorador: se selecciona el nombre sin la extensión.
    const punto = inicial && !inicial.carpeta ? inicial.nombre.lastIndexOf(".") : -1;
    campo.current?.focus();
    campo.current?.setSelectionRange(0, punto > 0 ? punto : (inicial?.nombre.length ?? 0));
  }, [inicial]);

  const guardar = async () => {
    const n = nombre.trim();
    if (n === inicial?.nombre) return onCerrar();
    const e = errorNombreArchivo(n);
    if (e) return setError(e);
    try {
      await onGuardar(n);
    } catch (err) {
      setError(mensajeError(err));
    }
  };

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={inicial ? "Cambiar nombre" : "Nueva carpeta"}
      ancho="sm"
      pie={
        <>
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button variante="primario" type="submit" form="form-nombre">
            {inicial ? "Cambiar" : "Crear"}
          </Button>
        </>
      }
    >
      <form
        id="form-nombre"
        onSubmit={(e) => {
          e.preventDefault();
          guardar();
        }}
      >
        <Field etiqueta="Nombre" error={error ?? undefined}>
          <Input
            ref={campo}
            value={nombre}
            invalido={!!error}
            onChange={(e) => {
              setNombre(e.target.value);
              setError(null);
            }}
          />
        </Field>
      </form>
    </Modal>
  );
}
