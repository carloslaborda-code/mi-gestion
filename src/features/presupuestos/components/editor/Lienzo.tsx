/** La hoja A4 del editor: se pinta con el mismo código que el PDF y, encima, la selección y los tiradores. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ImageIcon } from "lucide-react";
import type { DatosPresupuesto } from "../../diseno/contenido";
import {
  bajoElPunto,
  buscarElemento,
  cajaZona,
  cambiarElemento,
  conZona,
  guiasDe,
  mover,
  moverZona,
  PASO_REJILLA,
  redimensionar,
  ZONA,
  type Asa,
  type Caja,
} from "../../diseno/edicion";
import { A4, type Diseno, type NombrePagina } from "../../diseno/esquema";
import { coloresDe, mmAPt } from "../../diseno/medidas";
import { ContenidoPresupuesto, estiloHoja, pintarElementos, type ImagenesPdf } from "../../diseno/pintar";
import { css, kitHtml } from "./kitHtml";

export type Zoom = "ajustar" | 1 | 1.5;

/** Píxeles CSS por punto al 100 %: 96 ppp. */
const PX_POR_PT = 96 / 72;
const ANCHO = mmAPt(A4.ancho);
const ALTO = mmAPt(A4.alto);
const BORDE = 24;

const ASAS: { asa: Asa; x: number; y: number; cursor: string }[] = [
  { asa: "no", x: 0, y: 0, cursor: "nwse-resize" },
  { asa: "n", x: 0.5, y: 0, cursor: "ns-resize" },
  { asa: "ne", x: 1, y: 0, cursor: "nesw-resize" },
  { asa: "e", x: 1, y: 0.5, cursor: "ew-resize" },
  { asa: "se", x: 1, y: 1, cursor: "nwse-resize" },
  { asa: "s", x: 0.5, y: 1, cursor: "ns-resize" },
  { asa: "so", x: 0, y: 1, cursor: "nesw-resize" },
  { asa: "o", x: 0, y: 0.5, cursor: "ew-resize" },
];

/** Los tiradores que caben sin taparse: en una línea fina, solo los de los extremos. */
function asasVisibles(w: number, h: number) {
  const [estrecha, baja] = [w < 28, h < 28];
  if (estrecha && baja) return ASAS.filter((a) => a.asa === "se");
  if (baja) return ASAS.filter((a) => a.asa === "e" || a.asa === "o");
  if (estrecha) return ASAS.filter((a) => a.asa === "n" || a.asa === "s");
  return ASAS;
}

interface Arrastre {
  id: string;
  asa: Asa | null;
  caja: Caja & { rot?: number };
  desde: { x: number; y: number };
  diseno: Diseno;
  movido: boolean;
  /** Si al final era un clic, lo que hay que seleccionar. */
  siClic: string | null;
}

interface Borrador {
  diseno: Diseno;
  guiaX: number | null;
  guiaY: number | null;
}

const mm = (v: number) => String(Math.round(v * 10) / 10).replace(".", ",");

export function Lienzo({
  diseno: guardado,
  pagina,
  datos,
  imagenes,
  sel,
  onSel,
  onCambio,
  onEditar,
  zoom,
  rejilla,
}: {
  diseno: Diseno;
  pagina: NombrePagina;
  datos: DatosPresupuesto;
  imagenes: ImagenesPdf;
  sel: string | null;
  onSel: (id: string | null) => void;
  onCambio: (d: Diseno) => void;
  /** Doble clic sobre un elemento. */
  onEditar: () => void;
  zoom: Zoom;
  rejilla: boolean;
}) {
  const fondo = useRef<HTMLDivElement>(null);
  const hoja = useRef<HTMLDivElement>(null);
  const arrastre = useRef<Arrastre | null>(null);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [encima, setEncima] = useState<string | null>(null);
  const [ajustada, setAjustada] = useState(1);

  useLayoutEffect(() => {
    const el = fondo.current!;
    const medir = () => setAjustada(Math.max(0.3, Math.min((el.clientWidth - 2 * BORDE) / ANCHO, (el.clientHeight - 2 * BORDE) / ALTO)));
    medir();
    const o = new ResizeObserver(medir);
    o.observe(el);
    return () => o.disconnect();
  }, []);

  // Escape a mitad de un arrastre lo cancela.
  useEffect(() => {
    if (!borrador) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      arrastre.current = null;
      setBorrador(null);
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [borrador]);

  const diseno = borrador?.diseno ?? guardado;
  const escala = zoom === "ajustar" ? ajustada : zoom * PX_POR_PT;
  /** Píxeles de pantalla por milímetro. */
  const k = mmAPt(1) * escala;
  const colores = coloresDe(diseno, datos.emisor);
  // Numeración como si el contenido ocupara dos hojas, para que «Siguientes» tenga la suya.
  const orden = (["portada", "primera", "siguientes", "sobreMi", "condiciones"] as const).filter((n) => {
    const p = diseno.paginas[n];
    return !("activa" in p) || p.activa;
  });
  const ctx = {
    kit: kitHtml,
    tema: diseno.tema,
    colores,
    datos: { ...datos, diseno, imagenes },
    pagina: orden.indexOf(pagina) + 1,
    paginas: orden.length,
  };
  const zona = cajaZona(diseno, pagina);

  const cajaDe = (d: Diseno, id: string | null): (Caja & { rot?: number; bloqueado?: boolean }) | null =>
    id === ZONA ? cajaZona(d, pagina) : (buscarElemento(d, pagina, id) ?? null);
  const enMm = (e: { clientX: number; clientY: number }) => {
    const r = hoja.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  };
  const debajo = (e: { clientX: number; clientY: number }) => {
    const p = enMm(e);
    return bajoElPunto(guardado, pagina, p.x, p.y, 4 / k);
  };

  const alPulsar = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const asa = ((e.target as HTMLElement).dataset.asa as Asa | undefined) ?? null;
    const ids = asa ? [] : debajo(e);
    // Lo seleccionado se puede arrastrar aunque tenga algo delante; con un clic se elige lo de delante.
    const sigue = asa !== null || (sel !== null && sel !== ZONA && ids.includes(sel));
    const id = sigue ? sel : (ids[0] ?? null);
    if (!sigue) onSel(id);
    const caja = cajaDe(guardado, id);
    if (!id || !caja || caja.bloqueado) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    arrastre.current = { id, asa, caja, desde: enMm(e), diseno: guardado, movido: false, siClic: asa ? null : ids[0] };
  };

  const alMover = (e: PointerEvent<HTMLDivElement>) => {
    const a = arrastre.current;
    if (!a) {
      setEncima(debajo(e)[0] ?? null);
      return;
    }
    const p = enMm(e);
    let [dx, dy] = [p.x - a.desde.x, p.y - a.desde.y];
    if (!a.movido && Math.hypot(dx, dy) * k < 4) return;
    a.movido = true;
    const esZona = a.id === ZONA;
    if (!a.asa && e.shiftKey) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    const guias = rejilla && !e.altKey ? guiasDe(a.diseno, !esZona) : null;
    const r = a.asa ? redimensionar(a.caja, a.asa, dx, dy, guias, e.shiftKey && !esZona) : mover(a.caja, dx, dy, guias);
    if (!esZona) {
      setBorrador({ diseno: cambiarElemento(a.diseno, pagina, a.id, r.caja), guiaX: r.guiaX, guiaY: r.guiaY });
      return;
    }
    const caja = a.asa ? r.caja : moverZona(pagina, a.caja, r.caja.x - a.caja.x, r.caja.y - a.caja.y);
    setBorrador({ diseno: conZona(a.diseno, pagina, caja), guiaX: null, guiaY: null });
  };

  const alSoltar = () => {
    const a = arrastre.current;
    arrastre.current = null;
    if (!a) return;
    if (a.movido && borrador) onCambio(borrador.diseno);
    else if (a.siClic) onSel(a.siClic);
    setBorrador(null);
  };

  const marco = (c: Caja & { rot?: number }): CSSProperties => ({
    position: "absolute",
    left: c.x * k,
    top: c.y * k,
    width: c.w * k,
    height: c.h * k,
    ...(c.rot ? { transform: `rotate(${c.rot}deg)` } : {}),
  });
  const seleccion = cajaDe(diseno, sel);
  const resaltado = !borrador && encima !== sel ? cajaDe(diseno, encima) : null;
  const sinImagen = diseno.paginas[pagina].elementos.filter(
    (e) => e.tipo === "imagen" && !e.oculto && !(e.props.origen === "portada" && imagenes.portada) && !(e.props.ruta && imagenes.recursos[e.props.ruta]),
  );

  return (
    <div
      ref={fondo}
      tabIndex={0}
      role="application"
      aria-label="Hoja de la plantilla. Flechas para mover lo seleccionado, Supr para borrarlo."
      className="min-h-0 flex-1 touch-none overflow-auto bg-zinc-200 outline-none select-none dark:bg-zinc-800"
      onPointerDown={alPulsar}
      onPointerMove={alMover}
      onPointerUp={alSoltar}
      onPointerCancel={() => {
        arrastre.current = null;
        setBorrador(null);
      }}
      onPointerLeave={() => setEncima(null)}
      onDoubleClick={() => sel && sel !== ZONA && onEditar()}
    >
      <div className="flex min-h-full w-max min-w-full items-center justify-center" style={{ padding: BORDE }}>
        <div ref={hoja} data-hoja={pagina} className="relative shrink-0 shadow-lg" style={{ width: ANCHO * escala, height: ALTO * escala }}>
          {/* Lo mismo que saldrá en el PDF */}
          <div className="absolute inset-0 overflow-hidden">
            <div
              data-pintado
              className="pointer-events-none relative"
              style={{ ...css(estiloHoja(diseno.tema, colores)), width: ANCHO, height: ALTO, transform: `scale(${escala})`, transformOrigin: "0 0" }}
            >
              {pintarElementos(diseno.paginas[pagina].elementos, ctx)}
              {zona && pagina === "primera" && (
                <div style={{ position: "absolute", left: mmAPt(zona.x), top: mmAPt(zona.y), width: mmAPt(zona.w), height: mmAPt(zona.h), overflow: "hidden" }}>
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    <ContenidoPresupuesto datos={ctx.datos} ctx={ctx} />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Ayudas del editor: no salen en el PDF */}
          <div className="pointer-events-none absolute inset-0">
            {borrador && rejilla && (
              <div
                className="absolute inset-0 opacity-40"
                style={{
                  backgroundImage: "linear-gradient(to right, #a1a1aa55 1px, transparent 1px), linear-gradient(to bottom, #a1a1aa55 1px, transparent 1px)",
                  backgroundSize: `${PASO_REJILLA * k}px ${PASO_REJILLA * k}px`,
                }}
              />
            )}
            {zona && (
              <div style={marco(zona)} className="border border-dashed border-marca-400/60">
                {pagina === "siguientes" && (
                  <span className="flex h-full items-center justify-center px-8 text-center text-sm text-zinc-500">
                    Aquí sigue el presupuesto cuando no cabe en la primera hoja
                  </span>
                )}
              </div>
            )}
            {sinImagen.map((e) => (
              <div key={e.id} style={marco(e)} className="flex items-center justify-center border border-dashed border-zinc-400">
                {e.w * k > 90 && e.h * k > 24 && (
                  <span className="flex items-center gap-1.5 rounded bg-white/90 px-2 py-1 text-xs text-zinc-700">
                    <ImageIcon className="h-3.5 w-3.5" /> Sin imagen
                  </span>
                )}
              </div>
            ))}
            {resaltado && <div style={marco(resaltado)} className="outline outline-marca-400" />}
            {borrador && borrador.guiaX !== null && <div className="absolute inset-y-0 w-px bg-pink-500" style={{ left: borrador.guiaX * k }} />}
            {borrador && borrador.guiaY !== null && <div className="absolute inset-x-0 h-px bg-pink-500" style={{ top: borrador.guiaY * k }} />}
            {seleccion && (
              <div style={marco(seleccion)} className="outline-2 outline-marca-500" data-seleccion={sel}>
                {!seleccion.bloqueado &&
                  asasVisibles(seleccion.w * k, seleccion.h * k).map((a) => (
                    <span
                      key={a.asa}
                      data-asa={a.asa}
                      className="pointer-events-auto absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-marca-600 bg-white"
                      style={{ left: `${a.x * 100}%`, top: `${a.y * 100}%`, cursor: a.cursor }}
                    />
                  ))}
              </div>
            )}
            {borrador && seleccion && (
              <span
                className="absolute rounded bg-zinc-900 px-1.5 py-0.5 text-xs whitespace-nowrap text-white tabular-nums"
                style={{ left: Math.max(0, seleccion.x * k), top: Math.min(ALTO * escala - 22, (seleccion.y + seleccion.h) * k + 8) }}
              >
                {arrastre.current?.asa ? `${mm(seleccion.w)} × ${mm(seleccion.h)} mm` : `${mm(seleccion.x)} · ${mm(seleccion.y)} mm`}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
