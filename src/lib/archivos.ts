/**
 * Archivos de la app en disco: `<datos de la app>/archivos/…`.
 * La base de datos solo guarda la ruta relativa a esa carpeta, siempre con "/".
 * Los permisos de Tauri (capabilities/default.json) limitan el acceso a ella.
 */
import { BaseDirectory, exists, mkdir, readFile, remove, rename, writeFile } from "@tauri-apps/plugin-fs";
import { getDb } from "./db";
import { fechaHoraLocal } from "./format";
import { normalizarTexto } from "./validacion";

const RAIZ = "archivos";
const EN_DATOS = { baseDir: BaseDirectory.AppData };

/** Texto libre → nombre de archivo seguro: "Logo Ñandú (v2)" → "logo-nandu-v2". */
export function slugify(texto: string, max = 40): string {
  const s = normalizarTexto(texto)
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, max)
    .replace(/^-+|-+$/g, "");
  return s || "archivo";
}

/**
 * Ruta dentro de `archivos/` a partir de una relativa. Lanza un error si no es
 * una ruta simple: nada de "..", unidades, rutas absolutas ni barras invertidas.
 */
export function rutaSegura(relativa: string): string {
  const partes = relativa.split("/");
  const valida = partes.every((p) => p !== "" && p !== "." && p !== ".." && !/[\\:*?"<>|]/.test(p) && !/[. ]$/.test(p));
  if (!valida) throw new Error(`Ruta de archivo no válida: «${relativa}».`);
  return [RAIZ, ...partes].join("/");
}

const EXTENSIONES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/svg+xml": "svg" };

export interface Recurso {
  ruta: string;
  sha256: string;
}

export async function sha256(bytes: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Ancho y alto de un PNG (cabecera IHDR), o null si no lo es. */
export function medidasPng(b: Uint8Array): { ancho: number; alto: number } | null {
  if (b.length < 24 || b[0] !== 0x89 || b[1] !== 0x50 || b[2] !== 0x4e || b[3] !== 0x47) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { ancho: v.getUint32(16), alto: v.getUint32(20) };
}

/** Escribe un archivo en `archivos/`: primero en un temporal y luego se renombra, para no dejarlo a medias. */
export async function escribirArchivo(ruta: string, bytes: Uint8Array): Promise<void> {
  const destino = rutaSegura(ruta);
  await mkdir(destino.slice(0, destino.lastIndexOf("/")), { ...EN_DATOS, recursive: true });
  const temporal = `${destino}.${crypto.randomUUID()}.tmp`;
  try {
    await writeFile(temporal, bytes, EN_DATOS);
    await rename(temporal, destino, { oldPathBaseDir: BaseDirectory.AppData, newPathBaseDir: BaseDirectory.AppData });
  } catch (e) {
    await remove(temporal, EN_DATOS).catch(() => {});
    throw e;
  }
}

/** Borra un archivo de `archivos/`. No falla si ya no está. */
export async function borrarArchivo(ruta: string): Promise<void> {
  const destino = rutaSegura(ruta);
  if (await exists(destino, EN_DATOS)) await remove(destino, EN_DATOS);
}

/**
 * Guarda una imagen en `archivos/recursos/` y la registra. El nombre incluye su
 * huella, así que guardar dos veces la misma imagen no la duplica. Si falla la
 * base de datos, se borra el archivo.
 */
export async function guardarRecurso(bytes: Uint8Array, nombre: string, mime: string): Promise<Recurso> {
  const ext = EXTENSIONES[mime];
  if (!ext) throw new Error("Formato de imagen no admitido. Usa PNG, JPG o SVG.");
  const huella = await sha256(bytes);
  const db = await getDb();
  const [previo] = await db.select<Recurso[]>("SELECT ruta, sha256 FROM recursos WHERE sha256 = $1 LIMIT 1", [huella]);
  const ruta = previo?.ruta ?? `recursos/${huella.slice(0, 16)}-${slugify(nombre.replace(/\.[^.]+$/, ""))}.${ext}`;
  const destino = rutaSegura(ruta);

  const yaEstaba = await exists(destino, EN_DATOS);
  if (!yaEstaba) await escribirArchivo(ruta, bytes);
  if (!previo) {
    const m = medidasPng(bytes);
    try {
      await db.execute(
        `INSERT INTO recursos (ruta, nombre_original, mime, bytes, sha256, ancho_px, alto_px, creado_en)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (ruta) DO NOTHING`,
        [ruta, nombre, mime, bytes.length, huella, m?.ancho ?? null, m?.alto ?? null, fechaHoraLocal()],
      );
    } catch (e) {
      if (!yaEstaba) await remove(destino, EN_DATOS).catch(() => {});
      throw e;
    }
  }
  return { ruta, sha256: huella };
}

const MIMES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", svg: "image/svg+xml" };

/** Lee una imagen de `archivos/` como data URL. Devuelve null si el archivo ya no está. */
export async function leerImagen(ruta: string): Promise<string | null> {
  const origen = rutaSegura(ruta);
  if (!(await exists(origen, EN_DATOS))) return null;
  return aDataUrl(await readFile(origen, EN_DATOS), MIMES[ruta.split(".").pop()!.toLowerCase()] ?? "image/png");
}

export function aDataUrl(bytes: Uint8Array, mime: string): string {
  let binario = "";
  const TROZO = 0x8000;
  for (let i = 0; i < bytes.length; i += TROZO) binario += String.fromCharCode(...bytes.subarray(i, i + TROZO));
  return `data:${mime};base64,${btoa(binario)}`;
}

export function desdeDataUrl(url: string): { bytes: Uint8Array; mime: string } {
  const m = /^data:([^;,]+);base64,(.*)$/s.exec(url);
  if (!m) throw new Error("La imagen no se puede leer.");
  return { mime: m[1], bytes: Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)) };
}
