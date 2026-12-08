import { useCallback } from "react";
import { mensajeError, useAviso, useConfirmar } from "../../../components/ui";
import { abrirArchivo } from "../carpeta";
import { esEjecutable, extension } from "../logic";
import type { Carpeta } from "../types";

/** Abre un archivo con su programa. Pregunta antes si Windows lo ejecutaría. */
export function useAbrirArchivo() {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  return useCallback(
    async (carpeta: Carpeta, ruta: string) => {
      const nombre = ruta.slice(ruta.lastIndexOf("/") + 1);
      if (
        esEjecutable(nombre) &&
        !(await confirmar({
          titulo: "Abrir un programa",
          mensaje: `Windows puede ejecutar «${nombre}» en lugar de enseñarlo, porque es un .${extension(nombre)}. Ábrelo solo si sabes de dónde viene.`,
          confirmar: "Abrir",
        }))
      )
        return;
      await abrirArchivo(carpeta, ruta).catch((e) => avisar(mensajeError(e), "error"));
    },
    [avisar, confirmar],
  );
}
