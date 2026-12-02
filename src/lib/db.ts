import Database from "@tauri-apps/plugin-sql";
import { appConfigDir, join } from "@tauri-apps/api/path";

/** Debe coincidir con `DB_URL` en `src-tauri/src/lib.rs`. */
const DB_URL = "sqlite:mi-gestion.db";
const DB_ARCHIVO = "mi-gestion.db";

let conexion: Promise<Database> | null = null;

/**
 * Devuelve la conexión única a la base de datos. Al abrirla por primera vez,
 * el plugin aplica las migraciones pendientes registradas en Rust.
 */
export function getDb(): Promise<Database> {
  if (!conexion) {
    conexion = Database.load(DB_URL).catch((e) => {
      conexion = null; // permite reintentar
      throw e;
    });
  }
  return conexion;
}

/** Ruta completa del archivo SQLite (carpeta de datos de la app en AppData). */
export async function rutaBaseDatos(): Promise<string> {
  return join(await appConfigDir(), DB_ARCHIVO);
}

export interface EstadoBaseDatos {
  version: number;
  migraciones: { version: number; descripcion: string; aplicada: string }[];
  ruta: string;
}

/** Información para la pantalla de ajustes: versión del esquema y ruta. */
export async function estadoBaseDatos(): Promise<EstadoBaseDatos> {
  const db = await getDb();
  const filas = await db.select<{ version: number; description: string; installed_on: string }[]>(
    "SELECT version, description, installed_on FROM _sqlx_migrations WHERE success = 1 ORDER BY version",
  );
  return {
    version: filas.at(-1)?.version ?? 0,
    migraciones: filas.map((f) => ({
      version: f.version,
      descripcion: f.description,
      aplicada: f.installed_on,
    })),
    ruta: await rutaBaseDatos(),
  };
}
