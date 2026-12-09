/** Copias de seguridad con archivos: configuración y comandos de Rust. */
import { invoke } from "@tauri-apps/api/core";
import { join } from "@tauri-apps/api/path";
import { getDb } from "../../lib/db";
import { fechaHoraLocal, hoyISO } from "../../lib/format";
import { COPIAS_A_CONSERVAR, nombreCopiaDiaria, normalizarContrasena, tocaCopia } from "./copias";

export interface ConfigCopias {
  carpeta_copias: string | null;
  ultima_copia: string | null;
  cifrar_copias: number;
}

export interface CopiaHecha {
  ruta: string;
  bytes: number;
  /** Archivos que no se pudieron leer. */
  omitidos: string[];
}

export interface ResumenCopia {
  /** null en las copias .db de la versión 1.0. */
  creada_en: string | null;
  version: string | null;
  completa: boolean;
  con_archivos: boolean;
  cifrada: boolean;
  filas: Record<string, number>;
  archivos: number;
  bytes: number;
  omitidos: string[];
  sin_archivo: number;
}

export type RevisionCopia = { estado: "contrasena" } | { estado: "lista"; resumen: ResumenCopia };

export async function leerConfigCopias(): Promise<ConfigCopias> {
  const db = await getDb();
  const [c] = await db.select<ConfigCopias[]>("SELECT carpeta_copias, ultima_copia, cifrar_copias FROM ajustes WHERE id = 1");
  return c;
}

export async function guardarCarpetaCopias(carpeta: string | null): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE ajustes SET carpeta_copias = $1 WHERE id = 1", [carpeta]);
}

// ---------------------------------------------------------------- hacer

const crear = (destino: string, completa: boolean, cifrar: boolean) =>
  invoke<CopiaHecha>("crear_copia", { destino, completa, cifrar, ahora: fechaHoraLocal() });

/** Hace la copia de hoy en la carpeta elegida y borra las más antiguas. */
export async function hacerCopia(carpeta: string, hoy = hoyISO()): Promise<CopiaHecha> {
  const cifrar = !!(await leerConfigCopias()).cifrar_copias;
  const hecha = await crear(await join(carpeta, nombreCopiaDiaria(hoy, cifrar)), false, cifrar);
  const db = await getDb();
  await db.execute("UPDATE ajustes SET ultima_copia = $1 WHERE id = 1", [fechaHoraLocal()]);
  await invoke("limpiar_copias", { carpeta, conservar: COPIAS_A_CONSERVAR });
  return hecha;
}

/** Con los archivos de los proyectos, donde diga el usuario. */
export async function hacerCopiaCompleta(destino: string): Promise<CopiaHecha> {
  return crear(destino, true, !!(await leerConfigCopias()).cifrar_copias);
}

let enMarcha: Promise<CopiaHecha | null> | null = null;

/** Si hay carpeta elegida y hoy aún no hay copia, la hace. Si ya se está haciendo, espera a esa. */
export function copiaDiariaSiToca(hoy = hoyISO()): Promise<CopiaHecha | null> {
  enMarcha ??= (async () => {
    const c = await leerConfigCopias();
    return tocaCopia(c.carpeta_copias, c.ultima_copia, hoy) ? hacerCopia(c.carpeta_copias!, hoy) : null;
  })().finally(() => {
    enMarcha = null;
  });
  return enMarcha;
}

export const medirCopias = () => invoke<{ siempre: number; proyectos: number }>("medir_copias");

// ---------------------------------------------------------------- cifrado

/** ¿Tiene este ordenador la contraseña? La interfaz no puede leerla. */
export const hayContrasena = () => invoke<boolean>("hay_contrasena_copias");

export async function activarCifrado(contrasena: string): Promise<void> {
  await invoke("guardar_contrasena_copias", { contrasena: normalizarContrasena(contrasena) });
  const db = await getDb();
  await db.execute("UPDATE ajustes SET cifrar_copias = 1 WHERE id = 1");
}

export async function quitarCifrado(): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE ajustes SET cifrar_copias = 0 WHERE id = 1");
  await invoke("borrar_contrasena_copias");
}

export const contarSinCifrar = (carpeta: string) => invoke<number>("contar_copias_sin_cifrar", { carpeta });
export const retirarSinCifrar = (carpeta: string) => invoke<void>("retirar_copias_sin_cifrar", { carpeta });

// ---------------------------------------------------------------- restaurar

/** Comprueba la copia entera sin cambiar nada. Sin contraseña, prueba con la de este ordenador. */
export const revisarCopia = (origen: string, contrasena?: string) =>
  invoke<RevisionCopia>("revisar_copia", { origen, contrasena: contrasena === undefined ? null : normalizarContrasena(contrasena) });

export const descartarCopia = () => invoke<void>("descartar_copia");

/** Restaura la copia revisada. Devuelve la ruta de la copia de lo que había. */
export const restaurarCopia = () => invoke<string>("restaurar_copia", { ahora: fechaHoraLocal() });
