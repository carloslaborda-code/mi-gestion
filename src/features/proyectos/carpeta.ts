/** Carpetas de proyecto en disco. Todo pasa por Rust (`proyectos.rs`), que comprueba las rutas. */
import { invoke } from "@tauri-apps/api/core";
import type { Carpeta, Entrada } from "./types";

export interface Escaneo {
  archivos: { ruta: string; bytes: number; modificado: number | null }[];
  truncado: boolean;
}

export const crearCarpetaProyecto = (nombre: string, estructura: string[]) => invoke<string>("crear_carpeta_proyecto", { nombre, estructura });

/** Da acceso a una carpeta recién elegida en el diálogo de Windows. */
export const vincularCarpeta = (ruta: string) => invoke<string>("vincular_carpeta", { ruta });
export const desvincularCarpeta = (ruta: string) => invoke<void>("desvincular_carpeta", { ruta });

export const listarCarpeta = (carpeta: Carpeta, ruta: string) => invoke<Entrada[]>("listar_carpeta", { carpeta, ruta });
export const escanearCarpeta = (carpeta: Carpeta) => invoke<Escaneo>("escanear_carpeta", { carpeta });

export const copiarACarpeta = (carpeta: Carpeta, ruta: string, origenes: string[]) =>
  invoke<{ copiados: string[]; errores: string[] }>("copiar_a_carpeta", { carpeta, ruta, origenes });
export const nuevaCarpeta = (carpeta: Carpeta, ruta: string, nombre: string) => invoke<void>("nueva_carpeta", { carpeta, ruta, nombre });
export const renombrarArchivo = (carpeta: Carpeta, ruta: string, nombre: string) => invoke<void>("renombrar_archivo", { carpeta, ruta, nombre });
/** Con `ruta` vacía, la carpeta entera (solo las de la app). */
export const enviarAPapelera = (carpeta: Carpeta, ruta: string) => invoke<void>("enviar_a_papelera", { carpeta, ruta });

export const abrirArchivo = (carpeta: Carpeta, ruta: string) => invoke<void>("abrir_archivo", { carpeta, ruta });
export const mostrarEnExplorador = (carpeta: Carpeta, ruta: string) => invoke<void>("mostrar_en_explorador", { carpeta, ruta });
export const leerArchivo = async (carpeta: Carpeta, ruta: string) => new Uint8Array(await invoke<ArrayBuffer>("leer_archivo", { carpeta, ruta }));

/** Principio de los errores de Rust cuando la carpeta no está (borrada, disco desconectado, otro PC). */
export const faltaCarpeta = (e: unknown) => String(e instanceof Error ? e.message : e).startsWith("No se encuentra la carpeta del proyecto");
