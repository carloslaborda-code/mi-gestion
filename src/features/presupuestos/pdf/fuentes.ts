/** Registra en react-pdf las fuentes incluidas en la app. */
import { Font } from "@react-pdf/renderer";
import { FUENTES } from "../diseno/esquema";
import { urlFuente } from "../diseno/fuentes";

let registradas = false;

/** `resolver` solo hace falta en los tests, que leen del disco en vez de una URL. */
export function registrarFuentes(resolver: (url: string) => string = (u) => u): void {
  if (registradas) return;
  for (const family of FUENTES) {
    Font.register({ family, fonts: ([400, 700] as const).map((fontWeight) => ({ src: resolver(urlFuente(family, fontWeight)), fontWeight })) });
  }
  // Por defecto react-pdf parte las palabras con las reglas del inglés.
  Font.registerHyphenationCallback((palabra) => [palabra]);
  registradas = true;
}
