/** Acceso a datos de proyectos (SQLite) y coordinación con su carpeta. */
import { slugify } from "../../lib/archivos";
import { getDb } from "../../lib/db";
import { fechaHoraLocal } from "../../lib/format";
import { normalizarTexto } from "../../lib/validacion";
import { crearCarpetaProyecto, desvincularCarpeta, enviarAPapelera, escanearCarpeta, faltaCarpeta, vincularCarpeta } from "./carpeta";
import { CARPETAS_SERIE, carpetaDe, errorEstructura, extension, leerLista, TIPOS_SERIE, tipoEnlace, urlValida, validarProyecto } from "./logic";
import type { ArchivoEncontrado, Carpeta, Enlace, Proyecto, ProyectoConCuentas, ProyectoDatos, ProyectoNuevo, TipoEnlace } from "./types";

// ---------------------------------------------------------------- proyectos

const CON_CUENTAS = `
  SELECT p.*, c.nombre_negocio AS cliente_nombre,
         (SELECT COUNT(*) FROM tareas t WHERE t.proyecto_id = p.id) AS total,
         (SELECT COUNT(*) FROM tareas t WHERE t.proyecto_id = p.id AND t.estado <> 'hecha') AS pendientes,
         (SELECT COUNT(*) FROM proyecto_archivos a WHERE a.proyecto_id = p.id) AS archivos
  FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id`;

export async function listarProyectos(): Promise<ProyectoConCuentas[]> {
  const db = await getDb();
  return db.select<ProyectoConCuentas[]>(`${CON_CUENTAS} ORDER BY p.estado = 'terminado', p.nombre COLLATE NOCASE`);
}

export async function obtenerProyecto(id: number): Promise<ProyectoConCuentas | null> {
  const db = await getDb();
  const [p] = await db.select<ProyectoConCuentas[]>(`${CON_CUENTAS} WHERE p.id = $1`, [id]);
  return p ?? null;
}

function valores(d: ProyectoNuevo): unknown[] {
  const error = Object.values(validarProyecto({ fecha_inicio: null, fecha_entrega: null, ...d }))[0];
  if (error) throw new Error(error);
  return [
    d.nombre.trim(),
    d.cliente_id,
    d.estado,
    d.color,
    d.tipo || null,
    d.descripcion?.trim() || null,
    d.fecha_inicio || null,
    d.fecha_entrega || null,
    JSON.stringify(d.etiquetas ?? []),
    fechaHoraLocal(),
  ];
}

/** Crea el proyecto sin carpeta (se puede crear o vincular después). */
export async function crearProyecto(d: ProyectoNuevo): Promise<number> {
  const v = valores(d);
  const db = await getDb();
  const r = await db.execute(
    `INSERT INTO proyectos (nombre, cliente_id, estado, color, tipo, descripcion, fecha_inicio, fecha_entrega, etiquetas, creado_en, actualizado_en)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)`,
    v,
  );
  return r.lastInsertId as number;
}

export async function actualizarProyecto(id: number, d: ProyectoDatos): Promise<void> {
  const v = valores(d);
  const db = await getDb();
  await db.execute(
    `UPDATE proyectos SET nombre = $1, cliente_id = $2, estado = $3, color = $4, tipo = $5, descripcion = $6,
       fecha_inicio = $7, fecha_entrega = $8, etiquetas = $9, actualizado_en = $10 WHERE id = $11`,
    [...v, id],
  );
}

// ---------------------------------------------------------------- carpeta

/** Carpeta nueva dentro de la app, o una que el usuario acaba de elegir. */
export type CarpetaElegida = { modo: "app" } | { modo: "externa"; ruta: string };

/** La app deja de tener acceso a una carpeta vinculada si ya no la usa ningún proyecto. */
async function soltarCarpeta(ruta: string): Promise<void> {
  const db = await getDb();
  const [{ n }] = await db.select<{ n: number }[]>("SELECT COUNT(*) AS n FROM proyectos WHERE carpeta_modo = 'externa' AND carpeta_ruta = $1", [ruta]);
  if (!n) await desvincularCarpeta(ruta);
}

/** A la Papelera. Si ya no estaba, no hay nada que hacer. */
async function tirarCarpeta(c: Carpeta): Promise<void> {
  try {
    await enviarAPapelera(c, "");
  } catch (e) {
    if (!faltaCarpeta(e)) throw e;
  }
}

/**
 * Crea o vincula la carpeta de un proyecto. Si tenía otra de la app, va a la
 * Papelera; si era vinculada, solo se desvincula. Si algo falla, se queda como estaba.
 */
export async function ponerCarpeta(p: Pick<Proyecto, "id" | "nombre" | "carpeta_modo" | "carpeta_ruta">, elegida: CarpetaElegida): Promise<Carpeta> {
  const anterior = carpetaDe(p);
  const nueva: Carpeta =
    elegida.modo === "app"
      ? { modo: "app", ruta: await crearCarpetaProyecto(`${p.id}-${slugify(p.nombre)}`, (await leerListasProyecto()).carpetas) }
      : { modo: "externa", ruta: await vincularCarpeta(elegida.ruta) };
  const igual = anterior?.modo === nueva.modo && anterior.ruta === nueva.ruta;
  try {
    if (anterior?.modo === "app" && !igual) await tirarCarpeta(anterior);
    const db = await getDb();
    await db.execute("UPDATE proyectos SET carpeta_modo = $1, carpeta_ruta = $2, actualizado_en = $3 WHERE id = $4", [
      nueva.modo,
      nueva.ruta,
      fechaHoraLocal(),
      p.id,
    ]);
    await db.execute("DELETE FROM proyecto_archivos WHERE proyecto_id = $1", [p.id]);
  } catch (e) {
    if (!igual) await (nueva.modo === "app" ? tirarCarpeta(nueva) : soltarCarpeta(nueva.ruta)).catch(() => {});
    throw e;
  }
  if (anterior?.modo === "externa" && !igual) await soltarCarpeta(anterior.ruta).catch(() => {});
  return nueva;
}

/** Crea el proyecto con su carpeta. Si la carpeta falla, no queda el proyecto a medias. */
export async function crearProyectoConCarpeta(d: ProyectoNuevo, elegida: CarpetaElegida | null): Promise<number> {
  const id = await crearProyecto(d);
  if (!elegida) return id;
  try {
    await ponerCarpeta({ id, nombre: d.nombre, carpeta_modo: null, carpeta_ruta: null }, elegida);
  } catch (e) {
    const db = await getDb();
    await db.execute("DELETE FROM proyectos WHERE id = $1", [id]);
    throw e;
  }
  return id;
}

/**
 * Borra el proyecto y TODAS sus tareas (la UI lo confirma antes). Su carpeta va a la
 * Papelera si es de la app; si es vinculada, no se toca. Los presupuestos y facturas
 * se conservan sin proyecto.
 */
export async function borrarProyecto(id: number): Promise<void> {
  const db = await getDb();
  const [p] = await db.select<Proyecto[]>("SELECT * FROM proyectos WHERE id = $1", [id]);
  if (!p) return;
  const c = carpetaDe(p);
  // Primero la carpeta: si hay un archivo abierto y no se puede mover, no se borra nada.
  if (c?.modo === "app") await tirarCarpeta(c);
  await db.execute("DELETE FROM tareas WHERE proyecto_id = $1", [id]);
  await db.execute("DELETE FROM proyectos WHERE id = $1", [id]);
  if (c?.modo === "externa") await soltarCarpeta(c.ruta).catch(() => {});
}

// ---------------------------------------------------------------- índice de archivos

/** Vuelve a leer la carpeta y pone al día el índice. Devuelve cuántos archivos hay. */
export async function indexarProyecto(id: number, carpeta: Carpeta): Promise<{ total: number; truncado: boolean }> {
  const { archivos, truncado } = await escanearCarpeta(carpeta);
  const filas = archivos.map(({ ruta, bytes, modificado }) => {
    const nombre = ruta.slice(ruta.lastIndexOf("/") + 1);
    return [ruta, nombre, normalizarTexto(nombre), extension(nombre), bytes, modificado ? fechaHoraLocal(new Date(modificado)) : null];
  });
  const json = JSON.stringify(filas);
  const db = await getDb();
  await db.execute(
    `DELETE FROM proyecto_archivos WHERE proyecto_id = $1
       AND ruta_relativa NOT IN (SELECT json_extract(value, '$[0]') FROM json_each($2))`,
    [id, json],
  );
  // El SELECT de proyectos evita un error si lo han borrado mientras se leía la carpeta.
  await db.execute(
    `INSERT INTO proyecto_archivos (proyecto_id, ruta_relativa, nombre, nombre_busqueda, extension, bytes, modificado_en)
     SELECT p.id, json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'),
            json_extract(value, '$[3]'), json_extract(value, '$[4]'), json_extract(value, '$[5]')
     FROM json_each($2), proyectos p WHERE p.id = $1
     ON CONFLICT (proyecto_id, ruta_relativa) DO UPDATE SET bytes = excluded.bytes, modificado_en = excluded.modificado_en`,
    [id, json],
  );
  return { total: filas.length, truncado };
}

let indexado = false;

/** Una vez por sesión, pone al día el índice de todos. Las carpetas que no están se saltan. */
export async function indexarTodos(): Promise<boolean> {
  if (indexado) return false;
  indexado = true;
  for (const p of await listarProyectos()) {
    const c = carpetaDe(p);
    if (c) await indexarProyecto(p.id, c).catch((e) => console.warn(`No se pudo indexar «${p.nombre}»:`, e));
  }
  return true;
}

/** Condición SQL para que el nombre contenga todas las palabras (sin mirar mayúsculas ni tildes). */
function condicionNombre(texto: string): { sql: string; params: string[] } | null {
  const palabras = normalizarTexto(texto).split(/\s+/).filter(Boolean);
  if (!palabras.length) return null;
  return {
    sql: palabras.map((_, i) => `a.nombre_busqueda LIKE $${i + 1} ESCAPE '\\'`).join(" AND "),
    params: palabras.map((p) => `%${p.replace(/[\\%_]/g, "\\$&")}%`),
  };
}

export async function buscarArchivos(texto: string, max = 8): Promise<ArchivoEncontrado[]> {
  const c = condicionNombre(texto);
  if (!c) return [];
  const db = await getDb();
  return db.select<ArchivoEncontrado[]>(
    `SELECT a.proyecto_id, p.nombre AS proyecto_nombre, a.nombre, a.ruta_relativa
     FROM proyecto_archivos a JOIN proyectos p ON p.id = a.proyecto_id
     WHERE ${c.sql} ORDER BY p.estado = 'terminado', a.modificado_en DESC LIMIT ${Math.trunc(max)}`,
    c.params,
  );
}

/** Proyectos con algún archivo que coincide: cuántos y el nombre de uno. */
export async function proyectosConArchivo(texto: string): Promise<Map<number, { n: number; nombre: string }>> {
  const c = condicionNombre(texto);
  if (!c) return new Map();
  const db = await getDb();
  const filas = await db.select<{ proyecto_id: number; n: number; nombre: string }[]>(
    `SELECT a.proyecto_id, COUNT(*) AS n, MIN(a.nombre) AS nombre FROM proyecto_archivos a WHERE ${c.sql} GROUP BY a.proyecto_id`,
    c.params,
  );
  return new Map(filas.map(({ proyecto_id, n, nombre }) => [proyecto_id, { n, nombre }]));
}

// ---------------------------------------------------------------- enlaces

export async function listarEnlaces(proyectoId: number): Promise<Enlace[]> {
  const db = await getDb();
  return db.select<Enlace[]>("SELECT * FROM proyecto_enlaces WHERE proyecto_id = $1 ORDER BY id", [proyectoId]);
}

export async function guardarEnlace(proyectoId: number, d: { titulo: string; url: string; tipo?: TipoEnlace }, id?: number): Promise<void> {
  const url = urlValida(d.url);
  if (!url) throw new Error("Escribe una dirección web, por ejemplo figma.com/file/…");
  const v = [d.titulo.trim() || new URL(url).hostname.replace(/^www\./, ""), url, d.tipo ?? tipoEnlace(url)];
  const db = await getDb();
  if (id) await db.execute("UPDATE proyecto_enlaces SET titulo = $1, url = $2, tipo = $3 WHERE id = $4", [...v, id]);
  else await db.execute("INSERT INTO proyecto_enlaces (titulo, url, tipo, proyecto_id) VALUES ($1, $2, $3, $4)", [...v, proyectoId]);
}

export async function borrarEnlace(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM proyecto_enlaces WHERE id = $1", [id]);
}

// ---------------------------------------------------------------- dinero

/** Pone (o quita, con null) un presupuesto en un proyecto, junto con las facturas que salieron de él. */
export async function asignarPresupuesto(id: number, proyectoId: number | null): Promise<void> {
  const db = await getDb();
  // Las que se pusieron a mano en otro proyecto se quedan donde están.
  await db.execute(
    `UPDATE facturas SET proyecto_id = $1
     WHERE presupuesto_id = $2 AND proyecto_id IS (SELECT proyecto_id FROM presupuestos WHERE id = $2)`,
    [proyectoId, id],
  );
  await db.execute("UPDATE presupuestos SET proyecto_id = $1 WHERE id = $2", [proyectoId, id]);
}

export async function asignarFactura(id: number, proyectoId: number | null): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE facturas SET proyecto_id = $1 WHERE id = $2", [proyectoId, id]);
}

// ---------------------------------------------------------------- ajustes

export interface ListasProyecto {
  tipos: string[];
  /** Subcarpetas con las que nace la carpeta de un proyecto. */
  carpetas: string[];
}

export async function leerListasProyecto(): Promise<ListasProyecto> {
  const db = await getDb();
  const [a] = await db.select<{ tipos_proyecto: string | null; carpetas_proyecto: string | null }[]>(
    "SELECT tipos_proyecto, carpetas_proyecto FROM ajustes WHERE id = 1",
  );
  return {
    tipos: a?.tipos_proyecto ? leerLista(a.tipos_proyecto) : TIPOS_SERIE,
    carpetas: a?.carpetas_proyecto ? leerLista(a.carpetas_proyecto) : CARPETAS_SERIE,
  };
}

export async function guardarListasProyecto(l: ListasProyecto): Promise<void> {
  const error = errorEstructura(l.carpetas);
  if (error) throw new Error(error);
  const db = await getDb();
  await db.execute("UPDATE ajustes SET tipos_proyecto = $1, carpetas_proyecto = $2 WHERE id = 1", [JSON.stringify(l.tipos), JSON.stringify(l.carpetas)]);
}
