/**
 * PDF del presupuesto (@react-pdf/renderer) a partir del diseño de la plantilla.
 * Los elementos libres van en posición absoluta; la tabla, los totales y los
 * textos fluyen por la zona de contenido y pasan de página solos.
 */
import type { ReactNode } from "react";
import { Document, Image, Page, Text, View, type PageProps } from "@react-pdf/renderer";
import { formatEuros } from "../../../lib/format";
import { formatIban } from "../../../lib/validacion";
import { importeLinea, totalesPresupuesto, type Totales } from "../calculos";
import { lineasBloque, rellenar, valoresDe, type DatosPresupuesto } from "../diseno/contenido";
import { A4, type Alineacion, type ColorElemento, type Colores, type Diseno, type Elemento, type Tema } from "../diseno/esquema";
import { coloresDe, mezclar, mmAPt, resolverColor, tamQueCabe, tintaSobre } from "../diseno/medidas";
import type { Linea } from "../types";

/** Imágenes ya leídas del disco (data URL). */
export interface ImagenesPdf {
  logo: string | null;
  /** Silueta blanca del logo. Null si el logo no tiene transparencia. */
  logoBlanco: string | null;
  portada: string | null;
  /** Por ruta de `recursos`. */
  recursos: Record<string, string>;
}

export interface DatosPdf extends DatosPresupuesto {
  diseno: Diseno;
  imagenes: ImagenesPdf;
}

interface Contexto {
  datos: DatosPdf;
  tema: Tema;
  colores: Colores;
  pagina: number;
  paginas: number;
}

const TEXTO: Record<Alineacion, "left" | "center" | "right"> = { izq: "left", centro: "center", der: "right" };
const fmtNum = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

// ---------------------------------------------------------------- elementos libres

function Logo({ e, ctx }: { e: Extract<Elemento, { tipo: "logo" }>; ctx: Contexto }) {
  const { imagenes, emisor } = ctx.datos;
  const { alinear, blanco, color } = e.props;
  if (!imagenes.logo) {
    // Sin logo, el nombre hace de logo.
    const nombre = emisor.nombre ?? "";
    const tam = tamQueCabe(nombre, e.w, e.h, 17, 1.15);
    return (
      <View style={{ height: "100%", justifyContent: "center" }}>
        <Text
          style={{ fontFamily: ctx.tema.fuenteTitulos, fontWeight: 700, fontSize: tam, lineHeight: 1.15, textAlign: TEXTO[alinear], color: resolverColor(color, ctx.colores) }}
        >
          {nombre}
        </Text>
      </View>
    );
  }
  const silueta = blanco && resolverColor(color, ctx.colores) === "#ffffff" ? imagenes.logoBlanco : null;
  const imagen = (
    <Image
      src={silueta ?? imagenes.logo}
      style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: TEXTO[alinear] }}
    />
  );
  // Un logo con fondo opaco no se puede pasar a blanco: va sobre una placa blanca.
  return blanco && !silueta ? (
    <View style={{ width: "100%", height: "100%", backgroundColor: "#ffffff", borderRadius: 4, padding: 5 }}>{imagen}</View>
  ) : (
    imagen
  );
}

function Bloque({ e, ctx }: { e: Extract<Elemento, { tipo: "datosEmisor" | "datosCliente" | "meta" }>; ctx: Contexto }) {
  const { alinear, color, colorSuave, rotulo } = e.props;
  const suave = resolverColor(colorSuave, ctx.colores);
  const b = ctx.tema.tamBase;
  return (
    <View style={{ color: resolverColor(color, ctx.colores), textAlign: TEXTO[alinear], fontSize: b, lineHeight: 1.4 }}>
      {rotulo !== "" && <Text style={{ fontSize: b * 0.8, color: resolverColor("primario", ctx.colores), fontWeight: 700, marginBottom: 3 }}>{rotulo}</Text>}
      {lineasBloque(e.tipo, ctx.datos).map((l, i) =>
        l.etiqueta ? (
          <View key={i} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: suave }}>{l.etiqueta}</Text>
            <Text style={{ fontWeight: 700 }}>{l.texto}</Text>
          </View>
        ) : (
          <Text key={i} style={{ fontWeight: l.fuerte ? 700 : 400, fontSize: l.fuerte ? b * 1.1 : b, ...(l.suave ? { color: suave } : {}) }}>
            {l.texto}
          </Text>
        ),
      )}
    </View>
  );
}

function contenidoElemento(e: Elemento, ctx: Contexto): ReactNode {
  switch (e.tipo) {
    case "logo":
      return <Logo e={e} ctx={ctx} />;
    case "imagen": {
      const { origen, ruta, ajuste, opacidad, radio } = e.props;
      const src = (origen === "portada" && ctx.datos.imagenes.portada) || (ruta && ctx.datos.imagenes.recursos[ruta]);
      if (!src) return null;
      return (
        <Image
          src={src}
          style={{ width: "100%", height: "100%", objectFit: ajuste === "cubrir" ? "cover" : "contain", opacity: opacidad, borderRadius: mmAPt(radio) }}
        />
      );
    }
    case "texto": {
      const p = e.props;
      const t = rellenar(p.texto, valoresDe(ctx.datos, ctx.pagina, ctx.paginas));
      return (
        <Text
          style={{
            fontFamily: p.fuente === "titulos" ? ctx.tema.fuenteTitulos : ctx.tema.fuenteTexto,
            fontWeight: p.negrita ? 700 : 400,
            fontSize: p.tam >= 14 ? tamQueCabe(t, e.w, e.h, p.tam, p.interlineado) : p.tam,
            lineHeight: p.interlineado,
            color: resolverColor(p.color, ctx.colores),
            textAlign: TEXTO[p.alinear],
          }}
        >
          {t}
        </Text>
      );
    }
    case "forma":
      return (
        <View
          style={{
            width: "100%",
            height: "100%",
            backgroundColor: resolverColor(e.props.color as ColorElemento, ctx.colores),
            opacity: e.props.opacidad,
            borderRadius: mmAPt(e.props.radio),
          }}
        />
      );
    default:
      return <Bloque e={e} ctx={ctx} />;
  }
}

function elementosPdf(elementos: Elemento[], ctx: Contexto): ReactNode {
  return [...elementos]
    .filter((e) => !e.oculto)
    .sort((a, b) => a.z - b.z)
    .map((e) => (
      <View
        key={e.id}
        style={{
          position: "absolute",
          left: mmAPt(e.x),
          top: mmAPt(e.y),
          width: mmAPt(e.w),
          // Los textos pueden crecer: con altura fija, el motor los encoge y se montan.
          [e.tipo === "logo" || e.tipo === "imagen" || e.tipo === "forma" ? "height" : "minHeight"]: mmAPt(e.h),
          ...(e.rot ? { transform: `rotate(${e.rot}deg)` } : {}),
        }}
      >
        {contenidoElemento(e, ctx)}
      </View>
    ));
}

// ---------------------------------------------------------------- contenido que fluye

type Ctx = Pick<Contexto, "tema" | "colores">;

function Grupo({ titulo, lineas, totales, mensual, separar, ctx }: { titulo: string; lineas: Linea[]; totales: Totales; mensual: boolean; separar: boolean; ctx: Ctx }) {
  const { tema, colores: c } = ctx;
  const b = tema.tamBase;
  const hayDto = lineas.some((l) => l.descuento_pct > 0);
  const enBloque = tema.tabla === "bloque";
  const sangria = tema.tabla === "minimal" ? 0 : 8;
  const col = {
    cant: { width: 40, textAlign: "right" as const },
    precio: { width: 74, textAlign: "right" as const },
    dto: { width: 42, textAlign: "right" as const },
    importe: { width: 82, textAlign: "right" as const },
  };
  return (
    <View style={{ marginTop: separar ? 20 : 0 }}>
      <Text
        minPresenceAhead={60}
        style={{ fontFamily: tema.fuenteTitulos, fontWeight: 700, fontSize: b * 1.35, color: c.primario, marginBottom: 7 }}
      >
        {titulo}
      </Text>
      <View
        fixed // se repite si la tabla sigue en otra hoja
        minPresenceAhead={30}
        wrap={false}
        style={{
          flexDirection: "row",
          fontSize: b * 0.85,
          fontWeight: 700,
          paddingHorizontal: sangria,
          paddingVertical: enBloque ? 6 : 4,
          ...(enBloque
            ? { backgroundColor: c.primario, color: tintaSobre(c.primario) }
            : { color: c.textoSuave, borderBottomWidth: 0.8, borderBottomColor: c.texto }),
        }}
      >
        <Text style={{ flex: 1 }}>Concepto</Text>
        <Text style={col.cant}>Cant.</Text>
        <Text style={col.precio}>Precio</Text>
        {hayDto && <Text style={col.dto}>Dto.</Text>}
        <Text style={col.importe}>Importe</Text>
      </View>
      {lineas.map((l, i) => (
        <View
          key={i}
          wrap={false}
          style={{
            flexDirection: "row",
            paddingHorizontal: sangria,
            paddingVertical: 6,
            ...(tema.tabla === "bandas"
              ? { backgroundColor: i % 2 ? mezclar(c.lineas, c.fondo, 0.45) : c.fondo }
              : { borderBottomWidth: 0.5, borderBottomColor: c.lineas }),
          }}
        >
          <Text style={{ flex: 1, paddingRight: 10 }}>{l.concepto}</Text>
          <Text style={col.cant}>{fmtNum(l.cantidad)}</Text>
          <Text style={col.precio}>{formatEuros(l.precio_unitario_cent)}</Text>
          {hayDto && <Text style={col.dto}>{l.descuento_pct ? `${fmtNum(l.descuento_pct)} %` : ""}</Text>}
          <Text style={{ ...col.importe, fontWeight: 700 }}>{formatEuros(importeLinea(l))}</Text>
        </View>
      ))}
      <BloqueTotales t={totales} mensual={mensual} ctx={ctx} />
    </View>
  );
}

function BloqueTotales({ t, mensual, ctx }: { t: Totales; mensual: boolean; ctx: Ctx }) {
  const { tema, colores: c } = ctx;
  const enBloque = tema.totales === "bloque";
  const tinta = enBloque ? tintaSobre(c.primario) : c.texto;
  const suave = enBloque ? tinta : c.textoSuave;
  const fila = { flexDirection: "row" as const, justifyContent: "space-between" as const, paddingVertical: 1.5 };
  return (
    <View
      wrap={false}
      style={{
        alignSelf: "flex-end",
        width: tema.tamTotal > 18 ? 270 : 230,
        marginTop: 12,
        color: tinta,
        ...(enBloque ? { backgroundColor: c.primario, paddingHorizontal: 14, paddingVertical: 11 } : {}),
      }}
    >
      <View style={fila}>
        <Text style={{ color: suave }}>Base imponible</Text>
        <Text>{formatEuros(t.base_cent)}</Text>
      </View>
      <View style={fila}>
        <Text style={{ color: suave }}>IVA {fmtNum(t.iva_pct)} %</Text>
        <Text>{formatEuros(t.iva_cent)}</Text>
      </View>
      {t.retencion_pct > 0 && (
        <View style={fila}>
          <Text style={{ color: suave }}>Retención IRPF {fmtNum(t.retencion_pct)} %</Text>
          <Text>{"-" + formatEuros(t.retencion_cent)}</Text>
        </View>
      )}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          borderTopWidth: 0.8,
          borderTopColor: tinta,
          marginTop: 6,
          paddingTop: 7,
          fontFamily: tema.fuenteTitulos,
          fontWeight: 700,
        }}
      >
        <Text style={{ fontSize: Math.min(tema.tamTotal, 13) }}>{mensual ? "Total al mes" : "Total"}</Text>
        <Text style={{ fontSize: tema.tamTotal, lineHeight: 1.15 }}>{formatEuros(t.total_cent)}</Text>
      </View>
    </View>
  );
}

function TextoLibre({ titulo, children, ctx }: { titulo: string; children: ReactNode; ctx: Ctx }) {
  return (
    <View style={{ marginTop: 14 }}>
      <Text minPresenceAhead={26} style={{ fontFamily: ctx.tema.fuenteTitulos, fontWeight: 700, color: ctx.colores.primario, marginBottom: 3 }}>
        {titulo}
      </Text>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------- documento

type PropsLayout = Parameters<NonNullable<PageProps["layout"]>>[0];

export function DocumentoPdf(datos: DatosPdf) {
  const { diseno, presupuesto: p, lineas, emisor } = datos;
  const { tema, paginas } = diseno;
  const colores = coloresDe(diseno, emisor);
  const t = totalesPresupuesto(lineas, p.retencion_pct, p.iva_pct);
  const ctx = { tema, colores };
  const zona = paginas.primera.zonaContenido;

  const estiloPagina = {
    backgroundColor: colores.fondo,
    color: colores.texto,
    fontFamily: tema.fuenteTexto,
    fontSize: tema.tamBase,
    lineHeight: 1.4,
  };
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
          {elementosPdf(elegir(subPageNumber), { datos, tema, colores, pagina: pageNumber, paginas: totalPages })}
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
        {/* La separación va siempre encima: un margen al final podría crear una hoja vacía. */}
        {p.intro && <Text>{rellenar(p.intro, valoresDe(datos))}</Text>}
        {t.hayUnico && <Grupo titulo="Pago único" lineas={lineas.filter((l) => l.tipo === "unico")} totales={t.unico} mensual={false} separar={!!p.intro} ctx={ctx} />}
        {t.hayMensual && <Grupo titulo="Cuota mensual" lineas={lineas.filter((l) => l.tipo === "mensual")} totales={t.mensual} mensual separar={!!p.intro || t.hayUnico} ctx={ctx} />}
        {p.notas && (
          <TextoLibre titulo="Notas" ctx={ctx}>
            <Text>{p.notas}</Text>
          </TextoLibre>
        )}
        {(p.condiciones || emisor.iban) && (
          <TextoLibre titulo={p.condiciones ? "Condiciones" : "Forma de pago"} ctx={ctx}>
            {p.condiciones && <Text>{p.condiciones}</Text>}
            {emisor.iban && <Text>Pago por transferencia bancaria a {formatIban(emisor.iban)}</Text>}
          </TextoLibre>
        )}
      </Page>
      {paginaLibre("sobreMi")}
      {paginaLibre("condiciones")}
    </Document>
  );
}

