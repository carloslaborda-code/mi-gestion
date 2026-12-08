import { useEffect, useState } from "react";
import type { DatosPresupuesto } from "../../diseno/contenido";
import type { Diseno } from "../../diseno/esquema";
import type { ImagenesPdf } from "../../diseno/pintar";
import { cargarImagenes } from "../../pdf/imagenes";

const VACIAS: ImagenesPdf = { logo: null, logoBlanco: null, portada: null, recursos: {} };

/** Las imágenes del diseño. Solo se vuelven a leer si cambia cuáles son, no al moverlas. */
export function useImagenes(diseno: Diseno, datos: DatosPresupuesto): ImagenesPdf {
  const [imagenes, setImagenes] = useState<ImagenesPdf>({ ...VACIAS, logo: datos.emisor.logo });
  const elementos = Object.values(diseno.paginas).flatMap((p) => p.elementos);
  const clave = JSON.stringify([
    ...new Set(elementos.flatMap((e) => (e.tipo === "imagen" && e.props.ruta ? [e.props.ruta] : e.tipo === "logo" && e.props.blanco ? ["(logo blanco)"] : []))),
  ]);
  useEffect(() => {
    let vigente = true;
    cargarImagenes(diseno, datos)
      .then((i) => vigente && setImagenes(i))
      .catch((e) => console.error("No se pudieron leer las imágenes:", e));
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, datos]);
  return imagenes;
}
