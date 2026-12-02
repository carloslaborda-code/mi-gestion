/** Validaciones y normalizaciones de datos de contacto (España). */

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function esEmailValido(email: string): boolean {
  return RE_EMAIL.test(email.trim());
}

/**
 * Normaliza un teléfono español a sus 9 cifras ("612345678").
 * Acepta espacios, puntos, guiones, paréntesis y prefijo +34 / 0034 / 34.
 * Devuelve `null` si no es un teléfono español válido (fijo o móvil).
 */
export function normalizarTelefono(telefono: string): string | null {
  let d = telefono.replace(/[\s.\-()/]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (!/^\d+$/.test(d)) return null;
  if (d.startsWith("0034")) d = d.slice(4);
  else if (d.length === 11 && d.startsWith("34")) d = d.slice(2);
  return /^[6789]\d{8}$/.test(d) ? d : null;
}

export function esTelefonoValido(telefono: string): boolean {
  return normalizarTelefono(telefono) !== null;
}

/** "612345678" → "612 345 678". Si no es válido, devuelve el texto tal cual. */
export function formatTelefono(telefono: string | null | undefined): string {
  if (!telefono) return "";
  const n = normalizarTelefono(telefono);
  return n ? `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}` : telefono;
}

/** Enlace de WhatsApp (`https://wa.me/34…`), con mensaje opcional. */
export function enlaceWhatsApp(telefono: string | null | undefined, texto?: string): string | null {
  const n = telefono ? normalizarTelefono(telefono) : null;
  if (!n) return null;
  const base = `https://wa.me/34${n}`;
  return texto ? `${base}?text=${encodeURIComponent(texto)}` : base;
}

/** Enlace para llamar (`tel:+34…`). */
export function enlaceLlamada(telefono: string | null | undefined): string | null {
  const n = telefono ? normalizarTelefono(telefono) : null;
  return n ? `tel:+34${n}` : null;
}

/** Añade https:// a una web escrita sin protocolo. */
export function normalizarUrl(web: string | null | undefined): string | null {
  const w = web?.trim();
  if (!w) return null;
  return /^https?:\/\//i.test(w) ? w : `https://${w}`;
}

/** Texto en minúsculas y sin tildes, para búsquedas. */
export function normalizarTexto(texto: string | null | undefined): string {
  return (texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}
