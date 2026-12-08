/** Lógica de proyectos sin UI, disco ni base de datos. */
import { sumarDias } from "../../lib/format";
import { normalizarTexto, normalizarUrl } from "../../lib/validacion";
import type { Factura } from "../facturas/types";
import type { Carpeta, Entrada, EstadoProyecto, Proyecto, ProyectoConCuentas, ProyectoDatos, TipoEnlace } from "./types";

export const TIPOS_SERIE = ["Web", "Diseño", "App", "Vídeo", "3D", "Interno", "Otro"];
export const CARPETAS_SERIE = ["01 Brief y documentación", "02 Diseño", "03 Desarrollo", "04 Entregables", "05 Facturación"];

/** Lista de textos guardada en JSON. Si no vale, queda vacía. */
export function leerLista(json: string | null): string[] {
  try {
    const l: unknown = JSON.parse(json ?? "[]");
    return Array.isArray(l) ? l.filter((x): x is string => typeof x === "string" && x !== "") : [];
  } catch {
    return [];
  }
}

/** Trozos sin espacios sobrantes, vacíos ni repetidos (sin mirar mayúsculas ni tildes). */
export function trocear(texto: string, separador: RegExp): string[] {
  const vistos = new Set<string>();
  return texto
    .split(separador)
    .map((t) => t.trim())
    .filter((t) => {
      const n = normalizarTexto(t);
      if (!n || vistos.has(n)) return false;
      vistos.add(n);
      return true;
    });
}

/** Igual que `comprobar_nombre` en Rust, para avisar antes de intentarlo. */
export function errorNombreArchivo(nombre: string): string | null {
  if (!nombre.trim()) return "Escribe un nombre.";
  // eslint-disable-next-line no-control-regex
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(nombre)) return 'No puede llevar \\ / : * ? " < > |';
  if (/^ |[. ]$/.test(nombre)) return "No puede empezar por espacio ni acabar en punto o espacio.";
  if (/^(con|prn|aux|nul|com\d|lpt\d)\s*(\.|$)/i.test(nombre)) return "Windows reserva ese nombre.";
  return nombre.length > 200 ? "Es demasiado largo." : null;
}

/** Primer error de la estructura de carpetas (cada línea puede llevar subcarpetas con "/"). */
export function errorEstructura(carpetas: string[]): string | null {
  for (const c of carpetas) {
    const e = c.split("/").map(errorNombreArchivo).find(Boolean);
    if (e) return `«${c}»: ${e}`;
  }
  return null;
}

export type ErroresProyecto = Partial<Record<"nombre" | "fecha_entrega", string>>;

export function validarProyecto(d: Pick<ProyectoDatos, "nombre" | "fecha_inicio" | "fecha_entrega">): ErroresProyecto {
  const e: ErroresProyecto = {};
  if (!d.nombre.trim()) e.nombre = "Pon un nombre al proyecto.";
  if (d.fecha_inicio && d.fecha_entrega && d.fecha_entrega < d.fecha_inicio) e.fecha_entrega = "Es anterior al inicio.";
  return e;
}

export function carpetaDe(p: Pick<Proyecto, "carpeta_modo" | "carpeta_ruta">): Carpeta | null {
  return p.carpeta_modo && p.carpeta_ruta ? { modo: p.carpeta_modo, ruta: p.carpeta_ruta } : null;
}

/** Cómo va la entrega de un proyecto activo. */
export function avisoEntrega(p: Pick<Proyecto, "estado" | "fecha_entrega">, hoy: string): "pasada" | "pronto" | null {
  if (p.estado !== "activo" || !p.fecha_entrega) return null;
  return p.fecha_entrega < hoy ? "pasada" : p.fecha_entrega <= sumarDias(hoy, 7) ? "pronto" : null;
}

export interface FiltrosProyecto {
  texto: string;
  /** "abiertos" = activos y en pausa. */
  estado: EstadoProyecto | "abiertos" | "todos";
  tipo: string;
  cliente: number | null;
}

export const FILTROS_PROYECTO: FiltrosProyecto = { texto: "", estado: "abiertos", tipo: "", cliente: null };

/** Filtra por estado, tipo y cliente, y por nombre, etiqueta o `conArchivo` (proyectos con un archivo que coincide). */
export function filtrarProyectos(lista: ProyectoConCuentas[], f: FiltrosProyecto, conArchivo: { has(id: number): boolean }): ProyectoConCuentas[] {
  const palabras = normalizarTexto(f.texto).split(/\s+/).filter(Boolean);
  return lista.filter((p) => {
    if (f.estado === "abiertos" ? p.estado === "terminado" : f.estado !== "todos" && p.estado !== f.estado) return false;
    if (f.tipo && p.tipo !== f.tipo) return false;
    if (f.cliente && p.cliente_id !== f.cliente) return false;
    if (!palabras.length || conArchivo.has(p.id)) return true;
    const t = normalizarTexto([p.nombre, p.cliente_nombre, ...leerLista(p.etiquetas)].join(" "));
    return palabras.every((x) => t.includes(x));
  });
}

// ---------------------------------------------------------------- enlaces

/** URL http(s) completa, o null si no lo es. */
export function urlValida(texto: string): string | null {
  const u = normalizarUrl(texto);
  // "ftp://x" y "javascript:x" pasarían a ser "https://ftp://x": no son direcciones web.
  if (!u || /^[a-z][\w+.-]*:(?!\d)/i.test(texto.trim().replace(/^https?:/i, ""))) return null;
  try {
    const { hostname } = new URL(u);
    return hostname.includes(".") || hostname === "localhost" ? u : null;
  } catch {
    return null;
  }
}

export function tipoEnlace(url: string): TipoEnlace {
  const u = urlValida(url);
  if (!u) return "web";
  const h = new URL(u).hostname;
  const es = (dominio: string) => h === dominio || h.endsWith(`.${dominio}`);
  if (es("figma.com")) return "figma";
  if (es("github.com")) return "github";
  if (es("drive.google.com") || es("docs.google.com")) return "drive";
  return "web";
}

// ---------------------------------------------------------------- archivos

/** Extensión en minúsculas y sin punto ("" si no tiene; ".gitignore" no tiene). */
export function extension(nombre: string): string {
  const i = nombre.lastIndexOf(".");
  return i > 0 ? nombre.slice(i + 1).toLowerCase() : "";
}

const CLASES = {
  imagen: ["Imagen", "png jpg jpeg gif webp bmp avif svg ico heic tif tiff raw"],
  pdf: ["PDF", "pdf"],
  documento: ["Documento", "doc docx odt rtf txt md pages"],
  hoja: ["Hoja de cálculo", "xls xlsx ods csv numbers"],
  presentacion: ["Presentación", "ppt pptx odp key"],
  video: ["Vídeo", "mp4 mov mkv avi webm m4v prproj aep drp"],
  audio: ["Audio", "mp3 wav flac ogg m4a aac"],
  tres_d: ["3D", "blend fbx obj stl gltf glb 3ds c4d step stp skp dwg dxf"],
  diseno: ["Diseño", "fig psd ai xd indd sketch afdesign afphoto eps"],
  codigo: ["Código", "html css scss js jsx ts tsx json xml yml yaml php py rs java c cpp h cs sql sh vue svelte"],
  comprimido: ["Comprimido", "zip rar 7z tar gz"],
  fuente: ["Tipografía", "ttf otf woff woff2"],
} as const;
export type ClaseArchivo = keyof typeof CLASES | "carpeta" | "otro";

const POR_EXTENSION = new Map<string, keyof typeof CLASES>();
for (const [clase, [, exts]] of Object.entries(CLASES)) for (const e of exts.split(" ")) POR_EXTENSION.set(e, clase as keyof typeof CLASES);

export function claseArchivo(e: Pick<Entrada, "nombre" | "carpeta">): ClaseArchivo {
  return e.carpeta ? "carpeta" : (POR_EXTENSION.get(extension(e.nombre)) ?? "otro");
}

/** "Imagen PNG", "Carpeta", "Archivo XYZ". */
export function nombreTipo(e: Pick<Entrada, "nombre" | "carpeta">): string {
  const c = claseArchivo(e);
  if (c === "carpeta") return "Carpeta";
  if (c === "pdf") return "PDF";
  return [c === "otro" ? "Archivo" : CLASES[c][0], extension(e.nombre).toUpperCase()].filter(Boolean).join(" ");
}

const MIME_VISTA: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  avif: "image/avif",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  pdf: "application/pdf",
};

/** MIME de lo que se puede ver dentro de la app, o null. */
export function mimeVistaPrevia(nombre: string): string | null {
  return MIME_VISTA[extension(nombre)] ?? null;
}

/** Lo que Windows ejecuta, en lugar de abrirlo, al hacer doble clic. */
export function esEjecutable(nombre: string): boolean {
  return /^(exe|msi|bat|cmd|com|scr|pif|ps1|vbs|vbe|js|jse|wsf|wsh|hta|reg|lnk|url|jar|cpl|msc|appref-ms)$/.test(extension(nombre));
}

/** 1536 → "1,5 KB". */
export function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  let v = b;
  let i = -1;
  do {
    v /= 1024;
    i++;
  } while (v >= 1023.5 && i < 3);
  return `${(v < 10 ? v.toFixed(1) : v.toFixed(0)).replace(".", ",").replace(",0", "")} ${["KB", "MB", "GB", "TB"][i]}`;
}

export type ColumnaArchivos = "nombre" | "tipo" | "bytes" | "modificado";
export interface OrdenArchivos {
  columna: ColumnaArchivos;
  desc: boolean;
}

const natural = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

/** Carpetas siempre primero; a igualdad, por nombre ("2" antes que "10"). */
export function ordenarEntradas(lista: Entrada[], { columna, desc }: OrdenArchivos): Entrada[] {
  const signo = desc ? -1 : 1;
  return [...lista].sort((a, b) => {
    const porNombre = natural.compare(a.nombre, b.nombre);
    if (a.carpeta !== b.carpeta) return a.carpeta ? -1 : 1;
    const c =
      columna === "nombre"
        ? porNombre
        : columna === "tipo"
          ? natural.compare(nombreTipo(a), nombreTipo(b))
          : (a[columna] ?? 0) - (b[columna] ?? 0);
    return c * signo || porNombre;
  });
}

export const unirRuta = (carpeta: string, nombre: string) => (carpeta ? `${carpeta}/${nombre}` : nombre);

/** Carpeta que contiene a `ruta` ("" = la del proyecto). */
export const carpetaPadre = (ruta: string) => (ruta.includes("/") ? ruta.slice(0, ruta.lastIndexOf("/")) : "");

/** "a/b" → [{a}, {a/b}] para las migas de pan. */
export function migas(ruta: string): { nombre: string; ruta: string }[] {
  const partes = ruta ? ruta.split("/") : [];
  return partes.map((nombre, i) => ({ nombre, ruta: partes.slice(0, i + 1).join("/") }));
}

/** Total facturado y cobrado. Los borradores no cuentan. */
export function totalesDinero(facturas: Pick<Factura, "estado" | "total_cent">[]): { facturado: number; cobrado: number } {
  const suma = (l: typeof facturas) => l.reduce((s, f) => s + f.total_cent, 0);
  return { facturado: suma(facturas.filter((f) => f.estado !== "borrador")), cobrado: suma(facturas.filter((f) => f.estado === "cobrada")) };
}
