import { describe, expect, it } from "vitest";
import type { DatosEmisor } from "../../ajustes/datos";
import { lineasBloque, rellenar, valoresDe } from "./contenido";
import { presupuestoEjemplo } from "./ejemplo";
import { leerDiseno, validarDiseno } from "./esquema";
import { avisosContraste, coloresDe, conMargenes, contraste, mezclar, mmAPt, resolverColor, tamQueCabe, tintaSobre } from "./medidas";
import { COMBINACIONES, SERIES } from "./series";

const emisor: DatosEmisor = {
  nombre: "Estudio Nómada",
  nif: null,
  direccion: null,
  email: "hola@nomada.example",
  telefono: null,
  logo: null,
  iban: null,
  texto_pie_presupuesto: null,
  color_primario: "#112233",
  color_secundario: "#445566",
};

describe("esquema", () => {
  it.each(SERIES.map((s) => [s.serie, s] as const))("la plantilla de serie %s es válida y sobrevive a JSON", (_, s) => {
    const d = validarDiseno(s.crear());
    expect(leerDiseno(JSON.stringify(d))).toEqual(d);
  });

  it("rechaza lo que no es un diseño, con un error legible", () => {
    const d = SERIES[0].crear();
    expect(() => leerDiseno("{")).toThrow(/no es JSON/);
    expect(() => validarDiseno({ ...d, v: 2 })).toThrow(/Diseño no válido \(v\)/);
    expect(() => validarDiseno({ ...d, tema: { ...d.tema, colores: { ...d.tema.colores, primario: "rojo" } } })).toThrow(/#rrggbb/);
    const zona = { x: 20, y: 100, w: 195, h: 100 };
    expect(() => validarDiseno({ ...d, paginas: { ...d.paginas, primera: { ...d.paginas.primera, zonaContenido: zona } } })).toThrow(/se sale/);
    const [e] = d.paginas.primera.elementos;
    expect(() => validarDiseno({ ...d, paginas: { ...d.paginas, siguientes: { elementos: [e, e] } } })).toThrow(/mismo id/);
  });
});

describe("medidas y colores", () => {
  it("pasa de milímetros a puntos", () => {
    expect(mmAPt(25.4)).toBe(72);
    expect(mmAPt(210)).toBeCloseTo(595.28, 2);
    expect(mmAPt(297)).toBeCloseTo(841.89, 2);
  });

  it("calcula el contraste y elige la tinta que se lee", () => {
    expect(contraste("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contraste("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
    expect(tintaSobre("#1e1b4b")).toBe("#ffffff");
    expect(tintaSobre("#fde047")).toBe("#18181b");
    expect(mezclar("#000000", "#ffffff", 0.5)).toBe("#808080");
  });

  it("todas las combinaciones y plantillas de serie llegan al contraste mínimo", () => {
    for (const c of COMBINACIONES) expect([c.nombre, avisosContraste(c.colores)]).toEqual([c.nombre, []]);
    for (const s of SERIES) expect([s.serie, avisosContraste(s.crear().tema.colores)]).toEqual([s.serie, []]);
    expect(avisosContraste({ ...COMBINACIONES[0].colores, texto: "#cccccc", fondo: "#ffffff" })[0]).toMatch(/El texto se lee mal.*1,6/);
  });

  it("los colores de Ajustes solo se aplican si la plantilla los usa", () => {
    const d = SERIES[0].crear();
    const con = (coloresDeAjustes: boolean) => coloresDe({ ...d, tema: { ...d.tema, coloresDeAjustes } }, emisor);
    expect(con(true)).toMatchObject({ primario: "#112233", secundario: "#445566", texto: d.tema.colores.texto });
    expect(con(false)).toEqual(d.tema.colores);
    expect(resolverColor("primario", con(true))).toBe("#112233");
    expect(resolverColor("sobrePrimario", con(true))).toBe("#ffffff");
    expect(resolverColor("#abcdef", con(true))).toBe("#abcdef");
  });

  it("cualquier margen que deja poner el editor da un diseño válido", () => {
    for (const s of SERIES) {
      for (const m of [10, 50]) {
        const d = conMargenes(s.crear(), { sup: m, inf: m, izq: m, der: m });
        expect(() => validarDiseno(d)).not.toThrow();
        expect(d.paginas.primera.zonaContenido.w).toBe(210 - 2 * m);
      }
    }
  });

  it("encoge los títulos largos, con un mínimo", () => {
    expect(tamQueCabe("Bar Pepe", 170, 20, 30, 1.1)).toBe(30);
    const largo = tamQueCabe("Asociación de Comerciantes del Casco Antiguo", 100, 20, 30, 1.1);
    expect(largo).toBeLessThan(30);
    expect(tamQueCabe("x".repeat(500), 100, 20, 30, 1.1)).toBeCloseTo(13.5);
  });
});

describe("contenido", () => {
  const d = presupuestoEjemplo(emisor);

  it("rellena las variables y deja lo desconocido", () => {
    const v = valoresDe(d, 2, 5);
    expect(rellenar("{cliente} · {pagina}/{paginas} {otra}", v)).toBe(`${d.cliente.nombre_negocio} · 2/5 {otra}`);
    expect(v.contacto).toBe("Estudio Nómada  ·  hola@nomada.example");
  });

  it("quita las líneas cuyas variables están vacías y respeta las líneas en blanco", () => {
    expect(rellenar("a\n{pie}\n\nb", valoresDe(d))).toBe("a\n\nb");
  });

  it("el total separa pago único y cuota", () => {
    const linea = { servicio_id: null, concepto: "x", cantidad: 1, precio_unitario_cent: 10000, descuento_pct: 0 };
    const total = (...tipos: ("unico" | "mensual")[]) =>
      valoresDe({ ...d, presupuesto: { ...d.presupuesto, retencion_pct: 0, iva_pct: 21 }, lineas: tipos.map((tipo) => ({ ...linea, tipo })) })
        .total.replace(/\s/g, " ");
    expect(total("unico")).toBe("121,00 €");
    expect(total("mensual")).toBe("121,00 €/mes");
    expect(total("unico", "mensual")).toBe("121,00 € + 121,00 €/mes");
    expect(total()).toBe("0,00 €");
  });

  it("los bloques de datos se saltan lo que falta", () => {
    expect(lineasBloque("datosEmisor", d).map((l) => l.texto)).toEqual(["Estudio Nómada", "hola@nomada.example"]);
    expect(lineasBloque("meta", d).map((l) => l.etiqueta)).toEqual(["Número", "Fecha", "Válido hasta"]);
  });
});
