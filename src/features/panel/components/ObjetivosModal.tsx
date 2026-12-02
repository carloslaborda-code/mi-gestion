import { useEffect, useState, type FormEvent } from "react";
import { Button, Field, Input, Modal, mensajeError, useAviso } from "../../../components/ui";
import { parseEuros } from "../../../lib/format";
import { guardarObjetivos } from "../api";
import type { Objetivos } from "../types";

type Campos = Record<keyof Objetivos, string>;

const aTexto = (o: Objetivos): Campos => ({
  objetivo_contactos_semana: String(o.objetivo_contactos_semana),
  objetivo_demos_semana: String(o.objetivo_demos_semana),
  objetivo_presupuestos_mes: String(o.objetivo_presupuestos_mes),
  objetivo_facturacion_mes_cent: (o.objetivo_facturacion_mes_cent / 100).toString().replace(".", ","),
  objetivo_mrr_cent: (o.objetivo_mrr_cent / 100).toString().replace(".", ","),
});

const CAMPOS: { clave: keyof Objetivos; etiqueta: string; euros?: boolean }[] = [
  { clave: "objetivo_contactos_semana", etiqueta: "Contactos nuevos por semana" },
  { clave: "objetivo_demos_semana", etiqueta: "Demos o reuniones por semana" },
  { clave: "objetivo_presupuestos_mes", etiqueta: "Presupuestos enviados al mes" },
  { clave: "objetivo_facturacion_mes_cent", etiqueta: "Facturación al mes (€, base imponible)", euros: true },
  { clave: "objetivo_mrr_cent", etiqueta: "Ingresos recurrentes, MRR (€)", euros: true },
];

export function ObjetivosModal({
  objetivos,
  onCerrar,
  onGuardado,
}: {
  objetivos: Objetivos | null;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const avisar = useAviso();
  const [c, setC] = useState<Campos | null>(null);
  const [errores, setErrores] = useState<Partial<Record<keyof Objetivos, string>>>({});

  useEffect(() => {
    if (objetivos) {
      setC(aTexto(objetivos));
      setErrores({});
    }
  }, [objetivos]);

  if (!objetivos || !c) return null;

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const errs: typeof errores = {};
    const valores = {} as Objetivos;
    for (const campo of CAMPOS) {
      const t = c[campo.clave].trim();
      const v = campo.euros ? parseEuros(t) : /^\d+$/.test(t) ? Number(t) : null;
      if (v === null || v < 0) errs[campo.clave] = campo.euros ? "Importe no válido." : "Número entero, 0 o más.";
      else valores[campo.clave] = v;
    }
    setErrores(errs);
    if (Object.keys(errs).length) return;
    try {
      await guardarObjetivos(valores);
      avisar("Objetivos guardados");
      onGuardado();
    } catch (err) {
      avisar(mensajeError(err), "error");
    }
  };

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo="Objetivos del panel"
      ancho="sm"
      pie={
        <>
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button variante="primario" type="submit" form="form-objetivos">
            Guardar
          </Button>
        </>
      }
    >
      <form id="form-objetivos" onSubmit={guardar} className="space-y-3" noValidate>
        {CAMPOS.map((campo, i) => (
          <Field key={campo.clave} etiqueta={campo.etiqueta} error={errores[campo.clave]}>
            <Input
              autoFocus={i === 0}
              inputMode={campo.euros ? "decimal" : "numeric"}
              value={c[campo.clave]}
              onChange={(e) => setC({ ...c, [campo.clave]: e.target.value })}
              invalido={!!errores[campo.clave]}
            />
          </Field>
        ))}
        <p className="text-xs text-zinc-500">Pon 0 para no tener objetivo en un indicador.</p>
      </form>
    </Modal>
  );
}
