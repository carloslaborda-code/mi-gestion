import { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, Field, Input, Modal, Textarea, mensajeError, useAviso, useConfirmar } from "../../../components/ui";
import { borrarPlantilla, guardarPlantilla, listarPlantillas } from "../api";
import { VARIABLES_PLANTILLA } from "../plantillas";
import type { Plantilla } from "../types";

/** Crear, editar y borrar plantillas de mensaje. */
export function PlantillasModal({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [editando, setEditando] = useState<{ id?: number; nombre: string; texto: string } | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  const cargar = () => listarPlantillas().then(setPlantillas).catch((e) => avisar(mensajeError(e), "error"));

  useEffect(() => {
    if (abierto) {
      setEditando(null);
      cargar();
    }
  }, [abierto]);

  const insertarVariable = (clave: string) => {
    if (!editando) return;
    const el = area.current;
    const marca = `{${clave}}`;
    const ini = el?.selectionStart ?? editando.texto.length;
    const fin = el?.selectionEnd ?? ini;
    const texto = editando.texto.slice(0, ini) + marca + editando.texto.slice(fin);
    setEditando({ ...editando, texto });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(ini + marca.length, ini + marca.length);
    });
  };

  const guardar = async () => {
    if (!editando || !editando.nombre.trim() || !editando.texto.trim()) {
      avisar("Pon un nombre y un texto a la plantilla.", "error");
      return;
    }
    try {
      await guardarPlantilla({ ...editando, nombre: editando.nombre.trim(), texto: editando.texto.trim() });
      setEditando(null);
      await cargar();
      avisar("Plantilla guardada");
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const borrar = async (p: Plantilla) => {
    if (!(await confirmar({ titulo: "Borrar plantilla", mensaje: `¿Borrar «${p.nombre}»?`, confirmar: "Borrar", peligro: true })))
      return;
    try {
      await borrarPlantilla(p.id);
      if (editando?.id === p.id) setEditando(null);
      await cargar();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Plantillas de mensaje" ancho="lg">
      <div className="grid grid-cols-5 gap-4">
        <div className="col-span-2 space-y-1">
          {plantillas.map((p) => (
            <div
              key={p.id}
              className={`group flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${
                editando?.id === p.id ? "bg-marca-50 dark:bg-marca-500/15" : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
              }`}
            >
              <button
                type="button"
                className="flex-1 truncate text-left"
                onClick={() => setEditando({ id: p.id, nombre: p.nombre, texto: p.texto })}
              >
                {p.nombre}
              </button>
              <button
                type="button"
                onClick={() => borrar(p)}
                className="text-zinc-400 opacity-0 hover:text-red-600 group-hover:opacity-100"
                aria-label={`Borrar ${p.nombre}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <Button tamano="sm" variante="fantasma" icono={Plus} onClick={() => setEditando({ nombre: "", texto: "" })}>
            Nueva plantilla
          </Button>
        </div>

        <div className="col-span-3">
          {editando ? (
            <div className="space-y-3">
              <Field etiqueta="Nombre">
                <Input autoFocus value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} />
              </Field>
              <Field etiqueta="Texto">
                <Textarea
                  ref={area}
                  rows={7}
                  value={editando.texto}
                  onChange={(e) => setEditando({ ...editando, texto: e.target.value })}
                />
              </Field>
              <div>
                <p className="mb-1 text-xs text-zinc-500">Insertar variable:</p>
                <div className="flex flex-wrap gap-1.5">
                  {VARIABLES_PLANTILLA.map((v) => (
                    <button
                      key={v.clave}
                      type="button"
                      title={v.descripcion}
                      onClick={() => insertarVariable(v.clave)}
                      className="rounded border border-zinc-300 px-1.5 py-0.5 font-mono text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      {`{${v.clave}}`}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button onClick={() => setEditando(null)}>Cancelar</Button>
                <Button variante="primario" onClick={guardar}>
                  Guardar plantilla
                </Button>
              </div>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-zinc-500">Elige una plantilla para editarla o crea una nueva.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
