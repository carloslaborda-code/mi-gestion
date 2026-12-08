import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { VistaPdf } from "../../../components/VistaPdf";
import { Button, Modal, mensajeError } from "../../../components/ui";
import { leerArchivo } from "../carpeta";
import { mimeVistaPrevia, unirRuta } from "../logic";
import type { Carpeta } from "../types";

/** Contenido de una imagen o un PDF. */
export function ContenidoArchivo({ carpeta, ruta }: { carpeta: Carpeta; ruta: string }) {
  const [pdf, setPdf] = useState<Uint8Array | null>(null);
  const [imagen, setImagen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { modo, ruta: raiz } = carpeta;

  useEffect(() => {
    let vigente = true;
    let url: string | null = null;
    setPdf(null);
    setImagen(null);
    setError(null);
    const mime = mimeVistaPrevia(ruta);
    leerArchivo({ modo, ruta: raiz }, ruta)
      .then((bytes) => {
        if (!vigente) return;
        if (mime === "application/pdf") setPdf(bytes);
        else setImagen((url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime ?? "" }))));
      })
      .catch((e) => vigente && setError(mensajeError(e)));
    return () => {
      vigente = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [modo, raiz, ruta]);

  return (
    <div className="flex max-h-[70vh] min-h-48 justify-center overflow-auto rounded-lg bg-zinc-100 p-3 dark:bg-zinc-800">
      {error ? (
        <p className="self-center text-center text-sm text-zinc-500">{error}</p>
      ) : pdf ? (
        <div className="w-full max-w-3xl">
          <VistaPdf bytes={pdf} className="space-y-3" claseHoja="shadow" />
        </div>
      ) : imagen ? (
        <img
          src={imagen}
          alt={ruta.slice(ruta.lastIndexOf("/") + 1)}
          onError={() => setError("No se pudo mostrar la imagen. Ábrela con su programa.")}
          className="m-auto max-h-[66vh] max-w-full object-contain"
        />
      ) : (
        <p className="self-center text-sm text-zinc-500">Cargando…</p>
      )}
    </div>
  );
}

/** Imagen o PDF de la carpeta del proyecto, dentro de la app. */
export function VistaPreviaArchivo({
  carpeta,
  ruta,
  nombre,
  onAbrir,
  onCerrar,
}: {
  carpeta: Carpeta;
  /** Subcarpeta en la que está. */
  ruta: string;
  nombre: string;
  onAbrir: () => void;
  onCerrar: () => void;
}) {
  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={nombre}
      ancho="xl"
      pie={
        <>
          <Button onClick={onCerrar}>Cerrar</Button>
          <Button variante="primario" icono={ExternalLink} onClick={onAbrir}>
            Abrir con su programa
          </Button>
        </>
      }
    >
      <ContenidoArchivo carpeta={carpeta} ruta={unirRuta(ruta, nombre)} />
    </Modal>
  );
}
