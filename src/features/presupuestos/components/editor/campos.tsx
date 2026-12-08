/** Campos de los paneles del editor. */
import { useState, type ReactNode } from "react";
import { AlignCenter, AlignLeft, AlignRight } from "lucide-react";
import { Field, Input } from "../../../../components/ui";
import type { Alineacion, ColorElemento, Colores } from "../../diseno/esquema";
import { resolverColor } from "../../diseno/medidas";

export function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="border-b border-zinc-200 p-4 last:border-0 dark:border-zinc-800">
      <h2 className="mb-3 text-sm font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

export function Deslizador(p: { etiqueta: string; valor: number; min: number; max: number; paso: number; unidad: string; onCambio: (v: number) => void }) {
  return (
    <Field etiqueta={`${p.etiqueta}: ${String(Math.round(p.valor * 100) / 100).replace(".", ",")} ${p.unidad}`}>
      <input
        type="range"
        min={p.min}
        max={p.max}
        step={p.paso}
        value={p.valor}
        onChange={(e) => p.onCambio(Number(e.target.value))}
        className="w-full accent-marca-600"
      />
    </Field>
  );
}

const aTexto = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");

/** Número con coma decimal. Las flechas arriba y abajo suman y restan `paso`. Solo avisa del cambio si es válido. */
export function CampoNumero(p: { etiqueta: string; valor: number; min: number; max: number; paso?: number; onCambio: (v: number) => void }) {
  const { paso = 1 } = p;
  const [texto, setTexto] = useState<string | null>(null);
  const leer = (t: string) => (/^-?\d+([.,]\d+)?$/.test(t.trim()) ? Number(t.trim().replace(",", ".")) : NaN);
  const vale = (n: number) => n >= p.min && n <= p.max;
  return (
    <Field etiqueta={p.etiqueta}>
      <Input
        inputMode="decimal"
        value={texto ?? aTexto(p.valor)}
        invalido={texto !== null && !vale(leer(texto))}
        onChange={(e) => {
          setTexto(e.target.value);
          const n = leer(e.target.value);
          if (vale(n)) p.onCambio(n);
        }}
        onKeyDown={(e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault();
          setTexto(null);
          p.onCambio(Math.min(p.max, Math.max(p.min, p.valor + (e.key === "ArrowUp" ? paso : -paso))));
        }}
        onBlur={() => setTexto(null)}
        className="!px-2 !py-1.5 tabular-nums"
      />
    </Field>
  );
}

/** Botones para elegir una opción entre pocas. */
export function Opciones<T extends string>({ etiqueta, valor, opciones, onCambio }: { etiqueta: string; valor: T; opciones: { valor: T; nombre: string; icono?: ReactNode }[]; onCambio: (v: T) => void }) {
  return (
    <div role="group" aria-label={etiqueta}>
      <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">{etiqueta}</span>
      <div className="flex rounded-lg border border-zinc-300 p-0.5 dark:border-zinc-700">
        {opciones.map((o) => (
          <button
            key={o.valor}
            type="button"
            aria-pressed={valor === o.valor}
            aria-label={o.icono ? o.nombre : undefined}
            title={o.icono ? o.nombre : undefined}
            onClick={() => onCambio(o.valor)}
            className={`flex flex-1 items-center justify-center rounded-md px-2 py-1 text-xs ${
              valor === o.valor ? "bg-marca-50 font-medium text-marca-700 dark:bg-marca-500/20 dark:text-marca-100" : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            {o.icono ?? o.nombre}
          </button>
        ))}
      </div>
    </div>
  );
}

const ICONO = "h-4 w-4";
export function CampoAlinear({ valor, onCambio }: { valor: Alineacion; onCambio: (v: Alineacion) => void }) {
  return (
    <Opciones
      etiqueta="Alineación"
      valor={valor}
      onCambio={onCambio}
      opciones={[
        { valor: "izq", nombre: "Izquierda", icono: <AlignLeft className={ICONO} /> },
        { valor: "centro", nombre: "Centro", icono: <AlignCenter className={ICONO} /> },
        { valor: "der", nombre: "Derecha", icono: <AlignRight className={ICONO} /> },
      ]}
    />
  );
}

const DEL_TEMA: { valor: ColorElemento; nombre: string }[] = [
  { valor: "primario", nombre: "Primario" },
  { valor: "secundario", nombre: "Secundario" },
  { valor: "texto", nombre: "Texto" },
  { valor: "textoSuave", nombre: "Texto suave" },
  { valor: "fondo", nombre: "Fondo" },
  { valor: "lineas", nombre: "Líneas" },
  { valor: "sobrePrimario", nombre: "El que se lee sobre el primario" },
  { valor: "sobreSecundario", nombre: "El que se lee sobre el secundario" },
];

/** Colores del tema (cambian con él) o uno fijo. */
export function CampoColor({ etiqueta, valor, colores, onCambio }: { etiqueta: string; valor: ColorElemento; colores: Colores; onCambio: (v: ColorElemento) => void }) {
  const propio = valor.startsWith("#");
  const marco = (activo: boolean) =>
    `h-5 w-5 shrink-0 rounded-full border border-zinc-400/60 ${activo ? "ring-2 ring-marca-500 ring-offset-1 ring-offset-white dark:ring-offset-zinc-900" : ""}`;
  return (
    <div role="group" aria-label={etiqueta}>
      <span className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
        {etiqueta}: <span className="font-normal">{DEL_TEMA.find((c) => c.valor === valor)?.nombre ?? valor}</span>
      </span>
      <div className="flex flex-wrap gap-1.5">
        {DEL_TEMA.map((c) => (
          <button
            key={c.valor}
            type="button"
            aria-label={c.nombre}
            aria-pressed={valor === c.valor}
            title={c.nombre}
            onClick={() => onCambio(c.valor)}
            className={marco(valor === c.valor)}
            style={{ backgroundColor: resolverColor(c.valor, colores) }}
          />
        ))}
        <label title="Otro color" className={`relative cursor-pointer overflow-hidden ${marco(propio)}`} style={propio ? { backgroundColor: valor } : { background: "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }}>
          <input
            type="color"
            aria-label={`${etiqueta}: otro color`}
            value={resolverColor(valor, colores)}
            onChange={(e) => onCambio(e.target.value as ColorElemento)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>
    </div>
  );
}
