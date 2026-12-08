import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearDbPrueba, type DbPrueba } from "../test/dbPrueba";

let db: DbPrueba;
/** Disco de mentira: ruta → bytes. */
const disco = new Map<string, Uint8Array>();
let fallaRename = false;

vi.mock("./db", () => ({ getDb: async () => db }));
vi.mock("@tauri-apps/plugin-fs", () => ({
  BaseDirectory: { AppData: 14 },
  exists: async (r: string) => disco.has(r),
  mkdir: async () => {},
  readFile: async (r: string) => disco.get(r)!,
  writeFile: async (r: string, b: Uint8Array) => void disco.set(r, b),
  remove: async (r: string) => void disco.delete(r),
  rename: async (a: string, b: string) => {
    if (fallaRename) throw new Error("disco lleno");
    disco.set(b, disco.get(a)!);
    disco.delete(a);
  },
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: async () => {} }));
vi.mock("@tauri-apps/api/path", () => ({ appConfigDir: async () => "", join: async (...p: string[]) => p.join("/") }));

const { aDataUrl, desdeDataUrl, guardarRecurso, leerImagen, medidasPng, rutaSegura, slugify } = await import("./archivos");
const ajustes = await import("../features/ajustes/datos");
const respaldo = await import("../features/ajustes/respaldoApi");

const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==";
const png = desdeDataUrl(PIXEL).bytes;
const recursos = () => db.raw.prepare("SELECT ruta, mime, bytes, ancho_px, alto_px FROM recursos").all();
const enAjustes = () => db.raw.prepare("SELECT logo, logo_ruta FROM ajustes WHERE id = 1").get() as { logo: string | null; logo_ruta: string | null };

beforeEach(() => {
  db = crearDbPrueba();
  disco.clear();
  fallaRename = false;
});

describe("nombres y rutas", () => {
  it("slugify", () => {
    expect(slugify("Logo Ñandú (v2)")).toBe("logo-nandu-v2");
    expect(slugify("../../etc")).toBe("etc");
    expect(slugify("¿?")).toBe("archivo");
    expect(slugify("a".repeat(100))).toHaveLength(40);
  });

  it("rutaSegura no deja salir de la carpeta", () => {
    expect(rutaSegura("recursos/a.png")).toBe("archivos/recursos/a.png");
    for (const r of ["../x", "a/../../x", "/etc/x", "C:/x", "a\\..\\x", "", "a//b", "./a", "a. /b", "a/.. "]) {
      expect(() => rutaSegura(r), r).toThrow(/no válida/);
    }
  });
});

describe("recursos", () => {
  it("guarda una vez la misma imagen y la registra con sus medidas", async () => {
    const a = await guardarRecurso(png, "Mi logo.png", "image/png");
    const b = await guardarRecurso(png, "otro.png", "image/png");
    expect(b).toEqual(a);
    expect(a.ruta).toMatch(/^recursos\/[0-9a-f]{16}-mi-logo\.png$/);
    expect([...disco.keys()]).toEqual([`archivos/${a.ruta}`]);
    expect(recursos()).toEqual([{ ruta: a.ruta, mime: "image/png", bytes: png.length, ancho_px: 1, alto_px: 1 }]);
    expect(await leerImagen(a.ruta)).toBe(PIXEL);
  });

  it("repone el archivo si se borró del disco", async () => {
    const { ruta } = await guardarRecurso(png, "a.png", "image/png");
    disco.clear();
    expect(await leerImagen(ruta)).toBeNull();
    await guardarRecurso(png, "a.png", "image/png");
    expect(await leerImagen(ruta)).toBe(PIXEL);
  });

  it("si algo falla no deja restos", async () => {
    fallaRename = true;
    await expect(guardarRecurso(png, "a.png", "image/png")).rejects.toThrow(/disco lleno/);
    expect(disco.size).toBe(0);
    fallaRename = false;
    db.raw.exec("CREATE TRIGGER falla BEFORE INSERT ON recursos BEGIN SELECT RAISE(ABORT, 'bd rota'); END");
    await expect(guardarRecurso(png, "a.png", "image/png")).rejects.toThrow(/bd rota/);
    expect(disco.size).toBe(0);
  });

  it("solo admite imágenes", async () => {
    await expect(guardarRecurso(png, "a.exe", "application/octet-stream")).rejects.toThrow(/no admitido/);
    expect(medidasPng(new Uint8Array(30))).toBeNull();
    const grande = new Uint8Array(100_000).fill(200);
    expect(desdeDataUrl(aDataUrl(grande, "image/jpeg"))).toEqual({ bytes: grande, mime: "image/jpeg" });
  });
});

describe("logo", () => {
  it("el de la 1.0 pasa de la base de datos a un archivo", async () => {
    db.raw.prepare("UPDATE ajustes SET logo = ? WHERE id = 1").run(PIXEL);
    expect((await ajustes.leerEmisor()).logo).toBe(PIXEL);
    expect(enAjustes()).toEqual({ logo: null, logo_ruta: expect.stringMatching(/^recursos\/.*-logo\.png$/) });
    expect((await ajustes.leerEmisor()).logo).toBe(PIXEL);
  });

  it("si no se puede pasar a un archivo, no se pierde", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    fallaRename = true;
    db.raw.prepare("UPDATE ajustes SET logo = ? WHERE id = 1").run(PIXEL);
    expect((await ajustes.leerEmisor()).logo).toBe(PIXEL);
    expect(enAjustes()).toEqual({ logo: PIXEL, logo_ruta: null });
  });

  it("guardar y quitar", async () => {
    const d = await ajustes.leerEmisor();
    await ajustes.guardarEmisor({ ...d, nombre: "Yo", logo: PIXEL, color_primario: "#123456" });
    expect(await ajustes.leerEmisor()).toMatchObject({ nombre: "Yo", logo: PIXEL, color_primario: "#123456" });
    await ajustes.guardarEmisor({ ...d, nombre: "Yo", logo: null });
    expect(enAjustes()).toEqual({ logo: null, logo_ruta: null });
  });

  it("la copia JSON lo lleva dentro y se recupera en otro equipo", async () => {
    await ajustes.guardarEmisor({ ...(await ajustes.leerEmisor()), nombre: "Yo", logo: PIXEL });
    db.raw.exec("CREATE TABLE IF NOT EXISTS _sqlx_migrations (version INTEGER, success INTEGER)");
    const copia = await respaldo.exportarDatos();
    expect(copia.tablas.ajustes[0]).toMatchObject({ logo: PIXEL, logo_ruta: null });
    // Otro equipo: base de datos y disco vacíos.
    const { guionImportacion } = await import("../features/ajustes/respaldo");
    db = crearDbPrueba();
    disco.clear();
    db.raw.exec(guionImportacion(copia, await respaldo.esquemaActual()));
    expect(await ajustes.leerEmisor()).toMatchObject({ nombre: "Yo", logo: PIXEL });
    expect(disco.size).toBe(1);
    expect(recursos()).toHaveLength(1);
  });
});
