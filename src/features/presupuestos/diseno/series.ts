/** Plantillas de serie y combinaciones de color. */
import { A4, type Alineacion, type ColorElemento, type Colores, type Diseno, type Elemento, type Margenes, type Tema } from "./esquema";

type Caja = [x: number, y: number, w: number, h: number];
const caja = ([x, y, w, h]: Caja) => ({ x, y, w, h });

const forma = (c: Caja, color: ColorElemento, radio = 0) => ({ ...caja(c), tipo: "forma" as const, props: { color, opacidad: 1, radio } });

const texto = (
  c: Caja,
  t: string,
  o: { tam: number; titulos?: boolean; negrita?: boolean; color?: ColorElemento; alinear?: Alineacion; interlineado?: number },
) => ({
  ...caja(c),
  tipo: "texto" as const,
  props: {
    texto: t,
    fuente: o.titulos ? ("titulos" as const) : ("texto" as const),
    tam: o.tam,
    negrita: o.negrita ?? false,
    color: o.color ?? ("texto" as const),
    alinear: o.alinear ?? ("izq" as const),
    interlineado: o.interlineado ?? 1.3,
  },
});

const logo = (c: Caja, alinear: Alineacion = "izq", blanco = false, color: ColorElemento = "texto") => ({
  ...caja(c),
  tipo: "logo" as const,
  props: { alinear, blanco, color },
});

const bloque = <T extends "datosEmisor" | "datosCliente" | "meta">(tipo: T, c: Caja, rotulo = "", alinear: Alineacion = "izq") => ({
  ...caja(c),
  tipo,
  props: { alinear, color: "texto" as const, colorSuave: "textoSuave" as const, rotulo },
});

type SinId<T> = T extends unknown ? Omit<T, "id" | "z"> : never;
/** Pone id y orden: el último queda delante. */
const capas = (prefijo: string, ...lista: SinId<Elemento>[]): Elemento[] =>
  lista.map((e, i) => ({ ...e, id: `${prefijo}-${i + 1}`, z: i }) as Elemento);

const NEUTROS = { texto: "#18181b", textoSuave: "#63636b", fondo: "#ffffff", lineas: "#e0e0e4" };
const MARCA = { primario: "#4338ca", secundario: "#ea580c" };

/** Combinaciones listas para elegir. Todas pasan el contraste mínimo (hay un test). */
export const COMBINACIONES: { nombre: string; colores: Colores }[] = [
  { nombre: "Índigo", colores: { ...NEUTROS, ...MARCA } },
  { nombre: "Bosque", colores: { primario: "#14532d", secundario: "#ca8a04", texto: "#1c1917", textoSuave: "#625c57", fondo: "#ffffff", lineas: "#e2dfdc" } },
  { nombre: "Océano", colores: { primario: "#0c4a6e", secundario: "#0891b2", texto: "#0f172a", textoSuave: "#56637a", fondo: "#ffffff", lineas: "#dde4ec" } },
  { nombre: "Terracota", colores: { primario: "#9a3412", secundario: "#1e3a5f", texto: "#292018", textoSuave: "#6b5d50", fondo: "#fdfaf6", lineas: "#e8ddd0" } },
  { nombre: "Ciruela", colores: { primario: "#6b214f", secundario: "#d97706", texto: "#1f1520", textoSuave: "#685a69", fondo: "#ffffff", lineas: "#e7dfe7" } },
  { nombre: "Tinta", colores: { primario: "#18181b", secundario: "#dc2626", texto: "#18181b", textoSuave: "#5f5f67", fondo: "#ffffff", lineas: "#d9d9de" } },
];

const tema = (t: Omit<Tema, "coloresDeAjustes" | "colores" | "tamBase"> & { tamBase?: number }): Tema => ({
  coloresDeAjustes: true,
  colores: { ...NEUTROS, ...MARCA },
  tamBase: 9.5,
  ...t,
});

const zona = (y: number, m: Margenes) => ({ x: m.izq, y, w: A4.ancho - m.izq - m.der, h: A4.alto - m.inf - y });
const vacia = { activa: false, elementos: [] };

/** Pie común: contacto y texto de Ajustes a la izquierda; página a la derecha. */
const pie = (m: Margenes, y = 280) => {
  const ancho = A4.ancho - m.izq - m.der;
  return [
    texto([m.izq, y, ancho - 24, 9], "{contacto}\n{pie}", { tam: 7.5, color: "textoSuave" }),
    texto([A4.ancho - m.der - 20, y, 20, 5], "{pagina} / {paginas}", { tam: 7.5, color: "textoSuave", alinear: "der" }),
  ];
};

const imagen = (c: Caja, origen: "fija" | "portada" = "fija") => ({
  ...caja(c),
  tipo: "imagen" as const,
  props: { origen, ruta: null, ajuste: "cubrir" as const, opacidad: 1, radio: 0 },
});

const tituloHoja = (m: Margenes, t: string) => [
  texto([m.izq, 22, A4.ancho - m.izq - m.der, 13], t, { tam: 25, titulos: true, negrita: true, interlineado: 1.1 }),
  forma([m.izq, 37, 14, 1], "secundario"),
];

/** Condiciones, forma de pago y firma. Todo sale de los datos: no hay nada que rellenar. */
export function hojaCondiciones(m: Margenes, ...fondo: SinId<Elemento>[]): Elemento[] {
  const ancho = A4.ancho - m.izq - m.der;
  const hueco = 8;
  const w = (ancho - 2 * hueco) / 3;
  const campo = (i: number, rotulo: string) => {
    const x = m.izq + i * (w + hueco);
    return [forma([x, 248, w, 0.3], "texto"), texto([x, 250, w, 5], rotulo, { tam: 8, color: "textoSuave" })];
  };
  return capas(
    "c",
    ...fondo,
    ...tituloHoja(m, "Condiciones y aceptación"),
    texto([m.izq, 48, ancho, 120], "{condiciones}\n\n{pago}", { tam: 9.5, interlineado: 1.45 }),
    texto([m.izq, 180, ancho, 8], "Aceptación", { tam: 13, titulos: true, negrita: true, color: "primario" }),
    texto([m.izq, 190, ancho, 12], "Acepto el presupuesto {numero}, de fecha {fecha}, por un total de {total}.", { tam: 9.5, interlineado: 1.45 }),
    ...campo(0, "Nombre y NIF"),
    ...campo(1, "Fecha"),
    ...campo(2, "Firma"),
    ...pie(m),
  );
}

/** Presentación y dos trabajos con pie de foto. Los textos entre corchetes son para cambiarlos. */
export function hojaSobreMi(m: Margenes): Elemento[] {
  const ancho = A4.ancho - m.izq - m.der;
  const w = (ancho - 8) / 2;
  const h = Math.round(w * 0.75);
  const trabajo = (i: number) => {
    const x = m.izq + i * (w + 8);
    return [imagen([x, 126, w, h]), texto([x, 126 + h + 3, w, 10], `[Trabajo ${i + 1}: qué hiciste y para quién]`, { tam: 9, color: "textoSuave" })];
  };
  return capas(
    "m",
    ...tituloHoja(m, "Sobre mí"),
    texto([m.izq, 48, ancho, 55], "[Preséntate en unas líneas: a qué te dedicas, tu experiencia y cómo trabajas]", { tam: 11, interlineado: 1.5 }),
    texto([m.izq, 112, ancho, 8], "Algunos trabajos", { tam: 13, titulos: true, negrita: true, color: "primario" }),
    ...trabajo(0),
    ...trabajo(1),
    ...pie(m),
  );
}

/** Imagen grande arriba (la de cada presupuesto) y título debajo. */
export function hojaPortada(): Elemento[] {
  return capas(
    "p",
    forma([0, 0, 210, 168], "primario"),
    imagen([0, 0, 210, 168], "portada"),
    forma([20, 164, 34, 8], "secundario"),
    texto([20, 186, 170, 54], "Propuesta para\n{cliente}", { tam: 42, titulos: true, negrita: true, interlineado: 1.08 }),
    texto([20, 262, 80, 12], "{fecha}\nPresupuesto {numero}", { tam: 9.5, color: "textoSuave", interlineado: 1.45 }),
    logo([120, 256, 70, 18], "der"),
  );
}

function estudio(): Diseno {
  const m: Margenes = { sup: 24, inf: 24, izq: 18, der: 18 };
  return {
    v: 1,
    tema: tema({ fuenteTitulos: "Archivo", fuenteTexto: "Inter", tamTotal: 14, tabla: "bloque", totales: "bloque", margenes: m }),
    paginas: {
      portada: vacia,
      primera: {
        elementos: capas(
          "e1",
          forma([0, 0, 210, 42], "primario"),
          forma([0, 42, 210, 1.6], "secundario"),
          logo([18, 11, 78, 20], "izq", true, "sobrePrimario"),
          texto([102, 11, 90, 12], "Presupuesto", { tam: 25, titulos: true, negrita: true, color: "sobrePrimario", alinear: "der", interlineado: 1.1 }),
          texto([102, 24, 90, 7], "{numero}", { tam: 11, color: "sobrePrimario", alinear: "der" }),
          bloque("datosCliente", [18, 54, 62, 30], "Para"),
          bloque("datosEmisor", [84, 54, 56, 30], "De"),
          bloque("meta", [146, 54, 46, 30], "Detalles"),
          ...pie(m),
        ),
        zonaContenido: zona(92, m),
      },
      siguientes: {
        elementos: capas(
          "s",
          forma([0, 0, 210, 5], "primario"),
          texto([18, 11, 174, 6], "Presupuesto {numero}  ·  {cliente}", { tam: 8, color: "textoSuave" }),
          ...pie(m),
        ),
      },
      sobreMi: vacia,
      condiciones: { activa: false, elementos: hojaCondiciones(m, forma([0, 0, 210, 5], "primario")) },
    },
  };
}

function editorial(): Diseno {
  const m: Margenes = { sup: 26, inf: 26, izq: 30, der: 20 };
  const linea = forma([16, 22, 0.9, 253], "secundario");
  return {
    v: 1,
    tema: tema({ fuenteTitulos: "Source Serif 4", fuenteTexto: "Inter", tamTotal: 15, tabla: "minimal", totales: "alineado", margenes: m }),
    paginas: {
      portada: { activa: true, elementos: hojaPortada() },
      primera: {
        elementos: capas(
          "e1",
          linea,
          texto([30, 22, 100, 16], "Presupuesto", { tam: 30, titulos: true, negrita: true, interlineado: 1.1 }),
          logo([140, 22, 50, 15], "der"),
          bloque("datosCliente", [30, 52, 54, 30], "Para"),
          bloque("datosEmisor", [88, 52, 54, 30], "De"),
          bloque("meta", [146, 52, 44, 30], "Detalles"),
          ...pie(m, 279),
        ),
        zonaContenido: zona(94, m),
      },
      siguientes: {
        elementos: capas("s", linea, texto([30, 14, 160, 6], "{cliente}  ·  {numero}", { tam: 8, color: "textoSuave" }), ...pie(m, 279)),
      },
      sobreMi: vacia,
      condiciones: { activa: false, elementos: hojaCondiciones(m, linea) },
    },
  };
}

function minimal(): Diseno {
  const m: Margenes = { sup: 24, inf: 24, izq: 22, der: 22 };
  return {
    v: 1,
    tema: tema({ fuenteTitulos: "Archivo", fuenteTexto: "Archivo", tamTotal: 26, tabla: "minimal", totales: "alineado", margenes: m }),
    paginas: {
      portada: vacia,
      primera: {
        elementos: capas(
          "e1",
          logo([22, 20, 60, 14]),
          bloque("meta", [142, 20, 46, 22]),
          texto([22, 46, 166, 20], "{cliente}", { tam: 32, titulos: true, negrita: true, interlineado: 1.1 }),
          forma([22, 68, 12, 1], "primario"),
          bloque("datosEmisor", [22, 74, 90, 24]),
          ...pie(m),
        ),
        zonaContenido: zona(105, m),
      },
      siguientes: {
        elementos: capas("s", texto([22, 13, 166, 6], "{numero}", { tam: 8, color: "textoSuave" }), ...pie(m)),
      },
      sobreMi: vacia,
      condiciones: { activa: false, elementos: hojaCondiciones(m) },
    },
  };
}

export const SERIES = [
  { serie: "estudio", nombre: "Estudio", descripcion: "Banda de color, tabla y totales en bloque", crear: estudio },
  { serie: "editorial", nombre: "Editorial", descripcion: "Portada grande y mucho aire", crear: editorial },
  { serie: "minimal", nombre: "Minimal", descripcion: "Blanco y negro con un acento", crear: minimal },
] as const;
