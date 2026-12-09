import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Euro, Files, FolderOpen, FolderPlus, FolderSymlink, Info, ListTodo, Pencil, Trash2 } from "lucide-react";
import { Button, Card, mensajeError, useAviso, useConfirmar } from "../../components/ui";
import { formatFecha, formatFechaHora } from "../../lib/format";
import { listarClientes } from "../clientes/api";
import { DocumentosVinculados } from "../documentos/components/DocumentosVinculados";
import { borrarProyecto, obtenerProyecto, ponerCarpeta, type CarpetaElegida } from "./api";
import { abrirArchivo, faltaCarpeta, listarCarpeta } from "./carpeta";
import { Archivos } from "./components/Archivos";
import { elegirCarpeta, Entrega, EstadoProyectoBadge, Etiquetas } from "./components/comun";
import { Dinero } from "./components/Dinero";
import { Enlaces } from "./components/Enlaces";
import { ProyectoFormModal } from "./components/ProyectoFormModal";
import { TareasProyecto } from "./components/TareasProyecto";
import { carpetaDe, leerLista } from "./logic";
import type { ProyectoConCuentas } from "./types";

const PESTANAS = [
  { clave: "resumen", nombre: "Resumen", icono: Info },
  { clave: "archivos", nombre: "Archivos", icono: Files },
  { clave: "tareas", nombre: "Tareas", icono: ListTodo },
  { clave: "dinero", nombre: "Dinero", icono: Euro },
] as const;

export function FichaProyectoPage() {
  const id = Number(useParams().id);
  const [params, setParams] = useSearchParams();
  const ver = PESTANAS.find((p) => p.clave === params.get("ver"))?.clave ?? "resumen";
  const navigate = useNavigate();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [p, setP] = useState<ProyectoConCuentas | null | undefined>(undefined);
  const [clientes, setClientes] = useState<{ id: number; nombre_negocio: string }[]>([]);
  const [editar, setEditar] = useState(false);
  /** Por qué no se puede usar la carpeta, si falta. */
  const [falta, setFalta] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [proyecto, cs] = await Promise.all([obtenerProyecto(id), listarClientes()]);
      setP(proyecto);
      setClientes(cs.filter((c) => !c.archivado || c.id === proyecto?.cliente_id).map((c) => ({ id: c.id, nombre_negocio: c.nombre_negocio })));
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  }, [id, avisar]);
  useEffect(() => {
    setP(undefined);
    cargar();
  }, [cargar]);

  const modo = p?.carpeta_modo;
  const ruta = p?.carpeta_ruta;
  useEffect(() => {
    let vigente = true;
    const comprobar = () => {
      if (!modo || !ruta) return setFalta(null);
      listarCarpeta({ modo, ruta }, "")
        .then(() => vigente && setFalta(null))
        .catch((e) => vigente && setFalta(faltaCarpeta(e) ? mensajeError(e) : null));
    };
    comprobar();
    window.addEventListener("focus", comprobar);
    return () => {
      vigente = false;
      window.removeEventListener("focus", comprobar);
    };
  }, [modo, ruta]);

  if (p === undefined) return <p className="text-sm text-zinc-500">Cargando…</p>;
  if (p === null)
    return (
      <div className="py-16 text-center">
        <p className="mb-4">Este proyecto no existe.</p>
        <Link to="/proyectos" className="text-marca-600 hover:underline">
          Volver a proyectos
        </Link>
      </div>
    );

  const carpeta = carpetaDe(p);

  const poner = async (elegida: CarpetaElegida) => {
    setOcupado(true);
    try {
      await ponerCarpeta(p, elegida);
      avisar(elegida.modo === "app" ? "Carpeta creada" : "Carpeta vinculada");
      await cargar();
      setFalta(null);
    } catch (e) {
      avisar(mensajeError(e), "error");
    } finally {
      setOcupado(false);
    }
  };

  const vincular = async () => {
    try {
      const r = await elegirCarpeta();
      if (!r) return;
      if (
        carpeta?.modo === "app" &&
        !falta &&
        !(await confirmar({
          titulo: "Cambiar de carpeta",
          mensaje: `El proyecto pasará a usar «${r}». La carpeta que tiene ahora en la app, con todos sus archivos, irá a la Papelera de Windows.`,
          confirmar: "Cambiar",
          peligro: true,
        }))
      )
        return;
      await poner({ modo: "externa", ruta: r });
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const borrar = async () => {
    const ok = await confirmar({
      titulo: "Borrar proyecto",
      mensaje: (
        <>
          <p>
            ¿Borrar <strong>{p.nombre}</strong>
            {p.total > 0 && (p.total === 1 ? " y su tarea" : ` y sus ${p.total} tareas`)}? Si solo quieres quitarlo de en medio, márcalo como «Terminado».
          </p>
          <p className="mt-2">
            {carpeta?.modo === "app" && !falta && "Su carpeta, con todos sus archivos, irá a la Papelera de Windows. "}
            {carpeta?.modo === "externa" && "La carpeta vinculada no se toca. "}
            Los presupuestos, facturas y documentos se conservan.
          </p>
        </>
      ),
      confirmar: "Borrar",
      peligro: true,
    });
    if (!ok) return;
    try {
      await borrarProyecto(p.id);
      avisar("Proyecto borrado");
      navigate("/proyectos");
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const botonesCarpeta = (
    <div className="flex flex-wrap gap-2">
      {(!carpeta || falta) && (
        <Button tamano="sm" icono={FolderPlus} onClick={() => poner({ modo: "app" })} disabled={ocupado}>
          Crear carpeta nueva
        </Button>
      )}
      <Button tamano="sm" icono={FolderSymlink} onClick={vincular} disabled={ocupado}>
        {carpeta ? "Vincular otra carpeta…" : "Vincular una carpeta…"}
      </Button>
    </div>
  );

  return (
    <>
      <Link to="/proyectos" className="mb-4 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
        <ArrowLeft className="h-4 w-4" /> Proyectos
      </Link>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
            <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="min-w-0 break-words">{p.nombre}</span>
            <EstadoProyectoBadge estado={p.estado} />
          </h1>
          <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-zinc-500">
            {p.cliente_id && (
              <Link to={`/clientes/${p.cliente_id}`} className="hover:text-marca-600 hover:underline">
                {p.cliente_nombre}
              </Link>
            )}
            {p.tipo && <span>{p.tipo}</span>}
            <Entrega proyecto={p} prefijo="Entrega " />
          </p>
        </div>
        <div className="flex gap-2">
          {carpeta && !falta && (
            <Button icono={FolderOpen} onClick={() => abrirArchivo(carpeta, "").catch((e) => avisar(mensajeError(e), "error"))}>
              Abrir carpeta
            </Button>
          )}
          <Button variante="primario" icono={Pencil} onClick={() => setEditar(true)}>
            Editar
          </Button>
        </div>
      </header>

      <div role="tablist" aria-label="Secciones del proyecto" className="mb-5 flex gap-1 border-b border-zinc-200 dark:border-zinc-800">
        {PESTANAS.map(({ clave, nombre, icono: Icono }) => (
          <button
            key={clave}
            role="tab"
            type="button"
            aria-selected={ver === clave}
            onClick={() => setParams(clave === "resumen" ? {} : { ver: clave }, { replace: true })}
            className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium ${
              ver === clave
                ? "border-marca-500 text-marca-700 dark:text-marca-200"
                : "border-transparent text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            }`}
          >
            <Icono className="h-4 w-4" />
            {nombre}
            {clave === "archivos" && p.archivos > 0 && <span className="text-xs opacity-60">{p.archivos.toLocaleString("es-ES")}</span>}
            {clave === "tareas" && p.pendientes > 0 && <span className="text-xs opacity-60">{p.pendientes}</span>}
          </button>
        ))}
      </div>

      {ver === "resumen" && (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Card>
            <h2 className="mb-3 font-semibold">Datos</h2>
            <dl className="space-y-2 text-sm">
              <Dato nombre="Inicio">{formatFecha(p.fecha_inicio)}</Dato>
              <Dato nombre="Entrega">{p.fecha_entrega && <Entrega proyecto={p} />}</Dato>
              <Dato nombre="Tareas">{p.total > 0 && `${p.total - p.pendientes} hechas de ${p.total}`}</Dato>
              <Dato nombre="Etiquetas">{p.etiquetas !== "[]" && <Etiquetas lista={leerLista(p.etiquetas)} />}</Dato>
              {p.creado_en && <Dato nombre="Creado">{formatFechaHora(p.creado_en)}</Dato>}
            </dl>
            {p.descripcion && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 text-sm dark:bg-zinc-800/50">{p.descripcion}</p>}
            <div className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <Button tamano="sm" variante="fantasma" icono={Trash2} onClick={borrar} className="hover:!text-red-600">
                Borrar proyecto
              </Button>
            </div>
          </Card>
          <div className="space-y-6">
            <Enlaces key={p.id} proyectoId={p.id} />
            <Card>
              <h2 className="mb-2 font-semibold">Carpeta</h2>
              {carpeta ? (
                <>
                  <p className="text-sm">{carpeta.modo === "app" ? "Dentro de los datos de la app." : "Vinculada: la app trabaja sobre tus archivos originales."}</p>
                  <p className="mt-1 break-all font-mono text-xs text-zinc-500">{carpeta.ruta}</p>
                  {falta && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{falta}</p>}
                  <p className="mb-3 mt-2 text-xs text-zinc-500">
                    {carpeta.modo === "app"
                      ? "Sus archivos solo van en la copia completa, que se hace a mano en Ajustes."
                      : "Sus archivos no van en ninguna copia de la app: cópialos tú."}
                  </p>
                </>
              ) : (
                <p className="mb-3 text-sm text-zinc-500">Este proyecto aún no tiene carpeta.</p>
              )}
              {botonesCarpeta}
            </Card>
            <DocumentosVinculados proyectoId={p.id} clienteId={p.cliente_id ?? undefined} />
          </div>
        </div>
      )}
      {ver === "archivos" &&
        (carpeta && !falta ? (
          <Archivos
            key={p.id}
            proyectoId={p.id}
            carpeta={carpeta}
            ruta={params.get("ruta") ?? ""}
            archivo={params.get("archivo")}
            onIr={(r) => setParams(r ? { ver: "archivos", ruta: r } : { ver: "archivos" })}
            onIndexado={cargar}
          />
        ) : (
          <Card className="flex flex-col items-center gap-3 py-16 text-center">
            <FolderPlus className="h-10 w-10 text-zinc-400" />
            <p className="max-w-lg break-words font-medium">{falta ?? "Este proyecto aún no tiene carpeta"}</p>
            <p className="max-w-md text-sm text-zinc-500">Crea una dentro de la app, con sus subcarpetas, o vincula una que ya tengas en tu ordenador.</p>
            {botonesCarpeta}
          </Card>
        ))}
      {ver === "tareas" && <TareasProyecto key={p.id} proyecto={p} clientes={clientes} onCambio={cargar} />}
      {ver === "dinero" && <Dinero key={p.id} proyecto={p} />}

      <ProyectoFormModal
        abierto={editar}
        proyecto={p}
        clientes={clientes}
        onCerrar={() => setEditar(false)}
        onGuardado={() => {
          setEditar(false);
          avisar("Proyecto guardado");
          cargar();
        }}
      />
    </>
  );
}

function Dato({ nombre, children }: { nombre: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <dt className="text-zinc-500">{nombre}</dt>
      <dd className="col-span-2 min-w-0">{children || <span className="text-zinc-400">—</span>}</dd>
    </div>
  );
}
