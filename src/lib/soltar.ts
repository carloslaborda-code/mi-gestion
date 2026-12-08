/** Archivos arrastrados desde Windows a la ventana. */
import { useEffect, useRef } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { hayModalAbierto } from "../components/ui/Modal";

/**
 * `onSobre` recibe el elemento bajo el puntero mientras se arrastra, o null al salir.
 * Con un cuadro abierto no se acepta nada.
 */
export function useSoltarArchivos({
  activo = true,
  onSobre,
  onSoltar,
}: {
  activo?: boolean;
  onSobre: (bajo: Element | null) => void;
  onSoltar: (rutas: string[], bajo: Element) => void;
}) {
  const ref = useRef({ onSobre, onSoltar });
  ref.current = { onSobre, onSoltar };
  useEffect(() => {
    if (!activo) return;
    const bajo = (p: { x: number; y: number }) => {
      const k = window.devicePixelRatio;
      return document.elementFromPoint(p.x / k, p.y / k) ?? document.body;
    };
    let fin = false;
    let dejar: (() => void) | undefined;
    getCurrentWebview()
      .onDragDropEvent(({ payload: p }) => {
        if (fin) return;
        if (p.type === "leave" || hayModalAbierto()) ref.current.onSobre(null);
        else if (p.type === "drop") {
          ref.current.onSobre(null);
          if (p.paths.length) ref.current.onSoltar(p.paths, bajo(p.position));
        } else ref.current.onSobre(bajo(p.position));
      })
      .then((f) => {
        if (fin) f();
        else dejar = f;
      })
      .catch((e) => console.error("No se pueden recibir archivos arrastrados:", e));
    return () => {
      fin = true;
      dejar?.();
    };
  }, [activo]);
}
