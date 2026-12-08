/** Fuentes incluidas en la app (licencia OFL, en src/assets/fonts). No necesitan internet. */
import { Font } from "@react-pdf/renderer";
import { FUENTES } from "../diseno/esquema";

const archivos = import.meta.glob<string>("/src/assets/fonts/*.ttf", { eager: true, query: "?url", import: "default" });

let registradas = false;

/** `resolver` solo hace falta en los tests, que leen del disco en vez de una URL. */
export function registrarFuentes(resolver: (url: string) => string = (u) => u): void {
  if (registradas) return;
  for (const familia of FUENTES) {
    const fuente = (peso: 400 | 700) => {
      const url = archivos[`/src/assets/fonts/${familia.replace(/ /g, "")}-${peso}.ttf`];
      if (!url) throw new Error(`Falta la fuente ${familia} ${peso}.`);
      return { src: resolver(url), fontWeight: peso };
    };
    Font.register({ family: familia, fonts: [fuente(400), fuente(700)] });
  }
  // Por defecto react-pdf parte las palabras con las reglas del inglés.
  Font.registerHyphenationCallback((palabra) => [palabra]);
  registradas = true;
}
