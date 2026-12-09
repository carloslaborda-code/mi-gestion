import { useEffect, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { DatabaseBackup, Download, FolderOpen, HardDriveDownload, Lock, LockOpen, Package, Upload } from "lucide-react";
import { Button, Card, Modal, mensajeError, useAviso, useConfirmar } from "../../components/ui";
import { formatFechaHora, hoyISO } from "../../lib/format";
import { formatBytes } from "../proyectos/logic";
import { CifradoModal } from "./CifradoModal";
import { COPIAS_A_CONSERVAR, avisoOmitidos, extensionCopia, nombreCopiaCompleta } from "./copias";
import {
  contarSinCifrar,
  guardarCarpetaCopias,
  hacerCopia,
  hacerCopiaCompleta,
  hayContrasena,
  leerConfigCopias,
  medirCopias,
  quitarCifrado,
  retirarSinCifrar,
  type ConfigCopias,
  type CopiaHecha,
} from "./copiasApi";
import { RestaurarCopia } from "./RestaurarCopia";
import type { Revision } from "./respaldo";
import { exportarDatos, importarDatos, revisarArchivo } from "./respaldoApi";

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
  registro_claude: "Registro de Claude",
};

export function CopiasCard() {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [config, setConfig] = useState<ConfigCopias | null>(null);
  const [conClave, setConClave] = useState(true);
  const [tamanos, setTamanos] = useState<{ siempre: number; proyectos: number } | null>(null);
  const [trabajando, setTrabajando] = useState<string | null>(null);
  const [cifrado, setCifrado] = useState(false);
  const [revision, setRevision] = useState<Revision | null>(null);
  const ocupado = trabajando !== null;

  const cargar = async () => {
    try {
      const c = await leerConfigCopias();
      setConfig(c);
      setConClave(!c.cifrar_copias || (await hayContrasena()));
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };
  useEffect(() => {
    cargar();
    medirCopias().then(setTamanos).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const trabajo = async (fn: () => Promise<void>, texto = "") => {
    setTrabajando(texto);
    try {
      await fn();
    } catch (e) {
      avisar(mensajeError(e), "error");
    } finally {
      setTrabajando(null);
    }
  };

  const ensenar = async (c: CopiaHecha) => {
    setTrabajando(""); // ya está hecha
    const aviso = avisoOmitidos(c.omitidos);
    const mensaje = (
      <>
        <span className="break-all font-mono text-xs">{c.ruta}</span> ({formatBytes(c.bytes)})
        {aviso && <span className="mt-2 block text-amber-700 dark:text-amber-300">{aviso}</span>}
      </>
    );
    if (await confirmar({ titulo: "Copia hecha", mensaje, confirmar: "Mostrar en la carpeta", cancelar: "Cerrar" })) await revealItemInDir(c.ruta);
  };

  const HACIENDO = "Haciendo la copia…";

  const elegirCarpeta = () =>
    trabajo(async () => {
      const carpeta = await open({ directory: true, title: "Carpeta para las copias diarias (por ejemplo, en OneDrive)" });
      if (typeof carpeta !== "string") return;
      // Primero la copia: si en esa carpeta no se puede escribir, se queda la de antes.
      const hecha = await hacerCopia(carpeta);
      await guardarCarpetaCopias(carpeta);
      const aviso = avisoOmitidos(hecha.omitidos);
      avisar(aviso ?? "Carpeta guardada y primera copia hecha", aviso ? "error" : "ok");
      await cargar();
    }, HACIENDO);

  const copiarAhora = () =>
    trabajo(async () => {
      if (!config?.carpeta_copias) return;
      const hecha = await hacerCopia(config.carpeta_copias);
      await cargar();
      await ensenar(hecha);
    }, HACIENDO);

  const quitarCarpeta = async () => {
    const ok = await confirmar({
      titulo: "Desactivar copias diarias",
      mensaje: "La app dejará de hacer la copia de cada día. Las copias que ya hay en la carpeta no se borran.",
      confirmar: "Desactivar",
    });
    if (ok) trabajo(async () => {
      await guardarCarpetaCopias(null);
      await cargar();
    });
  };

  const copiaCompleta = () =>
    trabajo(async () => {
      const cifrar = !!config?.cifrar_copias;
      const ruta = await save({
        title: "Guardar copia completa",
        defaultPath: nombreCopiaCompleta(hoyISO(), cifrar),
        filters: [{ name: cifrar ? "Copia cifrada de Mi Gestión" : "Zip", extensions: [extensionCopia(cifrar)] }],
      });
      if (ruta) await ensenar(await hacerCopiaCompleta(ruta));
    }, HACIENDO);

  /** Tras poner contraseña: copia ya cifrada y, si el usuario quiere, fuera las que no lo están. */
  const cifradoPuesto = () => {
    setCifrado(false);
    trabajo(async () => {
      await cargar();
      const carpeta = config?.carpeta_copias;
      if (!carpeta) return avisar("Contraseña guardada");
      const hecha = await hacerCopia(carpeta);
      await cargar();
      const aviso = avisoOmitidos(hecha.omitidos);
      avisar(aviso ?? "Copia cifrada hecha", aviso ? "error" : "ok");
      setTrabajando("");
      const n = await contarSinCifrar(carpeta);
      if (!n) return;
      const ok = await confirmar({
        titulo: "Copias sin cifrar",
        mensaje: `En la carpeta ${n === 1 ? "queda 1 copia anterior" : `quedan ${n} copias anteriores`} sin cifrar. ¿La${n === 1 ? "" : "s"} envío a la Papelera? Si la carpeta está en OneDrive u otra nube, vacía también su papelera en la web.`,
        confirmar: "Enviar a la Papelera",
        cancelar: "Dejarlas",
      });
      if (ok) {
        await retirarSinCifrar(carpeta);
        avisar("Copias sin cifrar enviadas a la Papelera");
      }
    }, HACIENDO);
  };

  const dejarDeCifrar = async () => {
    const ok = await confirmar({
      titulo: "Dejar de cifrar",
      mensaje: "Las próximas copias las podrá abrir cualquiera que tenga el archivo. Las cifradas que ya tienes siguen necesitando su contraseña: no la tires.",
      confirmar: "Dejar de cifrar",
      peligro: true,
    });
    if (ok) trabajo(async () => {
      await quitarCifrado();
      await cargar();
      avisar("Las próximas copias irán sin cifrar");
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
      <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">
        Todo está en tu ordenador. Guarda copias fuera de él por si acaso.
        {trabajando && (
          <span role="status" className="ml-2 font-medium text-marca-600 dark:text-marca-300">
            {trabajando}
          </span>
        )}
      </p>

      <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        <section>
          <h3 className="mb-1 text-sm font-medium">Copia diaria automática</h3>
          <p className="mb-3 text-sm text-zinc-500 dark:text-zinc-400">
            Al abrir la app, una vez al día, guarda tus datos, documentos e imágenes{tamanos && tamanos.siempre > 0 && ` (${formatBytes(tamanos.siempre)} en archivos)`}{" "}
            en la carpeta que elijas. Si está dentro de OneDrive, la copia queda también en la nube. Se conservan las {COPIAS_A_CONSERVAR} últimas. No incluye los archivos de los proyectos.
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
          <h3 className="mb-1 flex items-center gap-1.5 text-sm font-medium">
            Cifrado con contraseña
            {!!config?.cifrar_copias && conClave && (
              <span className="inline-flex items-center gap-1 text-xs font-normal text-emerald-700 dark:text-emerald-400">
                <Lock className="h-3 w-3" /> Activado
              </span>
            )}
          </h3>
          <p className="mb-3 text-sm text-zinc-500 dark:text-zinc-400">
            Actívalo si guardas DNI, cuentas u otros papeles delicados, sobre todo si las copias van a la nube. Sin la contraseña no se pueden abrir ni
            recuperar. Protege las copias, no los archivos que están en este ordenador ni la exportación JSON.
          </p>
          {!conClave && (
            <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-500/10 dark:text-red-300">
              Este ordenador no tiene la contraseña, así que no se están haciendo copias. Vuelve a ponerla.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button icono={Lock} onClick={() => setCifrado(true)} disabled={ocupado || !config}>
              {!config?.cifrar_copias ? "Cifrar las copias…" : conClave ? "Cambiar contraseña…" : "Poner contraseña…"}
            </Button>
            {!!config?.cifrar_copias && (
              <Button variante="fantasma" icono={LockOpen} onClick={dejarDeCifrar} disabled={ocupado}>
                Dejar de cifrar
              </Button>
            )}
          </div>
        </section>

        <section>
          <h3 className="mb-1 text-sm font-medium">Copia completa y restaurar</h3>
          <p className="mb-3 text-sm text-zinc-500 dark:text-zinc-400">
            La copia completa añade las carpetas de proyecto que creó la app{tamanos && tamanos.proyectos > 0 && ` (${formatBytes(tamanos.proyectos)})`}. Las
            carpetas vinculadas no van en ninguna copia: cópialas tú. Restaurar comprueba la copia entera antes de cambiar nada.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button icono={Package} onClick={copiaCompleta} disabled={ocupado || !config}>
              Hacer copia completa…
            </Button>
            <RestaurarCopia disabled={ocupado} />
          </div>
        </section>

        <section>
          <h3 className="mb-1 text-sm font-medium">Exportar e importar datos (JSON)</h3>
          <p className="mb-3 text-sm text-zinc-500 dark:text-zinc-400">
            Un archivo legible con los datos: clientes, tareas, presupuestos, facturas, ajustes y las fichas de proyectos y documentos. No lleva los
            archivos ni va cifrado.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button icono={Download} onClick={exportar} disabled={ocupado}>
              Exportar datos
            </Button>
            <Button icono={Upload} onClick={elegirImportacion} disabled={ocupado}>
              Importar…
            </Button>
          </div>
        </section>
      </div>

      {cifrado && <CifradoModal cambiar={!!config?.cifrar_copias} onCerrar={() => setCifrado(false)} onHecho={cifradoPuesto} />}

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
