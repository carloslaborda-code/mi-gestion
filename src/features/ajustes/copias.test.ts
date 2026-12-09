import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearDbPrueba, type DbPrueba } from "../../test/dbPrueba";
import { avisoOmitidos, errorContrasena, nombreCopiaCompleta, nombreCopiaDiaria, normalizarContrasena, notaCopias, tocaCopia } from "./copias";

let db: DbPrueba;
let llamadas: [string, Record<string, unknown> | undefined][] = [];
let fallo: string | null = null;

vi.mock("../../lib/db", () => ({ getDb: async () => db }));
vi.mock("@tauri-apps/api/path", () => ({ join: async (...p: string[]) => p.join("/") }));
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args?: Record<string, unknown>) => {
    llamadas.push([cmd, args]);
    if (cmd === fallo) throw new Error("falla");
    return cmd === "crear_copia" ? { ruta: args!.destino, bytes: 1, omitidos: [] } : undefined;
  },
}));

const api = await import("./copiasApi");
const comandos = () => llamadas.map((l) => l[0]);

beforeEach(() => {
  db = crearDbPrueba();
  llamadas = [];
  fallo = null;
});

describe("lógica", () => {
  it("nombres y cuándo toca", () => {
    expect(nombreCopiaDiaria("2027-01-31", false)).toBe("mi-gestion-2027-01-31.zip");
    expect(nombreCopiaDiaria("2027-01-31", true)).toBe("mi-gestion-2027-01-31.migestion");
    expect(nombreCopiaCompleta("2027-01-31", false)).toBe("mi-gestion-completa-2027-01-31.zip");
    expect(tocaCopia(null, null, "2027-01-31")).toBe(false);
    expect(tocaCopia("C:/OneDrive", null, "2027-01-31")).toBe(true);
    expect(tocaCopia("C:/OneDrive", "2027-01-31 09:00", "2027-01-31")).toBe(false);
    expect(tocaCopia("C:/OneDrive", "2027-01-30 23:59", "2027-01-31")).toBe(true);
  });

  it("contraseña", () => {
    expect(errorContrasena("corta", "corta").contrasena).toMatch(/10/);
    expect(errorContrasena("suficiente 1", "suficiente 2").repetida).toBeTruthy();
    expect(errorContrasena("montan\u0303a alta", "monta\u00f1a alta")).toEqual({});
    expect(normalizarContrasena("n\u0303")).toBe("\u00f1");
  });

  it("avisos", () => {
    expect(avisoOmitidos([])).toBeNull();
    expect(avisoOmitidos(["documentos/a/x.pdf"])).toMatch(/un archivo.*«x.pdf»$/);
    expect(avisoOmitidos(["a", "b", "c", "d"])).toMatch(/4 archivos.*…$/);
    expect(notaCopias({ carpeta_copias: null, cifrar_copias: 1 })).toMatch(/No hay copia/);
    expect(notaCopias({ carpeta_copias: "D:", cifrar_copias: 0 })).toMatch(/sin cifrar/);
    expect(notaCopias({ carpeta_copias: "D:", cifrar_copias: 1 })).toMatch(/cifrados/);
  });
});

describe("copia diaria", () => {
  it("se hace una vez al día, aunque se pida dos a la vez, y limpia las antiguas", async () => {
    expect(await api.copiaDiariaSiToca("2027-01-31")).toBeNull(); // sin carpeta
    await api.guardarCarpetaCopias("D:/Copias");
    const [a, b] = await Promise.all([api.copiaDiariaSiToca("2027-01-31"), api.copiaDiariaSiToca("2027-01-31")]);
    expect(a?.ruta).toBe("D:/Copias/mi-gestion-2027-01-31.zip");
    expect(b).toBe(a);
    expect(comandos()).toEqual(["crear_copia", "limpiar_copias"]);
    expect(llamadas[0][1]).toMatchObject({ completa: false, cifrar: false });
    expect(llamadas[1][1]).toEqual({ carpeta: "D:/Copias", conservar: 10 });
    expect((await api.leerConfigCopias()).ultima_copia).toBeTruthy();
  });

  it("si falla, no cuenta como hecha ni borra las antiguas", async () => {
    await api.guardarCarpetaCopias("D:/Copias");
    fallo = "crear_copia";
    await expect(api.copiaDiariaSiToca("2027-01-31")).rejects.toThrow("falla");
    expect(comandos()).toEqual(["crear_copia"]);
    expect((await api.leerConfigCopias()).ultima_copia).toBeNull();
    fallo = null;
    expect(await api.copiaDiariaSiToca("2027-01-31")).not.toBeNull();
  });

  it("cifrado: solo se activa si Windows guarda la contraseña", async () => {
    fallo = "guardar_contrasena_copias";
    await expect(api.activarCifrado("una contraseña")).rejects.toThrow();
    expect((await api.leerConfigCopias()).cifrar_copias).toBe(0);
    fallo = null;
    await api.activarCifrado("una contraseña");
    expect((await api.hacerCopia("D:", "2027-01-31")).ruta).toBe("D:/mi-gestion-2027-01-31.migestion");
    await api.hacerCopiaCompleta("E:/x.migestion");
    expect(llamadas.at(-1)![1]).toMatchObject({ completa: true, cifrar: true });
    await api.quitarCifrado();
    expect((await api.leerConfigCopias()).cifrar_copias).toBe(0);
    expect(comandos().at(-1)).toBe("borrar_contrasena_copias");
  });
});
