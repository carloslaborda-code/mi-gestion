/**
 * Semanas (de lunes a domingo) y meses. Todas las fechas en "aaaa-mm-dd"
 * y los meses en "aaaa-mm", en hora local.
 */
import { sumarDias, toISODate } from "./format";

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function aDate(iso: string): Date {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(a, m - 1, d);
}

/** Lunes de la semana de `iso`. */
export function inicioSemana(iso: string): string {
  const dia = aDate(iso).getDay(); // 0 = domingo
  return sumarDias(iso, dia === 0 ? -6 : 1 - dia);
}

/** Domingo de la semana de `iso`. */
export function finSemana(iso: string): string {
  return sumarDias(inicioSemana(iso), 6);
}

/** Los 7 días (lunes a domingo) de la semana de `iso`. */
export function diasSemana(iso: string): string[] {
  const lunes = inicioSemana(iso);
  return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
}

/** "aaaa-mm" de una fecha. */
export function mesDe(iso: string): string {
  return iso.slice(0, 7);
}

/** Primer y último día de un mes "aaaa-mm". */
export function limitesMes(mes: string): { inicio: string; fin: string } {
  const [a, m] = mes.split("-").map(Number);
  return { inicio: `${mes}-01`, fin: toISODate(new Date(a, m, 0)) };
}

/** Suma meses a "aaaa-mm". */
export function sumarMeses(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number);
  return toISODate(new Date(a, m - 1 + n, 1)).slice(0, 7);
}

/** "2027-01" → "Enero 2027". */
export function nombreMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  const n = MESES[m - 1];
  return n ? `${n[0].toUpperCase()}${n.slice(1)} ${a}` : mes;
}

/** "2027-01-04" → "lunes 4". */
export function nombreDia(iso: string): string {
  const f = aDate(iso);
  return `${DIAS[f.getDay()]} ${f.getDate()}`;
}

export function esMesValido(mes: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(mes);
}
