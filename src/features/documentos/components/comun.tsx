import { useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { formatFecha, hoyISO } from "../../../lib/format";
import { primeraHojaPng } from "../../../lib/pdf";
import { leerArchivo } from "../../proyectos/carpeta";
import { IconoArchivo } from "../../proyectos/components/comun";
import { extension } from "../../proyectos/logic";
import { CARPETA_DOCUMENTOS, estadoCaducidad, rutaEnCarpeta } from "../logic";
import type { Documento } from "../types";

/** Diálogo de Windows para elegir archivos. Null si se cancela. */
export const elegirDocumentos = () => open({ multiple: true, title: "Documentos para guardar" });

export function Caducidad({ documento: d, prefijo = "" }: { documento: Pick<Documento, "fecha_caducidad" | "avisar_caducidad">; prefijo?: string }) {
  if (!d.fecha_caducidad) return null;
  const pasada = d.fecha_caducidad < hoyISO();
  // Sin aviso (por ejemplo, ya renovado), la fecha es un dato más.
  const estado = d.avisar_caducidad ? estadoCaducidad(d, hoyISO()) : null;
  return (
    <span
      className={`whitespace-nowrap ${
        estado === "caducado" ? "font-medium text-red-600 dark:text-red-400" : estado === "pronto" ? "font-medium text-amber-600 dark:text-amber-400" : ""
      }`}
    >
      {estado === "caducado" ? "Caducado · " : pasada && prefijo ? "Caducó " : prefijo}
      {formatFecha(d.fecha_caducidad)}
    </span>
  );
}

// ---------------------------------------------------------------- miniaturas

const ANCHO = 320;
const MAX_BYTES = 25 * 1024 * 1024;

/** Solo en memoria: no se dejan en el disco más copias de los documentos. */
const cache = new Map<string, Promise<string | null>>();
let cola: Promise<unknown> = Promise.resolve();

async function dibujar(d: Pick<Documento, "ruta" | "mime">): Promise<string | null> {
  const bytes = await leerArchivo(CARPETA_DOCUMENTOS, rutaEnCarpeta(d));
  if (d.mime === "application/pdf") {
    return URL.createObjectURL(new Blob([(await primeraHojaPng(bytes, ANCHO)) as Uint8Array<ArrayBuffer>], { type: "image/png" }));
  }
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: d.mime }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, ANCHO / (img.naturalWidth || ANCHO));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round((img.naturalWidth || ANCHO) * k));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || ANCHO) * k));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.85));
    return blob && URL.createObjectURL(blob);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const tieneMiniatura = (d: Documento) => d.bytes <= MAX_BYTES && (d.mime === "application/pdf" || d.mime.startsWith("image/"));

/** De una en una, para no leer cien PDF a la vez. */
function miniatura(d: Documento): Promise<string | null> {
  let p = cache.get(d.sha256);
  if (!p) {
    p = cola.then(() => dibujar(d)).catch(() => null);
    cola = p;
    cache.set(d.sha256, p);
    // Si falló (por ejemplo, faltaba el archivo), que se pueda volver a intentar.
    p.then((url) => !url && cache.delete(d.sha256));
  }
  return p;
}

export function Miniatura({ documento: d }: { documento: Documento }) {
  const caja = useRef<HTMLSpanElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    if (!tieneMiniatura(d) || !caja.current) return;
    let vigente = true;
    const visto = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        visto.disconnect();
        miniatura(d).then((u) => vigente && setUrl(u));
      },
      { rootMargin: "200px" },
    );
    visto.observe(caja.current);
    return () => {
      vigente = false;
      visto.disconnect();
    };
    // El contenido solo cambia si cambia la huella.
  }, [d.sha256]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <span ref={caja} className="flex h-36 items-center justify-center overflow-hidden bg-zinc-100 dark:bg-zinc-800">
      {url ? (
        <img src={url} alt="" className="h-full w-full object-cover object-top" />
      ) : (
        <span className="flex flex-col items-center gap-1 text-xs font-medium uppercase text-zinc-500 [&_svg]:h-8 [&_svg]:w-8">
          <IconoArchivo entrada={{ nombre: d.nombre_original, carpeta: false }} />
          {extension(d.nombre_original)}
        </span>
      )}
    </span>
  );
}
