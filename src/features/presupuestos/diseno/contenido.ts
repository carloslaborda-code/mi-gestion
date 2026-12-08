/** Contenido de los elementos (variables y bloques de datos). Lo comparten el PDF y el editor. */
import { formatEuros, formatFecha } from "../../../lib/format";
import { formatIban, formatTelefono } from "../../../lib/validacion";
import type { DatosEmisor } from "../../ajustes/datos";
import { totalesPresupuesto } from "../calculos";
import { validoHasta } from "../logic";
import type { Linea, Presupuesto } from "../types";
import type { Diseno, Elemento } from "./esquema";
import { cabeTexto, tamQueCabe } from "./medidas";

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
  { clave: "condiciones", descripcion: "Condiciones del presupuesto" },
  { clave: "pago", descripcion: "Forma de pago, con tu IBAN" },
  { clave: "contacto", descripcion: "Tu nombre, email y teléfono" },
  { clave: "pie", descripcion: "Pie de los presupuestos (Ajustes)" },
  { clave: "pagina", descripcion: "Número de página" },
  { clave: "paginas", descripcion: "Total de páginas" },
] as const;

export function formaDePago(emisor: DatosEmisor): string {
  return emisor.iban ? `Pago por transferencia bancaria a ${formatIban(emisor.iban)}` : "";
}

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
    condiciones: p.condiciones ?? "",
    pago: formaDePago(emisor),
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

type ElementoTexto = Extract<Elemento, { tipo: "texto" }>;

/** Letra más pequeña a la que se reducen las condiciones para que quepan. */
const TAM_MIN_CONDICIONES = 7.5;
export const REMITE_A_CONDICIONES = "Las condiciones que figuran en las hojas anteriores.";

/**
 * Texto y tamaño de letra con los que sale un elemento. Los títulos se reducen para
 * caber. Las condiciones también y, si aun así no caben, en su lugar se remite a las
 * del cuerpo del presupuesto: si no, taparían lo que hay debajo (la firma).
 */
export function textoDe({ w, h, props: p }: ElementoTexto, valores: Valores): { texto: string; tam: number; completo: boolean } {
  const texto = rellenar(p.texto, valores);
  if (p.texto.includes("{condiciones}") && valores.condiciones) {
    const minimo = Math.min(p.tam, TAM_MIN_CONDICIONES);
    return cabeTexto(texto, w, h, minimo, p.interlineado)
      ? { texto, tam: tamQueCabe(texto, w, h, p.tam, p.interlineado, minimo), completo: true }
      : { texto: rellenar(p.texto, { ...valores, condiciones: REMITE_A_CONDICIONES }), tam: p.tam, completo: false };
  }
  return { texto, tam: p.tam >= 14 ? tamQueCabe(texto, w, h, p.tam, p.interlineado) : p.tam, completo: true };
}

/** Qué sale ya en la página de condiciones, para no repetirlo después de la tabla. */
export function enPaginaCondiciones(diseno: Diseno, datos: DatosPresupuesto): { condiciones: boolean; pago: boolean } {
  const { activa, elementos } = diseno.paginas.condiciones;
  const textos = activa ? elementos.filter((e): e is ElementoTexto => e.tipo === "texto" && !e.oculto) : [];
  const valores = valoresDe(datos);
  return {
    condiciones: textos.some((e) => e.props.texto.includes("{condiciones}") && textoDe(e, valores).completo),
    pago: textos.some((e) => e.props.texto.includes("{pago}")),
  };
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
