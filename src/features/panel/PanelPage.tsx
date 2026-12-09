import { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardList, Target } from "lucide-react";
import { Button, PageHeader, mensajeError, useAviso } from "../../components/ui";
import { formatFecha, hoyISO } from "../../lib/format";
import { cambiarEstadoTarea } from "../tareas/api";
import type { Tarea } from "../tareas/types";
import { queCaducan } from "../documentos/logic";
import { datosPanel } from "./api";
import { accionesPendientes, calcularEmbudo, calcularIndicadores, cobrosPendientes, entregasProximas, periodos, revisionSemanal, tareasDeHoy } from "./logic";
import type { DatosPanel } from "./types";
import { EmbudoCard } from "./components/EmbudoCard";
import { GraficaFacturacion } from "./components/GraficaFacturacion";
import { serieMensual } from "../facturas/logic";
import { Indicadores } from "./components/Indicadores";
import { AccionesLista, CobrosLista, DocumentosLista, EntregasLista, TareasLista } from "./components/Listas";
import { ObjetivosModal } from "./components/ObjetivosModal";
import { RevisionModal } from "./components/RevisionModal";

export function PanelPage() {
  const avisar = useAviso();
  const [datos, setDatos] = useState<DatosPanel | null>(null);
  const [editarObjetivos, setEditarObjetivos] = useState(false);
  const [revision, setRevision] = useState<string | null>(null);
  const hoy = hoyISO();

  const cargar = useCallback(
    () => datosPanel().then(setDatos).catch((e) => avisar(mensajeError(e), "error")),
    [avisar],
  );
  useEffect(() => {
    cargar();
  }, [cargar]);

  const calculos = useMemo(() => {
    if (!datos) return null;
    return {
      indicadores: calcularIndicadores(datos, hoy),
      embudo: calcularEmbudo(datos.clientes, datos.interacciones),
      acciones: accionesPendientes(datos.clientes, hoy),
      tareas: tareasDeHoy(datos.tareas, hoy),
      cobros: cobrosPendientes(datos.facturas, hoy),
      documentos: queCaducan(datos.documentos, hoy),
      entregas: entregasProximas(datos.proyectos, hoy),
    };
  }, [datos, hoy]);

  const { semana } = periodos(hoy);
  const diaSemana = new Date().getDay(); // 5 = viernes
  const finDeSemana = diaSemana === 5 || diaSemana === 6 || diaSemana === 0;

  const tareaHecha = async (t: Tarea) => {
    try {
      await cambiarEstadoTarea(t.id, "hecha");
      avisar("Tarea hecha");
      cargar();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  return (
    <>
      <PageHeader
        titulo="Panel"
        descripcion={`Semana del ${formatFecha(semana.inicio)} al ${formatFecha(semana.fin)}`}
        acciones={
          <>
            <Button variante="fantasma" icono={Target} onClick={() => setEditarObjetivos(true)} disabled={!datos}>
              Objetivos
            </Button>
            <Button
              variante={finDeSemana ? "primario" : "secundario"}
              icono={ClipboardList}
              onClick={() => datos && setRevision(revisionSemanal(datos, hoy))}
              disabled={!datos}
            >
              Revisión del viernes
            </Button>
          </>
        }
      />

      {!calculos ? (
        <p className="text-sm text-zinc-500">Cargando…</p>
      ) : (
        <div className="space-y-6">
          <Indicadores indicadores={calculos.indicadores} />
          {datos && <GraficaFacturacion serie={serieMensual(datos.facturas, datos.recurrentes, hoy)} />}
          <div className="grid gap-6 xl:grid-cols-5">
            <div className="xl:col-span-3">
              <EmbudoCard embudo={calculos.embudo} />
            </div>
            <div className="space-y-6 xl:col-span-2">
              <AccionesLista clientes={calculos.acciones} hoy={hoy} />
              <TareasLista tareas={calculos.tareas} hoy={hoy} onHecha={tareaHecha} />
              {calculos.entregas.length > 0 && <EntregasLista proyectos={calculos.entregas} hoy={hoy} />}
              <CobrosLista cobros={calculos.cobros} />
              {/* Sin ningún documento con caducidad, la tarjeta solo ocuparía sitio. */}
              {!!datos?.documentos.length && <DocumentosLista documentos={calculos.documentos} hoy={hoy} />}
            </div>
          </div>
        </div>
      )}

      <ObjetivosModal
        objetivos={editarObjetivos ? (datos?.objetivos ?? null) : null}
        onCerrar={() => setEditarObjetivos(false)}
        onGuardado={() => {
          setEditarObjetivos(false);
          cargar();
        }}
      />
      <RevisionModal texto={revision} onCerrar={() => setRevision(null)} />
    </>
  );
}
