import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearDbPrueba, type DbPrueba } from "../../test/dbPrueba";
import type { TareaDatos } from "./types";

let db: DbPrueba;
vi.mock("../../lib/db", () => ({ getDb: async () => db }));

const api = await import("./api");
const proyectos = await import("../proyectos/api");
const { moverTarea } = await import("./logic");

beforeEach(() => {
  db = crearDbPrueba();
});

const nuevaTarea = (proyecto_id: number, p: Partial<TareaDatos> = {}): TareaDatos => ({
  proyecto_id,
  cliente_id: null,
  titulo: "Tarea",
  descripcion: null,
  mes: "2026-12",
  fecha_limite: null,
  prioridad: "media",
  estado: "pendiente",
  ...p,
});

describe("api de tareas (SQLite real en memoria)", () => {
  it("crea proyectos y tareas con su orden y cuentas", async () => {
    const p = await proyectos.crearProyecto({ nombre: "Plan", cliente_id: null, estado: "activo", color: "#6366f1" });
    await api.crearTarea(nuevaTarea(p, { titulo: "A" }));
    await api.crearTarea(nuevaTarea(p, { titulo: "B" }));
    await api.crearTarea(nuevaTarea(p, { titulo: "C", estado: "hecha" }));

    const ts = await api.listarTareas();
    expect(ts.map((t) => [t.titulo, t.orden])).toEqual([
      ["A", 0],
      ["B", 1],
      ["C", 0],
    ]);
    expect(ts[0]).toMatchObject({ proyecto_nombre: "Plan", proyecto_color: "#6366f1" });
    expect(ts[0].creado_en).toBeTruthy();
    expect(ts[2].completada_en).toBeTruthy();

    const [proy] = await proyectos.listarProyectos();
    expect(proy).toMatchObject({ total: 3, pendientes: 2 });
  });

  it("marca y desmarca como hecha guardando cuándo", async () => {
    const p = await proyectos.crearProyecto({ nombre: "P", cliente_id: null, estado: "activo", color: "#000000" });
    const id = await api.crearTarea(nuevaTarea(p));
    await api.cambiarEstadoTarea(id, "hecha");
    let [t] = await api.listarTareas();
    expect(t.estado).toBe("hecha");
    expect(t.completada_en).toBeTruthy();
    await api.cambiarEstadoTarea(id, "pendiente");
    [t] = await api.listarTareas();
    expect(t.completada_en).toBeNull();
  });

  it("aplica el orden del Kanban", async () => {
    const p = await proyectos.crearProyecto({ nombre: "P", cliente_id: null, estado: "activo", color: "#000000" });
    const a = await api.crearTarea(nuevaTarea(p, { titulo: "A" }));
    await api.crearTarea(nuevaTarea(p, { titulo: "B" }));
    const c = await api.crearTarea(nuevaTarea(p, { titulo: "C" }));
    await api.aplicarOrden(moverTarea(await api.listarTareas(), c, "pendiente", a));
    const orden = (await api.listarTareas()).sort((x, y) => x.orden - y.orden).map((t) => t.titulo);
    expect(orden).toEqual(["C", "A", "B"]);
  });

  it("al editar y cambiar de estado la tarea va al final de la nueva columna", async () => {
    const p = await proyectos.crearProyecto({ nombre: "P", cliente_id: null, estado: "activo", color: "#000000" });
    await api.crearTarea(nuevaTarea(p, { estado: "en_curso" }));
    const id = await api.crearTarea(nuevaTarea(p));
    await api.actualizarTarea(id, nuevaTarea(p, { titulo: "Editada", estado: "en_curso" }));
    const t = (await api.listarTareas()).find((x) => x.id === id)!;
    expect(t).toMatchObject({ titulo: "Editada", estado: "en_curso", orden: 1 });
  });

  it("borrar un proyecto borra sus tareas", async () => {
    const p = await proyectos.crearProyecto({ nombre: "P", cliente_id: null, estado: "activo", color: "#000000" });
    await api.crearTarea(nuevaTarea(p));
    await proyectos.borrarProyecto(p);
    expect(await api.listarTareas()).toEqual([]);
    expect(await proyectos.listarProyectos()).toEqual([]);
  });

  it("carga un plan una sola vez", async () => {
    const plan = {
      proyecto: { nombre: "Plan de negocio", color: "#10b981" },
      tareas: [
        { mes: "2026-12", titulo: "Uno", prioridad: "alta" as const },
        { mes: "2027-01", titulo: "Dos" },
      ],
    };
    await api.cargarPlan(plan);
    const ts = await api.listarTareas();
    expect(ts.map((t) => [t.titulo, t.mes, t.prioridad, t.orden])).toEqual([
      ["Uno", "2026-12", "alta", 0],
      ["Dos", "2027-01", "media", 1],
    ]);
    expect(await api.existeProyecto("plan de negocio")).toBe(true);
    await expect(api.cargarPlan(plan)).rejects.toThrow(/Ya existe/);
  });

  it("lista las próximas acciones de clientes no archivados", async () => {
    await db.execute(
      "INSERT INTO clientes (nombre_negocio, proxima_accion, fecha_proxima_accion) VALUES ('Bar', 'Llamar', '2026-12-03')",
    );
    await db.execute(
      "INSERT INTO clientes (nombre_negocio, fecha_proxima_accion, archivado) VALUES ('Viejo', '2026-12-03', 1)",
    );
    await db.execute("INSERT INTO clientes (nombre_negocio) VALUES ('Sin fecha')");
    expect((await api.accionesClientes()).map((c) => c.nombre_negocio)).toEqual(["Bar"]);
  });
});
