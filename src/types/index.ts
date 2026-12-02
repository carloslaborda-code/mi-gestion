/**
 * Tipos y catálogos compartidos entre módulos.
 * Los valores (claves) coinciden con los CHECK de la migración 0001;
 * las etiquetas son lo que se muestra en la interfaz.
 */

export const ESTADOS_CLIENTE = [
  { valor: "por_contactar", etiqueta: "Por contactar" },
  { valor: "contactado", etiqueta: "Contactado" },
  { valor: "respondio", etiqueta: "Respondió" },
  { valor: "demo_reunion", etiqueta: "Demo/Reunión" },
  { valor: "presupuesto_enviado", etiqueta: "Presupuesto enviado" },
  { valor: "ganado", etiqueta: "Ganado" },
  { valor: "perdido", etiqueta: "Perdido" },
] as const;
export type EstadoCliente = (typeof ESTADOS_CLIENTE)[number]["valor"];

export const SECTORES = [
  { valor: "bar", etiqueta: "Bar" },
  { valor: "restaurante", etiqueta: "Restaurante" },
  { valor: "comercio", etiqueta: "Comercio" },
  { valor: "club_nautico", etiqueta: "Club náutico" },
  { valor: "otro", etiqueta: "Otro" },
] as const;
export type Sector = (typeof SECTORES)[number]["valor"];

export const ORIGENES = [
  { valor: "google_maps", etiqueta: "Google Maps" },
  { valor: "red_cercana", etiqueta: "Red cercana" },
  { valor: "alianza", etiqueta: "Alianza" },
  { valor: "visita", etiqueta: "Visita" },
  { valor: "web_redes", etiqueta: "Web/redes" },
  { valor: "otro", etiqueta: "Otro" },
] as const;
export type Origen = (typeof ORIGENES)[number]["valor"];

export const TIPOS_INTERACCION = [
  { valor: "visita", etiqueta: "Visita" },
  { valor: "llamada", etiqueta: "Llamada" },
  { valor: "whatsapp", etiqueta: "WhatsApp" },
  { valor: "email", etiqueta: "Email" },
  { valor: "demo", etiqueta: "Demo" },
  { valor: "reunion", etiqueta: "Reunión" },
] as const;
export type TipoInteraccion = (typeof TIPOS_INTERACCION)[number]["valor"];

export type TipoCobro = "unico" | "mensual";
export type Prioridad = "alta" | "media" | "baja";
export type EstadoTarea = "pendiente" | "en_curso" | "hecha";
export type EstadoPresupuesto = "borrador" | "enviado" | "aceptado" | "rechazado" | "caducado";
export type EstadoFactura = "borrador" | "pendiente" | "cobrada" | "vencida";

/** Devuelve la etiqueta de un valor de catálogo, o el propio valor si no existe. */
export function etiqueta<T extends { valor: string; etiqueta: string }>(
  catalogo: readonly T[],
  valor: string,
): string {
  return catalogo.find((c) => c.valor === valor)?.etiqueta ?? valor;
}
