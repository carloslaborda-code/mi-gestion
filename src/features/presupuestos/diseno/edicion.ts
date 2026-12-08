/** Operaciones del editor visual sobre un diseño. Sin UI: todo devuelve un diseño nuevo. Medidas en mm. */
import { A4, type Diseno, type Elemento, type NombrePagina, type TipoElemento } from "./esquema";
import { conMargenes } from "./medidas";

export interface Caja {
  x: number;
  y: number;
  w: number;
  h: number;
}

const limitar = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const redondear = (v: number) => Math.round(v * 100) / 100;

// ---------------------------------------------------------------- deshacer y rehacer

export interface Historial {
  pasado: Diseno[];
  presente: Diseno;
  futuro: Diseno[];
  /** Último cambio, para juntar los seguidos del mismo tipo (escribir, flechas, deslizadores). */
  grupo: string | null;
  momento: number;
}

const MAX_PASOS = 100;
const PAUSA_GRUPO = 800;

export function nuevoHistorial(presente: Diseno): Historial {
  return { pasado: [], presente, futuro: [], grupo: null, momento: 0 };
}

export function registrar(h: Historial, d: Diseno, grupo: string | null = null, ahora = Date.now()): Historial {
  if (d === h.presente) return h;
  const seguido = grupo !== null && grupo === h.grupo && ahora - h.momento < PAUSA_GRUPO;
  return { pasado: seguido ? h.pasado : [...h.pasado, h.presente].slice(-MAX_PASOS), presente: d, futuro: [], grupo, momento: ahora };
}

export function deshacer(h: Historial): Historial {
  if (!h.pasado.length) return h;
  return { pasado: h.pasado.slice(0, -1), presente: h.pasado[h.pasado.length - 1], futuro: [h.presente, ...h.futuro], grupo: null, momento: 0 };
}

export function rehacer(h: Historial): Historial {
  if (!h.futuro.length) return h;
  return { pasado: [...h.pasado, h.presente], presente: h.futuro[0], futuro: h.futuro.slice(1), grupo: null, momento: 0 };
}

// ---------------------------------------------------------------- elementos y capas

export const MAX_ELEMENTOS = 200;

function conElementos(d: Diseno, pagina: NombrePagina, elementos: Elemento[]): Diseno {
  return { ...d, paginas: { ...d.paginas, [pagina]: { ...d.paginas[pagina], elementos } } };
}

/** De atrás adelante, en el orden en que se pintan. */
export function porCapas(elementos: Elemento[]): Elemento[] {
  return [...elementos].sort((a, b) => a.z - b.z);
}

export function buscarElemento(d: Diseno, pagina: NombrePagina, id: string | null): Elemento | undefined {
  return d.paginas[pagina].elementos.find((e) => e.id === id);
}

export function cambiarElemento(d: Diseno, pagina: NombrePagina, id: string, cambios: Partial<Omit<Elemento, "id" | "tipo" | "props">>): Diseno {
  return conElementos(
    d,
    pagina,
    d.paginas[pagina].elementos.map((e) => (e.id === id ? ({ ...e, ...cambios } as Elemento) : e)),
  );
}

export function cambiarProps(d: Diseno, pagina: NombrePagina, id: string, props: Record<string, unknown>): Diseno {
  return conElementos(
    d,
    pagina,
    d.paginas[pagina].elementos.map((e) => (e.id === id ? ({ ...e, props: { ...e.props, ...props } } as Elemento) : e)),
  );
}

/** Añade delante de todo. Devuelve el mismo diseño si la hoja está llena. */
export function anadirElemento(d: Diseno, pagina: NombrePagina, e: Elemento): Diseno {
  const { elementos } = d.paginas[pagina];
  if (elementos.length >= MAX_ELEMENTOS) return d;
  return conElementos(d, pagina, [...elementos, { ...e, z: Math.max(-1, ...elementos.map((x) => x.z)) + 1 }]);
}

export function borrarElemento(d: Diseno, pagina: NombrePagina, id: string): Diseno {
  return conElementos(
    d,
    pagina,
    d.paginas[pagina].elementos.filter((e) => e.id !== id),
  );
}

/** Copia un elemento 5 mm más abajo y a la derecha, sin bloquear. */
export function duplicarElemento(d: Diseno, pagina: NombrePagina, id: string, nuevoId: string): Diseno {
  const e = buscarElemento(d, pagina, id);
  if (!e) return d;
  return anadirElemento(d, pagina, { ...e, ...dentroDeHoja({ ...e, x: e.x + 5, y: e.y + 5 }), id: nuevoId, bloqueado: false });
}

export type Orden = "frente" | "adelante" | "atras" | "fondo";

export function ordenarElemento(d: Diseno, pagina: NombrePagina, id: string, orden: Orden): Diseno {
  const lista = porCapas(d.paginas[pagina].elementos);
  const desde = lista.findIndex((e) => e.id === id);
  if (desde < 0) return d;
  const ultimo = lista.length - 1;
  const hasta = { frente: ultimo, adelante: Math.min(desde + 1, ultimo), atras: Math.max(desde - 1, 0), fondo: 0 }[orden];
  if (hasta === desde) return d;
  const [e] = lista.splice(desde, 1);
  lista.splice(hasta, 0, e);
  return conElementos(
    d,
    pagina,
    lista.map((x, z) => ({ ...x, z })),
  );
}

/** Elemento nuevo en el centro de la hoja, con un aspecto inicial razonable. */
export function crearElemento(tipo: TipoElemento, id: string, opciones: { linea?: boolean; ruta?: string; proporcion?: number } = {}): Elemento {
  const en = (w: number, h: number) => ({ id, z: 0, x: redondear((A4.ancho - w) / 2), y: redondear((A4.alto - h) / 2), w, h });
  switch (tipo) {
    case "texto":
      return {
        ...en(80, 10),
        tipo,
        props: { texto: "[Escribe aquí]", fuente: "texto", tam: 12, negrita: false, color: "texto", alinear: "izq", interlineado: 1.3 },
      };
    case "imagen": {
      const p = opciones.proporcion ?? 1.5;
      const w = Math.min(80, 80 * p);
      return { ...en(redondear(w), redondear(w / p)), tipo, props: { origen: "fija", ruta: opciones.ruta ?? null, ajuste: "cubrir", opacidad: 1, radio: 0 } };
    }
    case "forma":
      return opciones.linea
        ? { ...en(80, 0.5), tipo, props: { color: "texto", opacidad: 1, radio: 0 } }
        : { ...en(60, 30), tipo, props: { color: "primario", opacidad: 1, radio: 0 } };
    case "logo":
      return { ...en(60, 18), tipo, props: { alinear: "izq", blanco: false, color: "texto" } };
    default: {
      const rotulo = { datosEmisor: "De", datosCliente: "Para", meta: "Detalles" }[tipo];
      return { ...en(56, 30), tipo, props: { alinear: "izq", color: "texto", colorSuave: "textoSuave", rotulo } };
    }
  }
}

// ---------------------------------------------------------------- zona de contenido

/**
 * Dónde cae el contenido en cada hoja, o null si no lleva. Los lados y el borde
 * inferior son los márgenes, comunes a todas las hojas.
 */
export function cajaZona(d: Diseno, pagina: NombrePagina): Caja | null {
  const z = d.paginas.primera.zonaContenido;
  const m = d.tema.margenes;
  if (pagina === "primera") return { ...z };
  if (pagina === "siguientes") return { x: z.x, y: m.sup, w: z.w, h: A4.alto - m.sup - m.inf };
  return null;
}

const MARGEN_MIN = 5;
const MARGEN_MAX = 60;
const ZONA_ANCHO_MIN = 100;

/** Cambia la zona y, con ella, los márgenes. Siempre queda dentro de lo que admite el diseño. */
export function conZona(d: Diseno, pagina: NombrePagina, c: Caja): Diseno {
  const izq = redondear(limitar(c.x, MARGEN_MIN, MARGEN_MAX));
  const der = redondear(limitar(A4.ancho - c.x - c.w, MARGEN_MIN, MARGEN_MAX));
  if (A4.ancho - izq - der < ZONA_ANCHO_MIN) return d;
  const inf = redondear(limitar(A4.alto - c.y - c.h, MARGEN_MIN, MARGEN_MAX));
  if (pagina === "siguientes") return conMargenes(d, { sup: redondear(limitar(c.y, MARGEN_MIN, MARGEN_MAX)), inf, izq, der });
  if (pagina !== "primera") return d;
  return conMargenes(d, { ...d.tema.margenes, inf, izq, der }, redondear(Math.max(0, c.y)));
}

/** Mueve la zona sin deformarla: se para al llegar a los márgenes permitidos. */
export function moverZona(pagina: NombrePagina, c: Caja, dx: number, dy: number): Caja {
  const x = limitar(c.x + dx, Math.max(MARGEN_MIN, A4.ancho - c.w - MARGEN_MAX), Math.min(MARGEN_MAX, A4.ancho - c.w - MARGEN_MIN));
  const [arriba, abajo] = pagina === "siguientes" ? [MARGEN_MIN, MARGEN_MAX] : [0, A4.alto];
  const y = limitar(c.y + dy, Math.max(arriba, A4.alto - c.h - MARGEN_MAX), Math.min(abajo, A4.alto - c.h - MARGEN_MIN));
  return { ...c, x, y };
}

// ---------------------------------------------------------------- mover y redimensionar

export const PASO_REJILLA = 5;
const IMAN = 1.5;

export interface Guias {
  x: number[];
  y: number[];
}

/** Bordes de la hoja, centro y, si se piden, márgenes. */
export function guiasDe(d: Diseno, conLosMargenes = true): Guias {
  const m = d.tema.margenes;
  return {
    x: [0, A4.ancho / 2, A4.ancho, ...(conLosMargenes ? [m.izq, A4.ancho - m.der] : [])],
    y: [0, A4.alto / 2, A4.alto, ...(conLosMargenes ? [m.sup, A4.alto - m.inf] : [])],
  };
}

/** Desplazamiento para que alguno de los `puntos` caiga en una guía o, si no hay ninguna cerca, el primero en la rejilla. */
function iman(puntos: number[], guias: number[]): { ajuste: number; guia: number | null } {
  let mejor: { ajuste: number; guia: number | null } | null = null;
  for (const p of puntos)
    for (const g of guias) if (Math.abs(g - p) <= IMAN && (!mejor || Math.abs(g - p) < Math.abs(mejor.ajuste))) mejor = { ajuste: g - p, guia: g };
  return mejor ?? { ajuste: Math.round(puntos[0] / PASO_REJILLA) * PASO_REJILLA - puntos[0], guia: null };
}

export interface Ajustada {
  caja: Caja;
  /** Guías que se han activado, para dibujarlas. */
  guiaX: number | null;
  guiaY: number | null;
}

/** Siempre quedan 5 mm a la vista, para poder volver a cogerlo. */
export function dentroDeHoja(c: Caja): Caja {
  return {
    x: redondear(limitar(c.x, Math.max(-210, 5 - c.w), A4.ancho - 5)),
    y: redondear(limitar(c.y, Math.max(-297, 5 - c.h), A4.alto - 5)),
    w: redondear(c.w),
    h: redondear(c.h),
  };
}

/** Mueve una caja. Con `guias`, se pega a ellas o a la rejilla, solo en los ejes en que se mueve. */
export function mover(c: Caja, dx: number, dy: number, guias: Guias | null): Ajustada {
  const libre = { ...c, x: c.x + dx, y: c.y + dy };
  if (!guias) return { caja: dentroDeHoja(libre), guiaX: null, guiaY: null };
  const quieto = { ajuste: 0, guia: null };
  const x = dx ? iman([libre.x, libre.x + c.w / 2, libre.x + c.w], guias.x) : quieto;
  const y = dy ? iman([libre.y, libre.y + c.h / 2, libre.y + c.h], guias.y) : quieto;
  return { caja: dentroDeHoja({ ...libre, x: libre.x + x.ajuste, y: libre.y + y.ajuste }), guiaX: x.guia, guiaY: y.guia };
}

/** Tirador: puntos cardinales (n, s, e, o) y esquinas. */
export type Asa = "n" | "s" | "e" | "o" | "ne" | "no" | "se" | "so";

export const TAM_MIN = 0.2;

/**
 * Redimensiona tirando de un asa: el lado contrario no se mueve, tampoco si la
 * caja está girada. `proporcion` mantiene ancho/alto al tirar de una esquina.
 */
export function redimensionar(c: Caja & { rot?: number }, asa: Asa, dx: number, dy: number, guias: Guias | null, proporcion = false): Ajustada {
  const sx = asa.includes("e") ? 1 : asa.includes("o") ? -1 : 0;
  const sy = asa.includes("s") ? 1 : asa.includes("n") ? -1 : 0;
  const enEsquina = sx !== 0 && sy !== 0;
  let guiaX: number | null = null;
  let guiaY: number | null = null;
  if (guias && !c.rot && !(proporcion && enEsquina)) {
    if (sx && dx) {
      const r = iman([(sx > 0 ? c.x + c.w : c.x) + dx], guias.x);
      dx += r.ajuste;
      guiaX = r.guia;
    }
    if (sy && dy) {
      const r = iman([(sy > 0 ? c.y + c.h : c.y) + dy], guias.y);
      dy += r.ajuste;
      guiaY = r.guia;
    }
  }
  const a = ((c.rot ?? 0) * Math.PI) / 180;
  const [cos, sen] = [Math.cos(a), Math.sin(a)];
  let w = limitar(c.w + sx * (dx * cos + dy * sen), TAM_MIN, 420);
  let h = limitar(c.h + sy * (-dx * sen + dy * cos), TAM_MIN, 594);
  if (proporcion && enEsquina) {
    const k = Math.min(Math.max(w / c.w, h / c.h), 420 / c.w, 594 / c.h);
    w = c.w * k;
    h = c.h * k;
  }
  // El centro se desplaza la mitad de lo que crece, en los ejes de la caja.
  const ex = (sx * (w - c.w)) / 2;
  const ey = (sy * (h - c.h)) / 2;
  const cx = c.x + c.w / 2 + ex * cos - ey * sen;
  const cy = c.y + c.h / 2 + ex * sen + ey * cos;
  return { caja: dentroDeHoja({ x: cx - w / 2, y: cy - h / 2, w, h }), guiaX, guiaY };
}

/** ¿Cae el punto dentro de la caja (girada o no)? `margen` ayuda a acertar en las líneas finas. */
export function contiene(c: Caja & { rot?: number }, x: number, y: number, margen = 0): boolean {
  const a = ((c.rot ?? 0) * Math.PI) / 180;
  const [dx, dy] = [x - c.x - c.w / 2, y - c.y - c.h / 2];
  const lx = dx * Math.cos(a) + dy * Math.sin(a);
  const ly = -dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= c.w / 2 + margen && Math.abs(ly) <= c.h / 2 + margen;
}

/** Lo seleccionado es un elemento o la zona de contenido. */
export const ZONA = "zona";

/** Ids de lo que hay bajo un punto, de delante atrás. Lo oculto y lo bloqueado no se toca desde la hoja. */
export function bajoElPunto(d: Diseno, pagina: NombrePagina, x: number, y: number, margen = 0): string[] {
  const ids = porCapas(d.paginas[pagina].elementos)
    .reverse()
    .filter((e) => !e.oculto && !e.bloqueado && contiene(e, x, y, margen))
    .map((e) => e.id);
  // La zona se deja para el final: es grande y taparía lo que hay debajo.
  const zona = cajaZona(d, pagina);
  return zona && contiene(zona, x, y) ? [...ids, ZONA] : ids;
}
