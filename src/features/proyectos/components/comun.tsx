import {
  Box,
  File,
  FileArchive,
  FileCode,
  FileImage,
  FileMusic,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  GitBranch,
  Globe,
  HardDrive,
  Link as IconoEnlace,
  PenTool,
  Presentation,
  Type,
  type LucideIcon,
} from "lucide-react";
import { open } from "@tauri-apps/plugin-dialog";
import { formatFecha, hoyISO } from "../../../lib/format";
import { etiqueta } from "../../../types";
import { avisoEntrega, claseArchivo, type ClaseArchivo } from "../logic";
import { ESTADOS_PROYECTO, type Entrada, type EstadoProyecto, type Proyecto, type TipoEnlace } from "../types";

const COLOR_ESTADO: Record<EstadoProyecto, string> = {
  activo: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  en_pausa: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  terminado: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
};

export function EstadoProyectoBadge({ estado }: { estado: EstadoProyecto }) {
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${COLOR_ESTADO[estado]}`}>{etiqueta(ESTADOS_PROYECTO, estado)}</span>;
}

export function Entrega({ proyecto, prefijo = "" }: { proyecto: Pick<Proyecto, "estado" | "fecha_entrega">; prefijo?: string }) {
  if (!proyecto.fecha_entrega) return null;
  const aviso = avisoEntrega(proyecto, hoyISO());
  return (
    <span className={aviso === "pasada" ? "font-medium text-red-600 dark:text-red-400" : aviso === "pronto" ? "font-medium text-amber-600 dark:text-amber-400" : ""}>
      {prefijo}
      {formatFecha(proyecto.fecha_entrega)}
      {aviso === "pasada" && " · pasada"}
    </span>
  );
}

export function Etiquetas({ lista }: { lista: string[] }) {
  if (!lista.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {lista.map((e) => (
        <span key={e} className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
          {e}
        </span>
      ))}
    </span>
  );
}

export const ICONO_ENLACE: Record<TipoEnlace, LucideIcon> = { web: Globe, figma: PenTool, github: GitBranch, drive: HardDrive, otro: IconoEnlace };

const ICONO_ARCHIVO: Record<ClaseArchivo, [LucideIcon, string]> = {
  carpeta: [Folder, "fill-amber-200 text-amber-500 dark:fill-amber-500/30"],
  imagen: [FileImage, "text-emerald-500"],
  pdf: [FileText, "text-red-500"],
  documento: [FileText, "text-sky-500"],
  hoja: [FileSpreadsheet, "text-emerald-600"],
  presentacion: [Presentation, "text-orange-500"],
  video: [FileVideo, "text-violet-500"],
  audio: [FileMusic, "text-pink-500"],
  tres_d: [Box, "text-orange-500"],
  diseno: [PenTool, "text-fuchsia-500"],
  codigo: [FileCode, "text-marca-500"],
  comprimido: [FileArchive, "text-yellow-600"],
  fuente: [Type, "text-zinc-500"],
  otro: [File, "text-zinc-400"],
};

export function IconoArchivo({ entrada }: { entrada: Pick<Entrada, "nombre" | "carpeta"> }) {
  const [Icono, color] = ICONO_ARCHIVO[claseArchivo(entrada)];
  return <Icono className={`h-4 w-4 shrink-0 ${color}`} aria-hidden />;
}

/** Diálogo de Windows para elegir una carpeta. Null si se cancela. */
export const elegirCarpeta = () => open({ directory: true, title: "Elige la carpeta del proyecto" });
