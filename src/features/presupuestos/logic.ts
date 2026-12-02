/** Reglas de presupuestos sin UI ni base de datos. */
import { ESTADOS_CLIENTE, type EstadoCliente, type EstadoPresupuesto } from "../../types";
import { sumarDias } from "../../lib/format";
import { eurosACentimos } from "../../lib/format";
import { RETENCIONES, type CatalogoArchivo, type Linea, type Presupuesto, type PresupuestoDatos, type ServicioDatos } from "./types";

/** Último día de validez. */
export function validoHasta(p: Pick<Presupuesto, "fecha" | "validez_dias">): string {
  return sumarDias(p.fecha, p.validez_dias);
}

/** Un presupuesto enviado cuya validez ya pasó está caducado. */
export function estaCaducado(p: Pick<Presupuesto, "estado" | "fecha" | "validez_dias">, hoy: string): boolean {
  return p.estado === "enviado" && validoHasta(p) < hoy;
}

/** ¿Se puede editar? Los aceptados no, porque de ellos salen facturas y cuotas. */
export function esEditable(estado: EstadoPresupuesto): boolean {
  return estado !== "aceptado";
}

/**
 * Estado al que pasa el cliente cuando cambia el presupuesto (solo hacia delante):
 *  - enviado: a "Presupuesto enviado" si estaba antes en el embudo.
 *  - aceptado: a "Ganado" (aunque estuviera perdido).
 * Devuelve null si el cliente no cambia.
 */
export function estadoClienteTras(cliente: EstadoCliente, presupuesto: EstadoPresupuesto): EstadoCliente | null {
  const rango = (e: EstadoCliente) => ESTADOS_CLIENTE.findIndex((x) => x.valor === e);
  if (presupuesto === "aceptado") return cliente === "ganado" ? null : "ganado";
  if (presupuesto === "enviado") {
    if (cliente === "perdido" || cliente === "ganado") return null;
    return rango(cliente) < rango("presupuesto_enviado") ? "presupuesto_enviado" : null;
  }
  return null;
}

// ---------------------------------------------------------------- validación

export interface ErroresPresupuesto {
  cliente_id?: string;
  fecha?: string;
  validez_dias?: string;
  retencion_pct?: string;
  lineas?: string;
  /** Errores por línea, por índice. */
  linea?: Record<number, string>;
}

export function validarLinea(l: Linea): string | null {
  if (!l.concepto.trim()) return "Falta el concepto.";
  if (!Number.isFinite(l.cantidad) || l.cantidad <= 0) return "La cantidad debe ser mayor que 0.";
  if (!Number.isFinite(l.precio_unitario_cent) || l.precio_unitario_cent < 0) return "Precio no válido.";
  if (!Number.isFinite(l.descuento_pct) || l.descuento_pct < 0 || l.descuento_pct > 100) return "El descuento va de 0 a 100 %.";
  return null;
}

/**
 * Valida el presupuesto. `anioNumero` es el año de su número (si ya lo tiene):
 * la fecha debe ser de ese año para no romper la numeración.
 */
export function validarPresupuesto(d: PresupuestoDatos, anioNumero?: number): ErroresPresupuesto {
  const e: ErroresPresupuesto = {};
  if (!d.cliente_id) e.cliente_id = "Elige un cliente.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha)) e.fecha = "Fecha no válida.";
  else if (anioNumero && Number(d.fecha.slice(0, 4)) !== anioNumero)
    e.fecha = `La fecha debe ser de ${anioNumero}, el año de su número.`;
  if (!Number.isInteger(d.validez_dias) || d.validez_dias < 0) e.validez_dias = "Días de validez no válidos.";
  if (!(RETENCIONES as readonly number[]).includes(d.retencion_pct)) e.retencion_pct = "Retención no válida.";
  if (d.lineas.length === 0) e.lineas = "Añade al menos una línea.";
  const porLinea: Record<number, string> = {};
  d.lineas.forEach((l, i) => {
    const err = validarLinea(l);
    if (err) porLinea[i] = err;
  });
  if (Object.keys(porLinea).length) e.linea = porLinea;
  return e;
}

export function hayErrores(e: ErroresPresupuesto): boolean {
  return Object.keys(e).length > 0;
}

// ---------------------------------------------------------------- catálogo desde archivo

export function validarCatalogo(json: unknown): ServicioDatos[] {
  const c = json as Partial<CatalogoArchivo> | null;
  if (!c || !Array.isArray(c.servicios) || c.servicios.length === 0) throw new Error("El catálogo no tiene servicios.");
  return c.servicios.map((s, i) => {
    if (!s || typeof s.nombre !== "string" || !s.nombre.trim()) throw new Error(`Servicio ${i + 1}: falta el nombre.`);
    if (typeof s.precio !== "number" || !Number.isFinite(s.precio) || s.precio < 0)
      throw new Error(`Servicio ${i + 1}: precio no válido (número en euros).`);
    if (s.tipo !== "unico" && s.tipo !== "mensual") throw new Error(`Servicio ${i + 1}: tipo debe ser "unico" o "mensual".`);
    return {
      nombre: s.nombre.trim(),
      descripcion: s.descripcion?.trim() || null,
      precio_base_cent: eurosACentimos(s.precio),
      tipo: s.tipo,
      activo: 1,
    };
  });
}
