/** Conexión con Claude: ajustes en SQLite y comandos de Rust para Claude Desktop. */
import { invoke } from "@tauri-apps/api/core";
import { getDb } from "../../lib/db";
import { conectarEnConfig, desconectarEnConfig, estadoEnConfig, type EstadoDesktop } from "./claude";

export interface AjustesClaude {
  claude_activo: number;
  claude_documentos: number;
}

export interface EntradaRegistro {
  id: number;
  fecha: string;
  herramienta: string;
  resumen: string;
}

export interface InfoMcp {
  nombre: string;
  ejecutable: string;
}

interface ConfigClaude {
  ruta: string;
  contenido: string | null;
}

export async function leerAjustesClaude(): Promise<AjustesClaude> {
  const db = await getDb();
  const [a] = await db.select<AjustesClaude[]>("SELECT claude_activo, claude_documentos FROM ajustes WHERE id = 1");
  return a;
}

export async function guardarAjusteClaude(campo: keyof AjustesClaude, valor: boolean): Promise<void> {
  const db = await getDb();
  const columna = campo === "claude_activo" ? "claude_activo" : "claude_documentos";
  await db.execute(`UPDATE ajustes SET ${columna} = $1 WHERE id = 1`, [valor ? 1 : 0]);
}

export async function leerRegistro(limite = 30): Promise<EntradaRegistro[]> {
  const db = await getDb();
  return db.select<EntradaRegistro[]>("SELECT * FROM registro_claude ORDER BY id DESC LIMIT $1", [limite]);
}

/** Contador que sube con cada cambio hecho desde Claude. */
export async function leerCambiosExternos(): Promise<number> {
  const db = await getDb();
  const [f] = await db.select<{ n: number }[]>("SELECT cambios_externos AS n FROM ajustes WHERE id = 1");
  return f.n;
}

export const infoMcp = () => invoke<InfoMcp>("info_mcp");

// ---------------------------------------------------------------- Claude Desktop

export interface EstadoClaudeDesktop {
  instalado: boolean;
  ruta: string | null;
  estado: EstadoDesktop;
}

export async function estadoClaudeDesktop(info: InfoMcp): Promise<EstadoClaudeDesktop> {
  const c = await invoke<ConfigClaude | null>("leer_config_claude");
  if (!c) return { instalado: false, ruta: null, estado: "no" };
  return { instalado: true, ruta: c.ruta, estado: estadoEnConfig(c.contenido, info.nombre, info.ejecutable) };
}

async function cambiarConfig(editar: (texto: string | null) => string): Promise<void> {
  const c = await invoke<ConfigClaude | null>("leer_config_claude");
  if (!c) throw new Error("Claude Desktop no está instalado en este ordenador.");
  // Si el archivo está roto, `editar` lanza un error y no se escribe nada.
  await invoke("guardar_config_claude", { contenido: editar(c.contenido) });
}

export const conectarClaudeDesktop = (info: InfoMcp) => cambiarConfig((t) => conectarEnConfig(t, info.nombre, info.ejecutable));

export const desconectarClaudeDesktop = (info: InfoMcp) => cambiarConfig((t) => desconectarEnConfig(t, info.nombre));
