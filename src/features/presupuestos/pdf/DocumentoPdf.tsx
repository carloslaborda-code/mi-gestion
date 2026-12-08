/**
 * PDF del presupuesto (@react-pdf/renderer) a partir del diseño de la plantilla.
 * Los elementos libres van en posición absoluta; la tabla, los totales y los
 * textos fluyen por la zona de contenido y pasan de página solos.
 */
import { Document, Image, Page, Text, View, type PageProps } from "@react-pdf/renderer";
import { A4, type Elemento } from "../diseno/esquema";
import { coloresDe, mmAPt } from "../diseno/medidas";
import { conPaginas } from "../diseno/paginas";
import { ContenidoPresupuesto, estiloHoja, pintarElementos, type DatosPdf, type Kit } from "../diseno/pintar";

const kit = { Vista: View, Texto: Text, Imagen: Image } as unknown as Kit;

type PropsLayout = Parameters<NonNullable<PageProps["layout"]>>[0];

export function DocumentoPdf(entrada: DatosPdf) {
  const { presupuesto: p, emisor } = entrada;
  const diseno = conPaginas(entrada.diseno, p.paginas_json);
  const datos = { ...entrada, diseno };
  const { tema, paginas } = diseno;
  const colores = coloresDe(diseno, emisor);
  const ctx = { kit, tema, colores };
  const zona = paginas.primera.zonaContenido;

  const estiloPagina = estiloHoja(tema, colores);
  const conElementos =
    (elegir: (sub: number) => Elemento[]) =>
    ({ children, pageNumber = 1, totalPages = 1, subPageNumber = 1 }: PropsLayout) => {
      const primera = subPageNumber === 1;
      const y = primera ? zona.y : tema.margenes.sup;
      const h = primera ? zona.h : A4.alto - tema.margenes.sup - tema.margenes.inf;
      // minHeight y no height: con altura fija, el motor recorta los textos más largos que
      // la zona antes de repartirlos en hojas y se pierden líneas.
      return (
        <>
          {pintarElementos(elegir(subPageNumber), { ...ctx, datos, pagina: pageNumber, paginas: totalPages })}
          <View style={{ position: "absolute", left: mmAPt(zona.x), top: mmAPt(y), width: mmAPt(zona.w), minHeight: mmAPt(h) }}>{children}</View>
        </>
      );
    };
  const paginaLibre = (nombre: "portada" | "sobreMi" | "condiciones") =>
    paginas[nombre].activa && (
      <Page key={nombre} size="A4" style={estiloPagina} layout={conElementos(() => paginas[nombre].elementos)}>
        <View />
      </Page>
    );

  return (
    <Document title={`Presupuesto ${p.numero}`} author={emisor.nombre ?? undefined} language="es" creator="Mi Gestión" producer="Mi Gestión">
      {paginaLibre("portada")}
      <Page size="A4" style={estiloPagina} layout={conElementos((sub) => (sub === 1 ? paginas.primera : paginas.siguientes).elementos)}>
        <ContenidoPresupuesto datos={datos} ctx={ctx} />
      </Page>
      {paginaLibre("sobreMi")}
      {paginaLibre("condiciones")}
    </Document>
  );
}

