/**
 * Estado del editor de presupuestos: las líneas se editan como texto
 * ("1,5", "900", "10") y se convierten a números para calcular y guardar.
 */
import { formatEuros, parseEuros } from "../../lib/format";
import type { Linea, Servicio } from "./types";

export interface LineaEditor {
  clave: number;
  servicio_id: number | null;
  concepto: string;
  cantidad: string;
  precio: string;
  descuento: string;
  tipo: Linea["tipo"];
}

let siguienteClave = 1;
const clave = () => siguienteClave++;

/** "1,5" → 1.5 · "" o texto → NaN */
export function parseNumeroDecimal(texto: string): number {
  const t = texto.trim().replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

/** Número para mostrar en un campo de texto: 1.5 → "1,5" */
export function numeroATexto(n: number): string {
  return String(n).replace(".", ",");
}

/** Céntimos a texto de campo: 90000 → "900", 4555 → "45,55" */
export function centimosATexto(cent: number): string {
  return formatEuros(cent).replace(" €", "").replace(/\./g, "").replace(/,00$/, "");
}

export function aLinea(l: LineaEditor): Linea {
  const descuento = l.descuento.trim() === "" ? 0 : parseNumeroDecimal(l.descuento);
  return {
    servicio_id: l.servicio_id,
    concepto: l.concepto,
    cantidad: parseNumeroDecimal(l.cantidad),
    precio_unitario_cent: parseEuros(l.precio) ?? NaN,
    descuento_pct: descuento,
    tipo: l.tipo,
  };
}

export function desdeLinea(l: Linea): LineaEditor {
  return {
    clave: clave(),
    servicio_id: l.servicio_id,
    concepto: l.concepto,
    cantidad: numeroATexto(l.cantidad),
    precio: centimosATexto(l.precio_unitario_cent),
    descuento: l.descuento_pct ? numeroATexto(l.descuento_pct) : "",
    tipo: l.tipo,
  };
}

export function lineaDeServicio(s: Servicio): LineaEditor {
  return desdeLinea({
    servicio_id: s.id,
    concepto: s.descripcion ? `${s.nombre}: ${s.descripcion}` : s.nombre,
    cantidad: 1,
    precio_unitario_cent: s.precio_base_cent,
    descuento_pct: 0,
    tipo: s.tipo,
  });
}

export function lineaLibre(tipo: Linea["tipo"] = "unico"): LineaEditor {
  return { clave: clave(), servicio_id: null, concepto: "", cantidad: "1", precio: "", descuento: "", tipo };
}

/** Mueve el elemento `i` una posición arriba (-1) o abajo (+1). */
export function mover<T>(lista: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (j < 0 || j >= lista.length) return lista;
  const copia = [...lista];
  [copia[i], copia[j]] = [copia[j], copia[i]];
  return copia;
}
