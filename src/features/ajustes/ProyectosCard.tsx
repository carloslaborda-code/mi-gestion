import { useEffect, useState } from "react";
import { FolderKanban } from "lucide-react";
import { Button, Card, Field, Textarea, mensajeError, useAviso } from "../../components/ui";
import { guardarListasProyecto, leerListasProyecto } from "../proyectos/api";
import { CARPETAS_SERIE, errorEstructura, TIPOS_SERIE, trocear } from "../proyectos/logic";

const enLineas = (l: string[]) => l.join("\n");

/** Tipos de proyecto y subcarpetas con las que nace cada carpeta. */
export function ProyectosCard() {
  const avisar = useAviso();
  const [tipos, setTipos] = useState("");
  const [carpetas, setCarpetas] = useState("");
  const [guardado, setGuardado] = useState<string | null>(null);

  const poner = (t: string[], c: string[]) => {
    setTipos(enLineas(t));
    setCarpetas(enLineas(c));
  };
  useEffect(() => {
    leerListasProyecto()
      .then((l) => {
        poner(l.tipos, l.carpetas);
        setGuardado(JSON.stringify([l.tipos, l.carpetas]));
      })
      .catch((e) => avisar(mensajeError(e), "error"));
  }, [avisar]);

  const listas = { tipos: trocear(tipos, /\n/), carpetas: trocear(carpetas, /\n/) };
  const error = errorEstructura(listas.carpetas);
  const actual = JSON.stringify([listas.tipos, listas.carpetas]);

  const guardar = async () => {
    try {
      await guardarListasProyecto(listas);
      poner(listas.tipos, listas.carpetas);
      setGuardado(actual);
      avisar("Guardado");
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  return (
    <Card>
      <h2 className="mb-4 flex items-center gap-2 font-semibold">
        <FolderKanban className="h-4 w-4" /> Proyectos
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field etiqueta="Tipos de proyecto" ayuda="Uno por línea. Los proyectos que ya tienen un tipo lo conservan.">
          <Textarea rows={7} value={tipos} onChange={(e) => setTipos(e.target.value)} />
        </Field>
        <Field
          etiqueta="Subcarpetas de un proyecto nuevo"
          error={error ?? undefined}
          ayuda="Una por línea. Con «/» creas otra dentro: 02 Diseño/Fuentes. No cambia las carpetas que ya existen."
        >
          <Textarea rows={7} value={carpetas} invalido={!!error} onChange={(e) => setCarpetas(e.target.value)} />
        </Field>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variante="fantasma" onClick={() => poner(TIPOS_SERIE, CARPETAS_SERIE)}>
          Volver a las de serie
        </Button>
        <Button variante="primario" onClick={guardar} disabled={!!error || guardado === null || guardado === actual}>
          Guardar
        </Button>
      </div>
    </Card>
  );
}
