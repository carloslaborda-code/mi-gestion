import { useEffect, useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { readFile } from "@tauri-apps/plugin-fs";
import { FileUp, TriangleAlert } from "lucide-react";
import { Button, Modal, mensajeError, useAviso } from "../../../components/ui";
import { decodificarTexto, parseCsv } from "../../../lib/csv";
import { formatTelefono } from "../../../lib/validacion";
import { SECTORES, etiqueta } from "../../../types";
import { importarClientes } from "../api";
import { prepararImportacion, type FilaImportacion } from "../logic";
import type { Cliente } from "../types";

export function ImportarCsvModal({
  abierto,
  existentes,
  onCerrar,
  onImportado,
}: {
  abierto: boolean;
  existentes: Cliente[];
  onCerrar: () => void;
  onImportado: () => void;
}) {
  const avisar = useAviso();
  const [archivo, setArchivo] = useState<string | null>(null);
  const [filas, setFilas] = useState<FilaImportacion[]>([]);
  const [incluirDuplicados, setIncluirDuplicados] = useState(false);
  const [importando, setImportando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setArchivo(null);
    setFilas([]);
    setIncluirDuplicados(false);
  }, [abierto]);

  const elegir = async () => {
    try {
      const ruta = await open({
        multiple: false,
        directory: false,
        filters: [{ name: "CSV", extensions: ["csv", "txt"] }],
      });
      if (!ruta) return;
      const texto = decodificarTexto(await readFile(ruta));
      const r = prepararImportacion(parseCsv(texto), existentes);
      setArchivo(ruta.split(/[\\/]/).pop() ?? ruta);
      setFilas(r);
      if (r.length === 0) avisar("No se ha encontrado ningún negocio en el archivo.", "error");
    } catch (e) {
      avisar(`No se pudo leer el archivo: ${mensajeError(e)}`, "error");
    }
  };

  const aImportar = useMemo(() => filas.filter((f) => incluirDuplicados || !f.duplicado), [filas, incluirDuplicados]);
  const duplicados = filas.filter((f) => f.duplicado).length;
  const conAvisos = filas.filter((f) => f.avisos.length).length;

  const importar = async () => {
    setImportando(true);
    try {
      const n = await importarClientes(aImportar.map((f) => f.datos));
      avisar(`${n} clientes importados en «Por contactar»`);
      onImportado();
    } catch (e) {
      avisar(mensajeError(e), "error");
    } finally {
      setImportando(false);
    }
  };

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo="Importar clientes desde CSV"
      ancho="lg"
      pie={
        <>
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button variante="primario" onClick={importar} disabled={importando || aImportar.length === 0}>
            Importar {aImportar.length} {aImportar.length === 1 ? "cliente" : "clientes"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg bg-zinc-50 p-3 text-xs text-zinc-600 dark:bg-zinc-800/50 dark:text-zinc-400">
          <p>
            Columnas: <strong>nombre, teléfono, zona, web, problema</strong> (en ese orden si no hay cabecera). También
            se reconocen sector, email, contacto e instagram. Separador «,» o «;», y archivos guardados desde Excel o
            Google Sheets.
          </p>
          <p className="mt-1">Los negocios entran como «Por contactar», con origen «Google Maps».</p>
        </div>

        <div className="flex items-center gap-3">
          <Button icono={FileUp} onClick={elegir}>
            {archivo ? "Elegir otro archivo" : "Elegir archivo CSV"}
          </Button>
          {archivo && <span className="truncate text-sm text-zinc-500">{archivo}</span>}
        </div>

        {filas.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
              <span>
                <strong>{filas.length}</strong> negocios en el archivo
              </span>
              {duplicados > 0 && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={incluirDuplicados}
                    onChange={(e) => setIncluirDuplicados(e.target.checked)}
                    className="accent-marca-600"
                  />
                  Importar también los {duplicados} posibles duplicados
                </label>
              )}
              {conAvisos > 0 && (
                <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
                  <TriangleAlert className="h-4 w-4" /> {conAvisos} con avisos
                </span>
              )}
            </div>

            <div className="max-h-80 overflow-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">Negocio</th>
                    <th className="px-3 py-2 font-medium">Sector</th>
                    <th className="px-3 py-2 font-medium">Teléfono</th>
                    <th className="px-3 py-2 font-medium">Zona</th>
                    <th className="px-3 py-2 font-medium">Problema</th>
                    <th className="px-3 py-2 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {filas.map((f, i) => {
                    const fuera = f.duplicado && !incluirDuplicados;
                    return (
                      <tr key={i} className={fuera ? "opacity-45" : ""}>
                        <td className="px-3 py-1.5 font-medium">{f.datos.nombre_negocio}</td>
                        <td className="px-3 py-1.5">{etiqueta(SECTORES, f.datos.sector)}</td>
                        <td className="px-3 py-1.5 whitespace-nowrap">{formatTelefono(f.datos.telefono)}</td>
                        <td className="px-3 py-1.5">{f.datos.zona}</td>
                        <td className="px-3 py-1.5">{f.datos.problema_detectado}</td>
                        <td className="px-3 py-1.5">
                          {f.duplicado ? (
                            <span className="text-zinc-500">{f.duplicado}</span>
                          ) : f.avisos.length ? (
                            <span className="text-amber-700 dark:text-amber-400">{f.avisos.join(" · ")}</span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400">Nuevo</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
