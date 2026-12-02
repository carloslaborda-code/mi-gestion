import { useEffect, useState, type FormEvent } from "react";
import { Button, Field, Input, Modal, Select, Textarea, mensajeError, useAviso } from "../../../components/ui";
import { ESTADOS_CLIENTE, ORIGENES, SECTORES } from "../../../types";
import { parseEuros } from "../../../lib/format";
import { actualizarCliente, crearCliente } from "../api";
import { limpiarCliente, validarCliente, type ErroresCliente } from "../logic";
import { clienteVacio, type Cliente, type ClienteDatos } from "../types";

const PROBLEMAS_SUGERIDOS = [
  "no tenéis web",
  "tenéis la carta en PDF",
  "vuestra web está anticuada",
  "no tenéis reservas online",
  "la web no se ve bien en el móvil",
];

function aDatos(c: Cliente): ClienteDatos {
  const { id: _id, archivado: _a, creado_en: _c, actualizado_en: _u, ...datos } = c;
  return datos;
}

export function ClienteFormModal({
  abierto,
  cliente,
  zonas,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  /** Si se pasa, edita; si no, crea. */
  cliente?: Cliente | null;
  zonas: string[];
  onCerrar: () => void;
  onGuardado: (id: number) => void;
}) {
  const avisar = useAviso();
  const [d, setD] = useState<ClienteDatos>(clienteVacio);
  const [valorTexto, setValorTexto] = useState("");
  const [errores, setErrores] = useState<ErroresCliente>({});
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const inicial = cliente ? aDatos(cliente) : clienteVacio();
    setD(inicial);
    setValorTexto(inicial.valor_estimado_cent ? (inicial.valor_estimado_cent / 100).toString().replace(".", ",") : "");
    setErrores({});
  }, [abierto, cliente]);

  const set = <K extends keyof ClienteDatos>(k: K, v: ClienteDatos[K]) => setD((p) => ({ ...p, [k]: v }));
  const texto = (k: keyof ClienteDatos) => ({
    value: (d[k] as string | null) ?? "",
    onChange: (e: { target: { value: string } }) => set(k, e.target.value as never),
    invalido: !!errores[k],
  });

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const valor = valorTexto.trim() === "" ? 0 : parseEuros(valorTexto);
    const datos = limpiarCliente({ ...d, valor_estimado_cent: valor ?? NaN });
    const errs = validarCliente(datos);
    setErrores(errs);
    if (Object.keys(errs).length) return;
    setGuardando(true);
    try {
      if (cliente) {
        await actualizarCliente(cliente.id, datos);
        onGuardado(cliente.id);
      } else {
        onGuardado(await crearCliente(datos));
      }
      avisar(cliente ? "Cliente guardado" : "Cliente creado");
    } catch (err) {
      avisar(mensajeError(err), "error");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={cliente ? `Editar ${cliente.nombre_negocio}` : "Nuevo cliente"}
      ancho="lg"
      pie={
        <>
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button variante="primario" type="submit" form="form-cliente" disabled={guardando}>
            {cliente ? "Guardar" : "Crear cliente"}
          </Button>
        </>
      }
    >
      <form id="form-cliente" onSubmit={guardar} className="grid grid-cols-6 gap-4" noValidate>
        <Field etiqueta="Nombre del negocio *" error={errores.nombre_negocio} className="col-span-4">
          <Input autoFocus {...texto("nombre_negocio")} />
        </Field>
        <Field etiqueta="Sector" className="col-span-2">
          <Select value={d.sector} onChange={(e) => set("sector", e.target.value as ClienteDatos["sector"])}>
            {SECTORES.map((s) => (
              <option key={s.valor} value={s.valor}>
                {s.etiqueta}
              </option>
            ))}
          </Select>
        </Field>

        <Field etiqueta="Persona de contacto" className="col-span-2">
          <Input {...texto("persona_contacto")} />
        </Field>
        <Field etiqueta="Teléfono" error={errores.telefono} className="col-span-2">
          <Input {...texto("telefono")} inputMode="tel" placeholder="612 345 678" />
        </Field>
        <Field etiqueta="Email" error={errores.email} className="col-span-2">
          <Input {...texto("email")} type="email" />
        </Field>

        <Field etiqueta="Zona / barrio" className="col-span-2">
          <Input {...texto("zona")} list="zonas-clientes" />
          <datalist id="zonas-clientes">
            {zonas.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
        </Field>
        <Field etiqueta="Instagram" className="col-span-2">
          <Input {...texto("instagram")} placeholder="@usuario" />
        </Field>
        <Field etiqueta="Web actual" className="col-span-2">
          <Input {...texto("web_actual")} placeholder="ejemplo.es" />
        </Field>

        <Field etiqueta="Problema detectado" ayuda="Se usa en las plantillas como {problema}" className="col-span-4">
          <Input {...texto("problema_detectado")} list="problemas-sugeridos" />
          <datalist id="problemas-sugeridos">
            {PROBLEMAS_SUGERIDOS.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </Field>
        <Field etiqueta="Origen" className="col-span-2">
          <Select value={d.origen} onChange={(e) => set("origen", e.target.value as ClienteDatos["origen"])}>
            {ORIGENES.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.etiqueta}
              </option>
            ))}
          </Select>
        </Field>

        {!cliente && (
          <Field etiqueta="Estado" className="col-span-3">
            <Select value={d.estado} onChange={(e) => set("estado", e.target.value as ClienteDatos["estado"])}>
              {ESTADOS_CLIENTE.map((s) => (
                <option key={s.valor} value={s.valor}>
                  {s.etiqueta}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field etiqueta="Valor estimado (€)" error={errores.valor_estimado_cent} className="col-span-3">
          <Input
            value={valorTexto}
            onChange={(e) => setValorTexto(e.target.value)}
            inputMode="decimal"
            placeholder="0,00"
            invalido={!!errores.valor_estimado_cent}
          />
        </Field>

        <Field etiqueta="Próxima acción" className="col-span-4">
          <Input {...texto("proxima_accion")} placeholder="Llamar para enseñar la demo" />
        </Field>
        <Field etiqueta="Fecha" error={errores.fecha_proxima_accion} className="col-span-2">
          <Input type="date" {...texto("fecha_proxima_accion")} />
        </Field>

        <Field etiqueta="Notas" className="col-span-6">
          <Textarea {...texto("notas")} />
        </Field>
      </form>
    </Modal>
  );
}
