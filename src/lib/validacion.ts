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
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const LETRAS_DNI = "TRWAGMYFPDXBNJZSQVHLCKE";

/**
 * Valida un NIF español: DNI (8 cifras + letra), NIE (X/Y/Z + 7 cifras + letra)
 * o CIF de sociedad (letra + 7 cifras + control). Ignora espacios y guiones.
 */
export function esNifValido(nif: string): boolean {
  const v = nif.toUpperCase().replace(/[\s-]/g, "");
  if (/^\d{8}[A-Z]$/.test(v)) return LETRAS_DNI[Number(v.slice(0, 8)) % 23] === v[8];
  if (/^[XYZ]\d{7}[A-Z]$/.test(v)) {
    const num = "XYZ".indexOf(v[0]) + v.slice(1, 8);
    return LETRAS_DNI[Number(num) % 23] === v[8];
  }
  if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(v)) {
    const d = v.slice(1, 8).split("").map(Number);
    let suma = 0;
    d.forEach((x, i) => {
      if (i % 2 === 0) {
        const doble = x * 2;
        suma += Math.floor(doble / 10) + (doble % 10);
      } else suma += x;
    });
    const control = (10 - (suma % 10)) % 10;
    return v[8] === String(control) || v[8] === "JABCDEFGHI"[control];
  }
  return false;
}

/** Valida un IBAN (cualquier país) con el dígito de control mod 97. */
export function esIbanValido(iban: string): boolean {
  const v = iban.toUpperCase().replace(/\s/g, "");
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(v)) return false;
  if (v.startsWith("ES") && v.length !== 24) return false;
  const reordenado = v.slice(4) + v.slice(0, 4);
  const numerico = reordenado.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let resto = 0;
  for (const c of numerico) resto = (resto * 10 + Number(c)) % 97;
  return resto === 1;
}

/** "ES9121000418450200051332" → "ES91 2100 0418 4502 0005 1332". */
export function formatIban(iban: string | null | undefined): string {
  if (!iban) return "";
  return iban.toUpperCase().replace(/\s/g, "").replace(/(.{4})/g, "$1 ").trim();
}
