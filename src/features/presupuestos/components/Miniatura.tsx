import { useEffect, useMemo, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { mensajeError } from "../../../components/ui";
import type { DatosEmisor } from "../../ajustes/datos";
import { miniaturaDe } from "../diseno/miniaturas";
import type { Plantilla } from "../diseno/plantillas";

/** Primera hoja de una plantilla, con tu marca y datos de ejemplo. */
export function Miniatura({ plantilla, emisor, className = "" }: { plantilla: Plantilla; emisor: DatosEmisor | null; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // El diseño se vuelve a leer en cada recarga: se compara por contenido.
  const json = JSON.stringify(plantilla.diseno);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const diseno = useMemo(() => plantilla.diseno, [json]);

  useEffect(() => {
    if (!diseno || !emisor) return;
    let vigente = true;
    miniaturaDe(plantilla.id, diseno, emisor)
      .then((u) => {
        if (!vigente) return;
        setUrl(u);
        setError(null);
      })
      .catch((e) => vigente && setError(mensajeError(e)));
    return () => {
      vigente = false;
    };
  }, [plantilla.id, diseno, emisor]);

  if (!diseno || error) {
    return (
      <span className={`flex aspect-[210/297] flex-col items-center justify-center gap-2 p-2 text-center text-xs text-zinc-500 ${className}`}>
        <TriangleAlert className="h-5 w-5" />
        {error ?? "Esta plantilla está dañada"}
      </span>
    );
  }
  return url ? (
    <img src={url} alt="" draggable={false} className={`block aspect-[210/297] w-full ${className}`} />
  ) : (
    <span className={`block aspect-[210/297] animate-pulse bg-white/60 dark:bg-zinc-700/40 ${className}`} />
  );
}
