/** Cómo sale este presupuesto en PDF: plantilla, introducción, imagen de portada y hojas opcionales. */
import { useEffect, useRef, useState } from "react";
import { ImageIcon, Trash2 } from "lucide-react";
import { Button, Card, Field, Textarea, mensajeError, useAviso } from "../../../components/ui";
import { guardarRecurso, leerImagen } from "../../../lib/archivos";
import { prepararImagen } from "../../../lib/imagen";
import type { DatosEmisor } from "../../ajustes/datos";
import { admiteImagenPropia, conPaginas, elegirPagina, escribirPaginas, leerPaginas, PAGINAS_OPCIONALES } from "../diseno/paginas";
import { elegirPlantilla, type Plantilla } from "../diseno/plantillas";
import type { Presupuesto } from "../types";
import { BotonesVariables } from "./BotonesVariables";
import { ElegirImagen } from "./ElegirImagen";
import { Miniatura } from "./Miniatura";

export type CamposDiseno = Pick<Presupuesto, "plantilla_id" | "portada_imagen_ruta" | "paginas_json"> & { intro: string };

export function BloqueDiseno({
  valor,
  plantillas,
  emisor,
  onCambio,
}: {
  valor: CamposDiseno;
  plantillas: Plantilla[];
  emisor: DatosEmisor | null;
  onCambio: (c: Partial<CamposDiseno>) => void;
}) {
  const avisar = useAviso();
  const campoIntro = useRef<HTMLTextAreaElement>(null);
  const [imagen, setImagen] = useState<string | null>(null);
  const [preparando, setPreparando] = useState(false);

  const ruta = valor.portada_imagen_ruta;
  useEffect(() => {
    let vigente = true;
    setImagen(null);
    if (ruta)
      leerImagen(ruta)
        .then((u) => vigente && setImagen(u))
        .catch((e) => console.error("No se pudo leer la imagen:", e));
    return () => {
      vigente = false;
    };
  }, [ruta]);

  const ponerImagen = async (archivo: File) => {
    setPreparando(true);
    try {
      const { bytes, mime } = await prepararImagen(archivo, 2400, 2400);
      onCambio({ portada_imagen_ruta: (await guardarRecurso(bytes, archivo.name, mime)).ruta });
    } catch (e) {
      avisar(mensajeError(e), "error");
    } finally {
      setPreparando(false);
    }
  };

  const actual = elegirPlantilla(plantillas, valor.plantilla_id);
  const diseno = actual?.diseno;
  const efectivo = diseno && conPaginas(diseno, valor.paginas_json);
  const opcionales = diseno ? PAGINAS_OPCIONALES.filter((p) => diseno.paginas[p.clave].elementos.length) : [];

  return (
    <Card>
      <h2 className="mb-4 font-semibold">Diseño del PDF</h2>
      <div role="group" aria-label="Plantilla" className="-mx-1 flex items-start gap-3 overflow-x-auto px-1 pt-1 pb-3">
        {plantillas
          .filter((p) => p.diseno || p.id === actual?.id)
          .map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={p.id === actual?.id}
              // La predeterminada se guarda como «sin elegir»: si luego marcas otra, este presupuesto la sigue.
              onClick={() => onCambio({ plantilla_id: p.es_predeterminada ? null : p.id })}
              className="w-28 shrink-0 text-left text-xs disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span
                className={`mb-1.5 block overflow-hidden rounded border bg-zinc-200 dark:bg-zinc-800 ${
                  p.id === actual?.id ? "border-marca-500 ring-2 ring-marca-500" : "border-zinc-300 hover:border-marca-500 dark:border-zinc-700"
                }`}
              >
                <Miniatura plantilla={p} emisor={emisor} />
              </span>
              <span className="block truncate font-medium">{p.nombre}</span>
              {!!p.es_predeterminada && <span className="text-zinc-500">Predeterminada</span>}
            </button>
          ))}
      </div>

      <div className="mt-2 grid gap-5 sm:grid-cols-2">
        <div>
          <Field etiqueta="Introducción" ayuda="Opcional. Sale antes de la tabla.">
            <Textarea ref={campoIntro} rows={4} maxLength={5000} value={valor.intro} onChange={(e) => onCambio({ intro: e.target.value })} />
          </Field>
          <BotonesVariables
            campo={campoIntro}
            valor={valor.intro}
            onCambio={(intro) => onCambio({ intro })}
            solo={["cliente", "numero", "fecha", "validez", "total"]}
          />
        </div>
        <div className="space-y-5">
          {opcionales.length > 0 && (
            <div role="group" aria-label="Hojas">
              <span className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">Hojas adicionales</span>
              {opcionales.map(({ clave, nombre }) => (
                <label key={clave} className="flex w-fit cursor-pointer items-center gap-2 py-0.5 text-sm">
                  <input
                    type="checkbox"
                    checked={!!efectivo?.paginas[clave].activa}
                    onChange={(e) => onCambio({ paginas_json: escribirPaginas(elegirPagina(leerPaginas(valor.paginas_json), diseno!, clave, e.target.checked)) })}
                    className="accent-marca-600"
                  />
                  {nombre}
                </label>
              ))}
            </div>
          )}
          {(ruta || (efectivo && admiteImagenPropia(efectivo))) && (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">Imagen de portada</span>
              <div className="flex items-center gap-3">
                {imagen && <img src={imagen} alt="Imagen de portada" className="h-16 w-24 rounded border border-zinc-300 object-cover dark:border-zinc-700" />}
                <ElegirImagen
                  disabled={preparando}
                  onElegir={ponerImagen}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-2.5 py-1 text-xs font-medium hover:border-marca-500 disabled:opacity-50 dark:border-zinc-700"
                >
                  <ImageIcon className="h-3.5 w-3.5" /> {preparando ? "Preparando…" : ruta ? "Cambiar" : "Elegir imagen"}
                </ElegirImagen>
                {ruta && (
                  <Button variante="fantasma" tamano="sm" icono={Trash2} onClick={() => onCambio({ portada_imagen_ruta: null })}>
                    Quitar
                  </Button>
                )}
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                {efectivo && !admiteImagenPropia(efectivo)
                  ? "No saldrá: este diseño no lleva ninguna hoja con hueco para ella."
                  : "Solo para este presupuesto. Por ejemplo, un boceto del proyecto."}
              </p>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
