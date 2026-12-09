import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

const BASE =
  "rounded-lg border bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none transition-colors placeholder:text-zinc-400 focus:border-marca-500 focus:ring-2 focus:ring-marca-500/20 dark:bg-zinc-900 dark:text-zinc-100";
const BORDE_OK = "border-zinc-300 dark:border-zinc-700";
const BORDE_ERROR = "border-red-500 dark:border-red-500";

function clases(error: boolean | undefined, extra = "") {
  // Un ancho propio sustituye al completo: juntos ganaría `w-full`.
  return `${/(^|\s)!?w-/.test(extra) ? "" : "w-full "}${BASE} ${error ? BORDE_ERROR : BORDE_OK} ${extra}`;
}

export function Field({
  etiqueta,
  error,
  ayuda,
  children,
  className = "",
}: {
  etiqueta: string;
  error?: string;
  ayuda?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">{etiqueta}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{error}</span>
      ) : ayuda ? (
        <span className="mt-1 block text-xs text-zinc-500">{ayuda}</span>
      ) : null}
    </label>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { invalido?: boolean };
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ invalido, className, ...p }, ref) {
  return <input ref={ref} {...p} className={clases(invalido, className)} />;
});

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { invalido?: boolean };
export function Select({ invalido, className, ...p }: SelectProps) {
  return <select {...p} className={clases(invalido, className)} />;
}

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { invalido?: boolean };
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ invalido, className, ...p }, ref) {
  return <textarea ref={ref} rows={3} {...p} className={clases(invalido, className)} />;
});
