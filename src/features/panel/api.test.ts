import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearDbPrueba, type DbPrueba } from "../../test/dbPrueba";

let db: DbPrueba;
vi.mock("../../lib/db", () => ({ getDb: async () => db }));

const api = await import("./api");

beforeEach(() => {
  db = crearDbPrueba();
});

describe("api del panel (SQLite real en memoria)", () => {
  it("lee los objetivos por defecto y los guarda", async () => {
    expect(await api.leerObjetivos()).toEqual({
      objetivo_contactos_semana: 20,
      objetivo_demos_semana: 3,
      objetivo_presupuestos_mes: 4,
      objetivo_facturacion_mes_cent: 150000,
      objetivo_mrr_cent: 30000,
    });
    const nuevos = {
      objetivo_contactos_semana: 25,
      objetivo_demos_semana: 4,
      objetivo_presupuestos_mes: 5,
      objetivo_facturacion_mes_cent: 200000,
      objetivo_mrr_cent: 50000,
    };
    await api.guardarObjetivos(nuevos);
    expect(await api.leerObjetivos()).toEqual(nuevos);
  });

  it("reúne todos los datos del panel", async () => {
    await db.execute("INSERT INTO clientes (nombre_negocio) VALUES ('Bar Sol')");
    await db.execute(
      "INSERT INTO interacciones (cliente_id, fecha, tipo, estado_cliente) VALUES (1, '2026-12-08 10:00', 'demo', 'respondio')",
    );
    await db.execute("INSERT INTO presupuestos (numero, cliente_id, fecha, estado) VALUES ('P-2026-001', 1, '2026-12-01', 'enviado')");
    await db.execute(
      "INSERT INTO facturas (numero, cliente_id, fecha, base_cent, total_cent, estado) VALUES ('F-2026-001', 1, '2026-12-02', 90000, 108900, 'pendiente')",
    );
    await db.execute(
      "INSERT INTO recurrentes (cliente_id, concepto, importe_mensual_cent, fecha_inicio) VALUES (1, 'Cuota', 5900, '2026-12-01')",
    );
    const d = await api.datosPanel();
    expect(d.clientes).toHaveLength(1);
    expect(d.interacciones[0]).toMatchObject({ cliente_nombre: "Bar Sol", tipo: "demo", estado_cliente: "respondio" });
    expect(d.presupuestos[0].estado).toBe("enviado");
    expect(d.facturas[0]).toMatchObject({ cliente_nombre: "Bar Sol", base_cent: 90000 });
    expect(d.recurrentes[0]).toMatchObject({ importe_mensual_cent: 5900, activo: 1 });
    expect(d.tareas).toEqual([]);
  });
});
