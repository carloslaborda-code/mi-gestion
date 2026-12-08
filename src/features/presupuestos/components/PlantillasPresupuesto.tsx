import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Copy, Palette, Star, Trash2, TriangleAlert } from "lucide-react";
import { Button, Card, mensajeError, useAviso, useConfirmar } from "../../../components/ui";
import { VistaPdf } from "../../../components/VistaPdf";
import { leerEmisor, type DatosEmisor } from "../../ajustes/datos";
import type { DatosPresupuesto } from "../diseno/contenido";
import { presupuestoEjemplo } from "../diseno/ejemplo";
import {
  borrarPlantillaPresupuesto,
  duplicarPlantilla,
  listarPlantillasPresupuesto,
  marcarPredeterminada,
  usosPlantilla,
  type Plantilla,
} from "../diseno/plantillas";
import { SERIES } from "../diseno/series";
import { usePdf } from "./usePdf";

export function PlantillasPresupuesto() {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const navigate = useNavigate();
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [emisor, setEmisor] = useState<DatosEmisor | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [p, e] = await Promise.all([listarPlantillasPresupuesto(), leerEmisor()]);
      setPlantillas(p);
      setEmisor((previo) => previo ?? e);
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  }, [avisar]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const ejemplo = useMemo(() => (emisor ? presupuestoEjemplo(emisor) : null), [emisor]);

  const hacer = async (fn: () => Promise<unknown>, aviso: string) => {
    try {
      await fn();
      avisar(aviso);
      await cargar();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const borrar = async (p: Plantilla) => {
    const usos = await usosPlantilla(p.id).catch(() => 0);
    const ok = await confirmar({
      titulo: "Borrar plantilla",
      mensaje: `¿Borrar «${p.nombre}»? No se puede deshacer.${
        usos ? ` La ${usos === 1 ? "usa 1 presupuesto, que pasará" : `usan ${usos} presupuestos, que pasarán`} a la predeterminada.` : ""
      }`,
      confirmar: "Borrar",
      peligro: true,
    });
    if (ok) await hacer(() => borrarPlantillaPresupuesto(p.id), `«${p.nombre}» borrada`);
  };

  return (
    <>
      <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">
        El aspecto del PDF. Cada presupuesto usa la predeterminada, salvo que elijas otra. Tu logo y tus colores salen de Ajustes → Tus datos.
      </p>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {plantillas.map((p) => (
          <Card key={p.id} className="flex flex-col overflow-hidden !p-0">
            <button
              type="button"
              disabled={!p.diseno}
              onClick={() => navigate(`/presupuestos/plantillas/${p.id}`)}
              aria-label={`Personalizar ${p.nombre}`}
              className="block h-80 overflow-hidden bg-zinc-200 px-10 pt-6 dark:bg-zinc-800"
            >
              <Miniatura plantilla={p} datos={ejemplo} />
            </button>
            <div className="flex flex-1 flex-col gap-3 border-t border-zinc-200 p-4 dark:border-zinc-800">
              <div>
                <h3 className="flex items-center gap-2 font-semibold">
                  {p.nombre}
                  {!!p.es_predeterminada && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-marca-50 px-2 py-0.5 text-xs font-medium text-marca-700 dark:bg-marca-500/15 dark:text-marca-100">
                      <Star className="h-3 w-3" /> Predeterminada
                    </span>
                  )}
                </h3>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">{SERIES.find((s) => s.serie === p.serie)?.descripcion ?? "Plantilla propia"}</p>
              </div>
              <div className="mt-auto flex flex-wrap gap-2">
                <Button tamano="sm" icono={Palette} disabled={!p.diseno} onClick={() => navigate(`/presupuestos/plantillas/${p.id}`)}>
                  Personalizar
                </Button>
                <Button tamano="sm" icono={Copy} disabled={!p.diseno} onClick={() => hacer(() => duplicarPlantilla(p.id), "Copia creada")}>
                  Duplicar
                </Button>
                {!p.es_predeterminada && (
                  <>
                    <Button
                      tamano="sm"
                      icono={Star}
                      disabled={!p.diseno}
                      onClick={() => hacer(() => marcarPredeterminada(p.id), `«${p.nombre}» es la predeterminada`)}
                    >
                      Usar por defecto
                    </Button>
                    <Button tamano="sm" variante="fantasma" icono={Trash2} aria-label={`Borrar ${p.nombre}`} title="Borrar" onClick={() => borrar(p)} />
                  </>
                )}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}

function Miniatura({ plantilla, datos }: { plantilla: Plantilla; datos: DatosPresupuesto | null }) {
  // El diseño se vuelve a leer en cada recarga: se compara por contenido para no regenerar el PDF.
  const json = JSON.stringify(plantilla.diseno);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const diseno = useMemo(() => plantilla.diseno, [json]);
  const { bytes, error } = usePdf(datos, diseno);
  if (!plantilla.diseno || error) {
    return (
      <span className="flex h-full flex-col items-center justify-center gap-2 pb-6 text-sm text-zinc-500">
        <TriangleAlert className="h-5 w-5" />
        {error ?? "Esta plantilla está dañada"}
      </span>
    );
  }
  return bytes ? (
    <VistaPdf bytes={bytes} maxPaginas={1} claseHoja="shadow-lg" />
  ) : (
    <span className="block h-full animate-pulse bg-white/60 dark:bg-zinc-700/40" />
  );
}
