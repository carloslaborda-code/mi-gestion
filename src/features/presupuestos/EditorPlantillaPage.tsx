import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Save, TriangleAlert } from "lucide-react";
import { Button, Card, Field, Input, Select, mensajeError, useAviso, useConfirmar } from "../../components/ui";
import { VistaPdf } from "../../components/VistaPdf";
import { leerEmisor, type DatosEmisor } from "../ajustes/datos";
import { SelectorColor } from "./components/SelectorColor";
import { usePdf } from "./components/usePdf";
import { presupuestoEjemplo } from "./diseno/ejemplo";
import { FUENTES, type Colores, type Diseno, type Margenes, type Tema } from "./diseno/esquema";
import { avisosContraste, coloresDe, conMargenes } from "./diseno/medidas";
import { guardarPlantilla, obtenerPlantilla } from "./diseno/plantillas";
import { COMBINACIONES } from "./diseno/series";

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

export function EditorPlantillaPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [nombre, setNombre] = useState("");
  const [diseno, setDiseno] = useState<Diseno | null>(null);
  const [emisor, setEmisor] = useState<DatosEmisor | null>(null);
  const [sucio, setSucio] = useState(false);
  const [problema, setProblema] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([obtenerPlantilla(id), leerEmisor()])
      .then(([p, e]) => {
        if (!p?.diseno) {
          setProblema(p ? "Esta plantilla está dañada y no se puede abrir." : "Esta plantilla no existe.");
          return;
        }
        setNombre(p.nombre);
        setDiseno(p.diseno);
        setEmisor(e);
      })
      .catch((e) => avisar(mensajeError(e), "error"));
  }, [id, avisar]);

  const ejemplo = useMemo(() => (emisor ? presupuestoEjemplo(emisor) : null), [emisor]);
  const { bytes, error } = usePdf(ejemplo, diseno, 250);

  const guardar = useCallback(async () => {
    if (!diseno || !sucio) return;
    try {
      await guardarPlantilla(id, { nombre, diseno });
      setSucio(false);
      avisar("Plantilla guardada");
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  }, [id, nombre, diseno, sucio, avisar]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        guardar();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [guardar]);

  const volver = async () => {
    if (
      sucio &&
      !(await confirmar({ titulo: "Cambios sin guardar", mensaje: "¿Salir sin guardar los cambios?", confirmar: "Salir", peligro: true }))
    )
      return;
    navigate("/presupuestos?ver=plantillas");
  };

  if (problema) {
    return (
      <Card className="py-16 text-center">
        <p className="font-medium">{problema}</p>
        <Link to="/presupuestos?ver=plantillas" className="mt-2 inline-block text-sm text-marca-600 hover:underline">
          Volver a plantillas
        </Link>
      </Card>
    );
  }
  if (!diseno || !emisor) return null;

  const { tema } = diseno;
  const colores = coloresDe(diseno, emisor);
  const avisos = avisosContraste(colores);
  const cambiar = (d: Diseno) => {
    setDiseno(d);
    setSucio(true);
  };
  const cambiarTema = (t: Partial<Tema>) => cambiar({ ...diseno, tema: { ...tema, ...t } });
  /** Al tocar primario o secundario, la plantilla deja de seguir a Ajustes y se queda con lo que se ve. */
  const cambiarColor = (clave: keyof Colores, valor: string) =>
    clave === "primario" || clave === "secundario"
      ? cambiarTema({ coloresDeAjustes: false, colores: { ...colores, [clave]: valor } })
      : cambiarTema({ colores: { ...tema.colores, [clave]: valor } });

  return (
    <>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Button variante="fantasma" icono={ArrowLeft} aria-label="Volver" onClick={volver} className="!px-2" />
          <Input
            value={nombre}
            onChange={(e) => {
              setNombre(e.target.value);
              setSucio(true);
            }}
            maxLength={60}
            aria-label="Nombre de la plantilla"
            className="!w-72 !text-lg font-semibold"
          />
          {sucio && <span className="text-xs text-zinc-500">sin guardar</span>}
        </div>
        <Button variante="primario" icono={Save} onClick={guardar} disabled={!sucio} title="Ctrl+S">
          Guardar
        </Button>
      </header>

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <div className="space-y-4">
          <Seccion titulo="Colores">
            <div className="mb-4 grid grid-cols-3 gap-2">
              {COMBINACIONES.map((c) => (
                <button
                  key={c.nombre}
                  type="button"
                  onClick={() => cambiarTema({ coloresDeAjustes: false, colores: c.colores })}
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
              {COLORES.map(({ clave, nombre: n }) => (
                <SelectorColor key={clave} etiqueta={n} valor={colores[clave]} onCambio={(v) => cambiarColor(clave, v)} />
              ))}
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={tema.coloresDeAjustes}
                onChange={(e) => cambiarTema({ coloresDeAjustes: e.target.checked, colores })}
                className="mt-0.5 accent-marca-600"
              />
              Usar mis colores de Ajustes como primario y secundario
            </label>
            {avisos.map((a) => (
              <p key={a} className="mt-3 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {a}
              </p>
            ))}
          </Seccion>

          <Seccion titulo="Tipografía">
            <div className="grid grid-cols-2 gap-3">
              <Field etiqueta="Títulos">
                <Select value={tema.fuenteTitulos} onChange={(e) => cambiarTema({ fuenteTitulos: e.target.value as Tema["fuenteTitulos"] })}>
                  {FUENTES.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </Select>
              </Field>
              <Field etiqueta="Texto">
                <Select value={tema.fuenteTexto} onChange={(e) => cambiarTema({ fuenteTexto: e.target.value as Tema["fuenteTexto"] })}>
                  {FUENTES.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </Select>
              </Field>
              <Deslizador etiqueta="Texto" valor={tema.tamBase} min={9} max={11} paso={0.5} unidad="pt" onCambio={(v) => cambiarTema({ tamBase: v })} />
              <Deslizador etiqueta="Total" valor={tema.tamTotal} min={10} max={36} paso={1} unidad="pt" onCambio={(v) => cambiarTema({ tamTotal: v })} />
            </div>
          </Seccion>

          <Seccion titulo="Tabla y totales">
            <div className="grid grid-cols-2 gap-3">
              <Field etiqueta="Tabla">
                <Select value={tema.tabla} onChange={(e) => cambiarTema({ tabla: e.target.value as Tema["tabla"] })}>
                  <option value="minimal">Líneas finas</option>
                  <option value="bandas">Filas alternas</option>
                  <option value="bloque">Cabecera en color</option>
                </Select>
              </Field>
              <Field etiqueta="Totales">
                <Select value={tema.totales} onChange={(e) => cambiarTema({ totales: e.target.value as Tema["totales"] })}>
                  <option value="alineado">Alineados</option>
                  <option value="bloque">Bloque de color</option>
                </Select>
              </Field>
            </div>
          </Seccion>

          <Seccion titulo="Márgenes del contenido">
            <div className="grid grid-cols-2 gap-3">
              {MARGENES.map(({ clave, nombre: n }) => (
                <Deslizador
                  key={clave}
                  etiqueta={n}
                  valor={tema.margenes[clave]}
                  min={10}
                  max={50}
                  paso={1}
                  unidad="mm"
                  onCambio={(v) => cambiar(conMargenes(diseno, { ...tema.margenes, [clave]: v }))}
                />
              ))}
            </div>
            <p className="mt-3 text-xs text-zinc-500">Mueven la tabla, los totales y los textos. El superior se aplica desde la segunda hoja.</p>
          </Seccion>
        </div>

        <div className="rounded-xl bg-zinc-200 p-6 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto dark:bg-zinc-800">
          {error && <p className="mb-4 text-sm text-red-600 dark:text-red-400">No se pudo generar la vista previa: {error}</p>}
          {bytes ? (
            <VistaPdf bytes={bytes} className="mx-auto max-w-3xl space-y-6" claseHoja="shadow-lg" />
          ) : (
            !error && <p className="py-32 text-center text-sm text-zinc-500">Preparando la vista previa…</p>
          )}
        </div>
      </div>
    </>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Card className="!p-4">
      <h2 className="mb-3 text-sm font-semibold">{titulo}</h2>
      {children}
    </Card>
  );
}

function Deslizador(p: { etiqueta: string; valor: number; min: number; max: number; paso: number; unidad: string; onCambio: (v: number) => void }) {
  return (
    <Field etiqueta={`${p.etiqueta}: ${String(p.valor).replace(".", ",")} ${p.unidad}`}>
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
