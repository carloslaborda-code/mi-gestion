import { useEffect, useState } from "react";
import { Pencil, Target } from "lucide-react";
import { Button, Card, mensajeError, useAviso } from "../../components/ui";
import { formatEuros } from "../../lib/format";
import { leerObjetivos } from "../panel/api";
import { ObjetivosModal } from "../panel/components/ObjetivosModal";
import type { Objetivos } from "../panel/types";

/** Objetivos del panel (también se editan desde el propio Panel). */
export function ObjetivosCard() {
  const avisar = useAviso();
  const [o, setO] = useState<Objetivos | null>(null);
  const [editar, setEditar] = useState(false);

  const cargar = () =>
    leerObjetivos()
      .then(setO)
      .catch((e) => avisar(mensajeError(e), "error"));
  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filas: [string, string][] = o
    ? [
        ["Contactos nuevos a la semana", String(o.objetivo_contactos_semana)],
        ["Demos o reuniones a la semana", String(o.objetivo_demos_semana)],
        ["Presupuestos enviados al mes", String(o.objetivo_presupuestos_mes)],
        ["Facturación al mes (base)", formatEuros(o.objetivo_facturacion_mes_cent)],
        ["MRR", `${formatEuros(o.objetivo_mrr_cent)}/mes`],
      ]
    : [];

  return (
    <Card>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <Target className="h-4 w-4" /> Objetivos del panel
        </h2>
        <Button tamano="sm" icono={Pencil} onClick={() => setEditar(true)} disabled={!o}>
          Editar
        </Button>
      </div>
      <dl className="space-y-1.5 text-sm">
        {filas.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="text-zinc-500 dark:text-zinc-400">{k}</dt>
            <dd className="tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <ObjetivosModal
        objetivos={editar ? o : null}
        onCerrar={() => setEditar(false)}
        onGuardado={() => {
          setEditar(false);
          cargar();
        }}
      />
    </Card>
  );
}
