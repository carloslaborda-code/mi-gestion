import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearDbPrueba, type DbPrueba } from "../../test/dbPrueba";
import { clienteVacio } from "./types";

let db: DbPrueba;
vi.mock("../../lib/db", () => ({ getDb: async () => db }));

const api = await import("./api");

beforeEach(() => {
  db = crearDbPrueba();
});

describe("api de clientes (SQLite real en memoria)", () => {
  it("crea, lee y actualiza un cliente", async () => {
    const id = await api.crearCliente({ ...clienteVacio(), nombre_negocio: "Bar Pepe", telefono: "612345678" });
    const c = await api.obtenerCliente(id);
    expect(c).toMatchObject({ nombre_negocio: "Bar Pepe", estado: "por_contactar", archivado: 0 });

    await api.actualizarCliente(id, { ...clienteVacio(), nombre_negocio: "Bar Pepe 2", valor_estimado_cent: 90000 });
    expect((await api.obtenerCliente(id))?.valor_estimado_cent).toBe(90000);
    expect(await api.listarClientes()).toHaveLength(1);
  });

  it("al cambiar de estado guarda la interacción con el estado anterior", async () => {
    const id = await api.crearCliente({ ...clienteVacio(), nombre_negocio: "Bar" });
    await api.cambiarEstado({ id, estado: "por_contactar" }, "contactado", {
      tipo: "whatsapp",
      resumen: "Primer mensaje",
      resultado: null,
    });
    expect((await api.obtenerCliente(id))?.estado).toBe("contactado");
    const [i] = await api.listarInteracciones(id);
    expect(i).toMatchObject({ tipo: "whatsapp", estado_cliente: "por_contactar", resumen: "Primer mensaje" });
  });

  it("registrar una interacción puede pasar el cliente a Contactado", async () => {
    const id = await api.crearCliente({ ...clienteVacio(), nombre_negocio: "Bar" });
    const datos = { cliente_id: id, fecha: "2027-01-04 10:00", tipo: "visita" as const, resumen: null, resultado: null };
    await api.crearInteraccion(datos, { id, estado: "por_contactar" }, true);
    expect((await api.obtenerCliente(id))?.estado).toBe("contactado");
    // Si ya no está por contactar, no se toca el estado.
    await api.crearInteraccion(datos, { id, estado: "contactado" }, true);
    expect((await api.listarInteracciones(id)).map((i) => i.estado_cliente)).toEqual(["contactado", "por_contactar"]);
  });

  it("borra con sus interacciones, pero no si tiene facturas", async () => {
    const id = await api.crearCliente({ ...clienteVacio(), nombre_negocio: "Bar" });
    await api.crearInteraccion(
      { cliente_id: id, fecha: "2027-01-04 10:00", tipo: "llamada", resumen: null, resultado: null },
      { id, estado: "contactado" },
      false,
    );
    await api.borrarCliente(id);
    expect(await api.obtenerCliente(id)).toBeNull();
    expect(await db.select<unknown[]>("SELECT * FROM interacciones")).toHaveLength(0);

    const otro = await api.crearCliente({ ...clienteVacio(), nombre_negocio: "Con factura" });
    await db.execute("INSERT INTO facturas (numero, cliente_id, fecha) VALUES ('F-2027-001', $1, '2027-01-10')", [otro]);
    await expect(api.borrarCliente(otro)).rejects.toThrow(/archívalo/);
    await api.archivarCliente(otro, true);
    expect((await api.obtenerCliente(otro))?.archivado).toBe(1);
  });

  it("importa muchos clientes en bloques", async () => {
    const lista = Array.from({ length: 450 }, (_, i) => ({ ...clienteVacio(), nombre_negocio: `Bar ${i}` }));
    expect(await api.importarClientes(lista)).toBe(450);
    expect(await api.listarClientes()).toHaveLength(450);
  });

  it("trae la plantilla inicial y gestiona plantillas", async () => {
    const [inicial] = await api.listarPlantillas();
    expect(inicial.texto).toContain("{problema}");
    await api.guardarPlantilla({ nombre: "Seguimiento", texto: "Hola {negocio}" });
    await api.guardarPlantilla({ id: inicial.id, nombre: "Primer contacto", texto: "Cambiada" });
    const todas = await api.listarPlantillas();
    expect(todas.map((p) => p.texto)).toEqual(["Cambiada", "Hola {negocio}"]);
    await api.borrarPlantilla(inicial.id);
    expect(await api.listarPlantillas()).toHaveLength(1);
    // Una instalación nueva no trae nombre: se rellena en Ajustes.
    expect(await api.miNombre()).toBeNull();
  });

  it("devuelve lo vinculado al cliente", async () => {
    const id = await api.crearCliente({ ...clienteVacio(), nombre_negocio: "Bar" });
    await db.execute("INSERT INTO proyectos (nombre) VALUES ('Web Bar')");
    await db.execute("INSERT INTO tareas (proyecto_id, cliente_id, titulo) VALUES (1, $1, 'Llamar')", [id]);
    const v = await api.vinculadosCliente(id);
    expect(v.tareas.map((t) => t.titulo)).toEqual(["Llamar"]);
    expect(v.facturas).toEqual([]);
  });
});
