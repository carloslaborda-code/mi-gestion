import { describe, expect, it, vi } from "vitest";
import {
  CADA_MS,
  comandoClaudeCode,
  conectarEnConfig,
  desconectarEnConfig,
  estadoEnConfig,
  queHacerConCambios,
  vigilarCambios,
} from "./claude";

const EXE = "C:\\Program Files\\Mi Gestion\\mi-gestion.exe";

const CON_OTROS = JSON.stringify({
  mcpServers: {
    filesystem: { command: "npx", args: ["-y", "@modelcontextprotocol/server-filesystem", "C:\\Users\\yo\\Desktop"] },
    github: { command: "docker", args: ["run", "-i", "ghcr.io/github/github-mcp-server"], env: { TOKEN: "x" } },
  },
  globalShortcut: "Ctrl+Space",
  preferences: { tema: "oscuro" },
});

describe("configuración de Claude Desktop", () => {
  it("añade Mi Gestión sin tocar los otros servidores ni el resto", () => {
    const nuevo = JSON.parse(conectarEnConfig(CON_OTROS, "mi-gestion", EXE));
    const antes = JSON.parse(CON_OTROS);
    expect(nuevo.mcpServers.filesystem).toEqual(antes.mcpServers.filesystem);
    expect(nuevo.mcpServers.github).toEqual(antes.mcpServers.github);
    expect(nuevo.globalShortcut).toBe("Ctrl+Space");
    expect(nuevo.preferences).toEqual({ tema: "oscuro" });
    expect(nuevo.mcpServers["mi-gestion"]).toEqual({ command: EXE, args: ["--mcp"] });
  });

  it("crea el archivo si no existe o está vacío", () => {
    expect(JSON.parse(conectarEnConfig(null, "mi-gestion", EXE))).toEqual({ mcpServers: { "mi-gestion": { command: EXE, args: ["--mcp"] } } });
    expect(JSON.parse(conectarEnConfig("  \n", "mi-gestion", EXE)).mcpServers["mi-gestion"].command).toBe(EXE);
    expect(JSON.parse(conectarEnConfig('{"x":1}', "mi-gestion", EXE))).toEqual({ x: 1, mcpServers: { "mi-gestion": { command: EXE, args: ["--mcp"] } } });
  });

  it("actualiza la ruta si ya estaba, y la copia de pruebas usa otro nombre", () => {
    const viejo = conectarEnConfig(CON_OTROS, "mi-gestion", "D:\\viejo\\mi-gestion.exe");
    expect(estadoEnConfig(viejo, "mi-gestion", EXE)).toBe("otra_ruta");
    const nuevo = conectarEnConfig(viejo, "mi-gestion", EXE);
    expect(estadoEnConfig(nuevo, "mi-gestion", EXE)).toBe("conectado");
    const conPrueba = conectarEnConfig(nuevo, "mi-gestion-prueba", "C:\\prueba\\mi-gestion.exe");
    const c = JSON.parse(conPrueba);
    expect(Object.keys(c.mcpServers)).toEqual(["filesystem", "github", "mi-gestion", "mi-gestion-prueba"]);
    expect(c.mcpServers["mi-gestion"].command).toBe(EXE);
  });

  it("desconectar solo quita lo suyo", () => {
    const conectado = conectarEnConfig(CON_OTROS, "mi-gestion", EXE);
    const quitado = JSON.parse(desconectarEnConfig(conectado, "mi-gestion"));
    expect(quitado).toEqual(JSON.parse(CON_OTROS));
    expect(estadoEnConfig(JSON.stringify(quitado), "mi-gestion", EXE)).toBe("no");
    expect(JSON.parse(desconectarEnConfig(null, "mi-gestion"))).toEqual({ mcpServers: {} });
  });

  it("no toca un archivo roto o raro", () => {
    expect(() => conectarEnConfig("{ mcpServers: ", "mi-gestion", EXE)).toThrow(/no es un JSON válido/);
    expect(() => conectarEnConfig("[1, 2]", "mi-gestion", EXE)).toThrow(/formato inesperado/);
    expect(() => conectarEnConfig('{"mcpServers": []}', "mi-gestion", EXE)).toThrow(/mcpServers/);
    expect(() => desconectarEnConfig("{roto", "mi-gestion")).toThrow();
    expect(estadoEnConfig("{roto", "mi-gestion", EXE)).toBe("no");
  });

  it("la ruta se compara sin distinguir mayúsculas (Windows)", () => {
    const c = conectarEnConfig(null, "mi-gestion", EXE.toUpperCase());
    expect(estadoEnConfig(c, "mi-gestion", EXE)).toBe("conectado");
  });

  it("comando para Claude Code, con la ruta entre comillas", () => {
    expect(comandoClaudeCode("mi-gestion", EXE)).toBe(`claude mcp add --scope user mi-gestion -- "${EXE}" --mcp`);
  });
});

describe("cambios hechos desde Claude", () => {
  /** Temporizador manual: cada `tic()` es una vuelta. */
  function reloj() {
    let fn: (() => void) | null = null;
    let parado = false;
    return {
      t: {
        cada: (f: () => void, ms: number) => {
          expect(ms).toBe(CADA_MS);
          fn = f;
          return () => {
            parado = true;
          };
        },
      },
      tic: async () => {
        fn?.();
        await new Promise((r) => setTimeout(r, 0));
      },
      parado: () => parado,
    };
  }

  it("la app recarga cuando sube el contador, no al empezar ni si no cambia", async () => {
    let contador = 5;
    const alCambiar = vi.fn();
    const r = reloj();
    const { parar } = vigilarCambios(async () => contador, alCambiar, r.t);
    await r.tic();
    expect(alCambiar).not.toHaveBeenCalled();
    contador = 6;
    await r.tic();
    expect(alCambiar).toHaveBeenCalledTimes(1);
    await r.tic();
    expect(alCambiar).toHaveBeenCalledTimes(1);
    contador = 9;
    await r.tic();
    expect(alCambiar).toHaveBeenCalledTimes(2);
    parar();
    expect(r.parado()).toBe(true);
  });

  it("si la base de datos está ocupada, lo intenta en la vuelta siguiente", async () => {
    let fallar = true;
    let contador = 1;
    const alCambiar = vi.fn();
    const r = reloj();
    vigilarCambios(
      async () => {
        if (fallar) throw new Error("database is locked");
        return contador;
      },
      alCambiar,
      r.t,
    );
    await r.tic();
    fallar = false;
    await r.tic(); // primera lectura buena: punto de partida
    contador = 2;
    await r.tic();
    expect(alCambiar).toHaveBeenCalledTimes(1);
  });

  it("al abrir otra pantalla, lo cambiado antes ya no se avisa", async () => {
    let contador = 1;
    const alCambiar = vi.fn();
    const r = reloj();
    const v = vigilarCambios(async () => contador, alCambiar, r.t);
    await r.tic();
    contador = 2; // Claude cambia algo…
    v.reiniciar(); // …y justo después se abre otra pantalla, que ya lo carga.
    await new Promise((x) => setTimeout(x, 0));
    await r.tic();
    expect(alCambiar).not.toHaveBeenCalled();
    contador = 3;
    await r.tic();
    expect(alCambiar).toHaveBeenCalledTimes(1);
  });

  it("no recarga sola si se perdería lo escrito", () => {
    expect(queHacerConCambios("/clientes", false)).toBe("recargar");
    expect(queHacerConCambios("/clientes/3", false)).toBe("recargar");
    expect(queHacerConCambios("/presupuestos", false)).toBe("recargar");
    expect(queHacerConCambios("/clientes", true)).toBe("avisar");
    expect(queHacerConCambios("/presupuestos/nuevo", false)).toBe("avisar");
    expect(queHacerConCambios("/presupuestos/12", false)).toBe("avisar");
    expect(queHacerConCambios("/presupuestos/plantillas/2", false)).toBe("avisar");
  });
});
