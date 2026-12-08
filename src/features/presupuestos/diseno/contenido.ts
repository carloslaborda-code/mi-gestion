/** Contenido de los elementos (variables y bloques de datos). Lo comparten el PDF y el editor. */
import { formatEuros, formatFecha } from "../../../lib/format";
import { formatTelefono } from "../../../lib/validacion";
import type { DatosEmisor } from "../../ajustes/datos";
import { totalesPresupuesto } from "../calculos";
import { validoHasta } from "../logic";
import type { Linea, Presupuesto } from "../types";

export interface ClientePdf {
  nombre_negocio: string;
  persona_contacto: string | null;
  email: string | null;
  telefono: string | null;
  zona: string | null;
}

export interface DatosPresupuesto {
  presupuesto: Presupuesto;
  lineas: Linea[];
  cliente: ClientePdf;
  emisor: DatosEmisor;
}

export const VARIABLES = [
  { clave: "cliente", descripcion: "Nombre del cliente" },
  { clave: "numero", descripcion: "Número del presupuesto" },
  { clave: "fecha", descripcion: "Fecha" },
  { clave: "validez", descripcion: "Válido hasta" },
  { clave: "total", descripcion: "Importe total" },
  { clave: "contacto", descripcion: "Tu nombre, email y teléfono" },
  { clave: "pie", descripcion: "Pie de los presupuestos (Ajustes)" },
  { clave: "pagina", descripcion: "Número de página" },
  { clave: "paginas", descripcion: "Total de páginas" },
] as const;

export type Valores = Record<(typeof VARIABLES)[number]["clave"], string>;

export function valoresDe({ presupuesto: p, lineas, cliente, emisor }: DatosPresupuesto, pagina = 1, paginas = 1): Valores {
  const t = totalesPresupuesto(lineas, p.retencion_pct, p.iva_pct);
  return {
    cliente: cliente.nombre_negocio,
    numero: p.numero,
    fecha: formatFecha(p.fecha),
    validez: formatFecha(validoHasta(p)),
    total: [
      (t.hayUnico || !t.hayMensual) && formatEuros(t.unico.total_cent),
      t.hayMensual && `${formatEuros(t.mensual.total_cent)}/mes`,
    ]
      .filter(Boolean)
      .join(" + "),
    contacto: [emisor.nombre, emisor.email, formatTelefono(emisor.telefono)].filter(Boolean).join("  ·  "),
    pie: emisor.texto_pie_presupuesto ?? "",
    pagina: String(pagina),
    paginas: String(paginas),
  };
}

/**
 * Sustituye `{variable}`. Lo que no es una variable conocida se deja tal cual.
 * Si una línea solo tenía variables y quedan vacías, la línea desaparece.
 */
export function rellenar(texto: string, valores: Valores): string {
  return texto
    .split("\n")
    .map((linea) => ({ linea, final: linea.replace(/\{(\w+)\}/g, (todo, k) => valores[k as keyof Valores] ?? todo) }))
    .filter(({ linea, final }) => linea === final || final.trim() !== "")
    .map((l) => l.final)
    .join("\n");
}

export interface LineaBloque {
  /** Solo en «Número y fechas»: nombre del dato. */
  etiqueta?: string;
  texto: string;
  fuerte?: boolean;
  suave?: boolean;
}

/** Líneas de los bloques de datos: salen de la app, no se editan en la plantilla. */
export function lineasBloque(tipo: "datosEmisor" | "datosCliente" | "meta", d: DatosPresupuesto): LineaBloque[] {
  const lineas = (...l: (LineaBloque | false)[]) => l.filter((x): x is LineaBloque => !!x && x.texto !== "");
  if (tipo === "meta") {
    return [
      { etiqueta: "Número", texto: d.presupuesto.numero },
      { etiqueta: "Fecha", texto: formatFecha(d.presupuesto.fecha) },
      { etiqueta: "Válido hasta", texto: formatFecha(validoHasta(d.presupuesto)) },
    ];
  }
  if (tipo === "datosCliente") {
    const c = d.cliente;
    return lineas(
      { texto: c.nombre_negocio, fuerte: true },
      { texto: c.persona_contacto ?? "" },
      { texto: c.email ?? "", suave: true },
      { texto: formatTelefono(c.telefono), suave: true },
      { texto: c.zona ?? "", suave: true },
    );
  }
  const e = d.emisor;
  return lineas(
    { texto: e.nombre ?? "", fuerte: true },
    !!e.nif && { texto: `NIF ${e.nif}` },
    { texto: e.direccion ?? "", suave: true },
    { texto: e.email ?? "", suave: true },
    { texto: formatTelefono(e.telefono), suave: true },
  );
}
