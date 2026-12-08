/** Carga de las imágenes que necesita un PDF. */
import { leerImagen } from "../../../lib/archivos";
import type { DatosPresupuesto } from "../diseno/contenido";
import type { Diseno } from "../diseno/esquema";
import type { ImagenesPdf } from "../diseno/pintar";

function cargar(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo leer el logo."));
    img.src = src;
  });
}

/** ¿Tiene transparencia de verdad? Con menos de un 5 % de píxeles transparentes, no sirve de silueta. */
export function esSilueta(rgba: Uint8ClampedArray): boolean {
  let transparentes = 0;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 32) transparentes++;
  return transparentes / (rgba.length / 4) >= 0.05;
}

/** Logo en blanco para ponerlo sobre un color. Null si tiene el fondo opaco. */
async function siluetaBlanca(logo: string): Promise<string | null> {
  const img = await cargar(logo);
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  if (!esSilueta(g.getImageData(0, 0, canvas.width, canvas.height).data)) return null;
  g.globalCompositeOperation = "source-in";
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/png");
}

let ultima: { logo: string; blanco: Promise<string | null> } | null = null;

export async function cargarImagenes(diseno: Diseno, { presupuesto, emisor }: DatosPresupuesto): Promise<ImagenesPdf> {
  const elementos = Object.values(diseno.paginas).flatMap((p) => p.elementos);
  const recursos: Record<string, string> = {};
  for (const e of elementos) {
    if (e.tipo !== "imagen" || !e.props.ruta || recursos[e.props.ruta]) continue;
    const url = await leerImagen(e.props.ruta);
    if (url) recursos[e.props.ruta] = url;
  }
  const logo = emisor.logo;
  if (logo && ultima?.logo !== logo) ultima = { logo, blanco: siluetaBlanca(logo).catch(() => null) };
  return {
    logo,
    logoBlanco: logo && elementos.some((e) => e.tipo === "logo" && e.props.blanco) ? await ultima!.blanco : null,
    portada: presupuesto.portada_imagen_ruta ? await leerImagen(presupuesto.portada_imagen_ruta) : null,
    recursos,
  };
}
