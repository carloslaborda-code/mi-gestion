/**
 * Lectura y escritura de CSV sin dependencias.
 * Pensado para archivos de Excel en español (separador ";", a veces en
 * Windows-1252) y para exportaciones de Google (separador ",", UTF-8).
 */

export type Separador = "," | ";" | "\t";

/** Detecta el separador mirando la primera línea (fuera de comillas). */
export function detectarSeparador(texto: string): Separador {
  const cuenta: Record<Separador, number> = { ",": 0, ";": 0, "\t": 0 };
  let entreComillas = false;
  for (const c of texto) {
    if (c === '"') entreComillas = !entreComillas;
    else if (!entreComillas && (c === "\n" || c === "\r")) break;
    else if (!entreComillas && c in cuenta) cuenta[c as Separador]++;
  }
  const [mejor] = (Object.entries(cuenta) as [Separador, number][]).sort((a, b) => b[1] - a[1]);
  return mejor[1] > 0 ? mejor[0] : ",";
}

/** Convierte texto CSV en filas. Respeta comillas, "" escapadas y saltos de línea dentro de campos. */
export function parseCsv(texto: string, separador: Separador = detectarSeparador(texto)): string[][] {
  const t = texto.replace(/^\uFEFF/, "");
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let entreComillas = false;

  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (entreComillas) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          campo += '"';
          i++;
        } else entreComillas = false;
      } else campo += c;
    } else if (c === '"') {
      entreComillas = true;
    } else if (c === separador) {
      fila.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = "";
    } else campo += c;
  }
  if (campo !== "" || fila.length > 0) {
    fila.push(campo);
    filas.push(fila);
  }
  // Quita filas totalmente vacías.
  return filas.filter((f) => f.some((v) => v.trim() !== ""));
}

type Celda = string | number | null | undefined;

function escapar(valor: Celda, separador: string): string {
  const s = valor == null ? "" : String(valor);
  return /["\r\n]/.test(s) || s.includes(separador) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Genera CSV. Por defecto con ";" y BOM UTF-8, que es lo que Excel en
 * español abre correctamente con doble clic (tildes y columnas bien).
 */
export function generarCsv(filas: Celda[][], separador: Separador = ";", bom = true): string {
  const cuerpo = filas.map((f) => f.map((v) => escapar(v, separador)).join(separador)).join("\r\n");
  return (bom ? "\uFEFF" : "") + cuerpo + "\r\n";
}

/** Decodifica bytes de un archivo: UTF-8 si es válido; si no, Windows-1252 (Excel antiguo). */
export function decodificarTexto(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
