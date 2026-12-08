import { useEffect, useState, type FormEvent } from "react";
import { Check, FolderOpen } from "lucide-react";
import { Button, Field, Input, Modal, Select, Textarea, mensajeError, useAviso } from "../../../components/ui";
import { actualizarProyecto, crearProyectoConCarpeta, leerListasProyecto, type CarpetaElegida } from "../api";
import { leerLista, trocear, validarProyecto, type ErroresProyecto } from "../logic";
import { COLORES_PROYECTO, ESTADOS_PROYECTO, type Proyecto, type ProyectoDatos } from "../types";
import { elegirCarpeta } from "./comun";

const vacio = (color: string): ProyectoDatos => ({
  nombre: "",
  cliente_id: null,
  estado: "activo",
  color,
  tipo: null,
  descripcion: null,
  fecha_inicio: null,
  fecha_entrega: null,
  etiquetas: [],
});

export function ProyectoFormModal({
  abierto,
  proyecto,
  clienteId,
  cuantos = 0,
  clientes,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  /** Si se pasa, edita. */
  proyecto?: Proyecto;
  /** Cliente de un proyecto nuevo. */
  clienteId?: number;
  /** Proyectos que ya hay, para proponer otro color. */
  cuantos?: number;
  clientes: { id: number; nombre_negocio: string }[];
  onCerrar: () => void;
  onGuardado: (id: number) => void;
}) {
  const avisar = useAviso();
  const [d, setD] = useState<ProyectoDatos>(() => vacio(COLORES_PROYECTO[0]));
  const [etiquetas, setEtiquetas] = useState("");
  const [modo, setModo] = useState<"app" | "externa" | "ninguna">("app");
  const [ruta, setRuta] = useState<string | null>(null);
  const [tipos, setTipos] = useState<string[]>([]);
  const [errores, setErrores] = useState<ErroresProyecto & { carpeta?: string }>({});
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const lista = proyecto ? leerLista(proyecto.etiquetas) : [];
    setD(
      proyecto
        ? {
            nombre: proyecto.nombre,
            cliente_id: proyecto.cliente_id,
            estado: proyecto.estado,
            color: proyecto.color,
            tipo: proyecto.tipo,
            descripcion: proyecto.descripcion,
            fecha_inicio: proyecto.fecha_inicio,
            fecha_entrega: proyecto.fecha_entrega,
            etiquetas: lista,
          }
        : { ...vacio(COLORES_PROYECTO[cuantos % COLORES_PROYECTO.length]), cliente_id: clienteId ?? null },
    );
    setEtiquetas(lista.join(", "));
    setModo("app");
    setRuta(null);
    setErrores({});
    leerListasProyecto()
      .then((l) => setTipos(l.tipos))
      .catch(() => {});
    // Solo al abrir.
  }, [abierto]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (c: Partial<ProyectoDatos>) => setD((p) => ({ ...p, ...c }));

  const elegir = async () => {
    try {
      const r = await elegirCarpeta();
      if (!r) return;
      setRuta(r);
      setModo("externa");
      if (!d.nombre.trim()) set({ nombre: r.split(/[\\/]/).filter(Boolean).pop() ?? "" });
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const datos = { ...d, etiquetas: trocear(etiquetas, /,/) };
    const errs: typeof errores = validarProyecto(datos);
    if (!proyecto && modo === "externa" && !ruta) errs.carpeta = "Elige la carpeta.";
    setErrores(errs);
    if (Object.keys(errs).length) return;
    setGuardando(true);
    try {
      let id = proyecto?.id;
      if (id) await actualizarProyecto(id, datos);
      else {
        const carpeta: CarpetaElegida | null = modo === "app" ? { modo } : modo === "externa" ? { modo, ruta: ruta! } : null;
        id = await crearProyectoConCarpeta(datos, carpeta);
      }
      onGuardado(id);
    } catch (err) {
      avisar(mensajeError(err), "error");
    } finally {
      setGuardando(false);
    }
  };

  const opcionesTipo = d.tipo && !tipos.includes(d.tipo) ? [...tipos, d.tipo] : tipos;
  const opcion = (valor: typeof modo, titulo: string, ayuda: string) => (
    <label className="flex cursor-pointer items-start gap-2 text-sm">
      <input type="radio" name="carpeta" checked={modo === valor} onChange={() => setModo(valor)} className="mt-0.5 accent-marca-600" />
      <span>
        {titulo}
        <span className="block text-xs text-zinc-500">{ayuda}</span>
      </span>
    </label>
  );

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={proyecto ? "Editar proyecto" : "Nuevo proyecto"}
      pie={
        <>
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button variante="primario" type="submit" form="form-proyecto" disabled={guardando}>
            {proyecto ? "Guardar" : "Crear proyecto"}
          </Button>
        </>
      }
    >
      <form id="form-proyecto" onSubmit={guardar} className="grid grid-cols-6 gap-4" noValidate>
        <Field etiqueta="Nombre *" error={errores.nombre} className="col-span-6">
          <Input autoFocus maxLength={120} value={d.nombre} onChange={(e) => set({ nombre: e.target.value })} invalido={!!errores.nombre} />
        </Field>
        <Field etiqueta="Cliente" className="col-span-2">
          <Select value={d.cliente_id ?? ""} onChange={(e) => set({ cliente_id: Number(e.target.value) || null })}>
            <option value="">— Ninguno —</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre_negocio}
              </option>
            ))}
          </Select>
        </Field>
        <Field etiqueta="Tipo" className="col-span-2">
          <Select value={d.tipo ?? ""} onChange={(e) => set({ tipo: e.target.value || null })}>
            <option value="">— Sin tipo —</option>
            {opcionesTipo.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <Field etiqueta="Estado" className="col-span-2">
          <Select value={d.estado} onChange={(e) => set({ estado: e.target.value as ProyectoDatos["estado"] })}>
            {ESTADOS_PROYECTO.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.etiqueta}
              </option>
            ))}
          </Select>
        </Field>
        <Field etiqueta="Inicio" className="col-span-3">
          <Input type="date" value={d.fecha_inicio ?? ""} onChange={(e) => set({ fecha_inicio: e.target.value || null })} />
        </Field>
        <Field etiqueta="Entrega" error={errores.fecha_entrega} className="col-span-3">
          <Input type="date" value={d.fecha_entrega ?? ""} onChange={(e) => set({ fecha_entrega: e.target.value || null })} invalido={!!errores.fecha_entrega} />
        </Field>
        <Field etiqueta="Descripción" className="col-span-6">
          <Textarea value={d.descripcion ?? ""} onChange={(e) => set({ descripcion: e.target.value })} />
        </Field>
        <Field etiqueta="Etiquetas" ayuda="Separadas por comas." className="col-span-6">
          <Input value={etiquetas} onChange={(e) => setEtiquetas(e.target.value)} placeholder="urgente, hostelería" />
        </Field>
        <div className="col-span-6">
          <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">Color</span>
          <div className="flex gap-2" role="radiogroup" aria-label="Color">
            {COLORES_PROYECTO.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={d.color === c}
                aria-label={c}
                onClick={() => set({ color: c })}
                className="flex h-7 w-7 items-center justify-center rounded-full"
                style={{ backgroundColor: c }}
              >
                {d.color === c && <Check className="h-4 w-4 text-white" />}
              </button>
            ))}
          </div>
        </div>
        {!proyecto && (
          <fieldset className="col-span-6 min-w-0 space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <legend className="sr-only">Carpeta</legend>
            <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">Carpeta</span>
            {opcion("app", "Crear una carpeta nueva", "Dentro de los datos de la app, con las subcarpetas de Ajustes → Proyectos.")}
            {opcion("externa", "Vincular una carpeta que ya tengo", "Se queda donde está. La app trabaja sobre tus archivos originales.")}
            {modo === "externa" && (
              <div className="flex items-center gap-2 pl-6">
                <Button tamano="sm" icono={FolderOpen} onClick={elegir} className="shrink-0">
                  Elegir carpeta…
                </Button>
                <span className="min-w-0 truncate text-xs text-zinc-500" title={ruta ?? undefined}>
                  {ruta ?? "Ninguna"}
                </span>
              </div>
            )}
            {errores.carpeta && <p className="pl-6 text-xs text-red-600 dark:text-red-400">{errores.carpeta}</p>}
            {opcion("ninguna", "Sin carpeta por ahora", "Puedes crearla o vincularla después.")}
          </fieldset>
        )}
      </form>
    </Modal>
  );
}
