/** Acceso a datos de proyectos y tareas (SQLite). */
import { getDb } from "../../lib/db";
import type { EstadoTarea } from "../../types";
import type { AccionCliente, CambioOrden } from "./logic";
import type { PlanArchivo, ProyectoConCuentas, ProyectoDatos, Tarea, TareaDatos } from "./types";

/** Fija completada_en al pasar a "hecha" (si no la tenía) y la borra al salir. */
const COMPLETADA = (param: string) =>
  `completada_en = CASE WHEN ${param} = 'hecha' THEN COALESCE(completada_en, datetime('now', 'localtime')) ELSE NULL END`;

// ---------------------------------------------------------------- proyectos

export async function listarProyectos(): Promise<ProyectoConCuentas[]> {
  const db = await getDb();
  return db.select<ProyectoConCuentas[]>(
    `SELECT p.*, c.nombre_negocio AS cliente_nombre,
            COUNT(t.id) AS total,
            COALESCE(SUM(t.estado <> 'hecha'), 0) AS pendientes
     FROM proyectos p
     LEFT JOIN clientes c ON c.id = p.cliente_id
     LEFT JOIN tareas t ON t.proyecto_id = p.id
     GROUP BY p.id
     ORDER BY p.estado = 'terminado', p.nombre COLLATE NOCASE`,
  );
}

export async function guardarProyecto(d: ProyectoDatos, id?: number): Promise<number> {
  const db = await getDb();
  const valores = [d.nombre, d.cliente_id, d.estado, d.color];
  if (id) {
    await db.execute("UPDATE proyectos SET nombre = $1, cliente_id = $2, estado = $3, color = $4 WHERE id = $5", [
      ...valores,
      id,
    ]);
    return id;
  }
  const r = await db.execute("INSERT INTO proyectos (nombre, cliente_id, estado, color) VALUES ($1, $2, $3, $4)", valores);
  return r.lastInsertId as number;
}

/** Borra el proyecto y TODAS sus tareas (la UI lo confirma antes). */
export async function borrarProyecto(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM tareas WHERE proyecto_id = $1", [id]);
  await db.execute("DELETE FROM proyectos WHERE id = $1", [id]);
}

// ---------------------------------------------------------------- tareas

export async function listarTareas(): Promise<Tarea[]> {
  const db = await getDb();
  return db.select<Tarea[]>(
    `SELECT t.*, p.nombre AS proyecto_nombre, p.color AS proyecto_color, p.estado AS proyecto_estado,
            c.nombre_negocio AS cliente_nombre
     FROM tareas t
     JOIN proyectos p ON p.id = t.proyecto_id
     LEFT JOIN clientes c ON c.id = t.cliente_id`,
  );
}

/** Siguiente número de orden al final de una columna del Kanban. */
const FINAL_COLUMNA = "(SELECT COALESCE(MAX(orden), -1) + 1 FROM tareas WHERE estado = $8)";

export async function crearTarea(d: TareaDatos): Promise<number> {
  const db = await getDb();
  const r = await db.execute(
    `INSERT INTO tareas (proyecto_id, cliente_id, titulo, descripcion, mes, fecha_limite, prioridad, estado,
                         orden, creado_en, completada_en)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, ${FINAL_COLUMNA}, datetime('now', 'localtime'),
             CASE WHEN $8 = 'hecha' THEN datetime('now', 'localtime') END)`,
    [d.proyecto_id, d.cliente_id, d.titulo, d.descripcion, d.mes, d.fecha_limite, d.prioridad, d.estado],
  );
  return r.lastInsertId as number;
}

export async function actualizarTarea(id: number, d: TareaDatos): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE tareas SET proyecto_id = $1, cliente_id = $2, titulo = $3, descripcion = $4, mes = $5,
       fecha_limite = $6, prioridad = $7,
       orden = CASE WHEN estado = $8 THEN orden ELSE ${FINAL_COLUMNA} END,
       estado = $8, ${COMPLETADA("$8")}
     WHERE id = $9`,
    [d.proyecto_id, d.cliente_id, d.titulo, d.descripcion, d.mes, d.fecha_limite, d.prioridad, d.estado, id],
  );
}

/** Cambia solo el estado (casilla de "hecha"); la tarea va al final de su nueva columna. */
export async function cambiarEstadoTarea(id: number, estado: EstadoTarea): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE tareas SET orden = (SELECT COALESCE(MAX(orden), -1) + 1 FROM tareas WHERE estado = $1),
       estado = $1, ${COMPLETADA("$1")} WHERE id = $2`,
    [estado, id],
  );
}

/** Aplica los cambios de columna y orden del Kanban. */
export async function aplicarOrden(cambios: CambioOrden[]): Promise<void> {
  const db = await getDb();
  for (const c of cambios) {
    await db.execute(`UPDATE tareas SET estado = $1, orden = $2, ${COMPLETADA("$1")} WHERE id = $3`, [
      c.estado,
      c.orden,
      c.id,
    ]);
  }
}

export async function borrarTarea(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM tareas WHERE id = $1", [id]);
}

/** Próximas acciones de clientes (para "Hoy / Esta semana"). */
export async function accionesClientes(): Promise<AccionCliente[]> {
  const db = await getDb();
  return db.select<AccionCliente[]>(
    `SELECT id, nombre_negocio, proxima_accion, fecha_proxima_accion, archivado
     FROM clientes WHERE fecha_proxima_accion IS NOT NULL AND archivado = 0`,
  );
}

// ---------------------------------------------------------------- plan de negocio

export async function existeProyecto(nombre: string): Promise<boolean> {
  const db = await getDb();
  const f = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM proyectos WHERE nombre = $1 COLLATE NOCASE", [
    nombre,
  ]);
  return f[0].n > 0;
}

/** Crea el proyecto del plan con sus tareas. No hace nada si ya existe un proyecto con ese nombre. */
export async function cargarPlan(plan: PlanArchivo): Promise<number> {
  if (await existeProyecto(plan.proyecto.nombre)) {
    throw new Error(`Ya existe un proyecto llamado «${plan.proyecto.nombre}».`);
  }
  const db = await getDb();
  const proyectoId = await guardarProyecto({
    nombre: plan.proyecto.nombre,
    cliente_id: null,
    estado: "activo",
    color: plan.proyecto.color ?? "#6366f1",
  });
  const [{ base }] = await db.select<{ base: number }[]>(
    "SELECT COALESCE(MAX(orden), -1) + 1 AS base FROM tareas WHERE estado = 'pendiente'",
  );
  const valores: unknown[] = [];
  const filas = plan.tareas.map((t, i) => {
    valores.push(proyectoId, t.titulo, t.descripcion ?? null, t.mes, t.prioridad ?? "media", base + i);
    const n = valores.length;
    return `($${n - 5}, $${n - 4}, $${n - 3}, $${n - 2}, $${n - 1}, 'pendiente', $${n}, datetime('now', 'localtime'))`;
  });
  await db.execute(
    `INSERT INTO tareas (proyecto_id, titulo, descripcion, mes, prioridad, estado, orden, creado_en)
     VALUES ${filas.join(", ")}`,
    valores,
  );
  return proyectoId;
}
