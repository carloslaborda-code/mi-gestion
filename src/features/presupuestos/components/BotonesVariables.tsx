import type { RefObject } from "react";
import { VARIABLES } from "../diseno/contenido";

type Clave = (typeof VARIABLES)[number]["clave"];

/** Botones que insertan `{variable}` donde está el cursor del campo. */
export function BotonesVariables({
  campo,
  valor,
  onCambio,
  solo,
}: {
  campo: RefObject<HTMLTextAreaElement | null>;
  valor: string;
  onCambio: (texto: string) => void;
  /** Para ofrecer solo algunas. */
  solo?: Clave[];
}) {
  const insertar = (clave: Clave) => {
    const c = campo.current;
    const [a, b] = c ? [c.selectionStart, c.selectionEnd] : [valor.length, valor.length];
    onCambio(`${valor.slice(0, a)}{${clave}}${valor.slice(b)}`);
    requestAnimationFrame(() => {
      c?.focus();
      c?.setSelectionRange(a + clave.length + 2, a + clave.length + 2);
    });
  };
  return (
    <div className="mt-2 flex flex-wrap gap-1">
      {VARIABLES.filter((v) => !solo || solo.includes(v.clave)).map((v) => (
        <button
          key={v.clave}
          type="button"
          title={`Insertar: ${v.descripcion}`}
          onClick={() => insertar(v.clave)}
          className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] hover:bg-marca-100 dark:bg-zinc-800 dark:hover:bg-marca-700"
        >
          {`{${v.clave}}`}
        </button>
      ))}
    </div>
  );
}
