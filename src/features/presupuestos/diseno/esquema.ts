/**
 * Diseño de una plantilla de presupuesto (`plantillas_presupuesto.diseno_json`).
 * Medidas en milímetros sobre un A4 (210 × 297) y tipos de letra en puntos.
 * El PDF y el editor visual se pintan a partir de este mismo JSON.
 */
import { z } from "zod";

export const A4 = { ancho: 210, alto: 297 } as const;

export const FUENTES = ["Inter", "Archivo", "Archivo Narrow", "Source Serif 4", "IBM Plex Mono"] as const;
export type Fuente = (typeof FUENTES)[number];

const hex = z.string().regex(/^#[0-9a-f]{6}$/i, "Color no válido (usa #rrggbb)");

const coloresEsquema = z.strictObject({
  primario: hex,
  secundario: hex,
  texto: hex,
  textoSuave: hex,
  fondo: hex,
  lineas: hex,
});
export type Colores = z.infer<typeof coloresEsquema>;

/**
 * Color de un elemento: uno del tema (cambia con él) o uno fijo.
 * "sobrePrimario" y "sobreSecundario" eligen la tinta que mejor se lee encima.
 */
const color = z.union([
  z.enum(["primario", "secundario", "texto", "textoSuave", "fondo", "lineas", "sobrePrimario", "sobreSecundario"]),
  hex,
]);
export type ColorElemento = z.infer<typeof color>;

const alinear = z.enum(["izq", "centro", "der"]);
export type Alineacion = z.infer<typeof alinear>;

const base = {
  id: z.string().min(1),
  x: z.number().min(-210).max(420),
  y: z.number().min(-297).max(594),
  w: z.number().positive().max(420),
  h: z.number().positive().max(594),
  rot: z.number().min(-360).max(360).optional(),
  z: z.number().int(),
  bloqueado: z.boolean().optional(),
  oculto: z.boolean().optional(),
};

const opacidad = z.number().min(0).max(1);
const tam = z.number().min(5).max(120);
const bloque = z.strictObject({
  alinear,
  color,
  colorSuave: color,
  /** Rótulo pequeño encima («Para», «De»). Vacío = sin rótulo. */
  rotulo: z.string().max(40),
});

const elemento = z.discriminatedUnion("tipo", [
  z.strictObject({ ...base, tipo: z.literal("logo"), props: z.strictObject({ alinear, blanco: z.boolean(), color }) }),
  z.strictObject({
    ...base,
    tipo: z.literal("imagen"),
    props: z.strictObject({
      /** "fija": la de `ruta`. "portada": la que elige cada presupuesto (o `ruta` si no elige). */
      origen: z.enum(["fija", "portada"]),
      ruta: z.string().nullable(),
      ajuste: z.enum(["cubrir", "contener"]),
      opacidad,
      radio: z.number().min(0).max(100),
    }),
  }),
  z.strictObject({
    ...base,
    tipo: z.literal("texto"),
    props: z.strictObject({
      texto: z.string().max(5000),
      fuente: z.enum(["titulos", "texto"]),
      tam,
      negrita: z.boolean(),
      color,
      alinear,
      interlineado: z.number().min(0.8).max(3),
    }),
  }),
  z.strictObject({
    ...base,
    tipo: z.literal("forma"),
    props: z.strictObject({ color, opacidad, radio: z.number().min(0).max(100) }),
  }),
  z.strictObject({ ...base, tipo: z.literal("datosEmisor"), props: bloque }),
  z.strictObject({ ...base, tipo: z.literal("datosCliente"), props: bloque }),
  z.strictObject({ ...base, tipo: z.literal("meta"), props: bloque }),
]);
export type Elemento = z.infer<typeof elemento>;
export type TipoElemento = Elemento["tipo"];
export const TIPOS_ELEMENTO: TipoElemento[] = ["logo", "imagen", "texto", "forma", "datosEmisor", "datosCliente", "meta"];

const elementos = z.array(elemento).max(200);
const paginaOpcional = z.strictObject({ activa: z.boolean(), elementos });

const margen = z.number().min(5).max(60);
const margenesEsquema = z.strictObject({ sup: margen, inf: margen, izq: margen, der: margen });
export type Margenes = z.infer<typeof margenesEsquema>;

const temaEsquema = z.strictObject({
  /** Primario y secundario salen de Ajustes → Tus datos en vez de `colores`. */
  coloresDeAjustes: z.boolean(),
  colores: coloresEsquema,
  fuenteTitulos: z.enum(FUENTES),
  fuenteTexto: z.enum(FUENTES),
  tamBase: z.number().min(9).max(11),
  /** Tamaño del importe total, en puntos. */
  tamTotal: z.number().min(9).max(36),
  tabla: z.enum(["minimal", "bandas", "bloque"]),
  totales: z.enum(["alineado", "bloque"]),
  margenes: margenesEsquema,
});
export type Tema = z.infer<typeof temaEsquema>;

export const disenoEsquema = z
  .strictObject({
    v: z.literal(1),
    tema: temaEsquema,
    paginas: z.strictObject({
      portada: paginaOpcional,
      primera: z.strictObject({
        elementos,
        zonaContenido: z.strictObject({
          x: z.number().min(0),
          y: z.number().min(0),
          w: z.number().min(100, "La zona de contenido es demasiado estrecha"),
          h: z.number().min(40, "La zona de contenido es demasiado baja"),
        }),
      }),
      siguientes: z.strictObject({ elementos }),
      sobreMi: paginaOpcional,
      condiciones: paginaOpcional,
    }),
  })
  .superRefine((d, ctx) => {
    const zona = d.paginas.primera.zonaContenido;
    if (zona.x + zona.w > A4.ancho + 0.01 || zona.y + zona.h > A4.alto + 0.01) {
      ctx.addIssue({ code: "custom", message: "La zona de contenido se sale de la hoja", path: ["paginas", "primera", "zonaContenido"] });
    }
    for (const [nombre, p] of Object.entries(d.paginas)) {
      if (new Set(p.elementos.map((e) => e.id)).size !== p.elementos.length) {
        ctx.addIssue({ code: "custom", message: "Hay elementos con el mismo id", path: ["paginas", nombre] });
      }
    }
  });
export type Diseno = z.infer<typeof disenoEsquema>;
export type NombrePagina = keyof Diseno["paginas"];

/** Valida un diseño. Lanza un error legible con el primer problema. */
export function validarDiseno(valor: unknown): Diseno {
  const r = disenoEsquema.safeParse(valor);
  if (r.success) return r.data;
  const p = r.error.issues[0];
  throw new Error(`Diseño no válido (${p.path.join(".") || "raíz"}): ${p.message}`);
}

export function leerDiseno(json: string): Diseno {
  let valor: unknown;
  try {
    valor = JSON.parse(json);
  } catch {
    throw new Error("Diseño no válido: no es JSON.");
  }
  return validarDiseno(valor);
}
