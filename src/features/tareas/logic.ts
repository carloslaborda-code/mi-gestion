/** Lógica de tareas sin UI ni base de datos (se prueba con Vitest). */
import type { EstadoTarea, Prioridad } from "../../types";
import { diasSemana, esMesValido, finSemana, mesDe } from "../../lib/fechas";
import { COLORES_PROYECTO } from "../proyectos/types";
import type { PlanArchivo, Tarea, TareaDatos } from "./types";

const RANGO_ESTADO: Record<EstadoTarea, number> = { en_curso: 0, pendiente: 1, hecha: 2 };
const RANGO_PRIORIDAD: Record<Prioridad, number> = { alta: 0, media: 1, baja: 2 };

/** Mes al que pertenece la tarea: el suyo o, si no tiene, el de su fecha límite. */
export function mesEfectivo(t: Pick<Tarea, "mes" | "fecha_limite">): string | null {
  return t.mes ?? (t.fecha_limite ? mesDe(t.fecha_limite) : null);
}

export function tareaVencida(t: Pick<Tarea, "estado" | "fecha_limite">, hoy: string): boolean {
  return t.estado !== "hecha" && !!t.fecha_limite && t.fecha_limite < hoy;
}

/** Orden de la lista: en curso, pendientes y hechas; luego prioridad, fecha y orden manual. */
export function compararLista(a: Tarea, b: Tarea): number {
  return (
    RANGO_ESTADO[a.estado] - RANGO_ESTADO[b.estado] ||
    RANGO_PRIORIDAD[a.prioridad] - RANGO_PRIORIDAD[b.prioridad] ||
    (a.fecha_limite ?? "9999").localeCompare(b.fecha_limite ?? "9999") ||
    a.orden - b.orden ||
    a.id - b.id
  );
}

export interface GrupoMes {
  mes: string | null;
  tareas: Tarea[];
  pendientes: number;
}

/** Agrupa por mes en orden cronológico; las tareas sin mes van al final. */
export function agruparPorMes(tareas: Tarea[], ocultarHechas: boolean): GrupoMes[] {
  const grupos = new Map<string | null, Tarea[]>();
  for (const t of tareas) {
    if (ocultarHechas && t.estado === "hecha") continue;
    const m = mesEfectivo(t);
    if (!grupos.has(m)) grupos.set(m, []);
    grupos.get(m)!.push(t);
  }
  return [...grupos.entries()]
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
    .map(([mes, ts]) => ({
      mes,
      tareas: ts.sort(compararLista),
      pendientes: ts.filter((t) => t.estado !== "hecha").length,
    }));
}

/** Columna del Kanban ordenada por el orden manual. */
export function columnaKanban(tareas: Tarea[], estado: EstadoTarea): Tarea[] {
  return tareas.filter((t) => t.estado === estado).sort((a, b) => a.orden - b.orden || a.id - b.id);
}

export interface CambioOrden {
  id: number;
  estado: EstadoTarea;
  orden: number;
}

/**
 * Mueve una tarea en el Kanban: a la columna `destino`, justo antes de la
 * tarea `antesDe` (o al final si es null). Renumera la columna destino y
 * devuelve solo las tareas que cambian.
 */
export function moverTarea(
  tareas: Tarea[],
  id: number,
  destino: EstadoTarea,
  antesDe: number | null,
): CambioOrden[] {
  const movida = tareas.find((t) => t.id === id);
  if (!movida || antesDe === id) return [];
  const columna = columnaKanban(tareas, destino).filter((t) => t.id !== id);
  const pos = antesDe === null ? -1 : columna.findIndex((t) => t.id === antesDe);
  columna.splice(pos === -1 ? columna.length : pos, 0, movida);
  return columna
    .map((t, i) => ({ id: t.id, estado: destino, orden: i, antes: t }))
    .filter((c) => c.antes.estado !== c.estado || c.antes.orden !== c.orden)
    .map(({ id, estado, orden }) => ({ id, estado, orden }));
}

// ---------------------------------------------------------------- agenda "Hoy / Esta semana"

/** Datos mínimos de un cliente con próxima acción. */
export interface AccionCliente {
  id: number;
  nombre_negocio: string;
  proxima_accion: string | null;
  fecha_proxima_accion: string | null;
  archivado: number;
}

export type ElementoAgenda =
  | { tipo: "tarea"; fecha: string | null; tarea: Tarea }
  | { tipo: "cliente"; fecha: string; cliente: AccionCliente };

export interface Agenda {
  atrasado: ElementoAgenda[];
  hoy: ElementoAgenda[];
  /** Resto de la semana (mañana → domingo), día a día. */
  semana: { dia: string; elementos: ElementoAgenda[] }[];
  /** Tareas del mes en curso sin fecha concreta. */
  mesSinFecha: Tarea[];
}

function compararElementos(a: ElementoAgenda, b: ElementoAgenda): number {
  // Por fecha; dentro del día, las acciones de clientes primero y luego por prioridad.
  const f = (a.fecha ?? "").localeCompare(b.fecha ?? "");
  if (f) return f;
  if (a.tipo !== b.tipo) return a.tipo === "cliente" ? -1 : 1;
  if (a.tipo === "tarea" && b.tipo === "tarea") return compararLista(a.tarea, b.tarea);
  return 0;
}

/** Junta tareas con fecha y próximas acciones de clientes para la vista "Hoy / Esta semana". */
export function agendaSemana(tareas: Tarea[], clientes: AccionCliente[], hoy: string): Agenda {
  const domingo = finSemana(hoy);
  const elementos: ElementoAgenda[] = [
    ...tareas
      .filter((t) => t.estado !== "hecha" && t.fecha_limite && t.fecha_limite <= domingo)
      .map((t) => ({ tipo: "tarea" as const, fecha: t.fecha_limite, tarea: t })),
    ...clientes
      .filter((c) => !c.archivado && c.fecha_proxima_accion && c.fecha_proxima_accion <= domingo)
      .map((c) => ({ tipo: "cliente" as const, fecha: c.fecha_proxima_accion!, cliente: c })),
  ].sort(compararElementos);

  const restoSemana = diasSemana(hoy).filter((d) => d > hoy);
  return {
    atrasado: elementos.filter((e) => e.fecha! < hoy),
    hoy: elementos.filter((e) => e.fecha === hoy),
    semana: restoSemana.map((dia) => ({ dia, elementos: elementos.filter((e) => e.fecha === dia) })),
    mesSinFecha: tareas
      .filter((t) => t.estado !== "hecha" && !t.fecha_limite && t.mes === mesDe(hoy))
      .sort(compararLista),
  };
}

// ---------------------------------------------------------------- validación

export type ErroresTarea = Partial<Record<keyof TareaDatos, string>>;

export function validarTarea(d: TareaDatos): ErroresTarea {
  const e: ErroresTarea = {};
  if (!d.titulo.trim()) e.titulo = "El título es obligatorio.";
  if (!d.proyecto_id) e.proyecto_id = "Elige un proyecto.";
  if (d.mes && !esMesValido(d.mes)) e.mes = "Mes no válido.";
  if (d.fecha_limite && !/^\d{4}-\d{2}-\d{2}$/.test(d.fecha_limite)) e.fecha_limite = "Fecha no válida.";
  return e;
}

/** Valida y normaliza el archivo del plan de negocio. Lanza un error legible si no es válido. */
export function validarPlan(json: unknown): PlanArchivo {
  const p = json as Partial<PlanArchivo> | null;
  if (!p || typeof p !== "object") throw new Error("El plan no es un objeto JSON.");
  const nombre = p.proyecto?.nombre;
  if (typeof nombre !== "string" || !nombre.trim()) throw new Error("Falta proyecto.nombre.");
  if (!Array.isArray(p.tareas) || p.tareas.length === 0) throw new Error("El plan no tiene tareas.");
  const tareas = p.tareas.map((t, i) => {
    if (!t || typeof t.titulo !== "string" || !t.titulo.trim()) throw new Error(`Tarea ${i + 1}: falta el título.`);
    if (typeof t.mes !== "string" || !esMesValido(t.mes)) throw new Error(`Tarea ${i + 1}: mes no válido (aaaa-mm).`);
    const prioridad = t.prioridad ?? "media";
    if (!(prioridad in RANGO_PRIORIDAD)) throw new Error(`Tarea ${i + 1}: prioridad no válida.`);
    return { mes: t.mes, titulo: t.titulo.trim(), prioridad, descripcion: t.descripcion?.trim() || undefined };
  });
  const color = p.proyecto?.color;
  return {
    proyecto: { nombre: nombre.trim(), color: color && /^#[0-9a-f]{6}$/i.test(color) ? color : COLORES_PROYECTO[0] },
    tareas,
  };
}
