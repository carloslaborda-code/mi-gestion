/**
 * Copia de seguridad en JSON: formato, validación y guion de importación.
 * Lógica pura; la lectura y escritura están en `respaldoApi.ts`.
 *
 * Importar SUSTITUYE todos los datos. El guion se ejecuta en una sola
 * transacción (comando Rust `importar_respaldo`): si algo falla, no cambia nada.
 */

export const FORMATO_RESPALDO = 1;

export type Valor = string | number | null;
export type Fila = Record<string, Valor>;

export interface Respaldo {
  app: "mi-gestion";
  formato: number;
  /** Versión del esquema (última migración) con la que se exportó. */
  esquema: number;
  exportado_en: string;
  tablas: Record<string, Fila[]>;
}

/** Columnas de cada tabla de la base de datos actual (de PRAGMA table_info). */
export type Esquema = Record<string, string[]>;

export function crearRespaldo(tablas: Record<string, Fila[]>, esquema: number, exportado_en: string): Respaldo {
  return { app: "mi-gestion", formato: FORMATO_RESPALDO, esquema, exportado_en, tablas };
}

export interface Revision {
  respaldo: Respaldo;
  /** Filas por tabla, para enseñarlas antes de confirmar. */
  filas: Record<string, number>;
  /** Avisos que no impiden importar. */
  avisos: string[];
}

const esValor = (v: unknown): v is Valor =>
  v === null || typeof v === "string" || (typeof v === "number" && Number.isFinite(v));

/**
 * Comprueba que el JSON es una copia de Mi Gestión compatible con la base
 * de datos actual. Tablas y columnas deben existir (no se confía en el
 * archivo para formar SQL) y los valores deben ser texto, número o null.
 */
export function revisarRespaldo(json: unknown, esquemaActual: Esquema, versionActual: number): Revision {
  const r = json as Partial<Respaldo> | null;
  if (!r || typeof r !== "object" || r.app !== "mi-gestion" || typeof r.tablas !== "object" || r.tablas === null) {
    throw new Error("Este archivo no es una copia de seguridad de Mi Gestión.");
  }
  if (r.formato !== FORMATO_RESPALDO) throw new Error(`Formato de copia no compatible (${String(r.formato)}).`);
  if (typeof r.esquema !== "number" || r.esquema > versionActual) {
    throw new Error("La copia es de una versión más nueva de la app. Actualiza la app antes de importarla.");
  }
  const avisos: string[] = [];
  if (r.esquema < versionActual) avisos.push("La copia es de una versión anterior: los campos nuevos quedarán con su valor por defecto.");

  const filas: Record<string, number> = {};
  for (const [tabla, lista] of Object.entries(r.tablas)) {
    const columnas = esquemaActual[tabla];
    if (!columnas) throw new Error(`Tabla desconocida en la copia: «${tabla}».`);
    if (!Array.isArray(lista)) throw new Error(`La tabla «${tabla}» no es una lista.`);
    lista.forEach((fila, i) => {
      if (!fila || typeof fila !== "object" || Array.isArray(fila)) throw new Error(`«${tabla}», fila ${i + 1}: formato no válido.`);
      for (const [col, v] of Object.entries(fila)) {
        if (!columnas.includes(col)) throw new Error(`«${tabla}»: columna desconocida «${col}».`);
        if (!esValor(v)) throw new Error(`«${tabla}», fila ${i + 1}, «${col}»: valor no válido.`);
      }
    });
    filas[tabla] = lista.length;
  }
  for (const tabla of Object.keys(esquemaActual)) {
    if (!(tabla in r.tablas)) {
      filas[tabla] = 0;
      if (tabla !== "ajustes") avisos.push(`La copia no trae «${tabla}»: quedará vacía.`);
    }
  }
  if (!r.tablas.ajustes?.length) avisos.push("La copia no trae ajustes: se usarán los de por defecto.");
  return { respaldo: r as Respaldo, filas, avisos };
}

/** Literal SQL seguro para texto, número o null. */
export function literal(v: Valor): string {
  if (v === null) return "NULL";
  if (typeof v === "number") return String(v);
  return `'${v.replace(/'/g, "''")}'`;
}

const ident = (nombre: string) => `"${nombre.replace(/"/g, '""')}"`;

/**
 * Guion que vacía todas las tablas y carga las de la copia. Las claves
 * foráneas se comprueban al final (defer_foreign_keys), así el orden no importa
 * y una copia incoherente hace fallar toda la transacción.
 * Solo usa nombres de tabla y columna del esquema actual (ya validados).
 */
export function guionImportacion(respaldo: Respaldo, esquemaActual: Esquema): string {
  const partes = ["PRAGMA defer_foreign_keys = ON;"];
  for (const tabla of Object.keys(esquemaActual)) partes.push(`DELETE FROM ${ident(tabla)};`);
  for (const [tabla, lista] of Object.entries(respaldo.tablas)) {
    for (const fila of lista) {
      const cols = Object.keys(fila);
      if (!cols.length) continue;
      partes.push(`INSERT INTO ${ident(tabla)} (${cols.map(ident).join(", ")}) VALUES (${cols.map((c) => literal(fila[c])).join(", ")});`);
    }
  }
  // Si la copia no trae ajustes, la fila única vuelve con los valores por defecto.
  if (!respaldo.tablas.ajustes?.length && esquemaActual.ajustes) partes.push("INSERT INTO ajustes (id) VALUES (1);");
  return partes.join("\n");
}

/** Nombre de archivo de la copia diaria: mi-gestion-2027-01-31.db */
export function nombreCopiaDiaria(fecha: string): string {
  return `mi-gestion-${fecha.slice(0, 10)}.db`;
}

/** ¿Toca hacer la copia diaria? */
export function tocaCopia(carpeta: string | null, ultima: string | null, hoy: string): boolean {
  return !!carpeta && (!ultima || ultima.slice(0, 10) < hoy);
}

/** Copias diarias que se conservan en la carpeta elegida. */
export const COPIAS_A_CONSERVAR = 30;
