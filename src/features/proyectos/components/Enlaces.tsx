import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Card, Field, Input, Modal, Select, mensajeError, useAviso, useConfirmar } from "../../../components/ui";
import { abrirEnlace } from "../../../lib/sistema";
import { borrarEnlace, guardarEnlace, listarEnlaces } from "../api";
import { tipoEnlace } from "../logic";
import { TIPOS_ENLACE, type Enlace, type TipoEnlace } from "../types";
import { ICONO_ENLACE } from "./comun";

interface Borrador {
  id?: number;
  titulo: string;
  url: string;
  /** Sin elegir: se deduce de la dirección. */
  tipo?: TipoEnlace;
}

export function Enlaces({ proyectoId }: { proyectoId: number }) {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [enlaces, setEnlaces] = useState<Enlace[]>([]);
  const [d, setD] = useState<Borrador | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(
    () =>
      listarEnlaces(proyectoId)
        .then(setEnlaces)
        .catch((e) => avisar(mensajeError(e), "error")),
    [proyectoId, avisar],
  );
  useEffect(() => {
    cargar();
  }, [cargar]);

  const editar = (b: Borrador) => {
    setError(null);
    setD(b);
  };
  const guardar = async () => {
    if (!d) return;
    try {
      await guardarEnlace(proyectoId, d, d.id);
      setD(null);
      cargar();
    } catch (e) {
      setError(mensajeError(e));
    }
  };
  const borrar = async (e: Enlace) => {
    if (!(await confirmar({ titulo: "Borrar enlace", mensaje: `¿Borrar «${e.titulo}»?`, confirmar: "Borrar", peligro: true }))) return;
    await borrarEnlace(e.id).catch((err) => avisar(mensajeError(err), "error"));
    cargar();
  };

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">Enlaces</h2>
        <Button tamano="sm" variante="fantasma" icono={Plus} onClick={() => editar({ titulo: "", url: "" })}>
          Añadir
        </Button>
      </div>
      {enlaces.length === 0 ? (
        <p className="text-sm text-zinc-500">Figma, GitHub, la web publicada, una carpeta de Drive…</p>
      ) : (
        <ul className="-mx-2 space-y-0.5">
          {enlaces.map((e) => {
            const Icono = ICONO_ENLACE[e.tipo];
            return (
              <li key={e.id} className="group flex items-center gap-1 rounded-lg px-2 hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                <button
                  type="button"
                  onClick={() => abrirEnlace(e.url).catch((err) => avisar(mensajeError(err), "error"))}
                  title={`Abrir ${e.url}`}
                  className="flex min-w-0 flex-1 items-center gap-3 py-2 text-left"
                >
                  <Icono className="h-4 w-4 shrink-0 text-marca-500" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{e.titulo}</span>
                    <span className="block truncate text-xs text-zinc-500">{e.url.replace(/^https?:\/\/(www\.)?/, "")}</span>
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                </button>
                <span className="flex opacity-0 focus-within:opacity-100 group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => editar(e)}
                    className="rounded p-1 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
                    aria-label={`Editar ${e.titulo}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => borrar(e)} className="rounded p-1 text-zinc-400 hover:text-red-600" aria-label={`Borrar ${e.titulo}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Modal
        abierto={d !== null}
        onCerrar={() => setD(null)}
        titulo={d?.id ? "Editar enlace" : "Nuevo enlace"}
        ancho="sm"
        pie={
          <>
            <Button onClick={() => setD(null)}>Cancelar</Button>
            <Button variante="primario" type="submit" form="form-enlace">
              Guardar
            </Button>
          </>
        }
      >
        {d && (
          <form
            id="form-enlace"
            noValidate
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              guardar();
            }}
          >
            <Field etiqueta="Dirección *" error={error ?? undefined}>
              <Input autoFocus value={d.url} invalido={!!error} placeholder="figma.com/file/…" onChange={(e) => setD({ ...d, url: e.target.value })} />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field etiqueta="Título" className="col-span-2">
                <Input value={d.titulo} maxLength={120} onChange={(e) => setD({ ...d, titulo: e.target.value })} />
              </Field>
              <Field etiqueta="Tipo">
                <Select value={d.tipo ?? tipoEnlace(d.url)} onChange={(e) => setD({ ...d, tipo: e.target.value as TipoEnlace })}>
                  {TIPOS_ENLACE.map((t) => (
                    <option key={t.valor} value={t.valor}>
                      {t.etiqueta}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </form>
        )}
      </Modal>
    </Card>
  );
}
