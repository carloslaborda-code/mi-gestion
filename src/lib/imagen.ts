/** Prepara las imágenes que elige el usuario: las reduce y las pasa a PNG o JPG, que es lo que admite el PDF. */

export interface ImagenLista {
  bytes: Uint8Array;
  mime: "image/png" | "image/jpeg";
  ancho: number;
  alto: number;
}

/** A partir de este peso, una imagen sin transparencia se guarda en JPG. */
const PNG_MAX_BYTES = 1_000_000;

/**
 * Se vuelve a codificar siempre: así se aplica la orientación de las fotos de móvil
 * y se quitan sus metadatos (ubicación). Los SVG se pasan a píxeles al tamaño máximo.
 */
export async function prepararImagen(archivo: File, maxAncho: number, maxAlto: number): Promise<ImagenLista> {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new Error("No se pudo leer la imagen. Usa PNG, JPG, WebP o SVG.");
    });
    const [w, h] = [img.naturalWidth || 300, img.naturalHeight || 150];
    const cabe = Math.min(maxAncho / w, maxAlto / h);
    const escala = archivo.type === "image/svg+xml" ? cabe : Math.min(1, cabe);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * escala));
    canvas.height = Math.max(1, Math.round(h * escala));
    const g = canvas.getContext("2d")!;
    g.drawImage(img, 0, 0, canvas.width, canvas.height);

    const codificar = (mime: ImagenLista["mime"]) =>
      new Promise<Blob>((ok, mal) => canvas.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo preparar la imagen."))), mime, 0.9));
    const opaca = () => {
      const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return false;
      return true;
    };
    let mime: ImagenLista["mime"] = archivo.type === "image/jpeg" ? "image/jpeg" : "image/png";
    let blob = await codificar(mime);
    if (mime === "image/png" && blob.size > PNG_MAX_BYTES && opaca()) {
      mime = "image/jpeg";
      blob = await codificar(mime);
    }
    return { bytes: new Uint8Array(await blob.arrayBuffer()), mime, ancho: canvas.width, alto: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const IMAGENES_ADMITIDAS = "image/png,image/jpeg,image/svg+xml,image/webp";
