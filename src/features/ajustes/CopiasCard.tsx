import { useEffect, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { DatabaseBackup, Download, FolderOpen, HardDriveDownload, Upload } from "lucide-react";
import { Button, Card, Modal, mensajeError, useAviso, useConfirmar } from "../../components/ui";
import { formatFechaHora, hoyISO } from "../../lib/format";
import { COPIAS_A_CONSERVAR, type Revision } from "./respaldo";
import {
  exportarDatos,
  guardarCarpetaCopias,
  hacerCopia,
  importarDatos,
  leerConfigCopias,
  revisarArchivo,
  type ConfigCopias,
} from "./respaldoApi";

/** Nombres legibles de las tablas para el resumen de importación. */
const NOMBRES: Record<string, string> = {
  clientes: "Clientes",
  interacciones: "Interacciones",
  plantillas: "Plantillas de mensaje",
  servicios: "Servicios del catálogo",
  presupuestos: "Presupuestos",
  presupuesto_lineas: "Líneas de presupuesto",
  facturas: "Facturas",
  recurrentes: "Cuotas recurrentes",
  proyectos: "Proyectos",
  proyecto_enlaces: "Enlaces de proyectos",
  tareas: "Tareas",
  documentos: "Documentos (solo las fichas)",
  plantillas_presupuesto: "Plantillas de presupuesto",
  recursos: "Imágenes (fichas)",
  ajustes: "Ajustes",
};

export function CopiasCard() {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [config, setConfig] = useState<ConfigCopias | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [revision, setRevision] = useState<Revision | null>(null);

  const cargar = () =>
    leerConfigCopias()
      .then(setConfig)
      .catch((e) => avisar(mensajeError(e), "error"));
  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const trabajo = async (fn: () => Promise<void>) => {
    setOcupado(true);
    try {
      await fn();
    } catch (e) {
      avisar(mensajeError(e), "error");
    } finally {
      setOcupado(false);
    }
  };

  const elegirCarpeta = () =>
    trabajo(async () => {
      const carpeta = await open({ directory: true, title: "Carpeta para las copias diarias (por ejemplo, en OneDrive)" });
      if (typeof carpeta !== "string") return;
      await guardarCarpetaCopias(carpeta);
      await hacerCopia(carpeta);
      avisar("Carpeta guardada y primera copia hecha");
      await cargar();
    });

  const copiarAhora = () =>
    trabajo(async () => {
      if (!config?.carpeta_copias) return;
      const ruta = await hacerCopia(config.carpeta_copias);
      await cargar();
      if (await confirmar({ titulo: "Copia hecha", mensaje: ruta, confirmar: "Mostrar en la carpeta" })) await revealItemInDir(ruta);
    });

  const quitarCarpeta = async () => {
    const ok = await confirmar({
      titulo: "Desactivar copias diarias",
      mensaje: "La app dejará de copiar la base de datos cada día. Las copias que ya hay en la carpeta no se borran.",
      confirmar: "Desactivar",
    });
    if (ok) trabajo(async () => {
      await guardarCarpetaCopias(null);
      await cargar();
    });
  };

  const exportar = () =>
    trabajo(async () => {
      const ruta = await save({
        title: "Exportar todos los datos",
        defaultPath: `mi-gestion-${hoyISO()}.json`,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!ruta) return;
      await writeTextFile(ruta, JSON.stringify(await exportarDatos(), null, 2));
      if (await confirmar({ titulo: "Datos exportados", mensaje: ruta, confirmar: "Mostrar en la carpeta" })) await revealItemInDir(ruta);
    });

  const elegirImportacion = () =>
    trabajo(async () => {
      const ruta = await open({ title: "Importar copia en JSON", filters: [{ name: "JSON", extensions: ["json"] }] });
      if (typeof ruta !== "string") return;
      setRevision(await revisarArchivo(new TextDecoder("utf-8").decode(await readFile(ruta))));
    });

  const importar = () =>
    trabajo(async () => {
      if (!revision) return;
      const seguridad = await importarDatos(revision);
      setRevision(null);
      await confirmar({
        titulo: "Datos importados",
        mensaje: (
          <>
            Se ha guardado una copia de los datos anteriores en <span className="break-all font-mono text-xs">{seguridad}</span>. La app se
            recargará para mostrar los datos importados.
          </>
        ),
        confirmar: "Recargar",
      });
      window.location.reload();
    });

  return (
    <Card className="md:col-span-2">
      <h2 className="mb-1 flex items-center gap-2 font-semibold">
        <DatabaseBackup className="h-4 w-4" /> Copias de seguridad
      </h2>
      <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">Todo está en tu ordenador. Guarda copias fuera de él por si acaso.</p>

      <div className="grid gap-6 md:grid-cols-2">
        <section>
          <h3 className="mb-1 text-sm font-medium">Copia diaria automática</h3>
          <p className="mb-3 text-sm text-zinc-500 dark:text-zinc-400">
            Al abrir la app, una vez al día, copia la base de datos en la carpeta que elijas. Si la eliges dentro de OneDrive, la copia
            queda también en la nube. Se conservan las últimas {COPIAS_A_CONSERVAR}.
          </p>
          {config?.carpeta_copias ? (
            <>
              <p className="break-all rounded-lg bg-zinc-50 px-3 py-2 font-mono text-xs dark:bg-zinc-800/60">{config.carpeta_copias}</p>
              <p className="mt-2 text-xs text-zinc-500">
                Última copia: {config.ultima_copia ? formatFechaHora(config.ultima_copia) : "aún ninguna"}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button icono={HardDriveDownload} onClick={copiarAhora} disabled={ocupado}>
                  Hacer copia ahora
                </Button>
                <Button icono={FolderOpen} onClick={elegirCarpeta} disabled={ocupado}>
                  Cambiar carpeta
                </Button>
                <Button variante="fantasma" onClick={quitarCarpeta} disabled={ocupado}>
                  Desactivar
                </Button>
              </div>
            </>
          ) : (
            <Button variante="primario" icono={FolderOpen} onClick={elegirCarpeta} disabled={ocupado || !config}>
              Elegir carpeta
            </Button>
          )}
        </section>

        <section>
          <h3 className="mb-1 text-sm font-medium">Exportar e importar (JSON)</h3>
          <p className="mb-3 text-sm text-zinc-500 dark:text-zinc-400">
            Un único archivo con todos tus datos: clientes, tareas, presupuestos, facturas y ajustes. Sirve para pasarlos a otro
            ordenador o guardar una copia legible.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button icono={Download} onClick={exportar} disabled={ocupado}>
              Exportar todo
            </Button>
            <Button icono={Upload} onClick={elegirImportacion} disabled={ocupado}>
              Importar…
            </Button>
          </div>
        </section>
      </div>

      <Modal
        abierto={revision !== null}
        onCerrar={() => setRevision(null)}
        titulo="Importar copia"
        pie={
          <>
            <Button variante="fantasma" onClick={() => setRevision(null)}>
              Cancelar
            </Button>
            <Button variante="peligro" onClick={importar} disabled={ocupado}>
              Sustituir mis datos
            </Button>
          </>
        }
      >
        {revision && (
          <div className="space-y-4 text-sm">
            <p className="rounded-lg bg-red-50 px-3 py-2 text-red-800 dark:bg-red-500/10 dark:text-red-300">
              Importar <strong>sustituye todos los datos actuales</strong> por los de la copia. Antes se guardará automáticamente una
              copia de lo que tienes ahora. Si algo falla, no se cambia nada.
            </p>
            <p className="text-zinc-500">Copia exportada el {formatFechaHora(revision.respaldo.exportado_en)}. Contiene:</p>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1">
              {Object.entries(revision.filas)
                .filter(([t]) => t !== "ajustes")
                .map(([t, n]) => (
                  <li key={t} className="flex justify-between">
                    <span>{NOMBRES[t] ?? t}</span>
                    <span className="tabular-nums text-zinc-500">{n}</span>
                  </li>
                ))}
            </ul>
            {revision.avisos.length > 0 && (
              <ul className="list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-300">
                {revision.avisos.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Modal>
    </Card>
  );
}
