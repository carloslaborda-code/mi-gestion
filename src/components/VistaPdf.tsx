/** Muestra un PDF dentro de la app, dibujado con pdf.js (no depende del visor de Windows). */
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import trabajador from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

async function abrir(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = trabajador;
  // pdf.js se queda con el búfer: se le pasa una copia.
  return pdfjs.getDocument({ data: bytes.slice() }).promise;
}

export function VistaPdf({
  bytes,
  maxPaginas = Infinity,
  className = "",
  claseHoja = "",
}: {
  bytes: Uint8Array;
  maxPaginas?: number;
  className?: string;
  claseHoja?: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    let doc: PDFDocumentProxy | null = null;
    (async () => {
      doc = await abrir(bytes);
      const hojas: HTMLCanvasElement[] = [];
      const ancho = Math.max(200, caja.current?.clientWidth ?? 600);
      for (let i = 1; vigente && i <= Math.min(doc.numPages, maxPaginas); i++) {
        const pagina = await doc.getPage(i);
        const escala = (ancho * window.devicePixelRatio) / pagina.getViewport({ scale: 1 }).width;
        const viewport = pagina.getViewport({ scale: escala });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.className = `block w-full ${claseHoja}`;
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", `Página ${i} de ${doc.numPages}`);
        await pagina.render({ canvas, viewport }).promise;
        hojas.push(canvas);
      }
      // Se cambian todas a la vez para que la vista no parpadee al editar.
      if (vigente) {
        caja.current?.replaceChildren(...hojas);
        setError(null);
      }
    })()
      .catch((e) => vigente && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => doc?.loadingTask.destroy());
    return () => {
      vigente = false;
    };
  }, [bytes, maxPaginas, claseHoja]);

  return (
    <>
      {error && <p className="p-4 text-sm text-red-600 dark:text-red-400">No se pudo mostrar el PDF: {error}</p>}
      <div ref={caja} className={className} />
    </>
  );
}
