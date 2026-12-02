/**
 * Pide al usuario un archivo .json y lo lee. Se usa para importar el plan de
 * tareas y el catálogo de servicios. Los archivos se leen al pulsar el botón,
 * nunca al compilar: así ningún dato personal acaba dentro del instalador.
 */
import { open } from "@tauri-apps/plugin-dialog";
import { readFile } from "@tauri-apps/plugin-fs";

export interface JsonAbierto {
  archivo: string;
  datos: unknown;
}

/** Devuelve null si el usuario cancela. Lanza un error si el archivo no es JSON válido. */
export async function abrirJson(titulo: string): Promise<JsonAbierto | null> {
  const ruta = await open({ title: titulo, filters: [{ name: "JSON", extensions: ["json"] }] });
  if (typeof ruta !== "string") return null;
  const archivo = ruta.split(/[\\/]/).pop() ?? ruta;
  const texto = new TextDecoder("utf-8").decode(await readFile(ruta));
  try {
    return { archivo, datos: JSON.parse(texto) };
  } catch {
    throw new Error(`«${archivo}» no es un JSON válido.`);
  }
}
