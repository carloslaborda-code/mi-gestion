import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearDbPrueba, type DbPrueba } from "../../test/dbPrueba";
import type { ArchivoNuevo, DocumentoDatos } from "./types";

let db: DbPrueba;
vi.mock("../../lib/db", () => ({ getDb: async () => db }));

/** Comandos de Rust simulados sobre una lista de rutas dentro de `documentos/`. */
let disco: Set<string>;
let papelera: string[];
let bloqueado: boolean;
const libre = (cat: string, nombre: string) => {
  let r = `${cat}/${nombre}`;
  for (let n = 2; disco.has(r); n++) r = `${cat}/${nombre.replace(/(\.\w+)?$/, ` (${n})$1`)}`;
  disco.add(r);
  return r;
};
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, a: Record<string, string>) => {
    if (cmd === "guardar_documento") return { ruta: libre(a.categoria, a.nombre), bytes: 4, sha256: "h" };
    if (!disco.has(a.ruta)) throw `Ya no existe «${a.ruta}».`;
    if (bloqueado) throw "¿Está abierto en otro programa?";
    disco.delete(a.ruta);
    if (cmd === "mover_documento") return libre(a.categoria, a.ruta.split("/")[1]);
    if (cmd === "enviar_a_papelera") return void papelera.push(a.ruta);
    throw new Error(`Comando sin simular: ${cmd}`);
  },
}));
vi.mock("@tauri-apps/plugin-fs", () => ({
  BaseDirectory: { AppData: 14 },
  exists: async (r: string) => disco.has(r.replace("archivos/documentos/", "")),
  remove: async (r: string) => void disco.delete(r.replace("archivos/documentos/", "")),
}));

const api = await import("./api");
const { CATEGORIAS_SERIE } = await import("./logic");
const panel = await import("../panel/api");
const proyectos = await import("../proyectos/api");

const archivo: ArchivoNuevo = { origen: "C:\\x\\Scan.PDF", nombre: "Scan.PDF", bytes: 4, sha256: "h", modificado: null };
const datos = (p: Partial<DocumentoDatos> = {}): DocumentoDatos => ({
  titulo: "Póliza",
  categoria: "Seguros",
  fecha_documento: "2027-01-01",
  fecha_caducidad: null,
  avisar_caducidad: true,
  etiquetas: [],
  cliente_id: null,
  proyecto_id: null,
  notas: null,
  ...p,
});
const todos = () => api.listarDocumentos();

beforeEach(() => {
  db = crearDbPrueba();
  disco = new Set();
  papelera = [];
  bloqueado = false;
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("documentos", () => {
  it("guarda, avisa del duplicado y no pisa", async () => {
    expect(await api.buscarDuplicados("h")).toEqual([]);
    await api.crearDocumento(archivo, datos({ titulo: " Póliza ", etiquetas: ["coche"], notas: " " }));
    expect(await api.buscarDuplicados("h")).toMatchObject([
      { titulo: "Póliza", ruta: "documentos/seguros/poliza.pdf", nombre_original: "Scan.PDF", mime: "application/pdf", etiquetas: '["coche"]', notas: null },
    ]);
    await api.crearDocumento(archivo, datos());
    expect([...disco]).toEqual(["seguros/poliza.pdf", "seguros/poliza (2).pdf"]);
    await expect(api.crearDocumento(archivo, datos({ titulo: "" }))).rejects.toThrow(/título/);
  });

  it("si falla la base de datos, no queda la copia", async () => {
    await expect(api.crearDocumento(archivo, datos({ cliente_id: 999 }))).rejects.toThrow();
    expect([disco.size, (await todos()).length]).toEqual([0, 0]);
  });

  it("al cambiar de categoría se mueve; si está abierto, se queda y sigue localizado", async () => {
    const id = await api.crearDocumento(archivo, datos());
    await api.actualizarDocumento(id, datos({ categoria: "Banco", titulo: "Otro" }));
    expect((await todos())[0]).toMatchObject({ titulo: "Otro", categoria: "Banco", ruta: "documentos/banco/poliza.pdf" });
    bloqueado = true;
    await api.actualizarDocumento(id, datos({ categoria: "Personal" }));
    expect((await todos())[0]).toMatchObject({ categoria: "Personal", ruta: "documentos/banco/poliza.pdf" });
    expect([...disco]).toEqual(["banco/poliza.pdf"]);
  });

  it("borra a la Papelera; si el archivo falta, borra la ficha; si está bloqueado, nada", async () => {
    await api.crearDocumento(archivo, datos());
    await api.crearDocumento(archivo, datos({ titulo: "b" }));
    const [b, a] = await todos();
    bloqueado = true;
    await expect(api.borrarDocumento(a)).rejects.toBeTruthy();
    expect(await todos()).toHaveLength(2);
    bloqueado = false;
    await api.borrarDocumento(a);
    expect(papelera).toEqual(["seguros/poliza.pdf"]);
    disco.clear();
    await api.borrarDocumento(b);
    expect(await todos()).toEqual([]);
  });

  it("por cliente y proyecto; al borrarlos se conserva el documento", async () => {
    const cliente = Number(db.raw.prepare("INSERT INTO clientes (nombre_negocio) VALUES ('Bar')").run().lastInsertRowid);
    const proyecto = await proyectos.crearProyecto({ nombre: "Web", cliente_id: cliente, estado: "activo", color: "#000000" });
    await api.crearDocumento(archivo, datos({ titulo: "a", cliente_id: cliente, proyecto_id: proyecto }));
    await api.crearDocumento(archivo, datos({ titulo: "b", cliente_id: cliente }));
    await api.crearDocumento(archivo, datos({ titulo: "c" }));
    const t = async (f: Parameters<typeof api.listarDocumentos>[0]) => (await api.listarDocumentos(f)).map((d) => d.titulo);
    expect([await t({ cliente_id: cliente }), await t({ proyecto_id: proyecto })]).toEqual([["b", "a"], ["a"]]);
    expect((await api.listarDocumentos({ proyecto_id: proyecto }))[0]).toMatchObject({ cliente_nombre: "Bar", proyecto_nombre: "Web" });
    await proyectos.borrarProyecto(proyecto);
    expect((await todos()).map((d) => d.proyecto_id)).toEqual([null, null, null]);
  });

  it("el panel solo lee los que caducan", async () => {
    await api.crearDocumento(archivo, datos());
    await api.crearDocumento(archivo, datos({ titulo: "ITV", fecha_caducidad: "2027-02-01", avisar_caducidad: false }));
    expect((await panel.datosPanel()).documentos).toMatchObject([{ titulo: "ITV", avisar_caducidad: 0 }]);
  });
});

describe("categorías", () => {
  const filas = (...l: [string | null, string][]) => l.map(([antes, nombre]) => ({ antes, nombre }));

  it("empieza con las de serie y guarda cambios", async () => {
    expect(await api.leerCategorias()).toEqual(CATEGORIAS_SERIE);
    await api.guardarCategorias(filas(["Banco", "Banco"], [null, " Coche "]));
    expect(await api.leerCategorias()).toEqual(["Banco", "Coche"]);
    await expect(api.guardarCategorias([])).rejects.toThrow();
  });

  it("cambiar el nombre arrastra los documentos, también al intercambiar dos", async () => {
    await api.crearDocumento(archivo, datos({ titulo: "s", categoria: "Seguros" }));
    await api.crearDocumento(archivo, datos({ titulo: "b", categoria: "Banco" }));
    await api.guardarCategorias(filas(["Seguros", "Banco"], ["Banco", "Seguros"]));
    expect((await todos()).map((d) => [d.titulo, d.categoria, d.ruta])).toEqual([
      ["b", "Seguros", "documentos/seguros/b.pdf"],
      ["s", "Banco", "documentos/banco/s.pdf"],
    ]);
  });

  it("no quita una categoría con documentos", async () => {
    await api.crearDocumento(archivo, datos());
    await expect(api.guardarCategorias(filas(["Banco", "Banco"]))).rejects.toThrow(/Seguros/);
    expect(await api.leerCategorias()).toEqual(CATEGORIAS_SERIE);
  });
});
