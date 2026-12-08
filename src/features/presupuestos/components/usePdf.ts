import { useEffect, useState } from "react";
import { mensajeError } from "../../../components/ui";
import type { DatosPresupuesto } from "../diseno/contenido";
import type { Diseno } from "../diseno/esquema";

/** Genera el PDF de un presupuesto, y otra vez si cambian los datos o el diseño. */
export function usePdf(datos: DatosPresupuesto, diseno: Diseno) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    (async () => {
      try {
        const { generarPdf } = await import("../pdf/exportar");
        const b = await generarPdf(datos, diseno);
        if (!vigente) return;
        setBytes(b);
        setError(null);
      } catch (e) {
        if (vigente) setError(mensajeError(e));
      }
    })();
    return () => {
      vigente = false;
    };
  }, [datos, diseno]);

  return { bytes, error };
}
