import { useCallback, useEffect, useRef, useState } from "react";
import { mensajeError, useAviso } from "../../../../components/ui";

export type EstadoGuardado = { tipo: "guardado" | "guardando" } | { tipo: "error"; mensaje: string };

/**
 * Guarda `valor` poco después de cada cambio, de uno en uno y en orden. También al
 * salir de la pantalla. `valor` debe conservar su identidad mientras no cambie.
 */
export function useAutoguardado<T>(valor: T, guardar: (v: T) => Promise<void>, pausa = 500) {
  const avisar = useAviso();
  const [estado, setEstado] = useState<EstadoGuardado>({ tipo: "guardado" });
  const actual = useRef(valor);
  const guardado = useRef<T | null>(valor);
  const fn = useRef(guardar);
  const cola = useRef<Promise<boolean>>(Promise.resolve(true));
  actual.current = valor;
  fn.current = guardar;

  /** Guarda ya lo pendiente. Devuelve false si lo último no se pudo guardar. */
  const volcar = useCallback((): Promise<boolean> => {
    const v = actual.current;
    if (v === guardado.current) return cola.current;
    guardado.current = v;
    cola.current = cola.current.then(async () => {
      try {
        await fn.current(v);
        if (actual.current === v) setEstado({ tipo: "guardado" });
        return true;
      } catch (e) {
        if (guardado.current === v) guardado.current = null; // se reintenta con el siguiente cambio
        setEstado({ tipo: "error", mensaje: mensajeError(e) });
        return false;
      }
    });
    return cola.current;
  }, []);

  useEffect(() => {
    if (valor === guardado.current) return;
    setEstado({ tipo: "guardando" });
    const t = window.setTimeout(volcar, pausa);
    return () => window.clearTimeout(t);
  }, [valor, volcar, pausa]);

  useEffect(() => {
    // El ratón sale de la página justo antes de cerrar la ventana con la X.
    const raiz = document.documentElement;
    raiz.addEventListener("mouseleave", volcar);
    window.addEventListener("beforeunload", volcar);
    return () => {
      raiz.removeEventListener("mouseleave", volcar);
      window.removeEventListener("beforeunload", volcar);
      volcar().then((ok) => !ok && avisar("No se pudieron guardar los últimos cambios de la plantilla", "error"));
    };
  }, [volcar, avisar]);

  return { estado, volcar };
}
