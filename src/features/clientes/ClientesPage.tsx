import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { Columns3, Download, MessageSquareText, Plus, Table2, Upload, Users } from "lucide-react";
import { Button, Card, PageHeader, mensajeError, useAviso } from "../../components/ui";
import { useAtajoNuevo } from "../../lib/atajos";
import { generarCsv } from "../../lib/csv";
import { hoyISO } from "../../lib/format";
import type { EstadoCliente } from "../../types";
import { listarClientes } from "./api";
import { filasExportacion, filtrarClientes, ordenarClientes, type CampoOrden, type Direccion } from "./logic";
import { FILTROS_VACIOS, type Cliente, type FiltrosClientes } from "./types";
import { CambioEstadoModal } from "./components/CambioEstadoModal";
import { ClienteFormModal } from "./components/ClienteFormModal";
import { Filtros } from "./components/Filtros";
import { ImportarCsvModal } from "./components/ImportarCsvModal";
import { KanbanClientes } from "./components/KanbanClientes";
import { PlantillasModal } from "./components/PlantillasModal";
import { TablaClientes } from "./components/TablaClientes";

type Vista = "tabla" | "kanban";

// Se conservan mientras la app está abierta (al volver de una ficha).
let filtrosMemoria: FiltrosClientes = FILTROS_VACIOS;
let ordenMemoria: { campo: CampoOrden; dir: Direccion } = { campo: "nombre", dir: "asc" };

export function ClientesPage() {
  const navigate = useNavigate();
  const avisar = useAviso();
  const [clientes, setClientes] = useState<Cliente[] | null>(null);
  const [vista, setVistaState] = useState<Vista>(() => (localStorage.getItem("clientes.vista") as Vista) || "tabla");
  const [filtros, setFiltrosState] = useState(filtrosMemoria);
  const [orden, setOrdenState] = useState(ordenMemoria);
  const [nuevo, setNuevo] = useState(false);
  const [importar, setImportar] = useState(false);
  const [plantillas, setPlantillas] = useState(false);
  const [mover, setMover] = useState<{ cliente: Cliente; estado: EstadoCliente } | null>(null);

  const cargar = useCallback(
    () => listarClientes().then(setClientes).catch((e) => avisar(mensajeError(e), "error")),
    [avisar],
  );
  useEffect(() => {
    cargar();
  }, [cargar]);
  useAtajoNuevo(() => setNuevo(true));

  const setVista = (v: Vista) => {
    localStorage.setItem("clientes.vista", v);
    setVistaState(v);
  };
  const setFiltros = (f: FiltrosClientes) => setFiltrosState((filtrosMemoria = f));
  const setOrden = (o: typeof orden) => setOrdenState((ordenMemoria = o));

  const zonas = useMemo(() => {
    const set = new Map<string, string>();
    for (const c of clientes ?? []) if (c.zona) set.set(c.zona.toLowerCase(), c.zona);
    return [...set.values()].sort((a, b) => a.localeCompare(b, "es"));
  }, [clientes]);

  // En Kanban el estado lo dan las columnas, así que se ignora ese filtro.
  const visibles = useMemo(() => {
    if (!clientes) return [];
    const f = vista === "kanban" ? { ...filtros, estado: "" as const } : filtros;
    return ordenarClientes(filtrarClientes(clientes, f), orden.campo, orden.dir);
  }, [clientes, filtros, orden, vista]);

  const exportar = async () => {
    try {
      const ruta = await save({
        defaultPath: `clientes-${hoyISO()}.csv`,
        filters: [{ name: "CSV", extensions: ["csv"] }],
      });
      if (!ruta) return;
      await writeTextFile(ruta, generarCsv(filasExportacion(visibles)));
      avisar(`${visibles.length} clientes exportados`);
    } catch (e) {
      avisar(`No se pudo exportar: ${mensajeError(e)}`, "error");
    }
  };

  const total = clientes?.filter((c) => !c.archivado).length ?? 0;

  return (
    <>
      <PageHeader
        titulo="Clientes"
        descripcion={clientes ? `${total} clientes activos` : "Cargando…"}
        acciones={
          <>
            <Button variante="fantasma" icono={MessageSquareText} onClick={() => setPlantillas(true)}>
              Plantillas
            </Button>
            <Button icono={Upload} onClick={() => setImportar(true)}>
              Importar CSV
            </Button>
            <Button icono={Download} onClick={exportar} disabled={!visibles.length} title="Exporta los clientes que ves ahora (con los filtros aplicados)">
              Exportar
            </Button>
            <Button variante="primario" icono={Plus} onClick={() => setNuevo(true)} title="Ctrl+N">
              Nuevo cliente
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-start justify-between gap-2">
        <Filtros filtros={filtros} onCambio={setFiltros} zonas={zonas} mostrarEstado={vista === "tabla"} />
        <div className="mb-4 flex rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-800" role="tablist" aria-label="Vista">
          {(
            [
              ["tabla", "Tabla", Table2],
              ["kanban", "Kanban", Columns3],
            ] as const
          ).map(([v, nombre, Icono]) => (
            <button
              key={v}
              role="tab"
              aria-selected={vista === v}
              onClick={() => setVista(v)}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium ${
                vista === v
                  ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-100"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              <Icono className="h-4 w-4" />
              {nombre}
            </button>
          ))}
        </div>
      </div>

      {clientes && clientes.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-16 text-center">
          <Users className="h-10 w-10 text-zinc-400" />
          <p className="font-medium">Aún no tienes clientes</p>
          <p className="max-w-md text-sm text-zinc-500">
            Crea el primero o importa la lista de negocios que hayas sacado de Google Maps.
          </p>
          <div className="mt-2 flex gap-2">
            <Button icono={Upload} onClick={() => setImportar(true)}>
              Importar CSV
            </Button>
            <Button variante="primario" icono={Plus} onClick={() => setNuevo(true)}>
              Nuevo cliente
            </Button>
          </div>
        </Card>
      ) : vista === "tabla" ? (
        visibles.length ? (
          <TablaClientes clientes={visibles} orden={orden} onOrden={setOrden} />
        ) : (
          clientes && <p className="py-12 text-center text-sm text-zinc-500">Ningún cliente coincide con los filtros.</p>
        )
      ) : (
        <KanbanClientes clientes={visibles} onMover={(cliente, estado) => setMover({ cliente, estado })} />
      )}

      <ClienteFormModal
        abierto={nuevo}
        zonas={zonas}
        onCerrar={() => setNuevo(false)}
        onGuardado={(id) => {
          setNuevo(false);
          navigate(`/clientes/${id}`);
        }}
      />
      <ImportarCsvModal
        abierto={importar}
        existentes={clientes ?? []}
        onCerrar={() => setImportar(false)}
        onImportado={() => {
          setImportar(false);
          cargar();
        }}
      />
      <PlantillasModal abierto={plantillas} onCerrar={() => setPlantillas(false)} />
      <CambioEstadoModal
        cliente={mover?.cliente ?? null}
        nuevoEstado={mover?.estado ?? null}
        onCerrar={() => setMover(null)}
        onHecho={() => {
          setMover(null);
          cargar();
        }}
      />
    </>
  );
}
