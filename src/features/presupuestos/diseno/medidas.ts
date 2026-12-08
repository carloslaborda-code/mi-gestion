/** Medidas y colores del diseño. Sin UI: lo comparten el PDF y el editor. */
import { A4, type ColorElemento, type Colores, type Diseno, type Margenes } from "./esquema";

/** Milímetros → puntos tipográficos (1 pulgada = 25,4 mm = 72 pt). */
export function mmAPt(mm: number): number {
  return (mm * 72) / 25.4;
}

function canales(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Luminancia relativa (WCAG 2). */
function luminancia(hex: string): number {
  const [r, g, b] = canales(hex).map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste entre dos colores: de 1 (iguales) a 21 (negro sobre blanco). */
export function contraste(a: string, b: string): number {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
}

export const CONTRASTE_MINIMO = 4.5;

/** Blanco o casi negro: el que mejor se lee sobre `fondo`. */
export function tintaSobre(fondo: string): string {
  return contraste("#ffffff", fondo) >= CONTRASTE_MINIMO || contraste("#ffffff", fondo) >= contraste("#18181b", fondo)
    ? "#ffffff"
    : "#18181b";
}

/** Mezcla `a` sobre `b`: parte 1 = solo `a`, 0 = solo `b`. */
export function mezclar(a: string, b: string, parte: number): string {
  const [x, y] = [canales(a), canales(b)];
  return "#" + x.map((c, i) => Math.round(c * parte + y[i] * (1 - parte)).toString(16).padStart(2, "0")).join("");
}

export function resolverColor(c: ColorElemento, colores: Colores): string {
  if (c === "sobrePrimario") return tintaSobre(colores.primario);
  if (c === "sobreSecundario") return tintaSobre(colores.secundario);
  return c in colores ? colores[c as keyof Colores] : c;
}

export interface ColoresMarca {
  color_primario: string;
  color_secundario: string;
}

/** Colores finales del tema: aplica los de Ajustes si la plantilla los usa. */
export function coloresDe(d: Diseno, marca: ColoresMarca): Colores {
  const { colores, coloresDeAjustes } = d.tema;
  return coloresDeAjustes ? { ...colores, primario: marca.color_primario, secundario: marca.color_secundario } : colores;
}

/** Textos del tema que no llegan al contraste mínimo, para avisar en el editor. */
export function avisosContraste(c: Colores): string[] {
  const pares: [string, string][] = [
    ["El texto", c.texto],
    ["El texto suave", c.textoSuave],
    ["El color primario (se usa en títulos)", c.primario],
  ];
  return pares
    .filter(([, tinta]) => contraste(tinta, c.fondo) < CONTRASTE_MINIMO)
    .map(([n, tinta]) => `${n} se lee mal sobre el fondo: contraste ${contraste(tinta, c.fondo).toFixed(1).replace(".", ",")}, mínimo 4,5.`);
}

/** Cambia los márgenes y ajusta la zona de contenido, que sigue empezando a la misma altura (o en `inicio`). */
export function conMargenes(d: Diseno, m: Margenes, inicio?: number): Diseno {
  const { primera } = d.paginas;
  // Al menos 40 mm de alto: es lo mínimo que admite el diseño.
  const y = Math.min(inicio ?? primera.zonaContenido.y, A4.alto - m.inf - 40);
  return {
    ...d,
    tema: { ...d.tema, margenes: m },
    paginas: {
      ...d.paginas,
      primera: {
        ...primera,
        zonaContenido: { x: m.izq, y, w: A4.ancho - m.izq - m.der, h: A4.alto - m.inf - y },
      },
    },
  };
}

/** ¿Cabe el texto en la caja? Estimación por ancho medio de letra, igual en el PDF y en el editor. */
export function cabeTexto(texto: string, wMm: number, hMm: number, tam: number, interlineado: number): boolean {
  const porLinea = Math.floor(mmAPt(wMm) / (tam * 0.56));
  const lineas = texto.split("\n").reduce((total, parrafo) => {
    let n = 1;
    let usado = 0;
    for (const palabra of parrafo.split(" ")) {
      if (palabra.length > porLinea) return Infinity;
      if (usado && usado + 1 + palabra.length > porLinea) {
        n++;
        usado = palabra.length;
      } else usado += (usado ? 1 : 0) + palabra.length;
    }
    return total + n;
  }, 0);
  return lineas * tam * interlineado <= mmAPt(hMm) + 0.5;
}

/** Tamaño de letra con el que un texto cabe en su caja. Reduce `tam` hasta `minimo` (en los títulos, un 45 %). */
export function tamQueCabe(texto: string, wMm: number, hMm: number, tam: number, interlineado: number, minimo = tam * 0.45): number {
  for (let t = tam; t > minimo; t -= tam * 0.05) if (cabeTexto(texto, wMm, hMm, t, interlineado)) return t;
  return minimo;
}
