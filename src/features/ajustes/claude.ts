/**
 * Conexión con Claude, sin UI ni Tauri (se prueba con Vitest).
 *  - Editar `claude_desktop_config.json` sin tocar lo demás que tenga.
 *  - El comando para Claude Code.
 *  - Cuándo recargar la pantalla al ver cambios hechos desde Claude.
 */

/** Argumento con el que el ejecutable de Mi Gestión arranca como servidor para Claude. */
export const ARG_MCP = "--mcp";

export interface EntradaMcp {
  command: string;
  args: string[];
}

type Config = Record<string, unknown> & { mcpServers?: Record<string, unknown> };

function leer(texto: string | null): Config {
  if (texto === null || texto.trim() === "") return {};
  let v: unknown;
  try {
    v = JSON.parse(texto);
  } catch {
    throw new Error("La configuración de Claude Desktop no es un JSON válido. Corrígela o bórrala antes de conectar; no la he tocado.");
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) {
    throw new Error("La configuración de Claude Desktop tiene un formato inesperado; no la he tocado.");
  }
  const c = v as Config;
  if (c.mcpServers !== undefined && (typeof c.mcpServers !== "object" || c.mcpServers === null || Array.isArray(c.mcpServers))) {
    throw new Error("En la configuración de Claude Desktop, «mcpServers» tiene un formato inesperado; no la he tocado.");
  }
  return c;
}

export function entradaMcp(ejecutable: string): EntradaMcp {
  return { command: ejecutable, args: [ARG_MCP] };
}

/** Añade (o actualiza) Mi Gestión en la configuración. Lo demás queda igual. */
export function conectarEnConfig(texto: string | null, nombre: string, ejecutable: string): string {
  const c = leer(texto);
  return JSON.stringify({ ...c, mcpServers: { ...(c.mcpServers ?? {}), [nombre]: entradaMcp(ejecutable) } }, null, 2);
}

/** Quita Mi Gestión de la configuración. Lo demás queda igual. */
export function desconectarEnConfig(texto: string | null, nombre: string): string {
  const c = leer(texto);
  const servidores = { ...(c.mcpServers ?? {}) };
  delete servidores[nombre];
  return JSON.stringify({ ...c, mcpServers: servidores }, null, 2);
}

export type EstadoDesktop = "conectado" | "otra_ruta" | "no";

/** ¿Está Mi Gestión en la configuración, y apuntando a este ejecutable? */
export function estadoEnConfig(texto: string | null, nombre: string, ejecutable: string): EstadoDesktop {
  let c: Config;
  try {
    c = leer(texto);
  } catch {
    return "no";
  }
  const e = c.mcpServers?.[nombre] as Partial<EntradaMcp> | undefined;
  if (!e || typeof e !== "object") return "no";
  const mismo = typeof e.command === "string" && e.command.toLowerCase() === ejecutable.toLowerCase();
  return mismo && Array.isArray(e.args) && e.args.includes(ARG_MCP) ? "conectado" : "otra_ruta";
}

/** Comando para registrarlo en Claude Code, para todos los proyectos del usuario. */
export function comandoClaudeCode(nombre: string, ejecutable: string): string {
  return `claude mcp add --scope user ${nombre} -- "${ejecutable}" ${ARG_MCP}`;
}

export function comandoQuitarClaudeCode(nombre: string): string {
  return `claude mcp remove --scope user ${nombre}`;
}

export const FRASES_EJEMPLO = [
  "Ayer llamé a Panadería Ñu, quieren la web para enero. Apúntalo y ponme una tarea para enviarles el presupuesto el viernes.",
  "¿Qué tengo que cobrar este mes y qué está vencido?",
  "Prepárame un presupuesto para Bar Pepe: web de 5 páginas y el mantenimiento mensual del catálogo.",
  "¿Qué tengo esta semana?",
  "Hazme la revisión del viernes.",
];

/** Nombres de las herramientas, para mostrar el registro en castellano. */
export const NOMBRES_HERRAMIENTA: Record<string, string> = {
  crear_cliente: "Cliente nuevo",
  actualizar_cliente: "Cliente cambiado",
  registrar_interaccion: "Contacto apuntado",
  crear_tarea: "Tarea nueva",
  actualizar_tarea: "Tarea cambiada",
  crear_proyecto: "Proyecto nuevo",
  crear_presupuesto: "Presupuesto nuevo",
};

// ---------------------------------------------------------------- cambios desde Claude

/** Cada cuánto mira la app si Claude ha cambiado algo. */
export const CADA_MS = 3000;

/** Pantallas donde se edita algo: no se recargan solas, para no perder lo escrito. */
export function esPantallaDeEdicion(ruta: string): boolean {
  return /^\/presupuestos\/(nuevo|plantillas\/|\d)/.test(ruta);
}

/**
 * Qué hacer al ver que Claude ha cambiado datos: recargar la pantalla ya o
 * solo avisar (si hay un formulario o ventana abiertos y se perdería lo escrito).
 */
export function queHacerConCambios(ruta: string, hayVentanaAbierta: boolean): "recargar" | "avisar" {
  return hayVentanaAbierta || esPantallaDeEdicion(ruta) ? "avisar" : "recargar";
}

export interface Vigilante {
  parar: () => void;
  /** Al abrir otra pantalla: ya carga los datos de ahora, así que lo anterior no cuenta. */
  reiniciar: () => void;
}

/**
 * Vigila el contador `ajustes.cambios_externos`. La primera lectura solo
 * fija el punto de partida; después, cada subida llama a `alCambiar`.
 */
export function vigilarCambios(
  leer: () => Promise<number>,
  alCambiar: () => void,
  temporizador: { cada: (fn: () => void, ms: number) => () => void } = {
    cada: (fn, ms) => {
      const t = window.setInterval(fn, ms);
      return () => window.clearInterval(t);
    },
  },
): Vigilante {
  let visto: number | null = null;
  let leyendo = false;
  const mirar = async () => {
    if (leyendo) return;
    leyendo = true;
    try {
      const n = await leer();
      if (visto !== null && n !== visto) alCambiar();
      visto = n;
    } catch {
      // Base de datos ocupada o aún sin migrar: se vuelve a mirar en la siguiente vuelta.
    } finally {
      leyendo = false;
    }
  };
  mirar();
  const parar = temporizador.cada(mirar, CADA_MS);
  return {
    parar,
    reiniciar: () => {
      visto = null;
      mirar();
    },
  };
}
