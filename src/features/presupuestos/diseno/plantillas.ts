/** Acceso a datos de las plantillas de presupuesto (SQLite). */
import { getDb } from "../../../lib/db";
import { borrarArchivo } from "../../../lib/archivos";
import { fechaHoraLocal } from "../../../lib/format";
import { leerDiseno, validarDiseno, type Diseno } from "./esquema";
import { SERIES } from "./series";

export interface Plantilla {
  id: number;
  nombre: string;
  serie: string | null;
  es_predeterminada: number; // 0 | 1
  /** Null si el JSON guardado está dañado. */
  diseno: Diseno | null;
}

type Fila = Omit<Plantilla, "diseno"> & { diseno_json: string };

const COLUMNAS = "id, nombre, serie, es_predeterminada, diseno_json";

function desdeFila({ diseno_json, ...f }: Fila): Plantilla {
  try {
    return { ...f, diseno: leerDiseno(diseno_json) };
  } catch {
    return { ...f, diseno: null };
  }
}

/** Crea las plantillas de serie si no hay ninguna (primer uso o copia antigua importada). */
async function asegurarSeries(): Promise<void> {
  const db = await getDb();
  const [{ n }] = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM plantillas_presupuesto");
  if (n > 0) return;
  // Una sola sentencia: dos llamadas a la vez no las duplican ni las dejan a medias.
  const ahora = fechaHoraLocal();
  const params = SERIES.flatMap((s, i) => [s.nombre, s.serie, i === 0 ? 1 : 0, JSON.stringify(validarDiseno(s.crear())), ahora, ahora]);
  const filas = SERIES.map((_, i) => `(${[1, 2, 3, 4, 5, 6].map((k) => `$${i * 6 + k}`).join(", ")})`);
  await db.execute(
    `INSERT INTO plantillas_presupuesto (nombre, serie, es_predeterminada, diseno_json, creada_en, actualizada_en)
     VALUES ${filas.join(", ")} ON CONFLICT (serie) DO NOTHING`,
    params,
  );
}

export async function listarPlantillasPresupuesto(): Promise<Plantilla[]> {
  await asegurarSeries();
  const db = await getDb();
  const filas = await db.select<Fila[]>(`SELECT ${COLUMNAS} FROM plantillas_presupuesto ORDER BY id`);
  return filas.map(desdeFila);
}

export async function obtenerPlantilla(id: number): Promise<Plantilla | null> {
  return (await listarPlantillasPresupuesto()).find((p) => p.id === id) ?? null;
}

/** Plantilla de un presupuesto: la elegida o, si no tiene, la predeterminada. */
export function elegirPlantilla(lista: Plantilla[], id: number | null | undefined): Plantilla | undefined {
  return (id ? lista.find((p) => p.id === id) : undefined) ?? lista.find((p) => p.es_predeterminada) ?? lista[0];
}

/** Diseño con el que sale un presupuesto. Avisa si la plantilla está dañada. */
export function disenoDe(lista: Plantilla[], id: number | null | undefined): Diseno {
  const p = elegirPlantilla(lista, id);
  if (!p) throw new Error("No hay plantillas de presupuesto.");
  if (!p.diseno) throw new Error(`La plantilla «${p.nombre}» está dañada. Elige otra en el presupuesto.`);
  return p.diseno;
}

function nombreLimpio(nombre: string): string {
  const n = nombre.trim().slice(0, 60);
  if (!n) throw new Error("Pon un nombre a la plantilla.");
  return n;
}

export async function guardarPlantilla(id: number, cambios: { nombre: string; diseno: Diseno }): Promise<void> {
  const nombre = nombreLimpio(cambios.nombre);
  const json = JSON.stringify(validarDiseno(cambios.diseno));
  const db = await getDb();
  const r = await db.execute("UPDATE plantillas_presupuesto SET nombre = $1, diseno_json = $2, actualizada_en = $3 WHERE id = $4", [
    nombre,
    json,
    fechaHoraLocal(),
    id,
  ]);
  if (r.rowsAffected === 0) throw new Error("La plantilla ya no existe.");
}

export async function duplicarPlantilla(id: number): Promise<number> {
  const lista = await listarPlantillasPresupuesto();
  const p = lista.find((x) => x.id === id);
  if (!p?.diseno) throw new Error("No se puede duplicar esta plantilla.");
  const usados = new Set(lista.map((x) => x.nombre));
  let nombre = `${p.nombre} (copia)`;
  for (let i = 2; usados.has(nombre); i++) nombre = `${p.nombre} (copia ${i})`;
  const db = await getDb();
  const ahora = fechaHoraLocal();
  const r = await db.execute(
    "INSERT INTO plantillas_presupuesto (nombre, diseno_json, creada_en, actualizada_en) VALUES ($1, $2, $3, $4)",
    [nombre, JSON.stringify(p.diseno), ahora, ahora],
  );
  return r.lastInsertId as number;
}

export async function marcarPredeterminada(id: number): Promise<void> {
  const db = await getDb();
  await db.execute(
    "UPDATE plantillas_presupuesto SET es_predeterminada = (id = $1) WHERE EXISTS (SELECT 1 FROM plantillas_presupuesto WHERE id = $1)",
    [id],
  );
}

/** Borra una plantilla. Los presupuestos que la usaban pasan a la predeterminada. */
export async function borrarPlantillaPresupuesto(id: number): Promise<void> {
  const db = await getDb();
  const [p] = await db.select<{ es_predeterminada: number; miniatura_ruta: string | null }[]>(
    "SELECT es_predeterminada, miniatura_ruta FROM plantillas_presupuesto WHERE id = $1",
    [id],
  );
  if (p?.es_predeterminada) throw new Error("No se puede borrar la plantilla predeterminada. Marca otra antes.");
  await db.execute("DELETE FROM plantillas_presupuesto WHERE id = $1", [id]);
  if (p?.miniatura_ruta) await borrarArchivo(p.miniatura_ruta).catch(() => {});
}

/** Cuántos presupuestos han elegido esta plantilla. */
export async function usosPlantilla(id: number): Promise<number> {
  const db = await getDb();
  const [r] = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM presupuestos WHERE plantilla_id = $1", [id]);
  return r.n;
}
