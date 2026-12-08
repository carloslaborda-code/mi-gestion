import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Button, Field, Input, Modal, Select, Textarea, mensajeError, useAviso } from "../../../components/ui";
import { listarClientes } from "../../clientes/api";
import { listarProyectos } from "../../proyectos/api";
import { trocear } from "../../proyectos/logic";
import type { Proyecto } from "../../proyectos/types";
import { leerCategorias } from "../api";
import { todasLasCategorias, validarDocumento, type ErroresDocumento } from "../logic";
import type { DocumentoDatos } from "../types";

/** Datos de un documento, nuevo o ya guardado. Se monta de nuevo (con `key`) para cada uno. */
export function DocumentoFormModal({
  titulo,
  inicial,
  aviso,
  botonGuardar = "Guardar",
  extra,
  onCerrar,
  onGuardar,
}: {
  titulo: string;
  inicial: DocumentoDatos;
  /** Encima de los campos: qué archivo es, si está duplicado… */
  aviso?: ReactNode;
  botonGuardar?: string;
  /** Botón a la izquierda de Guardar. */
  extra?: ReactNode;
  onCerrar: () => void;
  onGuardar: (d: DocumentoDatos) => Promise<void>;
}) {
  const avisar = useAviso();
  const [d, setD] = useState(inicial);
  const [etiquetas, setEtiquetas] = useState(inicial.etiquetas.join(", "));
  const [errores, setErrores] = useState<ErroresDocumento>({});
  const [guardando, setGuardando] = useState(false);
  const [categorias, setCategorias] = useState<string[]>([]);
  const [clientes, setClientes] = useState<{ id: number; nombre_negocio: string }[]>([]);
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);

  useEffect(() => {
    Promise.all([leerCategorias(), listarClientes(), listarProyectos()])
      .then(([c, cs, ps]) => {
        setCategorias(c);
        setClientes(cs.filter((x) => !x.archivado || x.id === inicial.cliente_id));
        setProyectos(ps);
      })
      .catch((e) => avisar(mensajeError(e), "error"));
    // Solo al abrir.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (c: Partial<DocumentoDatos>) => {
    setD((p) => ({ ...p, ...c }));
    setErrores({});
  };

  const elegirProyecto = (id: number | null) =>
    // El cliente del proyecto, si aún no hay ninguno.
    set({ proyecto_id: id, cliente_id: d.cliente_id ?? proyectos.find((p) => p.id === id)?.cliente_id ?? null });

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    const errs = validarDocumento(d);
    setErrores(errs);
    if (Object.keys(errs).length) return;
    setGuardando(true);
    try {
      await onGuardar({ ...d, etiquetas: trocear(etiquetas, /,/) });
    } catch (err) {
      avisar(mensajeError(err), "error");
      setGuardando(false);
    }
  };

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={titulo}
      pie={
        <>
          <Button onClick={onCerrar}>Cancelar</Button>
          {extra}
          <Button variante="primario" type="submit" form="form-documento" disabled={guardando}>
            {guardando ? "Guardando…" : botonGuardar}
          </Button>
        </>
      }
    >
      <form id="form-documento" onSubmit={guardar} noValidate className="grid grid-cols-2 gap-4">
        {aviso && <div className="col-span-2 min-w-0 space-y-2">{aviso}</div>}
        <Field etiqueta="Título *" error={errores.titulo} className="col-span-2">
          <Input autoFocus maxLength={160} value={d.titulo} invalido={!!errores.titulo} onFocus={(e) => e.target.select()} onChange={(e) => set({ titulo: e.target.value })} />
        </Field>
        <Field etiqueta="Categoría *" error={errores.categoria}>
          <Select value={d.categoria} invalido={!!errores.categoria} onChange={(e) => set({ categoria: e.target.value })}>
            {!d.categoria && <option value="">— Elige una —</option>}
            {todasLasCategorias(categorias, d.categoria ? [d] : []).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field etiqueta="Fecha del documento *" error={errores.fecha_documento}>
          <Input type="date" value={d.fecha_documento} invalido={!!errores.fecha_documento} onChange={(e) => set({ fecha_documento: e.target.value })} />
        </Field>
        <Field etiqueta="Caduca" error={errores.fecha_caducidad} ayuda="Déjalo vacío si no caduca.">
          <Input type="date" value={d.fecha_caducidad ?? ""} invalido={!!errores.fecha_caducidad} onChange={(e) => set({ fecha_caducidad: e.target.value || null })} />
        </Field>
        <label className={`flex items-center gap-2 self-center text-sm ${d.fecha_caducidad ? "" : "opacity-50"}`}>
          <input
            type="checkbox"
            checked={d.avisar_caducidad}
            disabled={!d.fecha_caducidad}
            onChange={(e) => set({ avisar_caducidad: e.target.checked })}
            className="accent-marca-600"
          />
          Avisarme en el Panel
        </label>
        <Field etiqueta="Cliente">
          <Select value={d.cliente_id ?? ""} onChange={(e) => set({ cliente_id: Number(e.target.value) || null })}>
            <option value="">— Ninguno —</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre_negocio}
              </option>
            ))}
          </Select>
        </Field>
        <Field etiqueta="Proyecto">
          <Select value={d.proyecto_id ?? ""} onChange={(e) => elegirProyecto(Number(e.target.value) || null)}>
            <option value="">— Ninguno —</option>
            {proyectos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </Select>
        </Field>
        <Field etiqueta="Etiquetas" ayuda="Separadas por comas." className="col-span-2">
          <Input value={etiquetas} onChange={(e) => setEtiquetas(e.target.value)} placeholder="renta, 2026" />
        </Field>
        <Field etiqueta="Notas" className="col-span-2">
          <Textarea value={d.notas ?? ""} onChange={(e) => set({ notas: e.target.value })} />
        </Field>
      </form>
    </Modal>
  );
}
