/**
 * Dibujo de un presupuesto a partir del diseño de la plantilla. Es el mismo código
 * para el PDF y para el editor: solo cambian las piezas (`Kit`) con las que se pinta.
 * Medidas en puntos. Sin contexto ni hooks: react-pdf no los admite en `layout`.
 */
import type { ComponentType, ReactNode } from "react";
import type { Styles } from "@react-pdf/renderer";
import { formatEuros } from "../../../lib/format";
import { importeLinea, totalesPresupuesto, type Totales } from "../calculos";
import { enPaginaCondiciones, formaDePago, lineasBloque, rellenar, textoDe, valoresDe, type DatosPresupuesto } from "./contenido";
import { type Alineacion, type ColorElemento, type Colores, type Diseno, type Elemento, type Tema } from "./esquema";
import { mezclar, mmAPt, resolverColor, tamQueCabe, tintaSobre } from "./medidas";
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

export type Estilo = Styles[string];

/** Piezas con las que se pinta: las de react-pdf o sus equivalentes en HTML. */
export interface Kit {
  Vista: ComponentType<{ style?: Estilo; children?: ReactNode; fixed?: boolean; wrap?: boolean; minPresenceAhead?: number }>;
  Texto: ComponentType<{ style?: Estilo; children?: ReactNode; minPresenceAhead?: number }>;
  Imagen: ComponentType<{ src: string; style?: Estilo }>;
}

export interface Contexto {
  kit: Kit;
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
  const { Vista, Texto, Imagen } = ctx.kit;
  const { imagenes, emisor } = ctx.datos;
  const { alinear, blanco, color } = e.props;
  if (!imagenes.logo) {
    // Sin logo, el nombre hace de logo.
    const nombre = emisor.nombre ?? "";
    const tam = tamQueCabe(nombre, e.w, e.h, 17, 1.15);
    return (
      <Vista style={{ height: "100%", justifyContent: "center" }}>
        <Texto
          style={{ fontFamily: ctx.tema.fuenteTitulos, fontWeight: 700, fontSize: tam, lineHeight: 1.15, textAlign: TEXTO[alinear], color: resolverColor(color, ctx.colores) }}
        >
          {nombre}
        </Texto>
      </Vista>
    );
  }
  const silueta = blanco && resolverColor(color, ctx.colores) === "#ffffff" ? imagenes.logoBlanco : null;
  const imagen = (
    <Imagen
      src={silueta ?? imagenes.logo}
      style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: TEXTO[alinear] }}
    />
  );
  // Un logo con fondo opaco no se puede pasar a blanco: va sobre una placa blanca.
  return blanco && !silueta ? (
    <Vista style={{ width: "100%", height: "100%", backgroundColor: "#ffffff", borderRadius: 4, padding: 5 }}>{imagen}</Vista>
  ) : (
    imagen
  );
}

function Bloque({ e, ctx }: { e: Extract<Elemento, { tipo: "datosEmisor" | "datosCliente" | "meta" }>; ctx: Contexto }) {
  const { Vista, Texto } = ctx.kit;
  const { alinear, color, colorSuave, rotulo } = e.props;
  const suave = resolverColor(colorSuave, ctx.colores);
  const b = ctx.tema.tamBase;
  return (
    <Vista style={{ color: resolverColor(color, ctx.colores), textAlign: TEXTO[alinear], fontSize: b, lineHeight: 1.4 }}>
      {rotulo !== "" && <Texto style={{ fontSize: b * 0.8, color: resolverColor("primario", ctx.colores), fontWeight: 700, marginBottom: 3 }}>{rotulo}</Texto>}
      {lineasBloque(e.tipo, ctx.datos).map((l, i) =>
        l.etiqueta ? (
          <Vista key={i} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Texto style={{ color: suave }}>{l.etiqueta}</Texto>
            <Texto style={{ fontWeight: 700 }}>{l.texto}</Texto>
          </Vista>
        ) : (
          <Texto key={i} style={{ fontWeight: l.fuerte ? 700 : 400, fontSize: l.fuerte ? b * 1.1 : b, ...(l.suave ? { color: suave } : {}) }}>
            {l.texto}
          </Texto>
        ),
      )}
    </Vista>
  );
}

function contenidoElemento(e: Elemento, ctx: Contexto): ReactNode {
  const { Vista, Texto, Imagen } = ctx.kit;
  switch (e.tipo) {
    case "logo":
      return <Logo e={e} ctx={ctx} />;
    case "imagen": {
      const { origen, ruta, ajuste, opacidad, radio } = e.props;
      const src = (origen === "portada" && ctx.datos.imagenes.portada) || (ruta && ctx.datos.imagenes.recursos[ruta]);
      if (!src) return null;
      return (
        <Imagen
          src={src}
          style={{ width: "100%", height: "100%", objectFit: ajuste === "cubrir" ? "cover" : "contain", opacity: opacidad, borderRadius: mmAPt(radio) }}
        />
      );
    }
    case "texto": {
      const p = e.props;
      const { texto, tam } = textoDe(e, valoresDe(ctx.datos, ctx.pagina, ctx.paginas));
      return (
        <Texto
          style={{
            fontFamily: p.fuente === "titulos" ? ctx.tema.fuenteTitulos : ctx.tema.fuenteTexto,
            fontWeight: p.negrita ? 700 : 400,
            fontSize: tam,
            lineHeight: p.interlineado,
            color: resolverColor(p.color, ctx.colores),
            textAlign: TEXTO[p.alinear],
          }}
        >
          {texto}
        </Texto>
      );
    }
    case "forma":
      return (
        <Vista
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

/** Elementos libres de una hoja, cada uno en su sitio. */
export function pintarElementos(elementos: Elemento[], ctx: Contexto): ReactNode {
  const { Vista } = ctx.kit;
  return [...elementos]
    .filter((e) => !e.oculto)
    .sort((a, b) => a.z - b.z)
    .map((e) => (
      <Vista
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
      </Vista>
    ));
}

// ---------------------------------------------------------------- contenido que fluye

type Ctx = Pick<Contexto, "kit" | "tema" | "colores">;

function Grupo({ titulo, lineas, totales, mensual, separar, ctx }: { titulo: string; lineas: Linea[]; totales: Totales; mensual: boolean; separar: boolean; ctx: Ctx }) {
  const { tema, colores: c } = ctx;
  const { Vista, Texto } = ctx.kit;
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
    <Vista style={{ marginTop: separar ? 20 : 0 }}>
      <Texto
        minPresenceAhead={60}
        style={{ fontFamily: tema.fuenteTitulos, fontWeight: 700, fontSize: b * 1.35, color: c.primario, marginBottom: 7 }}
      >
        {titulo}
      </Texto>
      <Vista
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
        <Texto style={{ flex: 1 }}>Concepto</Texto>
        <Texto style={col.cant}>Cant.</Texto>
        <Texto style={col.precio}>Precio</Texto>
        {hayDto && <Texto style={col.dto}>Dto.</Texto>}
        <Texto style={col.importe}>Importe</Texto>
      </Vista>
      {lineas.map((l, i) => (
        <Vista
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
          <Texto style={{ flex: 1, paddingRight: 10 }}>{l.concepto}</Texto>
          <Texto style={col.cant}>{fmtNum(l.cantidad)}</Texto>
          <Texto style={col.precio}>{formatEuros(l.precio_unitario_cent)}</Texto>
          {hayDto && <Texto style={col.dto}>{l.descuento_pct ? `${fmtNum(l.descuento_pct)} %` : ""}</Texto>}
          <Texto style={{ ...col.importe, fontWeight: 700 }}>{formatEuros(importeLinea(l))}</Texto>
        </Vista>
      ))}
      <BloqueTotales t={totales} mensual={mensual} ctx={ctx} />
    </Vista>
  );
}

function BloqueTotales({ t, mensual, ctx }: { t: Totales; mensual: boolean; ctx: Ctx }) {
  const { tema, colores: c } = ctx;
  const { Vista, Texto } = ctx.kit;
  const enBloque = tema.totales === "bloque";
  const tinta = enBloque ? tintaSobre(c.primario) : c.texto;
  const suave = enBloque ? tinta : c.textoSuave;
  const fila = { flexDirection: "row" as const, justifyContent: "space-between" as const, paddingVertical: 1.5 };
  return (
    <Vista
      wrap={false}
      style={{
        alignSelf: "flex-end",
        width: tema.tamTotal > 18 ? 270 : 230,
        marginTop: 12,
        color: tinta,
        ...(enBloque ? { backgroundColor: c.primario, paddingHorizontal: 14, paddingVertical: 11 } : {}),
      }}
    >
      <Vista style={fila}>
        <Texto style={{ color: suave }}>Base imponible</Texto>
        <Texto>{formatEuros(t.base_cent)}</Texto>
      </Vista>
      <Vista style={fila}>
        <Texto style={{ color: suave }}>IVA {fmtNum(t.iva_pct)} %</Texto>
        <Texto>{formatEuros(t.iva_cent)}</Texto>
      </Vista>
      {t.retencion_pct > 0 && (
        <Vista style={fila}>
          <Texto style={{ color: suave }}>Retención IRPF {fmtNum(t.retencion_pct)} %</Texto>
          <Texto>{"-" + formatEuros(t.retencion_cent)}</Texto>
        </Vista>
      )}
      <Vista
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
        <Texto style={{ fontSize: Math.min(tema.tamTotal, 13) }}>{mensual ? "Total al mes" : "Total"}</Texto>
        <Texto style={{ fontSize: tema.tamTotal, lineHeight: 1.15 }}>{formatEuros(t.total_cent)}</Texto>
      </Vista>
    </Vista>
  );
}

function TextoLibre({ titulo, children, ctx }: { titulo: string; children: ReactNode; ctx: Ctx }) {
  const { Vista, Texto } = ctx.kit;
  return (
    <Vista style={{ marginTop: 14 }}>
      <Texto minPresenceAhead={26} style={{ fontFamily: ctx.tema.fuenteTitulos, fontWeight: 700, color: ctx.colores.primario, marginBottom: 3 }}>
        {titulo}
      </Texto>
      {children}
    </Vista>
  );
}

/** Estilo base de la hoja. */
export function estiloHoja(tema: Tema, colores: Colores) {
  return { backgroundColor: colores.fondo, color: colores.texto, fontFamily: tema.fuenteTexto, fontSize: tema.tamBase, lineHeight: 1.4 };
}

/**
 * Lo que fluye por la zona de contenido: introducción, tablas, totales, notas y condiciones.
 * La separación va siempre encima: un margen al final podría crear una hoja vacía.
 */
export function ContenidoPresupuesto({ datos, ctx }: { datos: DatosPresupuesto & { diseno: Diseno }; ctx: Ctx }) {
  const { Texto } = ctx.kit;
  const { presupuesto: p, lineas, emisor } = datos;
  const t = totalesPresupuesto(lineas, p.retencion_pct, p.iva_pct);
  const yaSale = enPaginaCondiciones(datos.diseno, datos);
  const condiciones = yaSale.condiciones ? "" : p.condiciones;
  const pago = yaSale.pago ? "" : formaDePago(emisor);
  return (
    <>
      {p.intro && <Texto>{rellenar(p.intro, valoresDe(datos))}</Texto>}
      {t.hayUnico && <Grupo titulo="Pago único" lineas={lineas.filter((l) => l.tipo === "unico")} totales={t.unico} mensual={false} separar={!!p.intro} ctx={ctx} />}
      {t.hayMensual && <Grupo titulo="Cuota mensual" lineas={lineas.filter((l) => l.tipo === "mensual")} totales={t.mensual} mensual separar={!!p.intro || t.hayUnico} ctx={ctx} />}
      {p.notas && (
        <TextoLibre titulo="Notas" ctx={ctx}>
          <Texto>{p.notas}</Texto>
        </TextoLibre>
      )}
      {(condiciones || pago) && (
        <TextoLibre titulo={condiciones ? "Condiciones" : "Forma de pago"} ctx={ctx}>
          {condiciones && <Texto>{condiciones}</Texto>}
          {pago && <Texto>{pago}</Texto>}
        </TextoLibre>
      )}
    </>
  );
}
