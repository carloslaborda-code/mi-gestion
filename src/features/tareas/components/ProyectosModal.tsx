import { useEffect, useState } from "react";
import { Check, Plus, Trash2, TriangleAlert, Upload } from "lucide-react";
import { Button, Field, Input, Modal, Select, mensajeError, useAviso, useConfirmar } from "../../../components/ui";
import { borrarProyecto, cargarPlan, guardarProyecto } from "../api";
import { PLANES_LOCALES } from "../planesLocales";
import { COLORES_PROYECTO, ESTADOS_PROYECTO, type ProyectoConCuentas, type ProyectoDatos } from "../types";

type Edicion = ProyectoDatos & { id?: number };

export function ProyectosModal({
  abierto,
  proyectos,
  clientes,
  onCerrar,
  onCambio,
}: {
  abierto: boolean;
  proyectos: ProyectoConCuentas[];
  clientes: { id: number; nombre_negocio: string }[];
  onCerrar: () => void;
  onCambio: () => void;
}) {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (abierto) setEdicion(null);
  }, [abierto]);

  const nuevo = () => {
    setError(null);
    setEdicion({ nombre: "", cliente_id: null, estado: "activo", color: COLORES_PROYECTO[proyectos.length % COLORES_PROYECTO.length] });
  };

  const guardar = async () => {
    if (!edicion) return;
    if (!edicion.nombre.trim()) {
      setError("Pon un nombre al proyecto.");
      return;
    }
    try {
      await guardarProyecto({ ...edicion, nombre: edicion.nombre.trim() }, edicion.id);
      setEdicion(null);
      onCambio();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const borrar = async (p: ProyectoConCuentas) => {
    const ok = await confirmar({
      titulo: "Borrar proyecto",
      mensaje: (
        <>
          ¿Borrar <strong>{p.nombre}</strong>
          {p.total > 0 ? (
            <>
              {" "}
              y sus <strong>{p.total} tareas</strong>? Si solo quieres quitarlo de en medio, márcalo como «Terminado».
            </>
          ) : (
            "?"
          )}{" "}
          No se puede deshacer.
        </>
      ),
      confirmar: "Borrar",
      peligro: true,
    });
    if (!ok) return;
    try {
      await borrarProyecto(p.id);
      if (edicion?.id === p.id) setEdicion(null);
      onCambio();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const cargar = async (i: number) => {
    const plan = PLANES_LOCALES[i].plan;
    if (!plan) return;
    try {
      await cargarPlan(plan);
      avisar(`«${plan.proyecto.nombre}» cargado con ${plan.tareas.length} tareas`);
      onCambio();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const nombres = new Set(proyectos.map((p) => p.nombre.toLowerCase()));

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Proyectos" ancho="lg">
      {PLANES_LOCALES.length > 0 && (
        <div className="mb-4 space-y-2">
          {PLANES_LOCALES.map((pl, i) =>
            pl.error ? (
              <p key={pl.archivo} className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                privado/{pl.archivo} no es válido: {pl.error}
              </p>
            ) : (
              pl.plan &&
              !nombres.has(pl.plan.proyecto.nombre.toLowerCase()) && (
                <div
                  key={pl.archivo}
                  className="flex items-center justify-between gap-3 rounded-lg border border-marca-200 bg-marca-50 p-3 text-sm dark:border-marca-500/30 dark:bg-marca-500/10"
                >
                  <span>
                    Tienes un plan listo para cargar: <strong>{pl.plan.proyecto.nombre}</strong> ({pl.plan.tareas.length} tareas)
                  </span>
                  <Button variante="primario" tamano="sm" icono={Upload} onClick={() => cargar(i)}>
                    Cargar plan
                  </Button>
                </div>
              )
            ),
          )}
        </div>
      )}

      <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
        {proyectos.map((p) => (
          <li key={p.id} className="group flex items-center gap-3 py-2">
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
            <button
              type="button"
              className="min-w-0 flex-1 text-left"
              onClick={() => {
                setError(null);
                setEdicion({ id: p.id, nombre: p.nombre, cliente_id: p.cliente_id, estado: p.estado, color: p.color });
              }}
            >
              <p className={`truncate text-sm font-medium ${p.estado === "terminado" ? "text-zinc-400 line-through" : ""}`}>{p.nombre}</p>
              <p className="text-xs text-zinc-500">
                {[
                  ESTADOS_PROYECTO.find((e) => e.valor === p.estado)?.etiqueta,
                  p.cliente_nombre,
                  `${p.pendientes} pendientes de ${p.total}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </button>
            <button
              type="button"
              onClick={() => borrar(p)}
              className="rounded p-1 text-zinc-400 opacity-0 hover:text-red-600 group-hover:opacity-100"
              aria-label={`Borrar ${p.nombre}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
        {proyectos.length === 0 && <li className="py-6 text-center text-sm text-zinc-500">Aún no hay proyectos.</li>}
      </ul>

      {edicion ? (
        <div className="mt-4 space-y-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <div className="grid grid-cols-2 gap-3">
            <Field etiqueta="Nombre" error={error ?? undefined} className="col-span-2">
              <Input autoFocus value={edicion.nombre} onChange={(e) => setEdicion({ ...edicion, nombre: e.target.value })} />
            </Field>
            <Field etiqueta="Estado">
              <Select value={edicion.estado} onChange={(e) => setEdicion({ ...edicion, estado: e.target.value as Edicion["estado"] })}>
                {ESTADOS_PROYECTO.map((s) => (
                  <option key={s.valor} value={s.valor}>
                    {s.etiqueta}
                  </option>
                ))}
              </Select>
            </Field>
            <Field etiqueta="Cliente">
              <Select
                value={edicion.cliente_id ?? ""}
                onChange={(e) => setEdicion({ ...edicion, cliente_id: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">— Ninguno —</option>
                {clientes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre_negocio}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div>
            <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">Color</span>
            <div className="flex gap-2" role="radiogroup" aria-label="Color">
              {COLORES_PROYECTO.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={edicion.color === c}
                  aria-label={c}
                  onClick={() => setEdicion({ ...edicion, color: c })}
                  className="flex h-7 w-7 items-center justify-center rounded-full ring-offset-2 ring-offset-white dark:ring-offset-zinc-900"
                  style={{ backgroundColor: c, boxShadow: edicion.color === c ? `0 0 0 2px ${c}` : undefined }}
                >
                  {edicion.color === c && <Check className="h-4 w-4 text-white" />}
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setEdicion(null)}>Cancelar</Button>
            <Button variante="primario" onClick={guardar}>
              {edicion.id ? "Guardar" : "Crear proyecto"}
            </Button>
          </div>
        </div>
      ) : (
        <Button className="mt-3" variante="fantasma" icono={Plus} onClick={nuevo}>
          Nuevo proyecto
        </Button>
      )}
    </Modal>
  );
}
