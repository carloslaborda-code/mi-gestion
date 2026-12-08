/** Fuentes incluidas en la app (licencia OFL, en src/assets/fonts). No necesitan internet. */
import { FUENTES, type Fuente } from "./esquema";

const archivos = import.meta.glob<string>("/src/assets/fonts/*.ttf", { eager: true, query: "?url", import: "default" });

export function urlFuente(familia: Fuente, peso: 400 | 700): string {
  const url = archivos[`/src/assets/fonts/${familia.replace(/ /g, "")}-${peso}.ttf`];
  if (!url) throw new Error(`Falta la fuente ${familia} ${peso}.`);
  return url;
}

/** Alto de la letra (ascendente + descendente) de cada fuente, en proporción a su tamaño. */
const altos = new Map<string, number>();

/**
 * Cuánto baja el PDF el texto respecto a CSS, en em. Si el interlineado es menor que el
 * alto de la letra, CSS reparte lo que falta arriba y abajo; react-pdf, solo abajo.
 */
export function bajadaPdf(familia: string, interlineado: number): number {
  return Math.max(0, ((altos.get(familia) ?? 0) - interlineado) / 2);
}

let cargadas: Promise<unknown> | null = null;

/** Carga las fuentes en la ventana, para que el editor se vea como el PDF. */
export function cargarFuentesWeb(): Promise<unknown> {
  cargadas ??= Promise.all(
    FUENTES.flatMap((familia) =>
      ([400, 700] as const).map(async (peso) => {
        const f = new FontFace(familia, `url("${urlFuente(familia, peso)}")`, { weight: String(peso) });
        document.fonts.add(await f.load());
      }),
    ),
  ).then(() => {
    const g = document.createElement("canvas").getContext("2d")!;
    for (const familia of FUENTES) {
      g.font = `100px "${familia}"`;
      const m = g.measureText("x");
      altos.set(familia, (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent) / 100);
    }
  });
  return cargadas;
}
