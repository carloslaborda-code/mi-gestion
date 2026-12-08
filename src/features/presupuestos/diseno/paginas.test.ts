import { describe, expect, it } from "vitest";
import type { DatosEmisor } from "../../ajustes/datos";
import { enPaginaCondiciones, REMITE_A_CONDICIONES, textoDe, valoresDe } from "./contenido";
import { presupuestoEjemplo } from "./ejemplo";
import { validarDiseno } from "./esquema";
import { admiteImagenPropia, conPaginas, elegirPagina, escribirPaginas, leerPaginas, textosPendientes } from "./paginas";
import { hojaPortada, hojaSobreMi, SERIES } from "./series";

const serie = (nombre: string) => SERIES.find((s) => s.serie === nombre)!.crear();
const emisor = { nombre: "Estudio", iban: "ES9121000418450200051332" } as DatosEmisor;

describe("hojas de cada presupuesto", () => {
  it("solo guarda lo que cambia respecto a la plantilla", () => {
    const d = serie("editorial"); // con portada y sin condiciones
    let p = elegirPagina({}, d, "portada", false);
    p = elegirPagina(p, d, "condiciones", true);
    expect(leerPaginas(escribirPaginas(p))).toEqual({ portada: false, condiciones: true });
    p = elegirPagina(elegirPagina(p, d, "portada", true), d, "condiciones", false);
    expect(escribirPaginas(p)).toBeNull();
  });

  it("aplica lo elegido sin tocar la plantilla, y no pone hojas sin diseñar", () => {
    const d = serie("editorial");
    const r = conPaginas(d, '{"portada":false,"condiciones":true,"sobreMi":true}');
    expect([r.paginas.portada.activa, r.paginas.condiciones.activa, r.paginas.sobreMi.activa]).toEqual([false, true, false]);
    expect(d).toEqual(serie("editorial"));
  });

  it.each([null, "", "{", "[]", '{"portada":"no"}'])("con %j manda la plantilla", (json) => {
    expect(conPaginas(serie("editorial"), json)).toEqual(serie("editorial"));
  });

  it("avisa de los textos de muestra solo si van a salir", () => {
    const d = serie("estudio");
    expect(textosPendientes(d)).toEqual([]);
    d.paginas.sobreMi = { activa: true, elementos: hojaSobreMi(d.tema.margenes) };
    expect(validarDiseno(d)).toBeTruthy();
    expect(textosPendientes(d)).toHaveLength(3);
    expect(textosPendientes(conPaginas(d, '{"sobreMi":false}'))).toEqual([]);
  });

  it("sabe si hay hueco para la imagen propia", () => {
    const d = serie("estudio");
    expect(admiteImagenPropia(d)).toBe(false);
    d.paginas.portada = { activa: true, elementos: hojaPortada() };
    expect(admiteImagenPropia(d)).toBe(true);
    expect(admiteImagenPropia(conPaginas(d, '{"portada":false}'))).toBe(false);
  });
});

describe("condiciones en su hoja", () => {
  const con = (condiciones: string | null) => {
    const d = presupuestoEjemplo(emisor);
    return { ...d, presupuesto: { ...d.presupuesto, condiciones } };
  };
  const diseno = conPaginas(serie("estudio"), '{"condiciones":true}');
  const caja = diseno.paginas.condiciones.elementos.find((e) => e.tipo === "texto" && e.props.texto.includes("{condiciones}"));
  if (caja?.tipo !== "texto") throw new Error("sin condiciones");
  const pintado = (c: string | null) => textoDe(caja, valoresDe(con(c)));

  it("cortas: a su tamaño; más largas: se reducen; si no caben: remite al cuerpo", () => {
    expect(pintado("Corta")).toMatchObject({ tam: caja.props.tam, completo: true });
    const media = pintado("Una línea\n".repeat(28));
    expect(media.completo).toBe(true);
    expect(media.tam).toBeLessThan(caja.props.tam);
    const larga = pintado("Una línea\n".repeat(200));
    expect(larga).toMatchObject({ tam: caja.props.tam, completo: false });
    expect(larga.texto).toContain(REMITE_A_CONDICIONES);
    expect(larga.texto).toContain("ES91");
  });

  it("solo se quitan del cuerpo si salen enteras en una hoja activa", () => {
    expect(enPaginaCondiciones(diseno, con("Corta"))).toEqual({ condiciones: true, pago: true });
    expect(enPaginaCondiciones(diseno, con("Una línea\n".repeat(200)))).toEqual({ condiciones: false, pago: true });
    expect(enPaginaCondiciones(serie("estudio"), con("Corta"))).toEqual({ condiciones: false, pago: false });
  });
});
