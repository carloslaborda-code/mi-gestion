import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { pdf } from "@react-pdf/renderer";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, it } from "vitest";
import type { DatosEmisor } from "../../ajustes/datos";
import { presupuestoEjemplo } from "../diseno/ejemplo";
import { TIPOS_ELEMENTO, type Diseno, type Elemento } from "../diseno/esquema";
import { REMITE_A_CONDICIONES } from "../diseno/contenido";
import { hojaPortada, hojaSobreMi, SERIES } from "../diseno/series";
import type { DatosPdf } from "../diseno/pintar";
import { DocumentoPdf } from "./DocumentoPdf";
import { registrarFuentes } from "./fuentes";

/** Con PDF_SALIDA=carpeta, los tests dejan ahí los PDF para mirarlos. */
const SALIDA = process.env.PDF_SALIDA;
const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAEBgIApD5fRAAAAABJRU5ErkJggg==";

const emisor: DatosEmisor = {
  nombre: "Estudio Nómada",
  nif: "12345678Z",
  direccion: "Calle Mayor 12, 2.º B, 28013 Madrid",
  email: "hola@nomada.example",
  telefono: "611222333",
  logo: null,
  iban: "ES9121000418450200051332",
  texto_pie_presupuesto: "Gracias por confiar en nosotros.",
  color_primario: "#4338ca",
  color_secundario: "#ea580c",
};

const serie = (nombre: string) => SERIES.find((s) => s.serie === nombre)!.crear();

function datos(diseno: Diseno, cambios: Partial<DatosPdf> = {}): DatosPdf {
  return { ...presupuestoEjemplo(emisor), diseno, imagenes: { logo: null, logoBlanco: null, portada: null, recursos: {} }, ...cambios };
}

async function paginas(d: DatosPdf, nombre: string) {
  const blob = await pdf(createElement(DocumentoPdf, d) as unknown as Parameters<typeof pdf>[0]).toBlob();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (SALIDA) {
    mkdirSync(SALIDA, { recursive: true });
    writeFileSync(join(SALIDA, `${nombre}.pdf`), bytes);
  }
  const doc = await getDocument({ data: bytes, verbosity: 0 }).promise;
  const hojas: { texto: string; items: { str: string; x: number; y: number }[] }[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const { items } = await (await doc.getPage(i)).getTextContent();
    const textos = items.flatMap((t) => ("str" in t && t.str.trim() ? [{ str: t.str, x: t.transform[4], y: t.transform[5] }] : []));
    hojas.push({ texto: textos.map((t) => t.str).join(" ").replace(/\s+/g, " "), items: textos });
  }
  return hojas;
}

beforeAll(() => registrarFuentes((u) => join(process.cwd(), u)));

describe("PDF de las plantillas de serie", () => {
  it.each(SERIES.map((s) => s.serie))("%s: sale completo, con acentos y €", async (nombre) => {
    const hojas = await paginas(datos(serie(nombre)), nombre);
    expect(hojas).toHaveLength(nombre === "editorial" ? 2 : 1);
    const todo = hojas.map((h) => h.texto).join(" ");
    for (const t of ["Cafetería Sol y Sombra", "Estudio Nómada", "NIF 12345678Z", "Diseño y desarrollo", "Retención", "ES91 2100"]) {
      if (t === "Retención") expect(todo).not.toContain(t);
      else expect(todo).toContain(t);
    }
    // Único: 750 + 2 × 125 − 10 % = 975 → con IVA 1.179,75. Mensual: 30 → 36,30.
    expect(todo).toContain("1.179,75 €");
    expect(todo).toContain("36,30 €");
    expect(todo).toContain(`${hojas.length} / ${hojas.length}`);
    expect(todo).not.toMatch(/\{\w+\}/);
  });

  it.each(SERIES.map((s) => s.serie))("%s: 60 líneas pasan de página sin perder ninguna", async (nombre) => {
    const base = presupuestoEjemplo(emisor);
    const lineas = Array.from({ length: 60 }, (_, i) => ({ ...base.lineas[0], concepto: `Concepto ${String(i + 1).padStart(2, "0")}`, precio_unitario_cent: 100 }));
    const hojas = await paginas(datos(serie(nombre), { lineas }), `${nombre}-largo`);
    const cuerpo = hojas.slice(nombre === "editorial" ? 1 : 0);
    expect(cuerpo.length).toBeGreaterThan(1);
    const encontrados = cuerpo.flatMap((h) => h.texto.match(/Concepto \d\d/g) ?? []);
    expect(encontrados).toEqual(lineas.map((l) => l.concepto));
    expect(cuerpo.at(-1)!.texto).toContain(`${hojas.length} / ${hojas.length}`);
    // El contenido respeta el margen inferior en todas las hojas.
    const limite = (serie(nombre).tema.margenes.inf * 72) / 25.4;
    for (const h of cuerpo) for (const t of h.items) if (/^Concepto \d/.test(t.str)) expect(t.y).toBeGreaterThan(limite);
  });

  it("aguanta nombres, conceptos y condiciones muy largos", async () => {
    const base = presupuestoEjemplo(emisor);
    for (const s of SERIES) {
      const hojas = await paginas(
        datos(s.crear(), {
          cliente: { ...base.cliente, nombre_negocio: "Asociación de Comerciantes y Hosteleros del Casco Antiguo de Santiago de Compostela" },
          lineas: [{ ...base.lineas[0], concepto: "Texto largo del concepto. ".repeat(20), retencion: 0 } as never, ...base.lineas],
          presupuesto: { ...base.presupuesto, retencion_pct: 15, condiciones: "Condición del servicio que ocupa su línea.\n".repeat(70) },
        }),
        `${s.serie}-extremo`,
      );
      const todo = hojas.map((h) => h.texto).join(" ");
      expect(todo.match(/Condición del servicio/g)).toHaveLength(70);
      expect(todo).toContain("Retención IRPF 15 %");
    }
  });
});

describe("hojas opcionales", () => {
  const con = (cambios: Partial<DatosPdf["presupuesto"]>) => ({ presupuesto: { ...presupuestoEjemplo(emisor).presupuesto, ...cambios } });
  const veces = (hojas: { texto: string }[], t: string) => hojas.map((h) => h.texto.split(t).length - 1);

  it.each(SERIES.map((s) => s.serie))("%s: la hoja de condiciones va al final y no repite nada", async (nombre) => {
    const hojas = await paginas(datos(serie(nombre), con({ paginas_json: '{"condiciones":true}' })), `${nombre}-condiciones`);
    const cero = Array(hojas.length - 1).fill(0);
    for (const t of ["50 % al aceptar", "ES91 2100", "Acepto el presupuesto", "Firma"]) expect(veces(hojas, t), t).toEqual([...cero, 1]);
    expect(hojas.at(-1)!.texto).toContain(`${hojas.length} / ${hojas.length}`);
    expect(hojas.at(-1)!.texto).toContain("1.179,75 € + 36,30 €/mes");
  });

  it("unas condiciones que no caben se quedan enteras en el cuerpo", async () => {
    const hojas = await paginas(datos(serie("estudio"), con({ paginas_json: '{"condiciones":true}', condiciones: "Condición larga.\n".repeat(120) })), "condiciones-largas");
    expect(hojas.slice(0, -1).map((h) => h.texto).join(" ").match(/Condición larga/g)).toHaveLength(120);
    expect(hojas.at(-1)!.texto).not.toContain("Condición larga");
    expect(hojas.at(-1)!.texto).toContain(REMITE_A_CONDICIONES);
  });

  it("portada, introducción, Sobre mí y condiciones, en orden; el presupuesto quita las que quiera", async () => {
    const d = serie("estudio");
    d.paginas.portada = { activa: true, elementos: hojaPortada() };
    d.paginas.sobreMi = { activa: true, elementos: hojaSobreMi(d.tema.margenes) };
    d.paginas.condiciones.activa = true;
    const intro = "Hola, {cliente}: esta es la propuesta de {fecha}.";
    const imagenes = { logo: null, logoBlanco: null, portada: PIXEL, recursos: {} };
    const todas = await paginas(datos(d, { ...con({ intro }), imagenes }), "todas-las-hojas");
    expect(todas).toHaveLength(4);
    ["Propuesta para", "Hola, Cafetería Sol y Sombra: esta", "Sobre mí", "Aceptación"].forEach((t, i) => expect(todas[i].texto).toContain(t));
    const menos = await paginas(datos(d, con({ paginas_json: '{"portada":false,"sobreMi":false,"condiciones":false}' })), "sin-hojas");
    expect(menos).toHaveLength(1);
    expect(menos[0].texto).toContain("50 % al aceptar");
  });
});

describe("paginación", () => {
  it("nunca termina en una hoja vacía, sea cual sea el largo", async () => {
    const base = presupuestoEjemplo(emisor);
    const d = serie("estudio");
    d.paginas.siguientes.elementos = [];
    for (let n = 1; n <= 24; n++) {
      const presupuesto = { ...base.presupuesto, condiciones: Array.from({ length: n }, (_, i) => `Línea ${i + 1}`).join("\n") };
      const hojas = await paginas(datos(d, { presupuesto }), "corte");
      expect(hojas.at(-1)!.texto, `${n} líneas`).not.toBe("");
    }
  });

  it("un bloque de datos más alto que su caja no monta sus líneas", async () => {
    const d = serie("editorial");
    const largo = { ...emisor, direccion: "Avenida de la Constitución 1234, escalera izquierda, entresuelo 2.ª, 28013 Madrid" };
    const [, hoja] = await paginas(datos(d, { emisor: largo }), "bloque-alto");
    const columna = hoja.items.filter((t) => Math.abs(t.x - (88 * 72) / 25.4) < 1 && t.y > 560).map((t) => t.y);
    for (let i = 1; i < columna.length; i++) expect(columna[i - 1] - columna[i]).toBeGreaterThan(11);
  });
});

describe("elementos", () => {
  it("cada tipo de elemento se pinta", async () => {
    const caja = { x: 20, y: 20, w: 60, h: 20, z: 1 };
    const bloque = { alinear: "izq", color: "texto", colorSuave: "textoSuave", rotulo: "Rótulo" } as const;
    const muestras: Record<string, Elemento> = {
      logo: { ...caja, id: "a", tipo: "logo", props: { alinear: "izq", blanco: false, color: "texto" } },
      imagen: { ...caja, id: "a", tipo: "imagen", props: { origen: "fija", ruta: "recursos/x.png", ajuste: "cubrir", opacidad: 1, radio: 2 } },
      texto: { ...caja, id: "a", tipo: "texto", props: { texto: "Hola {cliente}", fuente: "titulos", tam: 10, negrita: true, color: "#ff0000", alinear: "der", interlineado: 1.2 } },
      forma: { ...caja, id: "a", tipo: "forma", props: { color: "secundario", opacidad: 0.5, radio: 1 } },
      datosEmisor: { ...caja, id: "a", tipo: "datosEmisor", props: bloque },
      datosCliente: { ...caja, id: "a", tipo: "datosCliente", props: bloque },
      meta: { ...caja, id: "a", tipo: "meta", props: bloque },
    };
    expect(Object.keys(muestras).sort()).toEqual([...TIPOS_ELEMENTO].sort());
    const imagenes = { logo: PIXEL, logoBlanco: null, portada: null, recursos: { "recursos/x.png": PIXEL } };
    const peso = async (elementos: Elemento[]) => {
      const d = serie("minimal");
      d.paginas.primera.elementos = elementos;
      const blob = await pdf(createElement(DocumentoPdf, datos(d, { imagenes })) as unknown as Parameters<typeof pdf>[0]).toBlob();
      const doc = await getDocument({ data: new Uint8Array(await blob.arrayBuffer()), verbosity: 0 }).promise;
      return (await (await doc.getPage(1)).getOperatorList()).fnArray.length;
    };
    const vacio = await peso([]);
    for (const [tipo, e] of Object.entries(muestras)) {
      expect(await peso([e]), tipo).toBeGreaterThan(vacio);
      expect(await peso([{ ...e, oculto: true }]), `${tipo} oculto`).toBe(vacio);
    }
  });
});
