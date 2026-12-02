/**
 * Facturación (columnas) y MRR (línea) de los últimos 12 meses.
 * Las dos series son euros al mes, así que comparten un único eje.
 * Colores validados (dataviz): índigo de la marca + naranja, en claro y oscuro.
 * El naranja no llega a 3:1 sobre blanco: por eso hay leyenda, tooltip y vista de tabla.
 */
import { useEffect, useRef, useState } from "react";
import { Table2 } from "lucide-react";
import { Card } from "../../../components/ui";
import { formatEuros } from "../../../lib/format";
import { nombreMes } from "../../../lib/fechas";
import type { MesGrafica } from "../../facturas/logic";

const ALTO_PLOT = 200;
const BANDA_EJE_X = 28;
const MARGEN = { izq: 56, der: 76, arriba: 12 };
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

const COLOR_BARRA = "fill-marca-600 dark:fill-marca-400"; // #4f46e5 / #818cf8
const COLOR_LINEA = "stroke-[#f47230] dark:stroke-[#e76624]";
const FONDO_LINEA = "bg-[#f47230] dark:bg-[#e76624]";

/** Euros redondos para el eje: "1.500 €", y compactos a partir de 10.000: "12 mil €". */
function etiquetaEje(cent: number): string {
  const euros = cent / 100;
  if (euros >= 10000) return `${(euros / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1 })} mil €`;
  return `${Math.round(euros).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")} €`;
}

/** Máximo "redondo" del eje y sus marcas (4 tramos). */
function escala(max: number): number[] {
  if (max <= 0) return [0, 25000, 50000, 75000, 100000];
  const bruto = max / 4;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= bruto)!;
  return [0, 1, 2, 3, 4].map((i) => i * paso);
}

function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const obs = new ResizeObserver(([e]) => setAncho(e.contentRect.width));
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);
  return [ref, ancho] as const;
}

function mesCorto(mes: string): string {
  const [a, m] = mes.split("-");
  const n = MESES_CORTOS[Number(m) - 1];
  return m === "01" ? `${n} ${a.slice(2)}` : n;
}

export function GraficaFacturacion({ serie }: { serie: MesGrafica[] }) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [activo, setActivo] = useState<number | null>(null);
  const [verTabla, setVerTabla] = useState(false);

  const max = Math.max(...serie.map((m) => Math.max(m.facturacion_cent, m.mrr_cent)));
  const marcas = escala(max);
  const tope = marcas[marcas.length - 1];
  const anchoPlot = Math.max(0, ancho - MARGEN.izq - MARGEN.der);
  const banda = serie.length ? anchoPlot / serie.length : 0;
  const anchoBarra = Math.min(24, banda * 0.6);
  const y = (cent: number) => MARGEN.arriba + ALTO_PLOT - (cent / tope) * ALTO_PLOT;
  const xCentro = (i: number) => MARGEN.izq + banda * (i + 0.5);
  const ultimo = serie[serie.length - 1];
  const hayDatos = serie.some((m) => m.facturacion_cent || m.mrr_cent);

  const linea = serie.map((m, i) => `${i ? "L" : "M"}${xCentro(i).toFixed(1)},${y(m.mrr_cent).toFixed(1)}`).join(" ");

  /** Columna con la punta redondeada (4px) y la base recta. */
  const barra = (i: number, cent: number) => {
    const alto = (cent / tope) * ALTO_PLOT;
    if (alto <= 0) return null;
    const r = Math.min(4, alto, anchoBarra / 2);
    const x0 = xCentro(i) - anchoBarra / 2;
    const x1 = x0 + anchoBarra;
    const base = MARGEN.arriba + ALTO_PLOT;
    const top = base - alto;
    return `M${x0},${base} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x1 - r} Q${x1},${top} ${x1},${top + r} V${base} Z`;
  };

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Facturación y MRR</h2>
          <p className="text-xs text-zinc-500">Últimos 12 meses · base imponible, sin IVA</p>
        </div>
        <div className="flex items-center gap-4 text-xs text-zinc-600 dark:text-zinc-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-marca-600 dark:bg-marca-400" />
            Facturación del mes
          </span>
          <span className="flex items-center gap-1.5">
            <span className={`h-0.5 w-4 rounded-full ${FONDO_LINEA}`} />
            MRR (cuotas al mes)
          </span>
          <button
            type="button"
            onClick={() => setVerTabla((v) => !v)}
            className="flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            aria-pressed={verTabla}
          >
            <Table2 className="h-3.5 w-3.5" />
            {verTabla ? "Ver gráfica" : "Ver tabla"}
          </button>
        </div>
      </div>

      {verTabla ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-zinc-500">
              <tr>
                <th className="py-1.5 font-medium">Mes</th>
                <th className="py-1.5 text-right font-medium">Facturación</th>
                <th className="py-1.5 text-right font-medium">MRR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 tabular-nums dark:divide-zinc-800">
              {[...serie].reverse().map((m) => (
                <tr key={m.mes}>
                  <td className="py-1.5">{nombreMes(m.mes)}</td>
                  <td className="py-1.5 text-right">{formatEuros(m.facturacion_cent)}</td>
                  <td className="py-1.5 text-right">{formatEuros(m.mrr_cent)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div ref={ref} className="relative" onPointerLeave={() => setActivo(null)}>
          {ancho > 0 && (
            <svg width={ancho} height={MARGEN.arriba + ALTO_PLOT + BANDA_EJE_X} role="img" aria-label="Gráfica de facturación y MRR por mes">
              {/* Rejilla y eje Y */}
              {marcas.map((m) => (
                <g key={m}>
                  <line
                    x1={MARGEN.izq}
                    x2={MARGEN.izq + anchoPlot}
                    y1={y(m)}
                    y2={y(m)}
                    className={m === 0 ? "stroke-zinc-300 dark:stroke-zinc-700" : "stroke-zinc-100 dark:stroke-zinc-800"}
                    strokeWidth={1}
                    shapeRendering="crispEdges"
                  />
                  <text x={MARGEN.izq - 8} y={y(m)} dy="0.32em" textAnchor="end" className="fill-zinc-500 text-[11px] tabular-nums">
                    {etiquetaEje(m)}
                  </text>
                </g>
              ))}

              {/* Columnas de facturación */}
              {serie.map((m, i) => {
                const d = barra(i, m.facturacion_cent);
                return d ? (
                  <path key={m.mes} d={d} className={`${COLOR_BARRA} transition-opacity`} opacity={activo === null || activo === i ? 1 : 0.55} />
                ) : null;
              })}

              {/* Línea de MRR con punto final y su valor */}
              {hayDatos && (
                <>
                  <path d={linea} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className={COLOR_LINEA} />
                  <circle
                    cx={xCentro(serie.length - 1)}
                    cy={y(ultimo.mrr_cent)}
                    r={4}
                    strokeWidth={2}
                    className="fill-[#f47230] stroke-white dark:fill-[#e76624] dark:stroke-zinc-900"
                  />
                  <text
                    x={xCentro(serie.length - 1) + 10}
                    y={y(ultimo.mrr_cent)}
                    dy="0.32em"
                    className="fill-zinc-700 text-[11px] font-medium tabular-nums dark:fill-zinc-300"
                  >
                    {formatEuros(ultimo.mrr_cent).replace(",00", "")}/mes
                  </text>
                </>
              )}

              {/* Eje X */}
              {serie.map((m, i) => (
                <text
                  key={m.mes}
                  x={xCentro(i)}
                  y={MARGEN.arriba + ALTO_PLOT + 18}
                  textAnchor="middle"
                  className={`text-[11px] ${activo === i ? "fill-zinc-900 dark:fill-zinc-100" : "fill-zinc-500"}`}
                >
                  {mesCorto(m.mes)}
                </text>
              ))}

              {/* Zonas de interacción: todo el ancho del mes, ratón y teclado */}
              {serie.map((m, i) => (
                <rect
                  key={m.mes}
                  x={MARGEN.izq + banda * i}
                  y={MARGEN.arriba}
                  width={banda}
                  height={ALTO_PLOT + BANDA_EJE_X}
                  fill="transparent"
                  tabIndex={0}
                  role="img"
                  aria-label={`${nombreMes(m.mes)}: facturación ${formatEuros(m.facturacion_cent)}, MRR ${formatEuros(m.mrr_cent)}`}
                  onPointerEnter={() => setActivo(i)}
                  onFocus={() => setActivo(i)}
                  onBlur={() => setActivo(null)}
                  className="outline-none focus-visible:stroke-marca-500"
                />
              ))}
              {activo !== null && (
                <line
                  x1={xCentro(activo)}
                  x2={xCentro(activo)}
                  y1={MARGEN.arriba}
                  y2={MARGEN.arriba + ALTO_PLOT}
                  strokeWidth={1}
                  className="pointer-events-none stroke-zinc-300 dark:stroke-zinc-600"
                />
              )}
            </svg>
          )}

          {activo !== null && serie[activo] && (
            <div
              className="pointer-events-none absolute top-0 z-10 w-48 rounded-lg border border-zinc-200 bg-white p-2.5 text-xs shadow-lg dark:border-zinc-700 dark:bg-zinc-800"
              style={{
                left: Math.min(Math.max(0, xCentro(activo) - 96), Math.max(0, ancho - 192)),
              }}
            >
              <p className="mb-1.5 font-medium text-zinc-500 dark:text-zinc-400">{nombreMes(serie[activo].mes)}</p>
              <p className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                  <span className="h-0.5 w-3 rounded-full bg-marca-600 dark:bg-marca-400" />
                  Facturación
                </span>
                <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{formatEuros(serie[activo].facturacion_cent)}</span>
              </p>
              <p className="mt-1 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-zinc-500 dark:text-zinc-400">
                  <span className={`h-0.5 w-3 rounded-full ${FONDO_LINEA}`} />
                  MRR
                </span>
                <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{formatEuros(serie[activo].mrr_cent)}</span>
              </p>
            </div>
          )}

          {!hayDatos && ancho > 0 && (
            <p className="pointer-events-none absolute inset-x-0 top-1/3 text-center text-sm text-zinc-500">
              Aún no hay facturas emitidas ni cuotas.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
