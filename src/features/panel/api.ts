/** Lectura de datos para el panel y objetivos (SQLite). */
import { getDb } from "../../lib/db";
import { listarClientes } from "../clientes/api";
import { listarTareas } from "../tareas/api";
import type { DatosPanel, DocumentoPanel, FacturaPanel, InteraccionPanel, Objetivos, PresupuestoPanel, ProyectoPanel, RecurrentePanel } from "./types";

export async function leerObjetivos(): Promise<Objetivos> {
  const db = await getDb();
  const [o] = await db.select<Objetivos[]>(
    `SELECT objetivo_contactos_semana, objetivo_demos_semana, objetivo_presupuestos_mes,
            objetivo_facturacion_mes_cent, objetivo_mrr_cent
     FROM ajustes WHERE id = 1`,
  );
  return o;
}

export async function guardarObjetivos(o: Objetivos): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE ajustes SET objetivo_contactos_semana = $1, objetivo_demos_semana = $2, objetivo_presupuestos_mes = $3,
       objetivo_facturacion_mes_cent = $4, objetivo_mrr_cent = $5 WHERE id = 1`,
    [
      o.objetivo_contactos_semana,
      o.objetivo_demos_semana,
      o.objetivo_presupuestos_mes,
      o.objetivo_facturacion_mes_cent,
      o.objetivo_mrr_cent,
    ],
  );
}

export async function datosPanel(): Promise<DatosPanel> {
  const db = await getDb();
  const [objetivos, clientes, interacciones, presupuestos, facturas, recurrentes, tareas, documentos, proyectos] = await Promise.all([
    leerObjetivos(),
    listarClientes(),
    db.select<InteraccionPanel[]>(
      `SELECT i.id, i.cliente_id, c.nombre_negocio AS cliente_nombre, i.fecha, i.tipo, i.estado_cliente
       FROM interacciones i JOIN clientes c ON c.id = i.cliente_id`,
    ),
    db.select<PresupuestoPanel[]>("SELECT id, numero, cliente_id, fecha, estado, enviado_en FROM presupuestos"),
    db.select<FacturaPanel[]>(
      `SELECT f.id, f.numero, f.cliente_id, c.nombre_negocio AS cliente_nombre, f.fecha, f.base_cent, f.total_cent, f.estado
       FROM facturas f JOIN clientes c ON c.id = f.cliente_id`,
    ),
    db.select<RecurrentePanel[]>("SELECT importe_mensual_cent, activo, fecha_inicio, fecha_fin FROM recurrentes"),
    listarTareas(),
    db.select<DocumentoPanel[]>("SELECT id, titulo, categoria, fecha_caducidad, avisar_caducidad FROM documentos WHERE fecha_caducidad IS NOT NULL"),
    db.select<ProyectoPanel[]>(
      `SELECT p.id, p.nombre, p.color, p.estado, p.fecha_entrega, c.nombre_negocio AS cliente_nombre
       FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.fecha_entrega IS NOT NULL`,
    ),
  ]);
  return { objetivos, clientes, interacciones, presupuestos, facturas, recurrentes, tareas, documentos, proyectos };
}
