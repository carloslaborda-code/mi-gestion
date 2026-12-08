import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  Eye,
  FileDown,
  Lock,
  Plus,
  Receipt,
  Repeat,
  RotateCcw,
  Save,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { Button, Card, Field, Input, Select, Textarea, mensajeError, useAviso, useConfirmar } from "../../components/ui";
import { formatEuros, formatFecha, hoyISO } from "../../lib/format";
import { parseNumero } from "../../lib/numeracion";
import { ESTADOS_CLIENTE, etiqueta, type EstadoPresupuesto, type TipoCobro } from "../../types";
import { faltanParaDocumentos, leerEmisor, type DatosEmisor } from "../ajustes/datos";
import { listarClientes } from "../clientes/api";
import { vinculosPresupuesto } from "../facturas/api";
import { FacturaFormModal } from "../facturas/components/FacturaFormModal";
import { RecurrenteFormModal } from "../facturas/components/RecurrenteFormModal";
import { facturaDePresupuesto, recurrenteDePresupuesto } from "../facturas/logic";
import type { FacturaDatos, RecurrenteDatos } from "../facturas/types";
import type { Cliente } from "../clientes/types";
import {
  borrarPresupuesto,
  actualizarPresupuesto,
  cambiarEstadoPresupuesto,
  crearPresupuesto,
  duplicarPresupuesto,
  listarServicios,
  obtenerPresupuesto,
  sePuedeBorrar,
  valoresUltimoPresupuesto,
} from "./api";
import { importeLinea, totalesPresupuesto, type Totales } from "./calculos";
import { SelectorProyecto } from "../proyectos/components/SelectorProyecto";
import { BloqueDiseno, type CamposDiseno } from "./components/BloqueDiseno";
import { EstadoPresupuestoBadge, TIPOS_COBRO } from "./components/comun";
import { VistaPreviaModal } from "./components/VistaPreviaModal";
import type { DatosPresupuesto } from "./diseno/contenido";
import type { Diseno } from "./diseno/esquema";
import { conPaginas, textosPendientes } from "./diseno/paginas";
import { disenoDe, listarPlantillasPresupuesto, type Plantilla } from "./diseno/plantillas";
import { aLinea, desdeLinea, lineaDeServicio, lineaLibre, mover, type LineaEditor } from "./editor";
import { esEditable, hayErrores, validarPresupuesto, validoHasta, type ErroresPresupuesto } from "./logic";
import { IVA_GENERAL, RETENCIONES, type Linea, type Presupuesto, type PresupuestoDatos, type Servicio } from "./types";

interface Formulario extends CamposDiseno {
  proyecto_id: number | null;
  cliente_id: number;
  fecha: string;
  validez: string;
  retencion_pct: number;
  notas: string;
  condiciones: string;
  lineas: LineaEditor[];
}

const CONDICIONES_INICIALES = "50 % al aceptar el presupuesto y 50 % a la entrega.";

/** Para mostrar totales mientras se escribe: lo que aún no es un número cuenta como 0. */
const paraCalculo = (l: Linea): Linea => ({
  ...l,
  cantidad: Number.isFinite(l.cantidad) ? l.cantidad : 0,
  precio_unitario_cent: Number.isFinite(l.precio_unitario_cent) ? l.precio_unitario_cent : 0,
  descuento_pct: Number.isFinite(l.descuento_pct) ? l.descuento_pct : 0,
});

export function EditorPresupuestoPage() {
  const { id: idParam } = useParams();
  const id = idParam ? Number(idParam) : null;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const avisar = useAviso();
  const confirmar = useConfirmar();

  const [presupuesto, setPresupuesto] = useState<Presupuesto | null>(null);
  const [f, setF] = useState<Formulario | null>(null);
  const [sucio, setSucio] = useState(false);
  const [errores, setErrores] = useState<ErroresPresupuesto>({});
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [emisor, setEmisor] = useState<DatosEmisor | null>(null);
  const [borrable, setBorrable] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [noEncontrado, setNoEncontrado] = useState(false);
  const [vinculos, setVinculos] = useState<Awaited<ReturnType<typeof vinculosPresupuesto>>>({ facturas: [], recurrentes: [] });
  const [convertir, setConvertir] = useState<FacturaDatos | null>(null);
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [previa, setPrevia] = useState<{ datos: DatosPresupuesto; diseno: Diseno } | null>(null);
  const [crearCuota, setCrearCuota] = useState<RecurrenteDatos | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [c, s, e, pl] = await Promise.all([listarClientes(), listarServicios(), leerEmisor(), listarPlantillasPresupuesto()]);
      setPlantillas(pl);
      setClientes(c);
      setServicios(s);
      setEmisor(e);
      if (id) {
        const r = await obtenerPresupuesto(id);
        if (!r) {
          setNoEncontrado(true);
          return;
        }
        setPresupuesto(r.presupuesto);
        setBorrable(await sePuedeBorrar(r.presupuesto.numero));
        setVinculos(await vinculosPresupuesto(r.presupuesto.id));
        setF({
          cliente_id: r.presupuesto.cliente_id,
          fecha: r.presupuesto.fecha,
          validez: String(r.presupuesto.validez_dias),
          retencion_pct: r.presupuesto.retencion_pct,
          notas: r.presupuesto.notas ?? "",
          condiciones: r.presupuesto.condiciones ?? "",
          plantilla_id: r.presupuesto.plantilla_id,
          portada_imagen_ruta: r.presupuesto.portada_imagen_ruta,
          intro: r.presupuesto.intro ?? "",
          paginas_json: r.presupuesto.paginas_json,
          proyecto_id: r.presupuesto.proyecto_id,
          lineas: r.lineas.map(desdeLinea),
        });
      } else {
        const ultimo = await valoresUltimoPresupuesto();
        setPresupuesto(null);
        setF({
          cliente_id: Number(params.get("cliente")) || 0,
          fecha: hoyISO(),
          validez: String(ultimo?.validez_dias ?? 30),
          retencion_pct: ultimo?.retencion_pct ?? 0,
          notas: "",
          condiciones: ultimo ? (ultimo.condiciones ?? "") : CONDICIONES_INICIALES,
          plantilla_id: null,
          portada_imagen_ruta: null,
          intro: "",
          paginas_json: null,
          proyecto_id: Number(params.get("proyecto")) || null,
          lineas: [],
        });
      }
      setSucio(false);
      setErrores({});
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, avisar]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const editable = !presupuesto || esEditable(presupuesto.estado);

  const cambiar = (cambios: Partial<Formulario>) => {
    setF((prev) => (prev ? { ...prev, ...cambios } : prev));
    setSucio(true);
  };
  const cambiarLinea = (clave: number, cambios: Partial<LineaEditor>) =>
    cambiar({ lineas: f!.lineas.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)) });

  const datos = useMemo((): PresupuestoDatos | null => {
    if (!f) return null;
    const validez = f.validez.trim() === "" ? NaN : Number(f.validez);
    return {
      cliente_id: f.cliente_id,
      fecha: f.fecha,
      validez_dias: validez,
      retencion_pct: f.retencion_pct,
      notas: f.notas.trim() || null,
      condiciones: f.condiciones.trim() || null,
      plantilla_id: f.plantilla_id,
      portada_imagen_ruta: f.portada_imagen_ruta,
      intro: f.intro.trim() || null,
      paginas_json: f.paginas_json,
      proyecto_id: f.proyecto_id,
      lineas: f.lineas.map(aLinea),
    };
  }, [f]);

  const totales = useMemo(
    () => (datos ? totalesPresupuesto(datos.lineas.map(paraCalculo), datos.retencion_pct, presupuesto?.iva_pct) : null),
    [datos, presupuesto?.iva_pct],
  );

  /** Guarda si hay cambios. Devuelve el id guardado, o null si hay errores. */
  const guardar = async (): Promise<number | null> => {
    if (!datos) return null;
    if (presupuesto && !sucio) return presupuesto.id;
    const e = validarPresupuesto(datos, presupuesto ? parseNumero(presupuesto.numero)?.anio : undefined);
    setErrores(e);
    if (hayErrores(e)) {
      avisar("Revisa los campos marcados en rojo", "error");
      return null;
    }
    setOcupado(true);
    try {
      if (presupuesto) {
        await actualizarPresupuesto(presupuesto.id, datos);
        await cargar();
        avisar("Presupuesto guardado");
        return presupuesto.id;
      }
      const r = await crearPresupuesto(datos);
      setSucio(false);
      avisar(`Presupuesto ${r.numero} creado`);
      navigate(`/presupuestos/${r.id}`, { replace: true });
      return r.id;
    } catch (err) {
      avisar(mensajeError(err), "error");
      return null;
    } finally {
      setOcupado(false);
    }
  };

  // Ctrl+S guarda
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (editable) guardar();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const cambiarEstado = async (estado: EstadoPresupuesto) => {
    if (estado === "enviado" && presupuesto?.estado === "aceptado") {
      const ok = await confirmar({
        titulo: "Deshacer aceptación",
        mensaje: "El presupuesto volverá a «Enviado» y podrás editarlo. El cliente seguirá como Ganado; cámbialo en su ficha si hace falta.",
        confirmar: "Deshacer",
      });
      if (!ok) return;
    }
    const guardado = editable ? await guardar() : presupuesto?.id;
    if (!guardado) return;
    try {
      const nuevoCliente = await cambiarEstadoPresupuesto(guardado, estado);
      const cliente = clientes.find((c) => c.id === f?.cliente_id);
      avisar(
        nuevoCliente && cliente
          ? `${cliente.nombre_negocio} pasa a «${etiqueta(ESTADOS_CLIENTE, nuevoCliente)}»`
          : "Estado actualizado",
      );
      cargar();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const exportar = async () => {
    const guardado = editable ? await guardar() : presupuesto?.id;
    if (!guardado || !emisor) return;
    const faltan = faltanParaDocumentos(emisor);
    if (faltan.length) {
      const ok = await confirmar({
        titulo: "Faltan tus datos",
        mensaje: `El PDF saldrá sin tu ${faltan.join(", ")}. Puedes completarlos en Ajustes → Tus datos. ¿Exportar igualmente?`,
        confirmar: "Exportar",
      });
      if (!ok) return;
    }
    setOcupado(true);
    try {
      const r = await obtenerPresupuesto(guardado);
      const cliente = clientes.find((c) => c.id === r?.presupuesto.cliente_id);
      if (!r || !cliente) throw new Error("No se encontró el presupuesto o el cliente.");
      const diseno = disenoDe(plantillas, r.presupuesto.plantilla_id);
      const pendientes = textosPendientes(conPaginas(diseno, r.presupuesto.paginas_json));
      if (
        pendientes.length &&
        !(await confirmar({
          titulo: "Textos sin rellenar",
          mensaje: `La plantilla todavía tiene ${pendientes.length === 1 ? "un texto" : `${pendientes.length} textos`} de muestra que saldrán tal cual en el PDF, como «${pendientes[0]}». Cámbialos en Presupuestos → Plantillas. ¿Exportar igualmente?`,
          confirmar: "Exportar",
        }))
      )
        return;
      const { exportarPdf } = await import("./pdf/exportar");
      const ruta = await exportarPdf({ presupuesto: r.presupuesto, lineas: r.lineas, cliente, emisor }, diseno);
      if (!ruta) return;
      const abrir = await confirmar({
        titulo: "PDF guardado",
        mensaje: ruta,
        confirmar: "Mostrar en la carpeta",
      });
      if (abrir) await revealItemInDir(ruta);
    } catch (e) {
      avisar(mensajeError(e), "error");
    } finally {
      setOcupado(false);
    }
  };

  /** Enseña el PDF con lo que hay en pantalla, sin guardar. */
  const verPrevia = () => {
    if (!f || !datos || !emisor) return;
    const cliente = clientes.find((c) => c.id === f.cliente_id);
    if (!cliente || !datos.fecha) {
      avisar(cliente ? "Pon la fecha para ver el PDF" : "Elige un cliente para ver el PDF", "error");
      return;
    }
    const { lineas, ...campos } = datos;
    const nuevo = {
      id: 0,
      numero: "Sin número",
      estado: "borrador" as const,
      iva_pct: IVA_GENERAL,
      enviado_en: null,
      creado_en: null,
    };
    try {
      setPrevia({
        datos: {
          presupuesto: {
            ...(presupuesto ?? nuevo),
            ...campos,
            plantilla_id: f.plantilla_id,
            portada_imagen_ruta: f.portada_imagen_ruta,
            intro: campos.intro ?? null,
            paginas_json: f.paginas_json,
            proyecto_id: f.proyecto_id,
            validez_dias: Number.isFinite(campos.validez_dias) ? campos.validez_dias : 0,
          },
          lineas: lineas.map(paraCalculo),
          cliente,
          emisor,
        },
        diseno: disenoDe(plantillas, f.plantilla_id),
      });
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const duplicar = async () => {
    if (!presupuesto) return;
    try {
      const r = await duplicarPresupuesto(presupuesto.id);
      avisar(`Copia creada: ${r.numero}`);
      navigate(`/presupuestos/${r.id}`);
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const borrar = async () => {
    if (!presupuesto) return;
    const ok = await confirmar({
      titulo: "Borrar presupuesto",
      mensaje: `¿Borrar ${presupuesto.numero}? No se puede deshacer. El siguiente presupuesto reutilizará este número.`,
      confirmar: "Borrar",
      peligro: true,
    });
    if (!ok) return;
    try {
      await borrarPresupuesto(presupuesto.id);
      avisar(`${presupuesto.numero} borrado`);
      navigate("/presupuestos", { replace: true });
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const volver = async () => {
    if (
      sucio &&
      !(await confirmar({ titulo: "Cambios sin guardar", mensaje: "¿Salir sin guardar los cambios?", confirmar: "Salir", peligro: true }))
    )
      return;
    navigate(-1);
  };

  const anadirServicio = (sid: string) => {
    if (!f) return;
    if (sid === "libre") {
      cambiar({ lineas: [...f.lineas, lineaLibre()] });
      return;
    }
    const s = servicios.find((x) => x.id === Number(sid));
    if (s) cambiar({ lineas: [...f.lineas, lineaDeServicio(s)] });
  };

  if (noEncontrado) {
    return (
      <Card className="py-16 text-center">
        <p className="font-medium">Este presupuesto no existe.</p>
        <Link to="/presupuestos" className="mt-2 inline-block text-sm text-marca-600 hover:underline">
          Volver a presupuestos
        </Link>
      </Card>
    );
  }
  if (!f || !totales) return null;

  const clientesOpciones = clientes.filter((c) => !c.archivado || c.id === f.cliente_id);
  const clienteActual = clientes.find((c) => c.id === f.cliente_id);
  const activos = servicios.filter((s) => s.activo);
  const estado = presupuesto?.estado;

  return (
    <>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Button variante="fantasma" icono={ArrowLeft} aria-label="Volver" onClick={volver} className="mt-0.5 !px-2" />
          <div>
            <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
              {presupuesto ? presupuesto.numero : "Nuevo presupuesto"}
              {estado && <EstadoPresupuestoBadge estado={estado} />}
              {sucio && <span className="text-xs font-normal text-zinc-500">· sin guardar</span>}
            </h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {presupuesto
                ? `Válido hasta el ${formatFecha(validoHasta(presupuesto))}${
                    presupuesto.enviado_en ? ` · enviado el ${formatFecha(presupuesto.enviado_en)}` : ""
                  }`
                : "El número se asigna al guardar."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {presupuesto && (
            <>
              <Button icono={Copy} onClick={duplicar} title="Crear una copia como borrador nuevo">
                Duplicar
              </Button>
              <Button
                icono={Trash2}
                onClick={borrar}
                disabled={!borrable || estado === "aceptado"}
                title={borrable ? "Borrar" : "Solo se puede borrar el último presupuesto del año; márcalo como rechazado"}
              >
                Borrar
              </Button>
            </>
          )}
          <Button icono={Eye} onClick={verPrevia}>
            Vista previa
          </Button>
          <Button icono={FileDown} onClick={exportar} disabled={ocupado}>
            Exportar PDF
          </Button>
          {editable && (
            <Button variante="primario" icono={Save} onClick={guardar} disabled={ocupado || (!!presupuesto && !sucio)} title="Ctrl+S">
              Guardar
            </Button>
          )}
        </div>
      </header>

      {estado === "aceptado" && (
        <p className="mb-4 flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
          <Lock className="h-4 w-4 shrink-0" />
          Aceptado: ya no se puede modificar. Si hay que cambiar algo, duplícalo o deshaz la aceptación.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_264px] 2xl:grid-cols-[1fr_300px]">
        <fieldset disabled={!editable} className="min-w-0 space-y-6">
          <Card>
            <div className="grid gap-4 sm:grid-cols-4">
              <Field etiqueta="Cliente" error={errores.cliente_id} className="sm:col-span-2">
                <Select
                  value={f.cliente_id || ""}
                  invalido={!!errores.cliente_id}
                  onChange={(e) => cambiar({ cliente_id: Number(e.target.value) })}
                >
                  <option value="">Elige un cliente…</option>
                  {clientesOpciones.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre_negocio}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field etiqueta="Fecha" error={errores.fecha}>
                <Input type="date" value={f.fecha} invalido={!!errores.fecha} onChange={(e) => cambiar({ fecha: e.target.value })} />
              </Field>
              <Field etiqueta="Validez (días)" error={errores.validez_dias}>
                <Input
                  inputMode="numeric"
                  value={f.validez}
                  invalido={!!errores.validez_dias}
                  onChange={(e) => cambiar({ validez: e.target.value })}
                />
              </Field>
              <SelectorProyecto clienteId={f.cliente_id} valor={f.proyecto_id} onCambio={(proyecto_id) => cambiar({ proyecto_id })} className="sm:col-span-2" />
            </div>
            {clienteActual && (
              <p className="mt-2 text-xs text-zinc-500">
                <Link to={`/clientes/${clienteActual.id}`} className="hover:text-marca-600 hover:underline">
                  Ver ficha de {clienteActual.nombre_negocio}
                </Link>
                {" · "}
                {etiqueta(ESTADOS_CLIENTE, clienteActual.estado)}
              </p>
            )}
          </Card>

          <Card className="!p-0">
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3 dark:border-zinc-800">
              <h2 className="font-semibold">Líneas</h2>
              {editable && (
                <div className="flex items-center gap-2">
                  <Select
                    value=""
                    onChange={(e) => anadirServicio(e.target.value)}
                    className="!w-64 !py-1.5"
                    aria-label="Añadir línea"
                  >
                    <option value="">+ Añadir del catálogo…</option>
                    {(["unico", "mensual"] as const).map((tipo) => {
                      const lista = activos.filter((s) => s.tipo === tipo);
                      return lista.length ? (
                        <optgroup key={tipo} label={tipo === "unico" ? "Pago único" : "Mensual"}>
                          {lista.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.nombre} · {formatEuros(s.precio_base_cent)}
                              {tipo === "mensual" ? "/mes" : ""}
                            </option>
                          ))}
                        </optgroup>
                      ) : null;
                    })}
                    <option value="libre">Línea libre (sin catálogo)</option>
                  </Select>
                  <Button tamano="sm" icono={Plus} onClick={() => anadirServicio("libre")}>
                    Línea libre
                  </Button>
                </div>
              )}
            </div>

            {f.lineas.length === 0 ? (
              <p className={`px-5 py-10 text-center text-sm ${errores.lineas ? "text-red-600 dark:text-red-400" : "text-zinc-500"}`}>
                {activos.length
                  ? "Añade servicios del catálogo o una línea libre."
                  : "Tu catálogo está vacío: añade una línea libre o crea servicios en la pestaña Catálogo."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-zinc-500 dark:text-zinc-400">
                    <tr>
                      <th className="w-10 px-2 py-2" />
                      <th className="min-w-48 px-2 py-2 font-medium">Concepto</th>
                      <th className="w-28 px-2 py-2 font-medium">Tipo</th>
                      <th className="w-16 px-2 py-2 font-medium">Cant.</th>
                      <th className="w-24 px-2 py-2 font-medium">Precio €</th>
                      <th className="w-16 px-2 py-2 font-medium">Dto. %</th>
                      <th className="w-24 px-2 py-2 text-right font-medium">Importe</th>
                      <th className="w-10 px-2 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {f.lineas.map((l, i) => {
                      const linea = datos!.lineas[i];
                      const err = errores.linea?.[i];
                      const importe = importeLinea(paraCalculo(linea));
                      return (
                        <FilaLinea
                          key={l.clave}
                          l={l}
                          primera={i === 0}
                          ultima={i === f.lineas.length - 1}
                          importe={importe}
                          error={err}
                          onCambio={(c) => cambiarLinea(l.clave, c)}
                          onMover={(dir) => cambiar({ lineas: mover(f.lineas, i, dir) })}
                          onQuitar={() => cambiar({ lineas: f.lineas.filter((x) => x.clave !== l.clave) })}
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field etiqueta="Notas" ayuda="Aparecen en el PDF, antes de las condiciones.">
                <Textarea rows={4} value={f.notas} onChange={(e) => cambiar({ notas: e.target.value })} />
              </Field>
              <Field etiqueta="Condiciones" ayuda="Forma de pago, plazos… Se proponen las del último presupuesto.">
                <Textarea rows={4} value={f.condiciones} onChange={(e) => cambiar({ condiciones: e.target.value })} />
              </Field>
            </div>
          </Card>

          <BloqueDiseno valor={f} plantillas={plantillas} emisor={emisor} onCambio={cambiar} />
        </fieldset>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card className="!p-4">
            <fieldset disabled={!editable}>
              <Field etiqueta="Retención IRPF" error={errores.retencion_pct}>
                <Select value={f.retencion_pct} onChange={(e) => cambiar({ retencion_pct: Number(e.target.value) })}>
                  {RETENCIONES.map((r) => (
                    <option key={r} value={r}>
                      {r === 0 ? "Sin retención" : `${r} %${r === 7 ? " (nuevos autónomos)" : ""}`}
                    </option>
                  ))}
                </Select>
              </Field>
            </fieldset>
            <div className="mt-4 space-y-4">
              {!totales.hayUnico && !totales.hayMensual && <p className="text-sm text-zinc-500">Sin líneas todavía.</p>}
              {totales.hayUnico && <BloqueTotales titulo="Pago único" t={totales.unico} mensual={false} />}
              {totales.hayMensual && <BloqueTotales titulo="Mensual" t={totales.mensual} mensual />}
            </div>
          </Card>

          {presupuesto && (
            <Card className="!p-4">
              <h2 className="mb-3 text-sm font-semibold">Estado</h2>
              <div className="flex flex-col gap-2">
                {estado === "borrador" && (
                  <Button variante="primario" icono={Send} onClick={() => cambiarEstado("enviado")}>
                    Marcar como enviado
                  </Button>
                )}
                {(estado === "enviado" || estado === "caducado") && (
                  <>
                    <Button variante="primario" icono={Check} onClick={() => cambiarEstado("aceptado")}>
                      Aceptado
                    </Button>
                    <Button icono={X} onClick={() => cambiarEstado("rechazado")}>
                      Rechazado
                    </Button>
                  </>
                )}
                {estado === "rechazado" && (
                  <Button icono={RotateCcw} onClick={() => cambiarEstado("enviado")}>
                    Volver a enviado
                  </Button>
                )}
                {estado === "enviado" && (
                  <Button variante="fantasma" tamano="sm" onClick={() => cambiarEstado("borrador")}>
                    Volver a borrador
                  </Button>
                )}
                {estado === "aceptado" && presupuesto && datos && (
                  <>
                    {totales.hayUnico &&
                      (vinculos.facturas.length ? (
                        vinculos.facturas.map((fa) => (
                          <Link
                            key={fa.id}
                            to={`/facturas?factura=${fa.id}`}
                            className="flex items-center gap-2 rounded-lg bg-zinc-50 px-3 py-2 text-sm hover:text-marca-600 dark:bg-zinc-800/60"
                          >
                            <Receipt className="h-4 w-4" />
                            Factura {fa.numero ?? "(borrador)"}
                          </Link>
                        ))
                      ) : (
                        <Button
                          variante="primario"
                          icono={Receipt}
                          onClick={() => setConvertir(facturaDePresupuesto(presupuesto, datos.lineas, hoyISO()))}
                        >
                          Convertir en factura
                        </Button>
                      ))}
                    {totales.hayMensual &&
                      (vinculos.recurrentes.length ? (
                        vinculos.recurrentes.map((r) => (
                          <Link
                            key={r.id}
                            to="/facturas?ver=cuotas"
                            className="flex items-center gap-2 rounded-lg bg-zinc-50 px-3 py-2 text-sm hover:text-marca-600 dark:bg-zinc-800/60"
                          >
                            <Repeat className="h-4 w-4 shrink-0" />
                            <span className="truncate">
                              Cuota: {r.concepto}
                              {!r.activo && " (de baja)"}
                            </span>
                          </Link>
                        ))
                      ) : (
                        <Button
                          variante={totales.hayUnico && !vinculos.facturas.length ? "secundario" : "primario"}
                          icono={Repeat}
                          onClick={() => setCrearCuota(recurrenteDePresupuesto(presupuesto, datos.lineas, hoyISO()))}
                        >
                          Crear recurrente
                        </Button>
                      ))}
                    {!vinculos.facturas.length && !vinculos.recurrentes.length && (
                      <Button variante="fantasma" tamano="sm" icono={RotateCcw} onClick={() => cambiarEstado("enviado")}>
                        Deshacer aceptación
                      </Button>
                    )}
                  </>
                )}
              </div>
              <p className="mt-3 text-xs text-zinc-500">
                {estado === "borrador"
                  ? "Al marcarlo como enviado, el cliente pasa a «Presupuesto enviado»."
                  : estado === "enviado" || estado === "caducado"
                    ? "Si lo acepta, el cliente pasa a «Ganado»."
                    : estado === "aceptado"
                      ? "La factura recoge las líneas de pago único; la cuota, las mensuales (sin IVA, al mes)."
                      : ""}
              </p>
            </Card>
          )}
        </aside>
      </div>

      {previa && <VistaPreviaModal {...previa} onCerrar={() => setPrevia(null)} />}
      <FacturaFormModal
        abierto={convertir !== null}
        inicial={convertir ?? undefined}
        clientes={clientes}
        titulo={presupuesto ? `Convertir ${presupuesto.numero} en factura` : undefined}
        onCerrar={() => setConvertir(null)}
        onGuardado={(r) => {
          avisar(r.numero ? `Factura ${r.numero} creada` : "Borrador de factura creado");
          cargar();
        }}
      />
      <RecurrenteFormModal
        abierto={crearCuota !== null}
        inicial={crearCuota ?? undefined}
        clientes={clientes}
        onCerrar={() => setCrearCuota(null)}
        onGuardado={() => {
          avisar("Cuota recurrente creada");
          cargar();
        }}
      />
    </>
  );
}

function FilaLinea({
  l,
  primera,
  ultima,
  importe,
  error,
  onCambio,
  onMover,
  onQuitar,
}: {
  l: LineaEditor;
  primera: boolean;
  ultima: boolean;
  importe: number;
  error?: string;
  onCambio: (c: Partial<LineaEditor>) => void;
  onMover: (dir: -1 | 1) => void;
  onQuitar: () => void;
}) {
  const celda = "px-2 py-1.5 align-top";
  const campo = "!px-2 !py-1.5";
  return (
    <>
      <tr className={`group ${error ? "" : "border-b border-zinc-100 dark:border-zinc-800"}`}>
        <td className={`${celda} whitespace-nowrap`}>
          <div className="flex flex-col opacity-40 group-hover:opacity-100">
            <button type="button" disabled={primera} onClick={() => onMover(-1)} aria-label="Subir" className="disabled:invisible">
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button type="button" disabled={ultima} onClick={() => onMover(1)} aria-label="Bajar" className="disabled:invisible">
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </td>
        <td className={celda}>
          <Textarea
            rows={1}
            value={l.concepto}
            onChange={(e) => onCambio({ concepto: e.target.value })}
            className={`${campo} min-h-[34px] resize-none [field-sizing:content]`}
            aria-label="Concepto"
            placeholder="Concepto"
          />
        </td>
        <td className={celda}>
          <Select value={l.tipo} onChange={(e) => onCambio({ tipo: e.target.value as TipoCobro })} className={campo} aria-label="Tipo">
            {TIPOS_COBRO.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.valor === "unico" ? "Único" : "Mensual"}
              </option>
            ))}
          </Select>
        </td>
        <td className={celda}>
          <Input inputMode="decimal" value={l.cantidad} onChange={(e) => onCambio({ cantidad: e.target.value })} className={`${campo} text-right`} aria-label="Cantidad" />
        </td>
        <td className={celda}>
          <Input inputMode="decimal" value={l.precio} onChange={(e) => onCambio({ precio: e.target.value })} className={`${campo} text-right`} aria-label="Precio" placeholder="0" />
        </td>
        <td className={celda}>
          <Input inputMode="decimal" value={l.descuento} onChange={(e) => onCambio({ descuento: e.target.value })} className={`${campo} text-right`} aria-label="Descuento" placeholder="0" />
        </td>
        <td className={`${celda} whitespace-nowrap pt-3 text-right tabular-nums`}>
          {formatEuros(importe)}
          {l.tipo === "mensual" && <span className="text-zinc-500">/mes</span>}
        </td>
        <td className={celda}>
          <button
            type="button"
            onClick={onQuitar}
            aria-label="Quitar línea"
            className="mt-1.5 rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-red-600 dark:hover:bg-zinc-800"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </td>
      </tr>
      {error && (
        <tr className="border-b border-zinc-100 dark:border-zinc-800">
          <td />
          <td colSpan={7} className="px-2 pb-2 text-xs text-red-600 dark:text-red-400">
            {error}
          </td>
        </tr>
      )}
    </>
  );
}

function BloqueTotales({ titulo, t, mensual }: { titulo: string; t: Totales; mensual: boolean }) {
  const sufijo = mensual ? "/mes" : "";
  const Fila = ({ etiqueta: e, valor, fuerte = false }: { etiqueta: string; valor: string; fuerte?: boolean }) => (
    <div className={`flex justify-between gap-2 ${fuerte ? "mt-1 border-t border-zinc-200 pt-1.5 text-base font-semibold dark:border-zinc-700" : "text-zinc-600 dark:text-zinc-400"}`}>
      <span>{e}</span>
      <span className="tabular-nums text-zinc-900 dark:text-zinc-100">
        {valor}
        {sufijo && <span className="text-xs font-normal text-zinc-500">{sufijo}</span>}
      </span>
    </div>
  );
  return (
    <div className="text-sm">
      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-zinc-500">{titulo}</p>
      <Fila etiqueta="Base" valor={formatEuros(t.base_cent)} />
      <Fila etiqueta={`IVA ${t.iva_pct} %`} valor={formatEuros(t.iva_cent)} />
      {t.retencion_pct > 0 && <Fila etiqueta={`Retención ${t.retencion_pct} %`} valor={`-${formatEuros(t.retencion_cent)}`} />}
      <Fila etiqueta={mensual ? "Total al mes" : "Total"} valor={formatEuros(t.total_cent)} fuerte />
    </div>
  );
}
