import { useRef, type ReactNode } from "react";
import { IMAGENES_ADMITIDAS } from "../../../lib/imagen";

/** Botón que abre el selector de archivos de imagen. */
export function ElegirImagen({ onElegir, className, disabled, children }: { onElegir: (f: File) => void; className: string; disabled?: boolean; children: ReactNode }) {
  const campo = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" disabled={disabled} className={className} onClick={() => campo.current?.click()}>
        {children}
      </button>
      <input
        ref={campo}
        type="file"
        accept={IMAGENES_ADMITIDAS}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onElegir(f);
        }}
      />
    </>
  );
}
