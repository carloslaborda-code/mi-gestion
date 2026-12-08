/** Leer PDF con pdf.js. Se carga solo cuando hace falta. */
import type { PDFDocumentProxy } from "pdfjs-dist";
import trabajador from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

/** Al terminar hay que llamar a `doc.loadingTask.destroy()`. */
export async function abrirPdf(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = trabajador;
  // pdf.js se queda con el búfer: se le pasa una copia.
  return pdfjs.getDocument({ data: bytes.slice() }).promise;
}

/** Dibuja una hoja (desde 1) con el ancho en píxeles que se pida. */
export async function dibujarHoja(doc: PDFDocumentProxy, numero: number, ancho: number): Promise<HTMLCanvasElement> {
  const pagina = await doc.getPage(numero);
  const viewport = pagina.getViewport({ scale: ancho / pagina.getViewport({ scale: 1 }).width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await pagina.render({ canvas, viewport }).promise;
  return canvas;
}

/** La primera hoja, en PNG. */
export async function primeraHojaPng(bytes: Uint8Array, ancho: number): Promise<Uint8Array> {
  const doc = await abrirPdf(bytes);
  try {
    const canvas = await dibujarHoja(doc, 1, ancho);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    if (!blob) throw new Error("No se pudo crear la miniatura.");
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    doc.loadingTask.destroy();
  }
}
