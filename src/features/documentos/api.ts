/** Acceso a datos de documentos (SQLite) y coordinación con sus archivos. */
import { invoke } from "@tauri-apps/api/core";
import { borrarArchivo } from "../../lib/archivos";
import { getDb } from "../../lib/db";
import { fechaHoraLocal } from "../../lib/format";
import { enviarAPapelera } from "../proyectos/carpeta";
import { leerLista } from "../proyectos/logic";
import {
  CARPETA_DOCUMENTOS,
  carpetaCategoria,
  CATEGORIAS_SERIE,
  errorCategorias,
  mimeDe,
  nombreEnDisco,
  rutaEnCarpeta,
  validarDocumento,
  type FilaCategoria,
} from "./logic";
import type { ArchivoNuevo, Documento, DocumentoDatos, DocumentoListado } from "./types";

const LISTADO = `
  SELECT d.*, c.nombre_negocio AS cliente_nombre, p.nombre AS proyecto_nombre
  FROM documentos d LEFT JOIN clientes c ON c.id = d.cliente_id LEFT JOIN proyectos p ON p.id = d.proyecto_id`;

export async function listarDocumentos(de: { cliente_id?: number; proyecto_id?: number } = {}): Promise<DocumentoListado[]> {
  const db = await getDb();
  return db.select<DocumentoListado[]>(
    `${LISTADO} WHERE ($1 IS NULL OR d.cliente_id = $1) AND ($2 IS NULL OR d.proyecto_id = $2) ORDER BY d.fecha_documento DESC, d.id DESC`,
    [de.cliente_id ?? null, de.proyecto_id ?? null],
  );
}

/** Lee tamaño y huella de los archivos elegidos o soltados en la ventana. */
export const inspeccionarArchivos = (origenes: string[]) =>
  invoke<{ archivos: ArchivoNuevo[]; errores: string[] }>("inspeccionar_archivos", { origenes });

/** Documentos con el mismo contenido. */
export async function buscarDuplicados(sha256: string): Promise<DocumentoListado[]> {
  const db = await getDb();
  return db.select<DocumentoListado[]>(`${LISTADO} WHERE d.sha256 = $1 ORDER BY d.id`, [sha256]);
}

function valores(d: DocumentoDatos): unknown[] {
  const error = Object.values(validarDocumento(d))[0];
  if (error) throw new Error(error);
  return [
    d.titulo.trim(),
    d.categoria.trim(),
    d.fecha_documento,
    d.fecha_caducidad || null,
    d.avisar_caducidad ? 1 : 0,
    JSON.stringify(d.etiquetas),
    d.cliente_id,
    d.proyecto_id,
    d.notas?.trim() || null,
    fechaHoraLocal(),
  ];
}

/** Copia el archivo a su categoría y lo registra. Si falla la base de datos, se borra la copia. */
export async function crearDocumento(a: ArchivoNuevo, d: DocumentoDatos): Promise<number> {
  const v = valores(d);
  const g = await invoke<{ ruta: string; bytes: number; sha256: string }>("guardar_documento", {
    origen: a.origen,
    categoria: carpetaCategoria(d.categoria),
    nombre: nombreEnDisco(d.titulo, a.nombre),
  });
  const ruta = `documentos/${g.ruta}`;
  try {
    const db = await getDb();
    const r = await db.execute(
      `INSERT INTO documentos (titulo, categoria, fecha_documento, fecha_caducidad, avisar_caducidad, etiquetas, cliente_id, proyecto_id, notas,
         creado_en, actualizado_en, ruta, nombre_original, mime, bytes, sha256)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10, $11, $12, $13, $14, $15)`,
      [...v, ruta, a.nombre, mimeDe(a.nombre), g.bytes, g.sha256],
    );
    return r.lastInsertId as number;
  } catch (e) {
    await borrarArchivo(ruta).catch(() => {});
    throw e;
  }
}

/**
 * Lleva el archivo a la carpeta de su categoría. Es solo orden en el disco: si no se
 * puede (está abierto, ya no existe), se queda donde está y su ruta sigue valiendo.
 */
async function colocar(d: Pick<Documento, "id" | "ruta">, categoria: string): Promise<void> {
  const destino = carpetaCategoria(categoria);
  const actual = rutaEnCarpeta(d);
  if (actual.split("/")[0] === destino) return;
  try {
    const nueva = await invoke<string>("mover_documento", { ruta: actual, categoria: destino });
    try {
      const db = await getDb();
      await db.execute("UPDATE documentos SET ruta = $1 WHERE id = $2", [`documentos/${nueva}`, d.id]);
    } catch (e) {
      // Si al volver le toca otro nombre, la ruta guardada no valdría: se avisa en la consola.
      const vuelta = await invoke<string>("mover_documento", { ruta: nueva, categoria: actual.split("/")[0] });
      if (vuelta !== actual) console.error(`El documento ${d.id} ha quedado en «${vuelta}».`);
      throw e;
    }
  } catch (e) {
    console.warn("No se pudo mover el documento a su categoría:", e);
  }
}

export async function actualizarDocumento(id: number, d: DocumentoDatos): Promise<void> {
  const v = valores(d);
  const db = await getDb();
  await db.execute(
    `UPDATE documentos SET titulo = $1, categoria = $2, fecha_documento = $3, fecha_caducidad = $4, avisar_caducidad = $5,
       etiquetas = $6, cliente_id = $7, proyecto_id = $8, notas = $9, actualizado_en = $10 WHERE id = $11`,
    [...v, id],
  );
  const [doc] = await db.select<Documento[]>("SELECT id, ruta FROM documentos WHERE id = $1", [id]);
  if (doc) await colocar(doc, d.categoria);
}

/** El archivo va a la Papelera. Si ya no estaba, se borra solo la ficha. */
export async function borrarDocumento(d: Pick<Documento, "id" | "ruta">): Promise<void> {
  try {
    await enviarAPapelera(CARPETA_DOCUMENTOS, rutaEnCarpeta(d));
  } catch (e) {
    if (!faltaArchivo(e)) throw e;
  }
  const db = await getDb();
  await db.execute("DELETE FROM documentos WHERE id = $1", [d.id]);
}

/** Principio de los errores de Rust cuando el archivo ya no está. */
export const faltaArchivo = (e: unknown) => String(e instanceof Error ? e.message : e).startsWith("Ya no existe");

// ---------------------------------------------------------------- categorías

export async function leerCategorias(): Promise<string[]> {
  const db = await getDb();
  const [a] = await db.select<{ c: string | null }[]>("SELECT categorias_documento AS c FROM ajustes WHERE id = 1");
  const l = leerLista(a?.c ?? null);
  return l.length ? l : CATEGORIAS_SERIE;
}

/** Guarda la lista y cambia el nombre en los documentos. No deja quitar una categoría con documentos. */
export async function guardarCategorias(filas: FilaCategoria[]): Promise<void> {
  const error = errorCategorias(filas);
  if (error) throw new Error(error);
  const limpias = filas.map((f) => ({ antes: f.antes, nombre: f.nombre.trim() }));
  const db = await getDb();
  const [huerfana] = await db.select<{ categoria: string }[]>(
    "SELECT categoria FROM documentos WHERE categoria NOT IN (SELECT value FROM json_each($1)) LIMIT 1",
    [JSON.stringify(limpias.flatMap((f) => f.antes ?? []))],
  );
  if (huerfana) throw new Error(`«${huerfana.categoria}» tiene documentos. Cámbialos de categoría antes de quitarla.`);

  // En una sola sentencia, para que intercambiar dos nombres no los mezcle.
  const cambios = limpias.filter((f) => f.antes !== null && f.antes !== f.nombre);
  const json = JSON.stringify(cambios);
  if (cambios.length) {
    await db.execute(
      `UPDATE documentos SET categoria = (SELECT json_extract(value, '$.nombre') FROM json_each($1) WHERE json_extract(value, '$.antes') = categoria)
       WHERE categoria IN (SELECT json_extract(value, '$.antes') FROM json_each($1))`,
      [json],
    );
  }
  await db.execute("UPDATE ajustes SET categorias_documento = $1 WHERE id = 1", [JSON.stringify(limpias.map((f) => f.nombre))]);
  if (!cambios.length) return;
  const docs = await db.select<Documento[]>(
    "SELECT id, ruta, categoria FROM documentos WHERE categoria IN (SELECT json_extract(value, '$.nombre') FROM json_each($1))",
    [json],
  );
  for (const d of docs) await colocar(d, d.categoria);
}
