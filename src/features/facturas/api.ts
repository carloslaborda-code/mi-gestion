/** Acceso a datos de facturas (registro interno) y cuotas recurrentes (SQLite). */
import { getDb } from "../../lib/db";
import { fechaHoraLocal, hoyISO } from "../../lib/format";
import { esUltimoNumero, parseNumero, siguienteNumero } from "../../lib/numeracion";
import { asignarFactura } from "../proyectos/api";
import { cuotasPendientes, estadoCobro, facturaDeCuota, totalFactura, validarFactura, validarRecurrente } from "./logic";
import type {
  CuotaPendiente,
  Factura,
  FacturaDatos,
  FacturaListado,
  Recurrente,
  RecurrenteDatos,
  RecurrenteListado,
} from "./types";

function primerError(e: Record<string, string | undefined>): void {
  const m = Object.values(e).find(Boolean);
  if (m) throw new Error(m);
}

// ---------------------------------------------------------------- facturas

/** Pone al día pendiente ↔ vencida según la fecha. */
export async function actualizarVencidas(hoy = hoyISO()): Promise<void> {
  const db = await getDb();
  const filas = await db.select<Pick<Factura, "id" | "estado" | "fecha">[]>(
    "SELECT id, estado, fecha FROM facturas WHERE estado IN ('pendiente', 'vencida')",
  );
  for (const f of filas) {
    const nuevo = estadoCobro(f, hoy);
    if (nuevo !== f.estado) await db.execute("UPDATE facturas SET estado = $1 WHERE id = $2", [nuevo, f.id]);
  }
}

export async function listarFacturas(opciones: { clienteId?: number; hoy?: string } = {}): Promise<FacturaListado[]> {
  await actualizarVencidas(opciones.hoy);
  const db = await getDb();
  const filtro = opciones.clienteId ? "WHERE f.cliente_id = $1" : "";
  return db.select<FacturaListado[]>(
    `SELECT f.*, c.nombre_negocio AS cliente_nombre, p.numero AS presupuesto_numero
     FROM facturas f
     JOIN clientes c ON c.id = f.cliente_id
     LEFT JOIN presupuestos p ON p.id = f.presupuesto_id
     ${filtro}
     ORDER BY (f.estado = 'borrador') DESC, f.fecha DESC, f.numero DESC`,
    opciones.clienteId ? [opciones.clienteId] : [],
  );
}

export async function obtenerFactura(id: number): Promise<Factura | null> {
  const db = await getDb();
  const [f] = await db.select<Factura[]>("SELECT * FROM facturas WHERE id = $1", [id]);
  return f ?? null;
}

async function numerosUsados(): Promise<string[]> {
  const db = await getDb();
  const filas = await db.select<{ numero: string }[]>("SELECT numero FROM facturas WHERE numero IS NOT NULL");
  return filas.map((f) => f.numero);
}

/** Crea una factura: en borrador (sin número) o emitida (con el siguiente número de su año). */
export async function crearFactura(d: FacturaDatos, emitir: boolean, hoy = hoyISO()): Promise<{ id: number; numero: string | null }> {
  primerError(validarFactura(d));
  const db = await getDb();
  const numero = emitir ? siguienteNumero(await numerosUsados(), "F", Number(d.fecha.slice(0, 4))) : null;
  const estado = emitir ? estadoCobro({ estado: "pendiente", fecha: d.fecha }, hoy) : "borrador";
  const r = await db.execute(
    `INSERT INTO facturas (numero, cliente_id, presupuesto_id, recurrente_id, periodo, fecha, concepto,
                           base_cent, iva_pct, retencion_pct, total_cent, estado, creado_en, proyecto_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
             CASE WHEN $15 THEN $14 ELSE (SELECT proyecto_id FROM presupuestos WHERE id = $3) END)`,
    [
      numero,
      d.cliente_id,
      d.presupuesto_id,
      d.recurrente_id,
      d.periodo,
      d.fecha,
      d.concepto.trim(),
      d.base_cent,
      d.iva_pct,
      d.retencion_pct,
      totalFactura(d),
      estado,
      fechaHoraLocal(),
      d.proyecto_id ?? null,
      d.proyecto_id === undefined ? 0 : 1,
    ],
  );
  return { id: r.lastInsertId as number, numero };
}

export async function actualizarFactura(id: number, d: FacturaDatos, hoy = hoyISO()): Promise<void> {
  const actual = await obtenerFactura(id);
  if (!actual) throw new Error("La factura no existe.");
  primerError(validarFactura(d, actual.numero ? parseNumero(actual.numero)?.anio : undefined));
  const db = await getDb();
  await db.execute(
    `UPDATE facturas SET cliente_id = $1, fecha = $2, concepto = $3, base_cent = $4, iva_pct = $5,
       retencion_pct = $6, total_cent = $7, estado = $8 WHERE id = $9`,
    [
      d.cliente_id,
      d.fecha,
      d.concepto.trim(),
      d.base_cent,
      d.iva_pct,
      d.retencion_pct,
      totalFactura(d),
      estadoCobro({ estado: actual.estado, fecha: d.fecha }, hoy),
      id,
    ],
  );
  if (d.proyecto_id !== undefined) await asignarFactura(id, d.proyecto_id);
}

/** Emite un borrador: le da el siguiente número del año de su fecha. */
export async function emitirFactura(id: number, hoy = hoyISO()): Promise<string> {
  const f = await obtenerFactura(id);
  if (!f) throw new Error("La factura no existe.");
  if (f.estado !== "borrador" || f.numero) throw new Error("Esta factura ya está emitida.");
  const numero = siguienteNumero(await numerosUsados(), "F", Number(f.fecha.slice(0, 4)));
  const db = await getDb();
  await db.execute("UPDATE facturas SET numero = $1, estado = $2 WHERE id = $3", [
    numero,
    estadoCobro({ estado: "pendiente", fecha: f.fecha }, hoy),
    id,
  ]);
  return numero;
}

export async function marcarCobrada(id: number, fechaCobro: string): Promise<void> {
  const f = await obtenerFactura(id);
  if (!f) throw new Error("La factura no existe.");
  if (f.estado === "borrador") throw new Error("Emite la factura antes de marcarla como cobrada.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaCobro)) throw new Error("Fecha de cobro no válida.");
  const db = await getDb();
  await db.execute("UPDATE facturas SET estado = 'cobrada', fecha_cobro = $1 WHERE id = $2", [fechaCobro, id]);
}

export async function deshacerCobro(id: number, hoy = hoyISO()): Promise<void> {
  const f = await obtenerFactura(id);
  if (!f || f.estado !== "cobrada") return;
  const db = await getDb();
  await db.execute("UPDATE facturas SET estado = $1, fecha_cobro = NULL WHERE id = $2", [
    estadoCobro({ estado: "pendiente", fecha: f.fecha }, hoy),
    id,
  ]);
}

/** ¿Se puede borrar? Los borradores siempre; las emitidas, solo la última de su año. */
export async function sePuedeBorrarFactura(f: Pick<Factura, "estado" | "numero">): Promise<boolean> {
  if (f.estado === "borrador" || !f.numero) return true;
  return esUltimoNumero(f.numero, await numerosUsados());
}

export async function borrarFactura(id: number): Promise<void> {
  const f = await obtenerFactura(id);
  if (!f) return;
  if (!(await sePuedeBorrarFactura(f))) {
    throw new Error("Solo se puede borrar la última factura emitida del año, para que la numeración no tenga huecos. Corrige sus datos.");
  }
  const db = await getDb();
  await db.execute("DELETE FROM facturas WHERE id = $1", [id]);
}

// ---------------------------------------------------------------- recurrentes

export async function listarRecurrentes(opciones: { clienteId?: number } = {}): Promise<RecurrenteListado[]> {
  const db = await getDb();
  const filtro = opciones.clienteId ? "WHERE r.cliente_id = $1" : "";
  return db.select<RecurrenteListado[]>(
    `SELECT r.*, c.nombre_negocio AS cliente_nombre
     FROM recurrentes r JOIN clientes c ON c.id = r.cliente_id ${filtro}
     ORDER BY r.activo DESC, c.nombre_negocio COLLATE NOCASE, r.concepto`,
    opciones.clienteId ? [opciones.clienteId] : [],
  );
}

const CAMPOS_REC: (keyof RecurrenteDatos)[] = [
  "cliente_id",
  "concepto",
  "importe_mensual_cent",
  "dia_cobro",
  "fecha_inicio",
  "fecha_fin",
  "activo",
  "iva_pct",
  "retencion_pct",
  "presupuesto_id",
];

function limpiarRecurrente(d: RecurrenteDatos): RecurrenteDatos {
  return { ...d, concepto: d.concepto.trim(), fecha_fin: d.fecha_fin || null };
}

export async function crearRecurrente(datos: RecurrenteDatos): Promise<number> {
  const d = limpiarRecurrente(datos);
  primerError(validarRecurrente(d));
  const db = await getDb();
  const r = await db.execute(
    `INSERT INTO recurrentes (${CAMPOS_REC.join(", ")}, creado_en) VALUES (${CAMPOS_REC.map((_, i) => `$${i + 1}`).join(", ")}, $${CAMPOS_REC.length + 1})`,
    [...CAMPOS_REC.map((c) => d[c]), fechaHoraLocal()],
  );
  return r.lastInsertId as number;
}

export async function actualizarRecurrente(id: number, datos: RecurrenteDatos): Promise<void> {
  const d = limpiarRecurrente(datos);
  primerError(validarRecurrente(d));
  const db = await getDb();
  await db.execute(
    `UPDATE recurrentes SET ${CAMPOS_REC.map((c, i) => `${c} = $${i + 1}`).join(", ")} WHERE id = $${CAMPOS_REC.length + 1}`,
    [...CAMPOS_REC.map((c) => d[c]), id],
  );
}

/**
 * Da de baja una cuota: deja de estar activa y su fecha de fin queda
 * registrada (para que el MRR de meses pasados siga siendo correcto).
 */
export async function finalizarRecurrente(id: number, fechaFin = hoyISO()): Promise<void> {
  const db = await getDb();
  const [r] = await db.select<Recurrente[]>("SELECT * FROM recurrentes WHERE id = $1", [id]);
  if (!r) return;
  const fin = r.fecha_fin && r.fecha_fin < fechaFin ? r.fecha_fin : fechaFin;
  await db.execute("UPDATE recurrentes SET activo = 0, fecha_fin = $1 WHERE id = $2", [fin < r.fecha_inicio ? r.fecha_inicio : fin, id]);
}

export async function reactivarRecurrente(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE recurrentes SET activo = 1, fecha_fin = NULL WHERE id = $1", [id]);
}

export async function borrarRecurrente(id: number): Promise<void> {
  const db = await getDb();
  const [{ n }] = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM facturas WHERE recurrente_id = $1", [id]);
  if (n > 0) throw new Error("Esta cuota ya tiene facturas. Dala de baja en lugar de borrarla.");
  await db.execute("DELETE FROM recurrentes WHERE id = $1", [id]);
}

// ---------------------------------------------------------------- cuotas del mes

export async function cuotasPorGenerar(hoy = hoyISO()): Promise<CuotaPendiente[]> {
  const db = await getDb();
  const [recurrentes, facturadas] = await Promise.all([
    listarRecurrentes(),
    db.select<{ recurrente_id: number; periodo: string }[]>(
      "SELECT recurrente_id, periodo FROM facturas WHERE recurrente_id IS NOT NULL",
    ),
  ]);
  return cuotasPendientes(recurrentes, facturadas, hoy);
}

/** Genera en borrador las facturas de las cuotas indicadas. */
export async function generarCuotas(cuotas: CuotaPendiente[]): Promise<number> {
  for (const c of cuotas) await crearFactura(facturaDeCuota(c), false);
  return cuotas.length;
}

// ---------------------------------------------------------------- vínculos con presupuestos

export async function vinculosPresupuesto(
  presupuestoId: number,
): Promise<{ facturas: Pick<Factura, "id" | "numero" | "estado">[]; recurrentes: Pick<Recurrente, "id" | "concepto" | "activo">[] }> {
  const db = await getDb();
  const [facturas, recurrentes] = await Promise.all([
    db.select<Pick<Factura, "id" | "numero" | "estado">[]>(
      "SELECT id, numero, estado FROM facturas WHERE presupuesto_id = $1 AND recurrente_id IS NULL ORDER BY id",
      [presupuestoId],
    ),
    db.select<Pick<Recurrente, "id" | "concepto" | "activo">[]>(
      "SELECT id, concepto, activo FROM recurrentes WHERE presupuesto_id = $1 ORDER BY id",
      [presupuestoId],
    ),
  ]);
  return { facturas, recurrentes };
}
