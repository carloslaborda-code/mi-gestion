/**
 * Formato de importes y fechas en español.
 *
 * Los importes se guardan en céntimos (enteros) para no arrastrar errores
 * de coma flotante. Ojo: `Intl.NumberFormat("es-ES")` NO agrupa los miles en
 * números de 4 cifras ("1234,56 €"), así que el formato se hace a mano para
 * obtener siempre "1.234,56 €".
 */

/** Convierte céntimos a texto en euros: 123456 → "1.234,56 €". */
export function formatEuros(cents: number): string {
  if (!Number.isFinite(cents)) return "—";
  const redondeado = Math.round(cents);
  const negativo = redondeado < 0;
  const abs = Math.abs(redondeado);
  const enteros = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const decimales = (abs % 100).toString().padStart(2, "0");
  return `${negativo ? "-" : ""}${enteros},${decimales} €`;
}

/** Convierte euros (número) a céntimos enteros: 12.345 → 1235. */
export function eurosACentimos(euros: number): number {
  // Se suma un épsilon relativo para que 1.005 → 101 y no 100.
  return Math.round((euros + Math.sign(euros) * Number.EPSILON * Math.abs(euros)) * 100);
}

/**
 * Interpreta un importe escrito por el usuario ("1.234,56", "1234.56", "45 €")
 * y lo devuelve en céntimos. Devuelve `null` si no es un importe válido.
 */
export function parseEuros(texto: string): number | null {
  let t = texto.replace(/€/g, "").replace(/\s/g, "");
  if (t === "") return null;
  if (t.includes(",")) {
    // Formato español: los puntos son miles y la coma, decimales.
    t = t.replace(/\./g, "").replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) {
    // "1.234" o "1.234.567" sin coma: puntos de miles.
    t = t.replace(/\./g, "");
  }
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return eurosACentimos(Number(t));
}

/** Fecha ISO ("2027-01-05" o "2027-01-05T10:00:00") o Date → "05/01/2027". */
export function formatFecha(fecha: string | Date | null | undefined): string {
  if (fecha == null || fecha === "") return "";
  if (fecha instanceof Date) {
    if (Number.isNaN(fecha.getTime())) return "";
    return `${pad(fecha.getDate())}/${pad(fecha.getMonth() + 1)}/${fecha.getFullYear()}`;
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  if (!m) return "";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** "05/01/2027" → "2027-01-05". Devuelve `null` si la fecha no existe. */
export function parseFecha(texto: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto.trim());
  if (!m) return null;
  const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const f = new Date(a, mes - 1, d);
  if (f.getFullYear() !== a || f.getMonth() !== mes - 1 || f.getDate() !== d) return null;
  return toISODate(f);
}

/** Date → "aaaa-mm-dd" en hora local (sin desfase de zona horaria). */
export function toISODate(fecha: Date): string {
  return `${fecha.getFullYear()}-${pad(fecha.getMonth() + 1)}-${pad(fecha.getDate())}`;
}

function pad(n: number): string {
  return n.toString().padStart(2, "0");
}

/** Hoy en "aaaa-mm-dd" (hora local). */
export function hoyISO(): string {
  return toISODate(new Date());
}

/** Fecha y hora local en "aaaa-mm-dd hh:mm" (formato de las interacciones). */
export function fechaHoraLocal(fecha: Date = new Date()): string {
  return `${toISODate(fecha)} ${pad(fecha.getHours())}:${pad(fecha.getMinutes())}`;
}

/** "2027-01-05 10:30" o "2027-01-05T10:30:00" → "05/01/2027 10:30". Sin hora, solo la fecha. */
export function formatFechaHora(fecha: string | null | undefined): string {
  if (!fecha) return "";
  const hora = /[T ](\d{2}:\d{2})/.exec(fecha);
  const dia = formatFecha(fecha);
  return hora ? `${dia} ${hora[1]}` : dia;
}

/** Suma días a una fecha "aaaa-mm-dd". */
export function sumarDias(fechaISO: string, dias: number): string {
  const [a, m, d] = fechaISO.slice(0, 10).split("-").map(Number);
  return toISODate(new Date(a, m - 1, d + dias));
}
