/** Copias de seguridad con archivos: nombres, fechas y textos. Las hace Rust (`src-tauri/src/copias.rs`). */

/** Días de copias diarias que se conservan en la carpeta elegida. */
export const COPIAS_A_CONSERVAR = 10;
export const MINIMO_CONTRASENA = 10;
/** Lo que se puede restaurar: zip, cifrada y las .db que hacía la versión 1.0. */
export const EXTENSIONES_COPIA = ["zip", "migestion", "db"];

export const extensionCopia = (cifrada: boolean) => (cifrada ? "migestion" : "zip");

/** mi-gestion-2027-01-31.zip */
export function nombreCopiaDiaria(fecha: string, cifrada: boolean): string {
  return `mi-gestion-${fecha.slice(0, 10)}.${extensionCopia(cifrada)}`;
}

/** No empieza como las diarias: la limpieza de copias antiguas nunca la toca. */
export function nombreCopiaCompleta(fecha: string, cifrada: boolean): string {
  return `mi-gestion-completa-${fecha.slice(0, 10)}.${extensionCopia(cifrada)}`;
}

/** ¿Toca hacer la copia diaria? */
export function tocaCopia(carpeta: string | null, ultima: string | null, hoy: string): boolean {
  return !!carpeta && (!ultima || ultima.slice(0, 10) < hoy);
}

/** La misma «ñ» se puede escribir de dos formas según el teclado: se guarda siempre igual. */
export const normalizarContrasena = (c: string) => c.normalize("NFC");

export function errorContrasena(contrasena: string, repetida: string): { contrasena?: string; repetida?: string } {
  if ([...normalizarContrasena(contrasena)].length < MINIMO_CONTRASENA) return { contrasena: `Al menos ${MINIMO_CONTRASENA} caracteres. Varias palabras seguidas valen.` };
  if (normalizarContrasena(contrasena) !== normalizarContrasena(repetida)) return { repetida: "No coincide con la de arriba." };
  return {};
}

/** Aviso cuando la copia se ha hecho sin algún archivo, o null. */
export function avisoOmitidos(omitidos: string[]): string | null {
  if (!omitidos.length) return null;
  const nombres = omitidos.slice(0, 3).map((r) => `«${r.split("/").pop()}»`);
  return `Copia hecha, pero sin ${omitidos.length === 1 ? "un archivo que no se pudo leer" : `${omitidos.length} archivos que no se pudieron leer`}: ${nombres.join(", ")}${omitidos.length > 3 ? "…" : ""}`;
}

/** Frase para la pantalla Documentos. Detrás va el enlace a «Ajustes → Copias de seguridad». */
export function notaCopias(c: { carpeta_copias: string | null; cifrar_copias: number }): string {
  if (!c.carpeta_copias) return "No hay copia diaria: conserva los originales o actívala en";
  if (!c.cifrar_copias) return "Van en la copia diaria, también sin cifrar. Para DNI, cuentas o datos muy delicados, activa el cifrado en";
  return "Van cifrados en la copia diaria. Puedes cambiarlo en";
}
