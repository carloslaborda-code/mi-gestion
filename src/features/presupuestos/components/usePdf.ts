import { useEffect, useState } from "react";
import { mensajeError } from "../../../components/ui";
import type { DatosPresupuesto } from "../diseno/contenido";
import type { Diseno } from "../diseno/esquema";

/** Genera el PDF cada vez que cambian los datos o el diseño, con una pausa para no hacerlo en cada tecla. */
export function usePdf(datos: DatosPresupuesto | null, diseno: Diseno | null, pausa = 0) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!datos || !diseno) return;
    let vigente = true;
    const t = window.setTimeout(async () => {
      try {
        const { generarPdf } = await import("../pdf/exportar");
        const b = await generarPdf(datos, diseno);
        if (!vigente) return;
        setBytes(b);
        setError(null);
      } catch (e) {
        if (vigente) setError(mensajeError(e));
      }
    }, pausa);
    return () => {
      vigente = false;
      window.clearTimeout(t);
    };
  }, [datos, diseno, pausa]);

  return { bytes, error };
}
