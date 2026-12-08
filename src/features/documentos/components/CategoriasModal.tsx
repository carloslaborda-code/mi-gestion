import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button, Input, Modal, mensajeError } from "../../../components/ui";
import { guardarCategorias } from "../api";
import type { FilaCategoria } from "../logic";

const ICONO = "rounded p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 disabled:pointer-events-none disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-zinc-100";

/** Cambiar nombre, orden, añadir y quitar categorías. Se monta al abrirlo. */
export function CategoriasModal({
  categorias,
  cuantos,
  onCerrar,
  onGuardado,
}: {
  categorias: string[];
  cuantos: Map<string, number>;
  onCerrar: () => void;
  onGuardado: (filas: FilaCategoria[]) => void;
}) {
  const [filas, setFilas] = useState<(FilaCategoria & { clave: number })[]>(() => categorias.map((c, i) => ({ antes: c, nombre: c, clave: i })));
  const [siguiente, setSiguiente] = useState(categorias.length);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const cambiar = (f: typeof filas) => {
    setFilas(f);
    setError(null);
  };
  const mover = (i: number, a: number) => {
    const f = [...filas];
    f.splice(a, 0, ...f.splice(i, 1));
    cambiar(f);
  };
  const guardar = async () => {
    setGuardando(true);
    try {
      await guardarCategorias(filas);
      onGuardado(filas);
    } catch (e) {
      setError(mensajeError(e));
      setGuardando(false);
    }
  };

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo="Categorías"
      ancho="sm"
      pie={
        <>
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button variante="primario" type="submit" form="form-categorias" disabled={guardando}>
            Guardar
          </Button>
        </>
      }
    >
      <form
        id="form-categorias"
        onSubmit={(e) => {
          e.preventDefault();
          guardar();
        }}
      >
        <ul className="space-y-2">
          {filas.map((f, i) => {
            const n = f.antes === null ? 0 : (cuantos.get(f.antes) ?? 0);
            const nombre = f.nombre || "la categoría nueva";
            return (
              <li key={f.clave} className="flex items-center gap-1">
                <Input
                  autoFocus={f.antes === null}
                  aria-label={`Categoría ${i + 1}`}
                  maxLength={40}
                  value={f.nombre}
                  onChange={(e) => cambiar(filas.map((x) => (x === f ? { ...x, nombre: e.target.value } : x)))}
                />
                <button type="button" className={ICONO} disabled={i === 0} onClick={() => mover(i, i - 1)} aria-label={`Subir ${nombre}`}>
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button type="button" className={ICONO} disabled={i === filas.length - 1} onClick={() => mover(i, i + 1)} aria-label={`Bajar ${nombre}`}>
                  <ArrowDown className="h-4 w-4" />
                </button>
                {/* El título va fuera: un botón desactivado no lo enseña. */}
                <span title={n ? `Tiene ${n} ${n === 1 ? "documento" : "documentos"}: cámbialos antes de categoría` : "Quitar"}>
                  <button type="button" className={ICONO} disabled={n > 0} onClick={() => cambiar(filas.filter((x) => x !== f))} aria-label={`Quitar ${nombre}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
        <Button
          tamano="sm"
          variante="fantasma"
          icono={Plus}
          className="mt-3"
          onClick={() => {
            cambiar([...filas, { antes: null, nombre: "", clave: siguiente }]);
            setSiguiente(siguiente + 1);
          }}
        >
          Añadir categoría
        </Button>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        <p className="mt-3 text-xs text-zinc-500">No se puede quitar una categoría con documentos. Si le cambias el nombre, sus documentos la siguen.</p>
      </form>
    </Modal>
  );
}
