/**
 * Atajos globales.
 *  - Ctrl+K: abre el buscador (lo gestiona el Layout).
 *  - Ctrl+N: "crear" en la sección actual. El Layout emite un evento y cada
 *    página decide qué crear con `useAtajoNuevo`.
 */
import { useEffect, useRef } from "react";

const EVENTO_NUEVO = "atajo:nuevo";

export function emitirNuevo() {
  window.dispatchEvent(new Event(EVENTO_NUEVO));
}

/** Ejecuta `accion` al pulsar Ctrl+N mientras el componente esté montado. */
export function useAtajoNuevo(accion: () => void) {
  const ref = useRef(accion);
  ref.current = accion;
  useEffect(() => {
    const h = () => ref.current();
    window.addEventListener(EVENTO_NUEVO, h);
    return () => window.removeEventListener(EVENTO_NUEVO, h);
  }, []);
}
