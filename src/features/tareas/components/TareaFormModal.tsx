import { useEffect, useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { Button, Field, Input, Modal, Select, Textarea, mensajeError, useAviso, useConfirmar } from "../../../components/ui";
import { mesDe } from "../../../lib/fechas";
import { actualizarTarea, borrarTarea, crearTarea } from "../api";
import { validarTarea, type ErroresTarea } from "../logic";
import { crearProyecto } from "../../proyectos/api";
import { COLORES_PROYECTO, type Proyecto } from "../../proyectos/types";
import { ESTADOS_TAREA, PRIORIDADES, type Tarea, type TareaDatos } from "../types";

const NUEVO_PROYECTO = -1;

function vacia(): TareaDatos {
  return {
    proyecto_id: 0,
    cliente_id: null,
    titulo: "",
    descripcion: null,
    mes: null,
    fecha_limite: null,
    prioridad: "media",
    estado: "pendiente",
  };
}

export function TareaFormModal({
  abierto,
  tarea,
  inicial,
  proyectos,
  clientes,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  /** Si se pasa, edita. */
  tarea?: Tarea | null;
  /** Valores iniciales al crear (proyecto, cliente, mes, fecha…). */
  inicial?: Partial<TareaDatos>;
  proyectos: Pick<Proyecto, "id" | "nombre" | "estado">[];
  clientes: { id: number; nombre_negocio: string }[];
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [d, setD] = useState<TareaDatos>(vacia);
  const [nombreProyecto, setNombreProyecto] = useState("");
  const [errores, setErrores] = useState<ErroresTarea & { nuevo_proyecto?: string }>({});
  const [guardando, setGuardando] = useState(false);

  const disponibles = proyectos.filter((p) => p.estado !== "terminado" || p.id === tarea?.proyecto_id);

  useEffect(() => {
    if (!abierto) return;
    const base = tarea
      ? {
          proyecto_id: tarea.proyecto_id,
          cliente_id: tarea.cliente_id,
          titulo: tarea.titulo,
          descripcion: tarea.descripcion,
          mes: tarea.mes,
          fecha_limite: tarea.fecha_limite,
          prioridad: tarea.prioridad,
          estado: tarea.estado,
        }
      : { ...vacia(), proyecto_id: disponibles[0]?.id ?? NUEVO_PROYECTO, ...inicial };
    setD(base);
    setNombreProyecto("");
    setErrores({});
    // Solo al abrir.
  }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof TareaDatos>(k: K, v: TareaDatos[K]) => setD((p) => ({ ...p, [k]: v }));

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const nuevoProyecto = d.proyecto_id === NUEVO_PROYECTO;
    const datos: TareaDatos = {
      ...d,
      titulo: d.titulo.trim(),
      descripcion: d.descripcion?.trim() || null,
      mes: d.mes || null,
      fecha_limite: d.fecha_limite || null,
    };
    const errs: typeof errores = validarTarea({ ...datos, proyecto_id: nuevoProyecto ? 1 : datos.proyecto_id });
    if (nuevoProyecto && !nombreProyecto.trim()) errs.nuevo_proyecto = "Pon un nombre al proyecto.";
    setErrores(errs);
    if (Object.keys(errs).length) return;

    setGuardando(true);
    try {
      if (nuevoProyecto) {
        datos.proyecto_id = await crearProyecto({
          nombre: nombreProyecto.trim(),
          cliente_id: datos.cliente_id,
          estado: "activo",
          color: COLORES_PROYECTO[proyectos.length % COLORES_PROYECTO.length],
        });
      }
      if (tarea) await actualizarTarea(tarea.id, datos);
      else await crearTarea(datos);
      avisar(tarea ? "Tarea guardada" : "Tarea creada");
      onGuardado();
    } catch (err) {
      avisar(mensajeError(err), "error");
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (!tarea) return;
    const ok = await confirmar({
      titulo: "Borrar tarea",
      mensaje: `¿Borrar «${tarea.titulo}»? No se puede deshacer.`,
      confirmar: "Borrar",
      peligro: true,
    });
    if (!ok) return;
    try {
      await borrarTarea(tarea.id);
      avisar("Tarea borrada");
      onGuardado();
    } catch (err) {
      avisar(mensajeError(err), "error");
    }
  };

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={tarea ? "Editar tarea" : "Nueva tarea"}
      pie={
        <>
          {tarea && (
            <Button variante="fantasma" icono={Trash2} onClick={borrar} className="mr-auto hover:!text-red-600">
              Borrar
            </Button>
          )}
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button variante="primario" type="submit" form="form-tarea" disabled={guardando}>
            {tarea ? "Guardar" : "Crear tarea"}
          </Button>
        </>
      }
    >
      <form id="form-tarea" onSubmit={guardar} className="grid grid-cols-6 gap-4" noValidate>
        <Field etiqueta="Título *" error={errores.titulo} className="col-span-6">
          <Input autoFocus value={d.titulo} onChange={(e) => set("titulo", e.target.value)} invalido={!!errores.titulo} />
        </Field>

        <Field etiqueta="Proyecto *" error={errores.proyecto_id} className="col-span-3">
          <Select value={d.proyecto_id} onChange={(e) => set("proyecto_id", Number(e.target.value))}>
            {disponibles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
            <option value={NUEVO_PROYECTO}>+ Nuevo proyecto…</option>
          </Select>
        </Field>
        <Field etiqueta="Cliente" className="col-span-3">
          <Select value={d.cliente_id ?? ""} onChange={(e) => set("cliente_id", e.target.value ? Number(e.target.value) : null)}>
            <option value="">— Ninguno —</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre_negocio}
              </option>
            ))}
          </Select>
        </Field>

        {d.proyecto_id === NUEVO_PROYECTO && (
          <Field etiqueta="Nombre del nuevo proyecto" error={errores.nuevo_proyecto} className="col-span-6">
            <Input
              value={nombreProyecto}
              onChange={(e) => setNombreProyecto(e.target.value)}
              placeholder="Web de Bar Pepe, Campaña de verano…"
              invalido={!!errores.nuevo_proyecto}
            />
          </Field>
        )}

        <Field etiqueta="Mes" error={errores.mes} className="col-span-2">
          <Input type="month" value={d.mes ?? ""} onChange={(e) => set("mes", e.target.value || null)} />
        </Field>
        <Field etiqueta="Fecha límite" error={errores.fecha_limite} className="col-span-2">
          <Input
            type="date"
            value={d.fecha_limite ?? ""}
            onChange={(e) => {
              const f = e.target.value || null;
              // Si se pone una fecha, el mes la sigue.
              setD((p) => ({ ...p, fecha_limite: f, mes: f ? mesDe(f) : p.mes }));
            }}
          />
        </Field>
        <Field etiqueta="Prioridad" className="col-span-2">
          <Select value={d.prioridad} onChange={(e) => set("prioridad", e.target.value as TareaDatos["prioridad"])}>
            {PRIORIDADES.map((p) => (
              <option key={p.valor} value={p.valor}>
                {p.etiqueta}
              </option>
            ))}
          </Select>
        </Field>

        <div className="col-span-6">
          <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">Estado</span>
          <div className="flex rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800" role="radiogroup" aria-label="Estado">
            {ESTADOS_TAREA.map((s) => (
              <button
                key={s.valor}
                type="button"
                role="radio"
                aria-checked={d.estado === s.valor}
                onClick={() => set("estado", s.valor)}
                className={`flex-1 rounded-md py-1 text-sm font-medium ${
                  d.estado === s.valor ? "bg-white shadow-sm dark:bg-zinc-700" : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                }`}
              >
                {s.etiqueta}
              </button>
            ))}
          </div>
        </div>

        <Field etiqueta="Descripción" className="col-span-6">
          <Textarea value={d.descripcion ?? ""} onChange={(e) => set("descripcion", e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
