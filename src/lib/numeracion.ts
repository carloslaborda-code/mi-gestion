/**
 * Numeración correlativa por año: P-2027-001, F-2027-001…
 * Sin repetir ni saltar números: el siguiente es siempre el mayor del año + 1.
 */

export type Serie = "P" | "F";

const RE = /^([A-Z])-(\d{4})-(\d{3,})$/;

export interface NumeroDoc {
  serie: string;
  anio: number;
  n: number;
}

export function parseNumero(numero: string): NumeroDoc | null {
  const m = RE.exec(numero);
  return m ? { serie: m[1], anio: Number(m[2]), n: Number(m[3]) } : null;
}

export function formatNumero(serie: Serie, anio: number, n: number): string {
  return `${serie}-${anio}-${String(n).padStart(3, "0")}`;
}

/** Siguiente número de la serie para el año dado, a partir de los ya usados. */
export function siguienteNumero(usados: string[], serie: Serie, anio: number): string {
  const max = usados
    .map(parseNumero)
    .filter((x): x is NumeroDoc => x !== null && x.serie === serie && x.anio === anio)
    .reduce((m, x) => Math.max(m, x.n), 0);
  return formatNumero(serie, anio, max + 1);
}

/** ¿Es el último número de su serie y año? (solo ese se puede borrar sin dejar hueco). */
export function esUltimoNumero(numero: string, usados: string[]): boolean {
  const p = parseNumero(numero);
  if (!p) return false;
  return !usados.some((u) => {
    const x = parseNumero(u);
    return x !== null && x.serie === p.serie && x.anio === p.anio && x.n > p.n;
  });
}

/** Números que faltan en la secuencia de un año (para detectar huecos). */
export function huecos(usados: string[], serie: Serie, anio: number): string[] {
  const ns = new Set(
    usados
      .map(parseNumero)
      .filter((x): x is NumeroDoc => x !== null && x.serie === serie && x.anio === anio)
      .map((x) => x.n),
  );
  const max = Math.max(0, ...ns);
  const faltan: string[] = [];
  for (let i = 1; i <= max; i++) if (!ns.has(i)) faltan.push(formatNumero(serie, anio, i));
  return faltan;
}
