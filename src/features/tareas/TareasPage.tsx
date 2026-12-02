import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarDays, Columns3, FolderKanban, ListTodo, Plus, Upload } from "lucide-react";
import { Button, Card, PageHeader, mensajeError, useAviso } from "../../components/ui";
import { useAtajoNuevo } from "../../lib/atajos";
import { mesDe } from "../../lib/fechas";
import { hoyISO } from "../../lib/format";
import type { EstadoTarea } from "../../types";
import { actualizarProximaAccion, listarClientes } from "../clientes/api";
import { accionesClientes, aplicarOrden, cambiarEstadoTarea, cargarPlan, listarProyectos, listarTareas } from "./api";
import { moverTarea, type AccionCliente } from "./logic";
import { PLANES_LOCALES } from "./planesLocales";
import type { ProyectoConCuentas, Tarea, TareaDatos } from "./types";
import { ProyectosModal } from "./components/ProyectosModal";
import { TareaFormModal } from "./components/TareaFormModal";
import { VistaAgenda } from "./components/VistaAgenda";
import { VistaKanban } from "./components/VistaKanban";
import { VistaMes } from "./components/VistaMes";

type Vista = "agenda" | "mes" | "kanban";

const VISTAS = [
  { valor: "agenda", nombre: "Hoy / Esta semana", icono: CalendarDays },
  { valor: "mes", nombre: "Por mes", icono: ListTodo },
  { valor: "kanban", nombre: "Kanban", icono: Columns3 },
] as const;

// Se conservan mientras la app está abierta.
let proyectoMemoria: number | null = null;
let ocultarHechasMemoria = true;

export function TareasPage() {
  const avisar = useAviso();
  const [params, setParams] = useSearchParams();
  const [tareas, setTareas] = useState<Tarea[] | null>(null);
  const [proyectos, setProyectos] = useState<ProyectoConCuentas[]>([]);
  const [clientes, setClientes] = useState<{ id: number; nombre_negocio: string }[]>([]);
  const [acciones, setAcciones] = useState<AccionCliente[]>([]);
  const [vista, setVistaState] = useState<Vista>(() => (localStorage.getItem("tareas.vista") as Vista) || "agenda");
  const [proyecto, setProyectoState] = useState<number | null>(proyectoMemoria);
  const [ocultarHechas, setOcultarHechasState] = useState(ocultarHechasMemoria);
  const [form, setForm] = useState<{ tarea?: Tarea; inicial?: Partial<TareaDatos> } | null>(null);
  const [gestionar, setGestionar] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [t, p, c, a] = await Promise.all([listarTareas(), listarProyectos(), listarClientes(), accionesClientes()]);
      setTareas(t);
      setProyectos(p);
      setClientes(c.filter((x) => !x.archivado).map(({ id, nombre_negocio }) => ({ id, nombre_negocio })));
      setAcciones(a);
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  }, [avisar]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Enlaces desde el buscador o la ficha de cliente: ?tarea=ID o ?proyecto=ID
  useEffect(() => {
    if (!tareas) return;
    const idTarea = Number(params.get("tarea"));
    const idProyecto = Number(params.get("proyecto"));
    if (!idTarea && !idProyecto) return;
    if (idTarea) {
      const t = tareas.find((x) => x.id === idTarea);
      if (t) setForm({ tarea: t });
    }
    if (idProyecto) setProyecto(idProyecto);
    setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tareas, params]);

  const setVista = (v: Vista) => {
    localStorage.setItem("tareas.vista", v);
    setVistaState(v);
  };
  const setProyecto = (p: number | null) => setProyectoState((proyectoMemoria = p));
  const setOcultarHechas = (v: boolean) => setOcultarHechasState((ocultarHechasMemoria = v));

  const visibles = useMemo(
    () =>
      (tareas ?? []).filter((t) => (proyecto ? t.proyecto_id === proyecto : t.proyecto_estado !== "terminado")),
    [tareas, proyecto],
  );

  const nueva = (inicial: Partial<TareaDatos> = {}) => {
    const hoy = hoyISO();
    const porVista: Partial<TareaDatos> =
      vista === "agenda" ? { fecha_limite: hoy, mes: mesDe(hoy) } : vista === "mes" ? { mes: mesDe(hoy) } : {};
    setForm({ inicial: { ...porVista, ...(proyecto ? { proyecto_id: proyecto } : {}), ...inicial } });
  };
  useAtajoNuevo(() => nueva());

  const marcarHecha = async (t: Tarea, hecha: boolean) => {
    try {
      await cambiarEstadoTarea(t.id, hecha ? "hecha" : "pendiente");
      cargar();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const mover = async (id: number, estado: EstadoTarea, antesDe: number | null) => {
    if (!tareas) return;
    const cambios = moverTarea(tareas, id, estado, antesDe);
    if (!cambios.length) return;
    // Actualización optimista para que la tarjeta no "salte".
    setTareas(tareas.map((t) => {
      const c = cambios.find((x) => x.id === t.id);
      return c ? { ...t, estado: c.estado, orden: c.orden } : t;
    }));
    try {
      await aplicarOrden(cambios);
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
    cargar();
  };

  const accionHecha = async (c: AccionCliente) => {
    try {
      await actualizarProximaAccion(c.id, null, null);
      avisar(`Próxima acción de ${c.nombre_negocio} marcada como hecha`);
      cargar();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const planPendiente = PLANES_LOCALES.find(
    (p) => p.plan && !proyectos.some((x) => x.nombre.toLowerCase() === p.plan!.proyecto.nombre.toLowerCase()),
  )?.plan;

  const cargarPlanPendiente = async () => {
    if (!planPendiente) return;
    try {
      await cargarPlan(planPendiente);
      avisar(`«${planPendiente.proyecto.nombre}» cargado con ${planPendiente.tareas.length} tareas`);
      cargar();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const chips = proyectos.filter((p) => p.estado !== "terminado" || p.id === proyecto);

  return (
    <>
      <PageHeader
        titulo="Tareas"
        descripcion="Tu plan de negocio y tus proyectos."
        acciones={
          <>
            <Button icono={FolderKanban} onClick={() => setGestionar(true)}>
              Proyectos
            </Button>
            <Button variante="primario" icono={Plus} onClick={() => nueva()} title="Ctrl+N">
              Nueva tarea
            </Button>
          </>
        }
      />

      {tareas && proyectos.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-16 text-center">
          <FolderKanban className="h-10 w-10 text-zinc-400" />
          <p className="font-medium">Aún no tienes proyectos</p>
          <p className="max-w-md text-sm text-zinc-500">
            Las tareas se organizan en proyectos: tu plan de negocio, cada encargo de un cliente, una campaña…
          </p>
          <div className="mt-2 flex gap-2">
            {planPendiente && (
              <Button icono={Upload} onClick={cargarPlanPendiente}>
                Cargar «{planPendiente.proyecto.nombre}» ({planPendiente.tareas.length} tareas)
              </Button>
            )}
            <Button variante="primario" icono={Plus} onClick={() => nueva()}>
              Nueva tarea
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-800" role="tablist" aria-label="Vista">
              {VISTAS.map(({ valor, nombre, icono: Icono }) => (
                <button
                  key={valor}
                  role="tab"
                  aria-selected={vista === valor}
                  onClick={() => setVista(valor)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium ${
                    vista === valor
                      ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-100"
                      : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  }`}
                >
                  <Icono className="h-4 w-4" />
                  {nombre}
                </button>
              ))}
            </div>
            {vista === "mes" && (
              <label className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                <input
                  type="checkbox"
                  checked={ocultarHechas}
                  onChange={(e) => setOcultarHechas(e.target.checked)}
                  className="accent-marca-600"
                />
                Ocultar hechas
              </label>
            )}
          </div>

          <div className="mb-5 flex flex-wrap gap-2">
            <Chip activo={proyecto === null} onClick={() => setProyecto(null)}>
              Todos los proyectos
            </Chip>
            {chips.map((p) => (
              <Chip key={p.id} activo={proyecto === p.id} onClick={() => setProyecto(proyecto === p.id ? null : p.id)}>
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                {p.nombre}
                <span className="text-xs opacity-60">{p.pendientes}</span>
              </Chip>
            ))}
          </div>

          {tareas &&
            (vista === "agenda" ? (
              <VistaAgenda
                tareas={visibles}
                acciones={proyecto ? [] : acciones}
                onAbrir={(t) => setForm({ tarea: t })}
                onHecha={marcarHecha}
                onAccionHecha={accionHecha}
              />
            ) : vista === "mes" ? (
              <VistaMes
                tareas={visibles}
                ocultarHechas={ocultarHechas}
                onAbrir={(t) => setForm({ tarea: t })}
                onHecha={marcarHecha}
                onNueva={(mes) => nueva({ mes, fecha_limite: null })}
              />
            ) : (
              <VistaKanban tareas={visibles} onAbrir={(t) => setForm({ tarea: t })} onMover={mover} />
            ))}
        </>
      )}

      <TareaFormModal
        abierto={form !== null}
        tarea={form?.tarea}
        inicial={form?.inicial}
        proyectos={proyectos}
        clientes={clientes}
        onCerrar={() => setForm(null)}
        onGuardado={() => {
          setForm(null);
          cargar();
        }}
      />
      <ProyectosModal
        abierto={gestionar}
        proyectos={proyectos}
        clientes={clientes}
        onCerrar={() => setGestionar(false)}
        onCambio={cargar}
      />
    </>
  );
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm ${
        activo
          ? "border-marca-500 bg-marca-50 font-medium text-marca-700 dark:bg-marca-500/15 dark:text-marca-100"
          : "border-zinc-300 text-zinc-600 hover:bg-white dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
      }`}
    >
      {children}
    </button>
  );
}
