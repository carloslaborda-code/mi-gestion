import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { Button, Card, mensajeError, useAviso } from "../../../components/ui";
import { useAtajoNuevo } from "../../../lib/atajos";
import { cambiarEstadoTarea, listarTareas } from "../../tareas/api";
import { FilaTarea } from "../../tareas/components/comun";
import { TareaFormModal } from "../../tareas/components/TareaFormModal";
import { compararLista } from "../../tareas/logic";
import type { Tarea } from "../../tareas/types";
import { listarProyectos } from "../api";
import type { Proyecto } from "../types";

export function TareasProyecto({
  proyecto,
  clientes,
  onCambio,
}: {
  proyecto: Proyecto;
  clientes: { id: number; nombre_negocio: string }[];
  onCambio: () => void;
}) {
  const avisar = useAviso();
  const [tareas, setTareas] = useState<Tarea[] | null>(null);
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [verHechas, setVerHechas] = useState(false);
  const [form, setForm] = useState<{ tarea?: Tarea } | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [t, p] = await Promise.all([listarTareas(), listarProyectos()]);
      setTareas(t.filter((x) => x.proyecto_id === proyecto.id).sort(compararLista));
      setProyectos(p);
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  }, [proyecto.id, avisar]);
  useEffect(() => {
    cargar();
  }, [cargar]);
  useAtajoNuevo(() => setForm({}));

  const trasCambio = () => {
    cargar();
    onCambio();
  };
  const hechas = tareas?.filter((t) => t.estado === "hecha").length ?? 0;
  const visibles = tareas?.filter((t) => verHechas || t.estado !== "hecha") ?? [];

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-semibold">Tareas</h2>
        <div className="flex items-center gap-4">
          {hechas > 0 && (
            <label className="flex items-center gap-2 text-sm text-zinc-500">
              <input type="checkbox" checked={verHechas} onChange={(e) => setVerHechas(e.target.checked)} className="accent-marca-600" />
              Ver hechas ({hechas})
            </label>
          )}
          <Button tamano="sm" icono={Plus} onClick={() => setForm({})} title="Ctrl+N">
            Nueva tarea
          </Button>
        </div>
      </div>
      {tareas && visibles.length === 0 && (
        <p className="py-6 text-center text-sm text-zinc-500">{hechas ? "Todo hecho." : "Este proyecto aún no tiene tareas."}</p>
      )}
      <div className="-mx-3">
        {visibles.map((t) => (
          <FilaTarea
            key={t.id}
            tarea={t}
            mostrarMes
            onAbrir={() => setForm({ tarea: t })}
            onHecha={(hecha) =>
              cambiarEstadoTarea(t.id, hecha ? "hecha" : "pendiente")
                .then(trasCambio)
                .catch((e) => avisar(mensajeError(e), "error"))
            }
          />
        ))}
      </div>
      <TareaFormModal
        abierto={form !== null}
        tarea={form?.tarea}
        inicial={{ proyecto_id: proyecto.id, cliente_id: proyecto.cliente_id }}
        // El formulario solo ofrece proyectos sin terminar: este tiene que salir siempre.
        proyectos={proyectos.map((p) => (p.id === proyecto.id ? { ...p, estado: "activo" as const } : p))}
        clientes={clientes}
        onCerrar={() => setForm(null)}
        onGuardado={() => {
          setForm(null);
          trasCambio();
        }}
      />
    </Card>
  );
}
