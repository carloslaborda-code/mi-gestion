import type { ReactNode } from "react";
import { Construction } from "lucide-react";

export function PageHeader({
  titulo,
  descripcion,
  acciones,
}: {
  titulo: string;
  descripcion?: string;
  acciones?: ReactNode;
}) {
  return (
    <header className="mb-6 flex items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {descripcion && <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{descripcion}</p>}
      </div>
      {acciones && <div className="flex gap-2">{acciones}</div>}
    </header>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 ${className}`}
    >
      {children}
    </section>
  );
}

/** Marcador para secciones que se construyen en fases posteriores. */
export function EnConstruccion({ fase, texto }: { fase: number; texto: string }) {
  return (
    <Card className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <Construction className="h-10 w-10 text-zinc-400" />
      <p className="font-medium">Disponible en la fase {fase}</p>
      <p className="max-w-md text-sm text-zinc-500 dark:text-zinc-400">{texto}</p>
    </Card>
  );
}

export { Button } from "./Button";
export { Field, Input, Select, Textarea } from "./Field";
export { Modal } from "./Modal";
export { FeedbackProvider, mensajeError, useAviso, useConfirmar } from "./feedback";
