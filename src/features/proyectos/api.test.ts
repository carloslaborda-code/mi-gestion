import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearDbPrueba, type DbPrueba } from "../../test/dbPrueba";
import type { FacturaDatos } from "../facturas/types";

let db: DbPrueba;
vi.mock("../../lib/db", () => ({ getDb: async () => db }));

/** Comandos de Rust simulados: qué carpetas hay y cuáles están vinculadas. */
const disco = { carpetas: new Set<string>(), vinculadas: new Set<string>(), papelera: [] as string[], archivos: [] as [string, number][], bloqueado: false };
const invoke = vi.fn(async (cmd: string, a: Record<string, unknown>) => {
  const carpeta = a.carpeta as { modo: string; ruta: string } | undefined;
  switch (cmd) {
    case "crear_carpeta_proyecto": {
      const ruta = `proyectos/${a.nombre}`;
      disco.carpetas.add(ruta);
      return ruta;
    }
    case "vincular_carpeta":
      if (a.ruta === "C:\\") throw "No se puede vincular una unidad entera.";
      disco.vinculadas.add(a.ruta as string);
      return a.ruta;
    case "desvincular_carpeta":
      disco.vinculadas.delete(a.ruta as string);
      return;
    case "enviar_a_papelera":
      if (disco.bloqueado) throw "Está abierto en otro programa";
      if (!disco.carpetas.delete(carpeta!.ruta)) throw "No se encuentra la carpeta del proyecto.";
      disco.papelera.push(carpeta!.ruta);
      return;
    case "escanear_carpeta":
      return { archivos: disco.archivos.map(([ruta, bytes]) => ({ ruta, bytes, modificado: 1_800_000_000_000 })), truncado: false };
  }
  throw new Error(`Comando sin simular: ${cmd}`);
});
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const api = await import("./api");
const facturas = await import("../facturas/api");
const presupuestos = await import("../presupuestos/api");
const tareas = await import("../tareas/api");
const respaldo = await import("../ajustes/respaldoApi");

const basico = (nombre = "Web Ñandú") => ({ nombre, cliente_id: null, estado: "activo" as const, color: "#6366f1" });

beforeEach(() => {
  db = crearDbPrueba();
  Object.assign(disco, { carpetas: new Set(), vinculadas: new Set(), papelera: [], archivos: [], bloqueado: false });
});

describe("proyectos", () => {
  it("crea, edita y cuenta sin multiplicar tareas por archivos", async () => {
    const id = await api.crearProyecto(basico("  Web "));
    expect(await api.obtenerProyecto(id)).toMatchObject({ nombre: "Web", etiquetas: "[]", tipo: null, carpeta_modo: null, archivos: 0 });
    const tarea = { proyecto_id: id, cliente_id: null, descripcion: null, mes: null, fecha_limite: null, prioridad: "media" as const };
    await tareas.crearTarea({ ...tarea, titulo: "a", estado: "pendiente" });
    await tareas.crearTarea({ ...tarea, titulo: "b", estado: "hecha" });
    disco.archivos = [["a.txt", 1], ["b.txt", 2], ["c.txt", 3]];
    await api.indexarProyecto(id, { modo: "app", ruta: "x" });
    await api.actualizarProyecto(id, { ...basico("Otra"), tipo: "Web", descripcion: " hola ", fecha_inicio: "", fecha_entrega: "2027-03-01", etiquetas: ["uno"] });
    expect((await api.listarProyectos())[0]).toMatchObject({
      nombre: "Otra",
      descripcion: "hola",
      fecha_inicio: null,
      etiquetas: '["uno"]',
      total: 2,
      pendientes: 1,
      archivos: 3,
    });
    await expect(api.crearProyecto(basico(" "))).rejects.toThrow(/nombre/);
  });

  it("la carpeta de la app lleva id, nombre seguro y las subcarpetas de Ajustes", async () => {
    await api.guardarListasProyecto({ tipos: ["Web"], carpetas: ["A", "B/C"] });
    const id = await api.crearProyectoConCarpeta(basico("../Ñandú: web"), { modo: "app" });
    expect(await api.obtenerProyecto(id)).toMatchObject({ carpeta_modo: "app", carpeta_ruta: `proyectos/${id}-nandu-web` });
    expect(invoke).toHaveBeenCalledWith("crear_carpeta_proyecto", { nombre: `${id}-nandu-web`, estructura: ["A", "B/C"] });
    await expect(api.guardarListasProyecto({ tipos: [], carpetas: [".."] })).rejects.toThrow(/\.\./);
    await api.guardarListasProyecto({ tipos: [], carpetas: [] });
    expect(await api.leerListasProyecto()).toEqual({ tipos: [], carpetas: [] });
  });

  it("si la carpeta falla, no queda el proyecto", async () => {
    await expect(api.crearProyectoConCarpeta(basico(), { modo: "externa", ruta: "C:\\" })).rejects.toBeTruthy();
    expect(await api.listarProyectos()).toEqual([]);
  });

  it("al borrar: la de la app a la Papelera, la vinculada no se toca", async () => {
    const a = await api.crearProyectoConCarpeta(basico("a"), { modo: "app" });
    const b = await api.crearProyectoConCarpeta(basico("b"), { modo: "externa", ruta: "D:\\x" });
    const c = await api.crearProyectoConCarpeta(basico("c"), { modo: "externa", ruta: "D:\\x" });
    await api.guardarEnlace(a, { titulo: "", url: "www.figma.com/x" });
    disco.bloqueado = true;
    await expect(api.borrarProyecto(a)).rejects.toBeTruthy();
    expect(await api.obtenerProyecto(a)).not.toBeNull();
    disco.bloqueado = false;
    await api.borrarProyecto(a);
    expect(disco.papelera).toEqual([`proyectos/${a}-a`]);
    expect(await api.listarEnlaces(a)).toEqual([]);
    await api.borrarProyecto(b);
    expect([...disco.vinculadas]).toEqual(["D:\\x"]); // la sigue usando c
    await api.borrarProyecto(c);
    expect([...disco.vinculadas]).toEqual([]);
    expect(disco.papelera).toHaveLength(1);
  });

  it("cambia de carpeta y se puede borrar aunque la suya ya no esté", async () => {
    const id = await api.crearProyectoConCarpeta(basico("a"), { modo: "app" });
    const p = async () => (await api.obtenerProyecto(id))!;
    disco.bloqueado = true;
    await expect(api.ponerCarpeta(await p(), { modo: "externa", ruta: "D:\\y" })).rejects.toBeTruthy();
    expect(await p()).toMatchObject({ carpeta_modo: "app" });
    expect(disco.vinculadas.size).toBe(0);
    disco.bloqueado = false;
    await api.ponerCarpeta(await p(), { modo: "externa", ruta: "D:\\y" });
    expect(await p()).toMatchObject({ carpeta_modo: "externa", carpeta_ruta: "D:\\y" });
    expect(disco.papelera).toHaveLength(1);
    await api.ponerCarpeta(await p(), { modo: "app" });
    expect(disco.vinculadas.size).toBe(0);
    disco.carpetas.clear();
    await api.borrarProyecto(id);
    expect(await api.listarProyectos()).toEqual([]);
  });
});

describe("índice de archivos", () => {
  it("se pone al día, busca sin tildes y trata % y _ como texto", async () => {
    const id = await api.crearProyecto(basico());
    const c = { modo: "app" as const, ruta: "x" };
    disco.archivos = [["01 Brief/Presupuestación.pdf", 5], ["logo_final.png", 7], ["100%.txt", 1]];
    expect(await api.indexarProyecto(id, c)).toEqual({ total: 3, truncado: false });
    expect(await api.buscarArchivos("PRESUPUESTACION pdf")).toEqual([
      { proyecto_id: id, proyecto_nombre: "Web Ñandú", nombre: "Presupuestación.pdf", ruta_relativa: "01 Brief/Presupuestación.pdf" },
    ]);
    expect((await api.buscarArchivos("%")).map((a) => a.nombre)).toEqual(["100%.txt"]);
    expect((await api.buscarArchivos("_")).map((a) => a.nombre)).toEqual(["logo_final.png"]);
    expect(await api.buscarArchivos("  ")).toEqual([]);
    expect(await api.proyectosConArchivo("o")).toEqual(new Map([[id, { n: 2, nombre: expect.any(String) }]]));

    disco.archivos = [["logo_final.png", 99]];
    await api.indexarProyecto(id, c);
    expect(db.raw.prepare("SELECT nombre, bytes, extension FROM proyecto_archivos").all()).toEqual([{ nombre: "logo_final.png", bytes: 99, extension: "png" }]);
    disco.archivos = [];
    await api.indexarProyecto(id, c);
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM proyecto_archivos").get()).toEqual({ n: 0 });
  });

  it("no falla si borran el proyecto mientras se lee, ni se exporta", async () => {
    disco.archivos = [["a.txt", 1]];
    await api.indexarProyecto(999, { modo: "app", ruta: "x" });
    expect(Object.keys(await respaldo.esquemaActual())).not.toContain("proyecto_archivos");
    expect(Object.keys(await respaldo.esquemaActual())).toContain("proyecto_enlaces");
  });
});

describe("enlaces", () => {
  it("completa la dirección, el título y el tipo", async () => {
    const id = await api.crearProyecto(basico());
    await api.guardarEnlace(id, { titulo: " ", url: "www.github.com/a" });
    const [e] = await api.listarEnlaces(id);
    expect(e).toMatchObject({ titulo: "github.com", url: "https://www.github.com/a", tipo: "github" });
    await api.guardarEnlace(id, { titulo: "Repo", url: e.url, tipo: "otro" }, e.id);
    expect(await api.listarEnlaces(id)).toMatchObject([{ titulo: "Repo", tipo: "otro" }]);
    await expect(api.guardarEnlace(id, { titulo: "x", url: "javascript:alert(1)" })).rejects.toThrow(/dirección/);
  });
});

describe("dinero", () => {
  const factura = (cliente_id: number, presupuesto_id: number | null, extra: Partial<FacturaDatos> = {}): FacturaDatos => ({
    cliente_id,
    fecha: "2027-01-10",
    concepto: "Web",
    base_cent: 1000,
    iva_pct: 21,
    retencion_pct: 0,
    presupuesto_id,
    recurrente_id: null,
    periodo: null,
    ...extra,
  });
  const proyectoDe = async (id: number) => (await facturas.obtenerFactura(id))!.proyecto_id;

  it("las facturas siguen al presupuesto, salvo las puestas a mano en otro proyecto", async () => {
    const cliente = Number(db.raw.prepare("INSERT INTO clientes (nombre_negocio) VALUES ('Bar')").run().lastInsertRowid);
    const [p1, p2] = [await api.crearProyecto(basico("1")), await api.crearProyecto(basico("2"))];
    const datos = {
      cliente_id: cliente,
      fecha: "2027-01-10",
      validez_dias: 30,
      retencion_pct: 0,
      notas: null,
      condiciones: null,
      lineas: [{ servicio_id: null, concepto: "Web", cantidad: 1, precio_unitario_cent: 1000, descuento_pct: 0, tipo: "unico" as const }],
    };
    const q = (await presupuestos.crearPresupuesto({ ...datos, proyecto_id: p1 })).id;
    const hereda = (await facturas.crearFactura(factura(cliente, q), true)).id;
    const aMano = (await facturas.crearFactura(factura(cliente, q, { proyecto_id: p2 }), true)).id;
    const suelta = (await facturas.crearFactura(factura(cliente, q, { proyecto_id: null }), true)).id;
    expect([await proyectoDe(hereda), await proyectoDe(aMano), await proyectoDe(suelta)]).toEqual([p1, p2, null]);

    await api.asignarPresupuesto(q, null);
    expect([await proyectoDe(hereda), await proyectoDe(aMano)]).toEqual([null, p2]);
    // Editar sin indicar proyecto no lo cambia; indicándolo, sí, y arrastra las suyas.
    await presupuestos.actualizarPresupuesto(q, { ...datos, proyecto_id: p1 });
    await presupuestos.actualizarPresupuesto(q, datos);
    expect((await presupuestos.obtenerPresupuesto(q))!.presupuesto.proyecto_id).toBe(p1);
    expect(await proyectoDe(hereda)).toBe(p1);
    await facturas.actualizarFactura(hereda, factura(cliente, q));
    expect(await proyectoDe(hereda)).toBe(p1);

    // Al borrar el proyecto se conservan, sin proyecto.
    await api.borrarProyecto(p1);
    expect(await proyectoDe(hereda)).toBeNull();
    expect((await presupuestos.obtenerPresupuesto(q))!.presupuesto.proyecto_id).toBeNull();
  });
});
