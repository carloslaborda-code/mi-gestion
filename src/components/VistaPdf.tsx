/** Muestra un PDF dentro de la app, dibujado con pdf.js (no depende del visor de Windows). */
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { abrirPdf, dibujarHoja } from "../lib/pdf";

export function VistaPdf({
  bytes,
  className = "",
  claseHoja = "",
}: {
  bytes: Uint8Array;
  className?: string;
  claseHoja?: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    let doc: PDFDocumentProxy | null = null;
    (async () => {
      doc = await abrirPdf(bytes);
      const hojas: HTMLCanvasElement[] = [];
      const ancho = Math.max(200, caja.current?.clientWidth ?? 600);
      for (let i = 1; vigente && i <= doc.numPages; i++) {
        const canvas = await dibujarHoja(doc, i, ancho * window.devicePixelRatio);
        canvas.className = `block w-full ${claseHoja}`;
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", `Página ${i} de ${doc.numPages}`);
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
  }, [bytes, claseHoja]);

  return (
    <>
      {error && <p className="p-4 text-sm text-red-600 dark:text-red-400">No se pudo mostrar el PDF: {error}</p>}
      <div ref={caja} className={className} />
    </>
  );
}
