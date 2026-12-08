import { useEffect, useState } from "react";
import { Input } from "../../../components/ui";

const HEX = /^#?([0-9a-f]{6})$/i;

/** Muestra de color y campo hexadecimal. Solo avisa del cambio cuando el color es válido. */
export function SelectorColor({ etiqueta, valor, onCambio }: { etiqueta: string; valor: string; onCambio: (hex: string) => void }) {
  const [texto, setTexto] = useState(valor);
  useEffect(() => setTexto(valor), [valor]);
  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">{etiqueta}</span>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={valor}
          onChange={(e) => onCambio(e.target.value)}
          aria-label={`${etiqueta}: elegir color`}
          className="h-9 w-9 shrink-0 cursor-pointer rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
        />
        <Input
          value={texto}
          invalido={!HEX.test(texto.trim())}
          onChange={(e) => {
            setTexto(e.target.value);
            const m = HEX.exec(e.target.value.trim());
            if (m) onCambio(`#${m[1].toLowerCase()}`);
          }}
          onBlur={() => setTexto(valor)}
          aria-label={`${etiqueta}: código hexadecimal`}
          className="!px-2 font-mono text-xs"
        />
      </div>
    </div>
  );
}
