import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { DatosEmisor } from "../../../ajustes/datos";
import { crearElemento } from "../../diseno/edicion";
import { presupuestoEjemplo } from "../../diseno/ejemplo";
import { TIPOS_ELEMENTO, type Elemento } from "../../diseno/esquema";
import { ContenidoPresupuesto, pintarElementos, type Contexto } from "../../diseno/pintar";
import { SERIES } from "../../diseno/series";
import { kitHtml } from "./kitHtml";

const emisor: DatosEmisor = {
  nombre: "Estudio Nómada",
  nif: "12345678Z",
  direccion: null,
  email: null,
  telefono: null,
  logo: null,
  iban: null,
  texto_pie_presupuesto: null,
  color_primario: "#112233",
  color_secundario: "#445566",
};
const diseno = SERIES[0].crear();
const datos = presupuestoEjemplo(emisor);
const IMAGEN = "data:image/png;base64,AA";
const ctx: Contexto = {
  kit: kitHtml,
  tema: diseno.tema,
  colores: diseno.tema.colores,
  datos: { ...datos, diseno, imagenes: { logo: null, logoBlanco: null, portada: null, recursos: { "recursos/a.png": IMAGEN } } },
  pagina: 1,
  paginas: 2,
};
const html = (e: Elemento) => renderToStaticMarkup(createElement(Fragment, null, pintarElementos([e], ctx)));

// El mismo recorrido por tipos, en PDF, está en pdf/documento.test.ts.
describe("los elementos se pintan también en el editor", () => {
  const esperado = {
    logo: "Estudio Nómada",
    imagen: `src="${IMAGEN}"`,
    texto: "[Escribe aquí]",
    forma: "background-color:#4338ca",
    datosEmisor: "NIF 12345678Z",
    datosCliente: "Cafetería Sol y Sombra",
    meta: "Válido hasta",
  };
  it.each(TIPOS_ELEMENTO)("%s", (tipo) => {
    const e = crearElemento(tipo, "x", { ruta: "recursos/a.png" });
    expect(html(e)).toContain(esperado[tipo]);
    expect(html({ ...e, oculto: true })).toBe("");
  });

  it("en su sitio, en puntos", () => {
    const e = { ...crearElemento("forma", "x"), x: 25.4, y: 50.8, w: 25.4, h: 12.7, rot: 30 };
    expect(html(e)).toContain("position:absolute;left:72px;top:144px;width:72px;height:36px;transform:rotate(30deg)");
  });

  it("el contenido del presupuesto es el del PDF", () => {
    const h = renderToStaticMarkup(createElement(ContenidoPresupuesto, { datos: ctx.datos, ctx }));
    for (const t of ["Pago único", "Sesión de fotos de producto", "Base imponible", "Total al mes", "Condiciones"]) expect(h).toContain(t);
    expect(h).toContain("padding-left:8px");
    expect(h).toContain("line-height:1.15em");
  });
});
