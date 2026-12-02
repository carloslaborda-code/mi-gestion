import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearDbPrueba, type DbPrueba } from "../../test/dbPrueba";
import { guionImportacion, literal, nombreCopiaDiaria, revisarRespaldo, tocaCopia, type Respaldo } from "./respaldo";

let db: DbPrueba;
const llamadas: { cmd: string; args: Record<string, unknown> }[] = [];

vi.mock("../../lib/db", () => ({ getDb: async () => db }));
vi.mock("@tauri-apps/api/path", () => ({
  appConfigDir: async () => "C:/datos",
  join: async (...p: string[]) => p.join("/"),
}));
// Reproduce los comandos Rust: el guion se ejecuta en una transacción en una conexión.
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args: Record<string, unknown>) => {
    llamadas.push({ cmd, args });
    if (cmd === "importar_respaldo") {
      db.raw.exec("BEGIN");
      try {
        db.raw.exec(args.sql as string);
        db.raw.exec("COMMIT");
      } catch (e) {
        db.raw.exec("ROLLBACK");
        throw e;
      }
    }
    return cmd === "limpiar_copias" ? 0 : undefined;
  },
}));

const api = await import("./respaldoApi");
const clientes = await import("../clientes/api");
const presupuestos = await import("../presupuestos/api");
const facturas = await import("../facturas/api");
const { clienteVacio } = await import("../clientes/types");

beforeEach(() => {
  db = crearDbPrueba();
  llamadas.length = 0;
});

describe("lógica del respaldo", () => {
  const esquema = { clientes: ["id", "nombre_negocio"], ajustes: ["id", "nombre"] };
  const base = { app: "mi-gestion", formato: 1, esquema: 5, exportado_en: "x" };

  it("escapa literales", () => {
    expect(literal("O'Brien")).toBe("'O''Brien'");
    expect(literal(null)).toBe("NULL");
    expect(literal(12.5)).toBe("12.5");
  });

  it("rechaza archivos ajenos, versiones futuras, tablas o columnas desconocidas y valores raros", () => {
    expect(() => revisarRespaldo({ hola: 1 }, esquema, 5)).toThrow(/no es una copia/);
    expect(() => revisarRespaldo({ ...base, esquema: 6, tablas: {} }, esquema, 5)).toThrow(/más nueva/);
    expect(() => revisarRespaldo({ ...base, tablas: { usuarios: [] } }, esquema, 5)).toThrow(/desconocida/);
    expect(() => revisarRespaldo({ ...base, tablas: { clientes: [{ 'id") ; DROP TABLE x; --': 1 }] } }, esquema, 5)).toThrow(/columna desconocida/);
    expect(() => revisarRespaldo({ ...base, tablas: { clientes: [{ id: { a: 1 } }] } }, esquema, 5)).toThrow(/valor no válido/);
  });

  it("cuenta filas y avisa de lo que falta", () => {
    const r = revisarRespaldo({ ...base, esquema: 4, tablas: { clientes: [{ id: 1, nombre_negocio: "Bar" }] } }, esquema, 5);
    expect(r.filas).toEqual({ clientes: 1, ajustes: 0 });
    expect(r.avisos.join(" ")).toMatch(/versión anterior/);
    expect(r.avisos.join(" ")).toMatch(/ajustes/);
  });

  it("el guion vacía todo, inserta y repone los ajustes si faltan", () => {
    const g = guionImportacion({ ...base, tablas: { clientes: [{ id: 1, nombre_negocio: "Bar d'Ana" }] } } as Respaldo, esquema);
    expect(g).toContain("PRAGMA defer_foreign_keys = ON;");
    expect(g).toContain('DELETE FROM "ajustes";');
    expect(g).toContain(`INSERT INTO "clientes" ("id", "nombre_negocio") VALUES (1, 'Bar d''Ana');`);
    expect(g).toContain("INSERT INTO ajustes (id) VALUES (1);");
  });

  it("copia diaria: nombre y cuándo toca", () => {
    expect(nombreCopiaDiaria("2027-01-31")).toBe("mi-gestion-2027-01-31.db");
    expect(tocaCopia(null, null, "2027-01-31")).toBe(false);
    expect(tocaCopia("C:/OneDrive", null, "2027-01-31")).toBe(true);
    expect(tocaCopia("C:/OneDrive", "2027-01-31 09:00", "2027-01-31")).toBe(false);
    expect(tocaCopia("C:/OneDrive", "2027-01-30 23:59", "2027-01-31")).toBe(true);
  });
});

describe("exportar e importar (SQLite real en memoria)", () => {
  async function sembrar() {
    const c = await clientes.crearCliente({ ...clienteVacio(), nombre_negocio: "Bar d'Ana", telefono: "612345678" });
    const s = await presupuestos.crearServicio({ nombre: "Web", descripcion: null, precio_base_cent: 90000, tipo: "unico", activo: 1 });
    const p = await presupuestos.crearPresupuesto({
      cliente_id: c,
      fecha: "2027-01-10",
      validez_dias: 30,
      retencion_pct: 15,
      notas: "Nota con «comillas» y 'apóstrofos'",
      condiciones: null,
      lineas: [{ servicio_id: s, concepto: "Web", cantidad: 1.5, precio_unitario_cent: 90000, descuento_pct: 10, tipo: "unico" }],
    });
    await facturas.crearFactura(
      { cliente_id: c, fecha: "2027-02-01", concepto: "Web", base_cent: 90000, iva_pct: 21, retencion_pct: 15, presupuesto_id: p.id, recurrente_id: null, periodo: null },
      true,
    );
    await db.execute("UPDATE ajustes SET nombre = $1, logo = $2 WHERE id = 1", ["Carlos", "data:image/png;base64,AAA="]);
  }

  it("ida y vuelta: lo importado es idéntico a lo exportado", async () => {
    await sembrar();
    const copia = JSON.parse(JSON.stringify(await api.exportarDatos("2027-03-01 10:00")));
    expect(copia.esquema).toBeGreaterThanOrEqual(5);
    expect(copia.tablas.clientes).toHaveLength(1);

    // Cambia los datos y luego restaura la copia.
    await clientes.crearCliente({ ...clienteVacio(), nombre_negocio: "Otro" });
    await db.execute("UPDATE ajustes SET nombre = 'Cambiado' WHERE id = 1");
    const seguridad = await api.importarDatos(await api.revisarArchivo(JSON.stringify(copia)));

    expect(seguridad).toMatch(/^C:\/datos\/copias\/antes-de-importar-.*\.db$/);
    expect(llamadas.map((l) => l.cmd)).toEqual(["copiar_base_datos", "importar_respaldo"]);
    expect((await api.exportarDatos("2027-03-01 10:00")).tablas).toEqual(copia.tablas);
  });

  it("una copia incoherente no cambia nada", async () => {
    await sembrar();
    const antes = (await api.exportarDatos("x")).tablas;
    const mala = JSON.parse(JSON.stringify(await api.exportarDatos("x")));
    mala.tablas.presupuestos[0].cliente_id = 999; // cliente inexistente
    await expect(api.importarDatos(await api.revisarArchivo(JSON.stringify(mala)))).rejects.toThrow();
    expect((await api.exportarDatos("x")).tablas).toEqual(antes);
  });

  it("la copia diaria se hace una vez al día y limpia las antiguas", async () => {
    expect(await api.copiaDiariaSiToca("2027-01-31")).toBeNull(); // sin carpeta
    await api.guardarCarpetaCopias("D:/OneDrive/Copias");
    expect(await api.copiaDiariaSiToca("2027-01-31")).toBe("D:/OneDrive/Copias/mi-gestion-2027-01-31.db");
    expect(llamadas.map((l) => l.cmd)).toEqual(["copiar_base_datos", "limpiar_copias"]);
    expect(llamadas[1].args).toEqual({ carpeta: "D:/OneDrive/Copias", conservar: 30 });
    expect((await api.leerConfigCopias()).ultima_copia).toBeTruthy();
  });
});
