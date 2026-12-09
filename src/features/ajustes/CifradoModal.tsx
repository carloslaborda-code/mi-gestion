import { useState } from "react";
import { Button, Field, Input, Modal, mensajeError, useAviso } from "../../components/ui";
import { errorContrasena } from "./copias";
import { activarCifrado } from "./copiasApi";

/** Poner o cambiar la contraseña de las copias. Se monta al abrirlo, así no conserva lo escrito. */
export function CifradoModal({ cambiar, onCerrar, onHecho }: { cambiar: boolean; onCerrar: () => void; onHecho: () => void }) {
  const avisar = useAviso();
  const [contrasena, setContrasena] = useState("");
  const [repetida, setRepetida] = useState("");
  const [ver, setVer] = useState(false);
  const [apuntada, setApuntada] = useState(false);
  const [intentado, setIntentado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const errores = intentado ? errorContrasena(contrasena, repetida) : {};

  const guardar = async () => {
    setIntentado(true);
    if (Object.keys(errorContrasena(contrasena, repetida)).length || !apuntada) return;
    setGuardando(true);
    try {
      await activarCifrado(contrasena);
      onHecho();
    } catch (e) {
      avisar(mensajeError(e), "error");
      setGuardando(false);
    }
  };

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={cambiar ? "Contraseña de las copias" : "Cifrar las copias"}
      pie={
        <>
          <Button variante="fantasma" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button variante="primario" type="submit" form="cifrado" disabled={guardando}>
            {cambiar ? "Guardar contraseña" : "Cifrar las copias"}
          </Button>
        </>
      }
    >
      <form
        id="cifrado"
        className="space-y-4 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          guardar();
        }}
      >
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <strong>Si pierdes la contraseña, las copias cifradas no se pueden recuperar.</strong> Nadie puede restablecerla. Apúntala fuera de
          este ordenador, por ejemplo en un gestor de contraseñas o en papel.
        </p>
        <Field etiqueta="Contraseña" error={errores.contrasena}>
          <Input
            autoFocus
            type={ver ? "text" : "password"}
            autoComplete="new-password"
            value={contrasena}
            invalido={!!errores.contrasena}
            onChange={(e) => setContrasena(e.target.value)}
          />
        </Field>
        <Field etiqueta="Repite la contraseña" error={errores.repetida}>
          <Input
            type={ver ? "text" : "password"}
            autoComplete="new-password"
            value={repetida}
            invalido={!!errores.repetida}
            onChange={(e) => setRepetida(e.target.value)}
          />
        </Field>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} className="accent-marca-600" /> Ver la contraseña
        </label>
        <div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={apuntada} onChange={(e) => setApuntada(e.target.checked)} className="accent-marca-600" /> La he apuntado
            en un sitio seguro
          </label>
          {intentado && !apuntada && <p className="mt-1 text-xs text-red-600 dark:text-red-400">Apúntala antes de seguir y marca la casilla.</p>}
        </div>
        <p className="text-xs text-zinc-500">
          {cambiar
            ? "Las copias que ya tienes siguen necesitando la contraseña con la que se hicieron."
            : "Windows guarda la contraseña en este ordenador para que la copia diaria funcione sola."}
        </p>
      </form>
    </Modal>
  );
}
