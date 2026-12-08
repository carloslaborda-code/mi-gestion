/** Piezas HTML equivalentes a las de react-pdf, para pintar la hoja en el editor (1 px = 1 pt). */
import type { CSSProperties } from "react";
import { bajadaPdf } from "../../diseno/fuentes";
import type { Estilo, Kit } from "../../diseno/pintar";

/** Estilo de react-pdf → CSS. */
export function css({ paddingHorizontal: h, paddingVertical: v, lineHeight, fontFamily, ...resto }: Estilo = {}): CSSProperties {
  return {
    // En react-pdf se hereda el interlineado ya calculado, no la proporción: en CSS, eso es "em".
    ...(lineHeight !== undefined && { lineHeight: `${lineHeight}em` }),
    // Entre comillas: sin ellas, «Source Serif 4» no vale en CSS.
    ...(fontFamily !== undefined && { fontFamily: `"${fontFamily}"` }),
    ...(h !== undefined && { paddingLeft: h, paddingRight: h }),
    ...(v !== undefined && { paddingTop: v, paddingBottom: v }),
    ...resto,
  } as CSSProperties;
}

export const kitHtml: Kit = {
  Vista: ({ style, children }) => <div style={{ display: "flex", flexDirection: "column", ...css(style) }}>{children}</div>,
  Texto: ({ style, children }) => {
    const { fontFamily, lineHeight } = style ?? {};
    const bajada = typeof fontFamily === "string" && typeof lineHeight === "number" ? bajadaPdf(fontFamily, lineHeight) : 0;
    return <div style={{ whiteSpace: "pre-wrap", ...css(style), ...(bajada && { position: "relative", top: `${bajada}em` }) }}>{children}</div>;
  },
  Imagen: ({ src, style }) => <img src={src} alt="" draggable={false} style={{ maxWidth: "none", ...css(style) }} />,
};
