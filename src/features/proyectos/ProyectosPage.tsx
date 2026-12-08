import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { File, FolderKanban, LayoutGrid, List, ListTodo, Plus, Search, Upload } from "lucide-react";
import { Button, Card, Input, PageHeader, Select, mensajeError, useAviso } from "../../components/ui";
import { useAtajoNuevo } from "../../lib/atajos";
import { listarClientes } from "../clientes/api";
import { importarPlan } from "../tareas/importarPlan";
import { indexarTodos, listarProyectos, proyectosConArchivo } from "./api";
import { FILTROS_PROYECTO, filtrarProyectos, leerLista, type FiltrosProyecto } from "./logic";
import { Entrega, EstadoProyectoBadge, Etiquetas } from "./components/comun";
import { ProyectoFormModal } from "./components/ProyectoFormModal";
import { ESTADOS_PROYECTO, type ProyectoConCuentas } from "./types";

type Vista = "rejilla" | "lista";
type ConArchivo = Map<number, { n: number; nombre: string }>;

// Se conservan mientras la app está abierta.
let filtrosMemoria = FILTROS_PROYECTO;

export function ProyectosPage() {
  const avisar = useAviso();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [proyectos, setProyectos] = useState<ProyectoConCuentas[] | null>(null);
  const [clientes, setClientes] = useState<{ id: number; nombre_negocio: string }[]>([]);
  const [filtros, setFiltrosState] = useState(filtrosMemoria);
  const [conArchivo, setConArchivo] = useState<ConArchivo>(new Map());
  const [vista, setVistaState] = useState<Vista>(() => (localStorage.getItem("proyectos.vista") === "lista" ? "lista" : "rejilla"));
  const [form, setForm] = useState<{ clienteId?: number } | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([listarProyectos(), listarClientes()]);
      setProyectos(p);
      setClientes(c.filter((x) => !x.archivado).map(({ id, nombre_negocio }) => ({ id, nombre_negocio })));
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  }, [avisar]);

  useEffect(() => {
    cargar();
    // Los archivos pueden haber cambiado fuera de la app.
    indexarTodos()
      .then((hecho) => (hecho ? cargar() : undefined))
      .catch(() => {});
  }, [cargar]);

  // ?nuevo=1&cliente=ID: crear desde la ficha de un cliente.
  useEffect(() => {
    if (!params.get("nuevo")) return;
    setForm({ clienteId: Number(params.get("cliente")) || undefined });
    setParams({}, { replace: true });
  }, [params, setParams]);

  useEffect(() => {
    let vigente = true;
    const t = setTimeout(
      () =>
        (filtros.texto.trim().length > 1 ? proyectosConArchivo(filtros.texto) : Promise.resolve(new Map()))
          .then((m: ConArchivo) => vigente && setConArchivo(m))
          .catch(() => {}),
      150,
    );
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [filtros.texto, proyectos]);

  const setFiltros = (c: Partial<FiltrosProyecto>) => setFiltrosState((f) => (filtrosMemoria = { ...f, ...c }));
  const setVista = (v: Vista) => {
    localStorage.setItem("proyectos.vista", v);
    setVistaState(v);
  };
  useAtajoNuevo(() => setForm({}));

  const importar = async () => {
    try {
      const plan = await importarPlan();
      if (!plan) return;
      avisar(`«${plan.proyecto.nombre}» importado con ${plan.tareas.length} tareas`);
      cargar();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const visibles = useMemo(() => filtrarProyectos(proyectos ?? [], filtros, conArchivo), [proyectos, filtros, conArchivo]);
  const tipos = [...new Set((proyectos ?? []).map((p) => p.tipo).filter((t): t is string => !!t))].sort((a, b) => a.localeCompare(b, "es"));
  const conProyectos = new Map((proyectos ?? []).flatMap((p) => (p.cliente_id ? [[p.cliente_id, p.cliente_nombre ?? ""] as const] : [])));
  const filtrado = JSON.stringify(filtros) !== JSON.stringify(FILTROS_PROYECTO);

  return (
    <>
      <PageHeader
        titulo="Proyectos"
        descripcion="Cada proyecto con su carpeta, sus enlaces, sus tareas y su dinero."
        acciones={
          <>
            <Button icono={Upload} onClick={importar} title="Archivo .json con un proyecto y sus tareas por mes">
              Importar plan…
            </Button>
            <Button variante="primario" icono={Plus} onClick={() => setForm({})} title="Ctrl+N">
              Nuevo proyecto
            </Button>
          </>
        }
      />

      {proyectos?.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-16 text-center">
          <FolderKanban className="h-10 w-10 text-zinc-400" />
          <p className="font-medium">Aún no tienes proyectos</p>
          <p className="max-w-md text-sm text-zinc-500">
            Crea uno para tener en un solo sitio sus archivos, enlaces, tareas, presupuestos y facturas. Si ya tienes una carpeta en tu
            ordenador, puedes vincularla.
          </p>
          <Button variante="primario" icono={Plus} onClick={() => setForm({})} className="mt-2">
            Nuevo proyecto
          </Button>
        </Card>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <div className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
              <Input
                value={filtros.texto}
                onChange={(e) => setFiltros({ texto: e.target.value })}
                placeholder="Nombre, etiqueta o archivo…"
                aria-label="Buscar proyectos"
                className="!pl-9"
              />
            </div>
            <Select aria-label="Estado" value={filtros.estado} onChange={(e) => setFiltros({ estado: e.target.value as FiltrosProyecto["estado"] })} className="!w-auto">
              <option value="abiertos">Sin terminar</option>
              {ESTADOS_PROYECTO.map((s) => (
                <option key={s.valor} value={s.valor}>
                  {s.etiqueta}
                </option>
              ))}
              <option value="todos">Todos</option>
            </Select>
            {(tipos.length > 0 || filtros.tipo) && (
              <Select aria-label="Tipo" value={filtros.tipo} onChange={(e) => setFiltros({ tipo: e.target.value })} className="!w-auto max-w-40">
                <option value="">Todos los tipos</option>
                {tipos.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
            )}
            {(conProyectos.size > 0 || filtros.cliente) && (
              <Select
                aria-label="Cliente"
                value={filtros.cliente ?? ""}
                onChange={(e) => setFiltros({ cliente: Number(e.target.value) || null })}
                className="!w-auto max-w-48"
              >
                <option value="">Todos los clientes</option>
                {[...conProyectos].map(([id, nombre]) => (
                  <option key={id} value={id}>
                    {nombre}
                  </option>
                ))}
              </Select>
            )}
            <div className="flex rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-800" role="group" aria-label="Vista">
              {(
                [
                  ["rejilla", "Rejilla", LayoutGrid],
                  ["lista", "Lista", List],
                ] as const
              ).map(([v, nombre, Icono]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={vista === v}
                  aria-label={nombre}
                  title={nombre}
                  onClick={() => setVista(v)}
                  className={`rounded-md p-1.5 ${vista === v ? "bg-white shadow-sm dark:bg-zinc-700" : "text-zinc-500"}`}
                >
                  <Icono className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>

          {proyectos && visibles.length === 0 ? (
            <div className="py-16 text-center text-sm text-zinc-500">
              <p>Ningún proyecto coincide.</p>
              {filtrado && (
                <Button tamano="sm" className="mt-3" onClick={() => setFiltros({ ...FILTROS_PROYECTO, estado: "todos" })}>
                  Ver todos
                </Button>
              )}
            </div>
          ) : vista === "rejilla" ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-4">
              {visibles.map((p) => (
                <li key={p.id}>
                  <Tarjeta p={p} encontrado={conArchivo.get(p.id)} />
                </li>
              ))}
            </ul>
          ) : (
            <Lista proyectos={visibles} conArchivo={conArchivo} />
          )}
        </>
      )}

      <ProyectoFormModal
        abierto={form !== null}
        clienteId={form?.clienteId}
        cuantos={proyectos?.length}
        clientes={clientes}
        onCerrar={() => setForm(null)}
        onGuardado={(id) => {
          avisar("Proyecto creado");
          navigate(`/proyectos/${id}`);
        }}
      />
    </>
  );
}

const Encontrado = ({ e }: { e: { n: number; nombre: string } }) => (
  <span className="flex min-w-0 items-center gap-1 text-xs text-marca-600 dark:text-marca-300">
    <File className="h-3 w-3 shrink-0" />
    <span className="truncate">{e.nombre}</span>
    {e.n > 1 && <span className="shrink-0">y {e.n - 1} más</span>}
  </span>
);

const archivos = (n: number) => `${n.toLocaleString("es-ES")} ${n === 1 ? "archivo" : "archivos"}`;

function Tarjeta({ p, encontrado }: { p: ProyectoConCuentas; encontrado?: { n: number; nombre: string } }) {
  return (
    <Link
      to={`/proyectos/${p.id}`}
      className={`flex h-full flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm transition hover:border-marca-400 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-marca-500 ${
        p.estado === "terminado" ? "opacity-70" : ""
      }`}
    >
      <span className="h-1.5 shrink-0" style={{ backgroundColor: p.color }} />
      <span className="flex flex-1 flex-col gap-2 p-4">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0">
            <span className="line-clamp-2 font-medium">{p.nombre}</span>
            <span className="block truncate text-xs text-zinc-500">{[p.cliente_nombre, p.tipo].filter(Boolean).join(" · ") || "Sin cliente"}</span>
          </span>
          <EstadoProyectoBadge estado={p.estado} />
        </span>
        <Etiquetas lista={leerLista(p.etiquetas)} />
        {encontrado && <Encontrado e={encontrado} />}
        <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-zinc-500">
          <Entrega proyecto={p} prefijo="Entrega " />
          <span className="inline-flex items-center gap-1">
            <File className="h-3 w-3" /> {p.carpeta_modo ? archivos(p.archivos) : "Sin carpeta"}
          </span>
          {p.total > 0 && (
            <span className="inline-flex items-center gap-1" title={`${p.pendientes} tareas pendientes de ${p.total}`}>
              <ListTodo className="h-3 w-3" /> {p.total - p.pendientes}/{p.total}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}

function Lista({ proyectos, conArchivo }: { proyectos: ProyectoConCuentas[]; conArchivo: ConArchivo }) {
  const navigate = useNavigate();
  return (
    <Card className="overflow-x-auto !p-0">
      <table className="w-full text-sm">
        <thead className="border-b border-zinc-200 text-left text-xs text-zinc-500 dark:border-zinc-800">
          <tr>
            {["Proyecto", "Cliente", "Tipo", "Estado", "Entrega", "Tareas", "Archivos"].map((t, i) => (
              <th key={t} className={`px-4 py-2.5 font-medium ${i > 4 ? "text-right" : ""}`}>
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {proyectos.map((p) => {
            const e = conArchivo.get(p.id);
            return (
              <tr key={p.id} onClick={() => navigate(`/proyectos/${p.id}`)} className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
                <td className="max-w-72 px-4 py-2.5">
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                    <Link to={`/proyectos/${p.id}`} onClick={(ev) => ev.stopPropagation()} className="truncate font-medium hover:underline">
                      {p.nombre}
                    </Link>
                  </span>
                  {e && <Encontrado e={e} />}
                </td>
                <td className="max-w-48 truncate px-4 py-2.5 text-zinc-500">{p.cliente_nombre}</td>
                <td className="px-4 py-2.5 text-zinc-500">{p.tipo}</td>
                <td className="px-4 py-2.5">
                  <EstadoProyectoBadge estado={p.estado} />
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-zinc-500">
                  <Entrega proyecto={p} />
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-zinc-500">{p.total > 0 && `${p.total - p.pendientes}/${p.total}`}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-zinc-500">{p.carpeta_modo ? p.archivos.toLocaleString("es-ES") : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
