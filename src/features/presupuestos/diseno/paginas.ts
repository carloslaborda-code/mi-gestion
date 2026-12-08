/** Hojas opcionales: la plantilla dice cuáles lleva y cada presupuesto puede ponerlas o quitarlas. */
import { z } from "zod";
import type { Diseno } from "./esquema";

export const PAGINAS_OPCIONALES = [
  { clave: "portada", nombre: "Portada" },
  { clave: "sobreMi", nombre: "Sobre mí" },
  { clave: "condiciones", nombre: "Condiciones y firma" },
] as const;
export type PaginaOpcional = (typeof PAGINAS_OPCIONALES)[number]["clave"];

/** `presupuestos.paginas_json`: solo lo que cambia respecto a la plantilla. */
export type PaginasElegidas = Partial<Record<PaginaOpcional, boolean>>;

const esquema = z.object({ portada: z.boolean().optional(), sobreMi: z.boolean().optional(), condiciones: z.boolean().optional() });

/** Si el JSON no vale, manda la plantilla. */
export function leerPaginas(json: string | null): PaginasElegidas {
  if (!json) return {};
  try {
    return esquema.parse(JSON.parse(json));
  } catch {
    return {};
  }
}

export function escribirPaginas(p: PaginasElegidas): string | null {
  const claves = Object.entries(p).filter(([, v]) => v !== undefined);
  return claves.length ? JSON.stringify(Object.fromEntries(claves)) : null;
}

/** Pone o quita una hoja. Si coincide con la plantilla, no se guarda nada: la seguirá si cambia. */
export function elegirPagina(p: PaginasElegidas, diseno: Diseno, clave: PaginaOpcional, poner: boolean): PaginasElegidas {
  return { ...p, [clave]: poner === diseno.paginas[clave].activa ? undefined : poner };
}

/** El diseño con las hojas que lleva de verdad este presupuesto. Una hoja sin elementos no se puede poner. */
export function conPaginas(diseno: Diseno, json: string | null): Diseno {
  const elegidas = leerPaginas(json);
  const paginas = { ...diseno.paginas };
  for (const { clave } of PAGINAS_OPCIONALES) {
    const p = paginas[clave];
    const activa = elegidas[clave] ?? p.activa;
    if (activa !== p.activa && (!activa || p.elementos.length)) paginas[clave] = { ...p, activa };
  }
  return { ...diseno, paginas };
}

/** Textos de muestra de los elementos nuevos: entre corchetes, para reconocerlos. */
const PENDIENTE = /^\s*\[[^\]]*\]\s*$/;

/** Textos de muestra que se quedaron sin rellenar en las hojas que van a salir. */
export function textosPendientes(diseno: Diseno): string[] {
  return Object.values(diseno.paginas)
    .filter((p) => !("activa" in p) || p.activa)
    .flatMap((p) => p.elementos)
    .flatMap((e) => (e.tipo === "texto" && !e.oculto && PENDIENTE.test(e.props.texto) ? [e.props.texto.trim()] : []));
}

/** ¿Tiene alguna hoja activa un hueco para la imagen propia de cada presupuesto? */
export function admiteImagenPropia(diseno: Diseno): boolean {
  return Object.values(diseno.paginas).some(
    (p) => (!("activa" in p) || p.activa) && p.elementos.some((e) => e.tipo === "imagen" && e.props.origen === "portada" && !e.oculto),
  );
}
