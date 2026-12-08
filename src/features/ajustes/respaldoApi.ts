/** Exportar e importar todo en JSON, y copias del archivo SQLite. */
import { invoke } from "@tauri-apps/api/core";
import { appConfigDir, join } from "@tauri-apps/api/path";
import { leerImagen } from "../../lib/archivos";
import { getDb } from "../../lib/db";
import { fechaHoraLocal, hoyISO } from "../../lib/format";
import {
  COPIAS_A_CONSERVAR,
  crearRespaldo,
  guionImportacion,
  nombreCopiaDiaria,
  revisarRespaldo,
  tocaCopia,
  type Esquema,
  type Fila,
  type Respaldo,
  type Revision,
} from "./respaldo";

/** Tablas de datos (sin las internas, la de migraciones ni el índice de archivos, que se rehace solo) y sus columnas. */
export async function esquemaActual(): Promise<Esquema> {
  const db = await getDb();
  const tablas = await db.select<{ name: string }[]>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' AND name NOT IN ('_sqlx_migrations', 'proyecto_archivos') ORDER BY name",
  );
  const esquema: Esquema = {};
  for (const { name } of tablas) {
    const cols = await db.select<{ name: string }[]>("SELECT name FROM pragma_table_info($1)", [name]);
    esquema[name] = cols.map((c) => c.name);
  }
  return esquema;
}

export async function versionEsquema(): Promise<number> {
  const db = await getDb();
  const [r] = await db.select<{ v: number | null }[]>("SELECT MAX(version) AS v FROM _sqlx_migrations WHERE success = 1");
  return r?.v ?? 0;
}

export async function exportarDatos(ahora = fechaHoraLocal()): Promise<Respaldo> {
  const db = await getDb();
  const esquema = await esquemaActual();
  const tablas: Record<string, Fila[]> = {};
  for (const tabla of Object.keys(esquema)) {
    // Nombre sacado de sqlite_master, no de fuera.
    tablas[tabla] = await db.select<Fila[]>(`SELECT * FROM "${tabla}" ORDER BY rowid`);
  }
  // El logo está en un archivo y el JSON solo lleva la base de datos: se incluye
  // dentro de los ajustes y, al importar, la app lo vuelve a pasar a un archivo.
  for (const a of tablas.ajustes ?? []) {
    const logo = typeof a.logo_ruta === "string" ? await leerImagen(a.logo_ruta) : null;
    if (logo) Object.assign(a, { logo, logo_ruta: null });
  }
  return crearRespaldo(tablas, await versionEsquema(), ahora);
}

export async function revisarArchivo(texto: string): Promise<Revision> {
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    throw new Error("El archivo no es un JSON válido.");
  }
  return revisarRespaldo(json, await esquemaActual(), await versionEsquema());
}

/** Copia coherente del archivo SQLite en `destino` (comando Rust). */
export async function copiarBaseDatos(destino: string): Promise<void> {
  await invoke("copiar_base_datos", { destino });
}

/**
 * Sustituye todos los datos por los de la copia. Antes guarda una copia del
 * SQLite actual en la carpeta de datos de la app y devuelve su ruta.
 */
export async function importarDatos(revision: Revision): Promise<string> {
  const seguridad = await join(await appConfigDir(), "copias", `antes-de-importar-${fechaHoraLocal().replace(/[ :]/g, "-")}.db`);
  await copiarBaseDatos(seguridad);
  await invoke("importar_respaldo", { sql: guionImportacion(revision.respaldo, await esquemaActual()) });
  return seguridad;
}

// ---------------------------------------------------------------- copia diaria

export interface ConfigCopias {
  carpeta_copias: string | null;
  ultima_copia: string | null;
}

export async function leerConfigCopias(): Promise<ConfigCopias> {
  const db = await getDb();
  const [c] = await db.select<ConfigCopias[]>("SELECT carpeta_copias, ultima_copia FROM ajustes WHERE id = 1");
  return c;
}

export async function guardarCarpetaCopias(carpeta: string | null): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE ajustes SET carpeta_copias = $1 WHERE id = 1", [carpeta]);
}

/** Hace la copia de hoy en la carpeta elegida y borra las más antiguas. Devuelve la ruta. */
export async function hacerCopia(carpeta: string, hoy = hoyISO()): Promise<string> {
  const destino = await join(carpeta, nombreCopiaDiaria(hoy));
  await copiarBaseDatos(destino);
  const db = await getDb();
  await db.execute("UPDATE ajustes SET ultima_copia = $1 WHERE id = 1", [fechaHoraLocal()]);
  await invoke("limpiar_copias", { carpeta, conservar: COPIAS_A_CONSERVAR });
  return destino;
}

/** Si hay carpeta elegida y hoy aún no hay copia, la hace. Devuelve la ruta o null. */
export async function copiaDiariaSiToca(hoy = hoyISO()): Promise<string | null> {
  const c = await leerConfigCopias();
  if (!tocaCopia(c.carpeta_copias, c.ultima_copia, hoy)) return null;
  return hacerCopia(c.carpeta_copias!, hoy);
}
