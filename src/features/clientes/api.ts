/** Acceso a datos del CRM (SQLite). Toda la SQL del módulo vive aquí. */
import { getDb } from "../../lib/db";
import { fechaHoraLocal } from "../../lib/format";
import type { EstadoCliente, TipoInteraccion } from "../../types";
import type { Cliente, ClienteDatos, Interaccion, InteraccionDatos, Plantilla } from "./types";

const CAMPOS: (keyof ClienteDatos)[] = [
  "nombre_negocio",
  "sector",
  "zona",
  "persona_contacto",
  "telefono",
  "email",
  "instagram",
  "web_actual",
  "problema_detectado",
  "origen",
  "estado",
  "valor_estimado_cent",
  "proxima_accion",
  "fecha_proxima_accion",
  "notas",
];

// ---------------------------------------------------------------- clientes

export async function listarClientes(): Promise<Cliente[]> {
  const db = await getDb();
  return db.select<Cliente[]>("SELECT * FROM clientes ORDER BY nombre_negocio COLLATE NOCASE");
}

export async function obtenerCliente(id: number): Promise<Cliente | null> {
  const db = await getDb();
  const filas = await db.select<Cliente[]>("SELECT * FROM clientes WHERE id = $1", [id]);
  return filas[0] ?? null;
}

export async function crearCliente(d: ClienteDatos): Promise<number> {
  const db = await getDb();
  const marcas = CAMPOS.map((_, i) => `$${i + 1}`).join(", ");
  const r = await db.execute(
    `INSERT INTO clientes (${CAMPOS.join(", ")}) VALUES (${marcas})`,
    CAMPOS.map((c) => d[c]),
  );
  return r.lastInsertId as number;
}

export async function actualizarCliente(id: number, d: ClienteDatos): Promise<void> {
  const db = await getDb();
  const sets = CAMPOS.map((c, i) => `${c} = $${i + 1}`).join(", ");
  await db.execute(
    `UPDATE clientes SET ${sets}, actualizado_en = datetime('now', 'localtime') WHERE id = $${CAMPOS.length + 1}`,
    [...CAMPOS.map((c) => d[c]), id],
  );
}

export interface InteraccionRapida {
  tipo: TipoInteraccion;
  resumen: string | null;
  resultado: string | null;
}

/**
 * Cambia el estado del embudo. Si se pasa una interacción, la registra con
 * el estado ANTERIOR del cliente (para las métricas del panel).
 */
export async function cambiarEstado(
  cliente: Pick<Cliente, "id" | "estado">,
  nuevo: EstadoCliente,
  interaccion?: InteraccionRapida,
): Promise<void> {
  const db = await getDb();
  if (interaccion) {
    await db.execute(
      `INSERT INTO interacciones (cliente_id, fecha, tipo, resumen, resultado, estado_cliente)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [cliente.id, fechaHoraLocal(), interaccion.tipo, interaccion.resumen, interaccion.resultado, cliente.estado],
    );
  }
  await db.execute(
    "UPDATE clientes SET estado = $1, actualizado_en = datetime('now', 'localtime') WHERE id = $2",
    [nuevo, cliente.id],
  );
}

export async function actualizarProximaAccion(id: number, accion: string | null, fecha: string | null) {
  const db = await getDb();
  await db.execute(
    `UPDATE clientes SET proxima_accion = $1, fecha_proxima_accion = $2,
       actualizado_en = datetime('now', 'localtime') WHERE id = $3`,
    [accion, fecha, id],
  );
}

export async function archivarCliente(id: number, archivado: boolean): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE clientes SET archivado = $1, actualizado_en = datetime('now', 'localtime') WHERE id = $2",
    [archivado ? 1 : 0, id],
  );
}

export interface VinculosCliente {
  facturas: number;
  presupuestos: number;
  recurrentes: number;
}

export async function vinculosCliente(id: number): Promise<VinculosCliente> {
  const db = await getDb();
  const [f] = await db.select<VinculosCliente[]>(
    `SELECT (SELECT COUNT(*) FROM facturas WHERE cliente_id = $1) AS facturas,
            (SELECT COUNT(*) FROM presupuestos WHERE cliente_id = $1) AS presupuestos,
            (SELECT COUNT(*) FROM recurrentes WHERE cliente_id = $1) AS recurrentes`,
    [id],
  );
  return f;
}

/**
 * Borra un cliente y sus interacciones. Si tiene facturas, presupuestos o
 * recurrentes no se permite: hay que archivarlo. Las tareas y proyectos
 * vinculados se conservan, desvinculados.
 */
export async function borrarCliente(id: number): Promise<void> {
  const v = await vinculosCliente(id);
  if (v.facturas || v.presupuestos || v.recurrentes) {
    throw new Error("Este cliente tiene facturas, presupuestos o cuotas: archívalo en lugar de borrarlo.");
  }
  const db = await getDb();
  await db.execute("UPDATE tareas SET cliente_id = NULL WHERE cliente_id = $1", [id]);
  await db.execute("UPDATE proyectos SET cliente_id = NULL WHERE cliente_id = $1", [id]);
  await db.execute("DELETE FROM clientes WHERE id = $1", [id]);
}

/** Inserta muchos clientes en bloques (cada bloque es una sola sentencia). */
export async function importarClientes(lista: ClienteDatos[]): Promise<number> {
  const db = await getDb();
  const BLOQUE = 200;
  let total = 0;
  for (let i = 0; i < lista.length; i += BLOQUE) {
    const trozo = lista.slice(i, i + BLOQUE);
    const valores: unknown[] = [];
    const filas = trozo.map((d) => {
      const marcas = CAMPOS.map((c) => {
        valores.push(d[c]);
        return `$${valores.length}`;
      });
      return `(${marcas.join(", ")})`;
    });
    const r = await db.execute(`INSERT INTO clientes (${CAMPOS.join(", ")}) VALUES ${filas.join(", ")}`, valores);
    total += r.rowsAffected;
  }
  return total;
}

// ---------------------------------------------------------------- interacciones

export async function listarInteracciones(clienteId: number): Promise<Interaccion[]> {
  const db = await getDb();
  return db.select<Interaccion[]>(
    "SELECT * FROM interacciones WHERE cliente_id = $1 ORDER BY fecha DESC, id DESC",
    [clienteId],
  );
}

/**
 * Registra una interacción. Si el cliente estaba "Por contactar" y
 * `pasarAContactado` es true, avanza a "Contactado".
 */
export async function crearInteraccion(
  d: InteraccionDatos,
  cliente: Pick<Cliente, "id" | "estado">,
  pasarAContactado: boolean,
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO interacciones (cliente_id, fecha, tipo, resumen, resultado, estado_cliente)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [cliente.id, d.fecha, d.tipo, d.resumen, d.resultado, cliente.estado],
  );
  const nuevoEstado = pasarAContactado && cliente.estado === "por_contactar" ? ", estado = 'contactado'" : "";
  await db.execute(
    `UPDATE clientes SET actualizado_en = datetime('now', 'localtime')${nuevoEstado} WHERE id = $1`,
    [cliente.id],
  );
}

export async function borrarInteraccion(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM interacciones WHERE id = $1", [id]);
}

// ---------------------------------------------------------------- vinculados (otros módulos)

export interface Vinculados {
  proyectos: { id: number; nombre: string; estado: string; fecha_entrega: string | null }[];
  presupuestos: { id: number; numero: string; fecha: string; estado: string }[];
  facturas: { id: number; numero: string | null; fecha: string; total_cent: number; estado: string }[];
  tareas: { id: number; titulo: string; estado: string; fecha_limite: string | null }[];
}

export async function vinculadosCliente(id: number): Promise<Vinculados> {
  const db = await getDb();
  const [proyectos, presupuestos, facturas, tareas] = await Promise.all([
    db.select<Vinculados["proyectos"]>(
      "SELECT id, nombre, estado, fecha_entrega FROM proyectos WHERE cliente_id = $1 ORDER BY estado = 'terminado', nombre COLLATE NOCASE",
      [id],
    ),
    db.select<Vinculados["presupuestos"]>(
      "SELECT id, numero, fecha, estado FROM presupuestos WHERE cliente_id = $1 ORDER BY fecha DESC",
      [id],
    ),
    db.select<Vinculados["facturas"]>(
      "SELECT id, numero, fecha, total_cent, estado FROM facturas WHERE cliente_id = $1 ORDER BY fecha DESC",
      [id],
    ),
    db.select<Vinculados["tareas"]>(
      `SELECT id, titulo, estado, fecha_limite FROM tareas WHERE cliente_id = $1
       ORDER BY estado = 'hecha', fecha_limite IS NULL, fecha_limite`,
      [id],
    ),
  ]);
  return { proyectos, presupuestos, facturas, tareas };
}

// ---------------------------------------------------------------- plantillas

export async function listarPlantillas(): Promise<Plantilla[]> {
  const db = await getDb();
  return db.select<Plantilla[]>("SELECT * FROM plantillas ORDER BY orden, id");
}

export async function guardarPlantilla(p: Omit<Plantilla, "id" | "orden"> & { id?: number }): Promise<void> {
  const db = await getDb();
  if (p.id) {
    await db.execute("UPDATE plantillas SET nombre = $1, texto = $2 WHERE id = $3", [p.nombre, p.texto, p.id]);
  } else {
    await db.execute(
      "INSERT INTO plantillas (nombre, texto, orden) VALUES ($1, $2, (SELECT COALESCE(MAX(orden), 0) + 1 FROM plantillas))",
      [p.nombre, p.texto],
    );
  }
}

export async function borrarPlantilla(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM plantillas WHERE id = $1", [id]);
}

/** Nombre del usuario (Ajustes), para la variable {mi_nombre}. */
export async function miNombre(): Promise<string | null> {
  const db = await getDb();
  const [f] = await db.select<{ nombre: string | null }[]>("SELECT nombre FROM ajustes WHERE id = 1");
  return f?.nombre ?? null;
}
