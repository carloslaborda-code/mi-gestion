/**
 * Miniaturas de las plantillas: un PNG pequeño en `archivos/miniaturas/`. Su nombre lleva
 * la huella de lo que se ve, así que solo se rehacen si cambian el diseño o tus datos.
 */
import { aDataUrl, borrarArchivo, escribirArchivo, leerImagen, sha256 } from "../../../lib/archivos";
import { getDb } from "../../../lib/db";
import type { DatosEmisor } from "../../ajustes/datos";
import { presupuestoEjemplo } from "./ejemplo";
import type { Diseno } from "./esquema";

/** Súbelo si cambia la forma de pintar, para rehacer las guardadas. */
const VERSION = 1;
const ANCHO_PX = 480;

export async function rutaMiniatura(id: number, diseno: Diseno, emisor: DatosEmisor): Promise<string> {
  const huella = await sha256(new TextEncoder().encode(JSON.stringify([VERSION, diseno, emisor])));
  return `miniaturas/${id}-${huella.slice(0, 16)}.png`;
}

async function generar(diseno: Diseno, emisor: DatosEmisor): Promise<Uint8Array> {
  const [{ generarPdf }, { primeraHojaPng }] = await Promise.all([import("../pdf/exportar"), import("../../../lib/pdf")]);
  return primeraHojaPng(await generarPdf(presupuestoEjemplo(emisor), diseno), ANCHO_PX);
}

async function obtener(id: number, ruta: string, crear: () => Promise<Uint8Array>): Promise<string> {
  const db = await getDb();
  const [fila] = await db.select<{ miniatura_ruta: string | null }[]>("SELECT miniatura_ruta FROM plantillas_presupuesto WHERE id = $1", [id]);
  const anterior = fila?.miniatura_ruta ?? null;
  if (anterior === ruta) {
    const guardada = await leerImagen(ruta);
    if (guardada) return guardada;
  }
  const png = await crear();
  // Que no se pueda guardar no impide enseñarla: se volverá a intentar otro día.
  try {
    await escribirArchivo(ruta, png);
    await db.execute("UPDATE plantillas_presupuesto SET miniatura_ruta = $1 WHERE id = $2", [ruta, id]);
    if (anterior && anterior !== ruta) await borrarArchivo(anterior);
  } catch (e) {
    console.error("No se pudo guardar la miniatura:", e);
  }
  return aDataUrl(png, "image/png");
}

/** La última de cada plantilla, para no leer el disco ni generarla dos veces a la vez. */
const enMemoria = new Map<number, { ruta: string; url: Promise<string> }>();

/** Miniatura de una plantilla, como data URL. */
export async function miniaturaDe(id: number, diseno: Diseno, emisor: DatosEmisor, crear = () => generar(diseno, emisor)): Promise<string> {
  const ruta = await rutaMiniatura(id, diseno, emisor);
  const previa = enMemoria.get(id);
  if (previa?.ruta === ruta) return previa.url;
  const url = obtener(id, ruta, crear);
  enMemoria.set(id, { ruta, url });
  url.catch(() => enMemoria.get(id)?.url === url && enMemoria.delete(id));
  return url;
}
