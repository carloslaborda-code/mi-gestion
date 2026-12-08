import { useEffect, useRef, useState } from "react";
import { CopyCheck } from "lucide-react";
import { Button, mensajeError, useAviso } from "../../../components/ui";
import { hoyISO } from "../../../lib/format";
import { IconoArchivo } from "../../proyectos/components/comun";
import { formatBytes } from "../../proyectos/logic";
import { buscarDuplicados, crearDocumento, inspeccionarArchivos } from "../api";
import { fechaPropuesta, tituloPropuesto } from "../logic";
import type { ArchivoNuevo, DocumentoDatos, DocumentoListado } from "../types";
import { DocumentoFormModal } from "./DocumentoFormModal";

/** Pide los datos de cada archivo, uno detrás de otro, y lo guarda. Se monta cuando hay algo que subir. */
export function SubirDocumentos({
  rutas,
  inicial = {},
  onGuardado,
  onCerrar,
}: {
  rutas: string[];
  inicial?: Partial<Pick<DocumentoDatos, "categoria" | "cliente_id" | "proyecto_id">>;
  onGuardado: () => void;
  onCerrar: () => void;
}) {
  const avisar = useAviso();
  const [archivos, setArchivos] = useState<ArchivoNuevo[] | null>(null);
  const [i, setI] = useState(0);
  /** Los del archivo actual; null mientras se buscan. */
  const [duplicados, setDuplicados] = useState<DocumentoListado[] | null>(null);
  // La categoría de uno se propone para el siguiente. El cliente y el proyecto no: es fácil no darse cuenta.
  const [categoria, setCategoria] = useState(inicial.categoria ?? "");
  const guardados = useRef(0);
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;

  useEffect(() => {
    let vigente = true;
    inspeccionarArchivos(rutas)
      .then(({ archivos: a, errores }) => {
        if (!vigente) return;
        if (errores.length) avisar(`No se puede guardar: ${errores.slice(0, 3).join(" · ")}${errores.length > 3 ? "…" : ""}`, "error");
        if (a.length) setArchivos(a);
        else cerrar.current();
      })
      .catch((e) => {
        if (!vigente) return;
        avisar(mensajeError(e), "error");
        cerrar.current();
      });
    return () => {
      vigente = false;
    };
  }, [rutas, avisar]);

  const a = archivos?.[i];
  useEffect(() => {
    if (!a) return;
    let vigente = true;
    setDuplicados(null);
    buscarDuplicados(a.sha256)
      .catch(() => [])
      .then((d) => vigente && setDuplicados(d));
    return () => {
      vigente = false;
    };
  }, [a]);

  if (!archivos || !a || !duplicados) return null;
  const total = archivos.length;
  const ultimo = i === total - 1;

  const seguir = () => {
    if (!ultimo) {
      setDuplicados(null);
      return setI(i + 1);
    }
    const n = guardados.current;
    if (n) avisar(n === 1 ? "Documento guardado" : `${n} documentos guardados`);
    onCerrar();
  };

  return (
    <DocumentoFormModal
      key={i}
      titulo={total > 1 ? `Guardar documento · ${i + 1} de ${total}` : "Guardar documento"}
      inicial={{
        titulo: tituloPropuesto(a.nombre),
        categoria,
        fecha_documento: fechaPropuesta(a, hoyISO()),
        fecha_caducidad: null,
        avisar_caducidad: true,
        etiquetas: [],
        cliente_id: inicial.cliente_id ?? null,
        proyecto_id: inicial.proyecto_id ?? null,
        notas: null,
      }}
      aviso={
        <>
          <p className="flex items-center gap-2 text-sm">
            <IconoArchivo entrada={{ nombre: a.nombre, carpeta: false }} />
            <span className="truncate">{a.nombre}</span>
            <span className="shrink-0 text-xs text-zinc-500">{formatBytes(a.bytes)}</span>
          </p>
          {duplicados.length > 0 && (
            <p role="alert" className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              <CopyCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 break-words">
                Ya tienes este archivo: {duplicados.map((x) => `«${x.titulo}» (${x.categoria})`).join(", ")}. Si lo guardas, quedará duplicado.
              </span>
            </p>
          )}
        </>
      }
      extra={total > 1 && <Button onClick={seguir}>Saltar</Button>}
      botonGuardar={duplicados.length ? "Guardar de todos modos" : ultimo ? "Guardar" : "Guardar y seguir"}
      onCerrar={onCerrar}
      onGuardar={async (d) => {
        await crearDocumento(a, d);
        guardados.current++;
        setCategoria(d.categoria);
        onGuardado();
        seguir();
      }}
    />
  );
}
