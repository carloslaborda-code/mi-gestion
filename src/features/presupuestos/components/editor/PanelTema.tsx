import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button, Field, Select } from "../../../../components/ui";
import { FUENTES, type Colores, type Diseno, type Margenes, type Tema } from "../../diseno/esquema";
import { avisosContraste, coloresDe, conMargenes, type ColoresMarca } from "../../diseno/medidas";
import { COMBINACIONES } from "../../diseno/series";
import { SelectorColor } from "../SelectorColor";
import { Deslizador, Seccion } from "./campos";

const COLORES: { clave: keyof Colores; nombre: string }[] = [
  { clave: "primario", nombre: "Primario" },
  { clave: "secundario", nombre: "Secundario" },
  { clave: "texto", nombre: "Texto" },
  { clave: "textoSuave", nombre: "Texto suave" },
  { clave: "fondo", nombre: "Fondo" },
  { clave: "lineas", nombre: "Líneas" },
];

const MARGENES: { clave: keyof Margenes; nombre: string }[] = [
  { clave: "sup", nombre: "Superior" },
  { clave: "inf", nombre: "Inferior" },
  { clave: "izq", nombre: "Izquierdo" },
  { clave: "der", nombre: "Derecho" },
];

export function PanelTema({
  diseno,
  marca,
  onCambio,
  onRestablecer,
}: {
  diseno: Diseno;
  marca: ColoresMarca;
  /** `grupo` junta los cambios seguidos del mismo control en un solo paso de deshacer. */
  onCambio: (d: Diseno, grupo?: string) => void;
  /** Solo en las plantillas de serie. */
  onRestablecer?: () => void;
}) {
  const { tema } = diseno;
  const colores = coloresDe(diseno, marca);
  const cambiar = (t: Partial<Tema>, grupo?: string) => onCambio({ ...diseno, tema: { ...tema, ...t } }, grupo);
  /** Al tocar primario o secundario, la plantilla deja de seguir a Ajustes y se queda con lo que se ve. */
  const cambiarColor = (clave: keyof Colores, valor: string) =>
    clave === "primario" || clave === "secundario"
      ? cambiar({ coloresDeAjustes: false, colores: { ...colores, [clave]: valor } }, `color:${clave}`)
      : cambiar({ colores: { ...tema.colores, [clave]: valor } }, `color:${clave}`);

  return (
    <>
      <Seccion titulo="Colores">
        <div className="mb-4 grid grid-cols-3 gap-2">
          {COMBINACIONES.map((c) => (
            <button
              key={c.nombre}
              type="button"
              onClick={() => cambiar({ coloresDeAjustes: false, colores: c.colores })}
              className="rounded-lg border border-zinc-200 p-1.5 text-xs hover:border-marca-500 dark:border-zinc-700"
            >
              <span className="mb-1 flex h-5 overflow-hidden rounded ring-1 ring-zinc-300 dark:ring-zinc-600">
                <span className="flex-[2]" style={{ backgroundColor: c.colores.primario }} />
                <span className="flex-1" style={{ backgroundColor: c.colores.secundario }} />
              </span>
              {c.nombre}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {COLORES.map(({ clave, nombre }) => (
            <SelectorColor key={clave} etiqueta={nombre} valor={colores[clave]} onCambio={(v) => cambiarColor(clave, v)} />
          ))}
        </div>
        <label className="mt-4 flex cursor-pointer items-start gap-2 text-sm">
          <input
            type="checkbox"
            checked={tema.coloresDeAjustes}
            onChange={(e) => cambiar({ coloresDeAjustes: e.target.checked, colores })}
            className="mt-0.5 accent-marca-600"
          />
          Usar mis colores de Ajustes como primario y secundario
        </label>
        {avisosContraste(colores).map((a) => (
          <p key={a} className="mt-3 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {a}
          </p>
        ))}
      </Seccion>

      <Seccion titulo="Tipografía">
        <div className="grid grid-cols-2 gap-3">
          <Field etiqueta="Títulos">
            <Select value={tema.fuenteTitulos} onChange={(e) => cambiar({ fuenteTitulos: e.target.value as Tema["fuenteTitulos"] })}>
              {FUENTES.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </Select>
          </Field>
          <Field etiqueta="Texto">
            <Select value={tema.fuenteTexto} onChange={(e) => cambiar({ fuenteTexto: e.target.value as Tema["fuenteTexto"] })}>
              {FUENTES.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </Select>
          </Field>
          <Deslizador etiqueta="Texto" valor={tema.tamBase} min={9} max={11} paso={0.5} unidad="pt" onCambio={(v) => cambiar({ tamBase: v }, "tamBase")} />
          <Deslizador etiqueta="Total" valor={tema.tamTotal} min={10} max={36} paso={1} unidad="pt" onCambio={(v) => cambiar({ tamTotal: v }, "tamTotal")} />
        </div>
      </Seccion>

      <Seccion titulo="Tabla y totales">
        <div className="grid grid-cols-2 gap-3">
          <Field etiqueta="Tabla">
            <Select value={tema.tabla} onChange={(e) => cambiar({ tabla: e.target.value as Tema["tabla"] })}>
              <option value="minimal">Líneas finas</option>
              <option value="bandas">Filas alternas</option>
              <option value="bloque">Cabecera en color</option>
            </Select>
          </Field>
          <Field etiqueta="Totales">
            <Select value={tema.totales} onChange={(e) => cambiar({ totales: e.target.value as Tema["totales"] })}>
              <option value="alineado">Alineados</option>
              <option value="bloque">Bloque de color</option>
            </Select>
          </Field>
        </div>
      </Seccion>

      <Seccion titulo="Márgenes del contenido">
        <div className="grid grid-cols-2 gap-3">
          {MARGENES.map(({ clave, nombre }) => (
            <Deslizador
              key={clave}
              etiqueta={nombre}
              valor={tema.margenes[clave]}
              min={5}
              max={50}
              paso={1}
              unidad="mm"
              onCambio={(v) => onCambio(conMargenes(diseno, { ...tema.margenes, [clave]: v }), `margen:${clave}`)}
            />
          ))}
        </div>
        <p className="mt-3 text-xs text-zinc-500">
          También puedes mover la zona de contenido en la hoja. El margen superior se aplica desde la segunda hoja.
        </p>
      </Seccion>

      {onRestablecer && (
        <Seccion titulo="Plantilla de serie">
          <Button tamano="sm" icono={RotateCcw} onClick={onRestablecer}>
            Volver al diseño original
          </Button>
        </Seccion>
      )}
    </>
  );
}
