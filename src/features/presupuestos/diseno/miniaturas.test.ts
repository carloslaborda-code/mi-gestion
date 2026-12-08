import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearDbPrueba, type DbPrueba } from "../../../test/dbPrueba";
import type { DatosEmisor } from "../../ajustes/datos";

let db: DbPrueba;
const disco = new Map<string, Uint8Array>();
let discoLleno = false;
vi.mock("../../../lib/db", () => ({ getDb: async () => db }));
vi.mock("../../../lib/archivos", async (original) => ({
  ...(await original<typeof import("../../../lib/archivos")>()),
  escribirArchivo: async (ruta: string, b: Uint8Array) => {
    if (discoLleno) throw new Error("disco lleno");
    disco.set(ruta, b);
  },
  borrarArchivo: async (ruta: string) => void disco.delete(ruta),
  leerImagen: async (ruta: string) => (disco.has(ruta) ? `disco:${ruta}` : null),
}));

const emisor = { nombre: "Estudio", color_primario: "#112233" } as DatosEmisor;

/** Cada carga es como abrir la app: sin nada en memoria. */
async function abrir() {
  vi.resetModules();
  const { miniaturaDe } = await import("./miniaturas");
  const plantillas = await import("./plantillas");
  return { miniaturaDe, plantillas, p: (await plantillas.listarPlantillasPresupuesto())[1] };
}

beforeEach(() => {
  db = crearDbPrueba();
  disco.clear();
  discoLleno = false;
});

describe("miniaturas", () => {
  it("se genera una vez, aunque se pida a la vez, y al volver a abrir se lee del disco", async () => {
    const crear = vi.fn(async () => new Uint8Array([1, 2, 3]));
    const a = await abrir();
    const urls = await Promise.all([a.miniaturaDe(a.p.id, a.p.diseno!, emisor, crear), a.miniaturaDe(a.p.id, a.p.diseno!, emisor, crear)]);
    expect(urls[0]).toBe("data:image/png;base64,AQID");
    expect(urls[1]).toBe(urls[0]);
    const b = await abrir();
    expect(await b.miniaturaDe(b.p.id, b.p.diseno!, emisor, crear)).toMatch(/^disco:miniaturas\//);
    expect(crear).toHaveBeenCalledTimes(1);
    // Si alguien borra el archivo, se rehace.
    disco.clear();
    const c = await abrir();
    await c.miniaturaDe(c.p.id, c.p.diseno!, emisor, crear);
    expect(crear).toHaveBeenCalledTimes(2);
    expect(disco.size).toBe(1);
  });

  it("se rehace si cambian el diseño o la marca, sin dejar la anterior", async () => {
    const crear = vi.fn(async () => new Uint8Array([1]));
    const { miniaturaDe, p } = await abrir();
    await miniaturaDe(p.id, p.diseno!, emisor, crear);
    const [primera] = disco.keys();
    await miniaturaDe(p.id, p.diseno!, { ...emisor, color_primario: "#445566" }, crear);
    await miniaturaDe(p.id, { ...p.diseno!, tema: { ...p.diseno!.tema, tamBase: 11 } }, emisor, crear);
    expect(crear).toHaveBeenCalledTimes(3);
    expect(disco.size).toBe(1);
    expect(disco.has(primera)).toBe(false);
  });

  it("si no se puede guardar, se enseña igual; si no se puede crear, se reintenta", async () => {
    const { miniaturaDe, p } = await abrir();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(miniaturaDe(p.id, p.diseno!, emisor, () => Promise.reject(new Error("no")))).rejects.toThrow("no");
    discoLleno = true;
    expect(await miniaturaDe(p.id, p.diseno!, emisor, async () => new Uint8Array([1]))).toMatch(/^data:/);
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it("se borra con su plantilla", async () => {
    const { miniaturaDe, plantillas, p } = await abrir();
    await miniaturaDe(p.id, p.diseno!, emisor, async () => new Uint8Array([1]));
    expect(disco.size).toBe(1);
    await plantillas.borrarPlantillaPresupuesto(p.id);
    expect(disco.size).toBe(0);
  });
});
