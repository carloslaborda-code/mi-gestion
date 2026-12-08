import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Check,
  ExternalLink,
  Mail,
  MessageCircle,
  MessageSquareText,
  Pencil,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import { Button, Card, Input, Select, mensajeError, useAviso, useConfirmar } from "../../components/ui";
import { useAtajoNuevo } from "../../lib/atajos";
import { formatEuros, formatFecha, formatFechaHora } from "../../lib/format";
import { abrirEnlace } from "../../lib/sistema";
import { enlaceLlamada, enlaceWhatsApp, formatTelefono, normalizarUrl } from "../../lib/validacion";
import { ESTADOS_CLIENTE, ORIGENES, SECTORES, etiqueta, type EstadoCliente } from "../../types";
import {
  actualizarProximaAccion,
  archivarCliente,
  borrarCliente,
  listarClientes,
  listarInteracciones,
  obtenerCliente,
  vinculadosCliente,
  vinculosCliente,
  type Vinculados,
} from "./api";
import type { Cliente, Interaccion } from "./types";
import { CambioEstadoModal } from "./components/CambioEstadoModal";
import { ClienteFormModal } from "./components/ClienteFormModal";
import { EstadoBadge, ProximaAccion } from "./components/comun";
import { Interacciones } from "./components/Interacciones";
import { MensajeModal } from "./components/MensajeModal";
import { DocumentosVinculados } from "../documentos/components/DocumentosVinculados";
import { listarProyectos } from "../proyectos/api";
import type { Proyecto } from "../proyectos/types";
import { TareaFormModal } from "../tareas/components/TareaFormModal";

export function FichaClientePage() {
  const { id } = useParams();
  const clienteId = Number(id);
  const navigate = useNavigate();
  const avisar = useAviso();
  const confirmar = useConfirmar();

  const [cliente, setCliente] = useState<Cliente | null | undefined>(undefined);
  const [interacciones, setInteracciones] = useState<Interaccion[]>([]);
  const [vinculados, setVinculados] = useState<Vinculados | null>(null);
  const [zonas, setZonas] = useState<string[]>([]);
  const [clientesLista, setClientesLista] = useState<{ id: number; nombre_negocio: string }[]>([]);
  const [proyectos, setProyectos] = useState<Proyecto[] | null>(null);
  const [editar, setEditar] = useState(false);
  const [nuevo, setNuevo] = useState(false);
  const [mensaje, setMensaje] = useState(false);
  const [nuevoEstado, setNuevoEstado] = useState<EstadoCliente | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [c, i, v] = await Promise.all([
        obtenerCliente(clienteId),
        listarInteracciones(clienteId),
        vinculadosCliente(clienteId),
      ]);
      setCliente(c);
      setInteracciones(i);
      setVinculados(v);
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  }, [clienteId, avisar]);

  useEffect(() => {
    cargar();
  }, [cargar]);
  useEffect(() => {
    listarClientes()
      .then((cs) => {
        setZonas([...new Set(cs.map((c) => c.zona).filter((z): z is string => !!z))].sort());
        setClientesLista(cs.filter((c) => !c.archivado).map(({ id, nombre_negocio }) => ({ id, nombre_negocio })));
      })
      .catch(() => {});
  }, []);
  useAtajoNuevo(() => setNuevo(true));

  if (cliente === undefined) return <p className="text-sm text-zinc-500">Cargando…</p>;
  if (cliente === null)
    return (
      <div className="py-16 text-center">
        <p className="mb-4">Este cliente no existe.</p>
        <Link to="/clientes" className="text-marca-600 hover:underline">
          Volver a clientes
        </Link>
      </div>
    );

  const wa = enlaceWhatsApp(cliente.telefono);
  const tel = enlaceLlamada(cliente.telefono);

  const abrir = (url: string | null) => url && abrirEnlace(url).catch((e) => avisar(mensajeError(e), "error"));

  const archivar = async () => {
    const archivando = !cliente.archivado;
    if (
      archivando &&
      !(await confirmar({
        titulo: "Archivar cliente",
        mensaje: "Dejará de aparecer en las listas y el embudo. Podrás verlo con el filtro «Archivados» y recuperarlo.",
        confirmar: "Archivar",
      }))
    )
      return;
    await archivarCliente(cliente.id, archivando);
    avisar(archivando ? "Cliente archivado" : "Cliente recuperado");
    cargar();
  };

  const borrar = async () => {
    const v = await vinculosCliente(cliente.id);
    if (v.facturas || v.presupuestos || v.recurrentes) {
      const archivarlo = await confirmar({
        titulo: "No se puede borrar",
        mensaje: `${cliente.nombre_negocio} tiene facturas, presupuestos o cuotas registradas, así que no se puede borrar. ¿Quieres archivarlo?`,
        confirmar: "Archivar",
      });
      if (archivarlo) {
        await archivarCliente(cliente.id, true);
        cargar();
      }
      return;
    }
    const ok = await confirmar({
      titulo: "Borrar cliente",
      mensaje: (
        <>
          ¿Borrar <strong>{cliente.nombre_negocio}</strong> y sus {interacciones.length} interacciones? Esta acción no
          se puede deshacer. Si solo quieres quitarlo de en medio, mejor archívalo.
        </>
      ),
      confirmar: "Borrar definitivamente",
      peligro: true,
    });
    if (!ok) return;
    try {
      await borrarCliente(cliente.id);
      avisar("Cliente borrado");
      navigate("/clientes");
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  return (
    <>
      <Link to="/clientes" className="mb-4 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
        <ArrowLeft className="h-4 w-4" /> Clientes
      </Link>

      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
            {cliente.nombre_negocio}
            {!!cliente.archivado && (
              <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                Archivado
              </span>
            )}
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {[etiqueta(SECTORES, cliente.sector), cliente.zona, cliente.persona_contacto].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icono={MessageCircle} onClick={() => abrir(wa)} disabled={!wa} title={wa ? "Abrir WhatsApp" : "Sin teléfono válido"}>
            WhatsApp
          </Button>
          <Button icono={Phone} onClick={() => abrir(tel)} disabled={!tel} title={tel ? "Llamar" : "Sin teléfono válido"}>
            Llamar
          </Button>
          <Button icono={MessageSquareText} onClick={() => setMensaje(true)}>
            Mensaje
          </Button>
          <Button variante="primario" icono={Pencil} onClick={() => setEditar(true)}>
            Editar
          </Button>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <h2 className="mb-3 font-semibold">Estado</h2>
            <div className="flex items-center gap-3">
              <EstadoBadge estado={cliente.estado} />
              <Select
                value=""
                onChange={(e) => e.target.value && setNuevoEstado(e.target.value as EstadoCliente)}
                className="w-auto flex-1"
                aria-label="Cambiar estado"
              >
                <option value="">Cambiar a…</option>
                {ESTADOS_CLIENTE.filter((s) => s.valor !== cliente.estado).map((s) => (
                  <option key={s.valor} value={s.valor}>
                    {s.etiqueta}
                  </option>
                ))}
              </Select>
            </div>
          </Card>

          <ProximaAccionCard cliente={cliente} onCambio={cargar} />

          <Card>
            <h2 className="mb-3 font-semibold">Datos</h2>
            <dl className="space-y-2 text-sm">
              <Dato nombre="Teléfono">{formatTelefono(cliente.telefono)}</Dato>
              <Dato nombre="Email">
                {cliente.email && (
                  <button type="button" onClick={() => abrir(`mailto:${cliente.email}`)} className="inline-flex items-center gap-1 text-marca-600 hover:underline dark:text-marca-300">
                    <Mail className="h-3.5 w-3.5" /> {cliente.email}
                  </button>
                )}
              </Dato>
              <Dato nombre="Instagram">
                {cliente.instagram && (
                  <button type="button" onClick={() => abrir(`https://instagram.com/${cliente.instagram}`)} className="inline-flex items-center gap-1 text-marca-600 hover:underline dark:text-marca-300">
                    @{cliente.instagram} <ExternalLink className="h-3 w-3" />
                  </button>
                )}
              </Dato>
              <Dato nombre="Web actual">
                {cliente.web_actual && (
                  <button type="button" onClick={() => abrir(normalizarUrl(cliente.web_actual))} className="inline-flex items-center gap-1 break-all text-left text-marca-600 hover:underline dark:text-marca-300">
                    {cliente.web_actual} <ExternalLink className="h-3 w-3 shrink-0" />
                  </button>
                )}
              </Dato>
              <Dato nombre="Problema">{cliente.problema_detectado}</Dato>
              <Dato nombre="Origen">{etiqueta(ORIGENES, cliente.origen)}</Dato>
              <Dato nombre="Valor estimado">{cliente.valor_estimado_cent ? formatEuros(cliente.valor_estimado_cent) : null}</Dato>
              <Dato nombre="Alta">{formatFecha(cliente.creado_en)}</Dato>
              <Dato nombre="Actualizado">{formatFechaHora(cliente.actualizado_en)}</Dato>
            </dl>
            {cliente.notas && (
              <p className="mt-4 whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 text-sm dark:bg-zinc-800/50">{cliente.notas}</p>
            )}
            <div className="mt-4 flex gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <Button tamano="sm" variante="fantasma" icono={cliente.archivado ? ArchiveRestore : Archive} onClick={archivar}>
                {cliente.archivado ? "Recuperar" : "Archivar"}
              </Button>
              <Button tamano="sm" variante="fantasma" icono={Trash2} onClick={borrar} className="hover:!text-red-600">
                Borrar
              </Button>
            </div>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-3">
          <Interacciones cliente={cliente} interacciones={interacciones} onCambio={cargar} />
          {vinculados && (
            <VinculadosCards
              v={vinculados}
              clienteId={cliente.id}
              onNuevoProyecto={() => navigate(`/proyectos?nuevo=1&cliente=${cliente.id}`)}
              onNuevoPresupuesto={() => navigate(`/presupuestos/nuevo?cliente=${cliente.id}`)}
              onNuevaFactura={() => navigate(`/facturas?nueva=1&cliente=${cliente.id}`)}
              onNuevaTarea={() =>
                listarProyectos()
                  .then(setProyectos)
                  .catch((e) => avisar(mensajeError(e), "error"))
              }
            />
          )}
        </div>
      </div>

      <ClienteFormModal
        abierto={editar}
        cliente={cliente}
        zonas={zonas}
        onCerrar={() => setEditar(false)}
        onGuardado={() => {
          setEditar(false);
          cargar();
        }}
      />
      <ClienteFormModal
        abierto={nuevo}
        zonas={zonas}
        onCerrar={() => setNuevo(false)}
        onGuardado={(nuevoId) => {
          setNuevo(false);
          navigate(`/clientes/${nuevoId}`);
        }}
      />
      <MensajeModal cliente={mensaje ? cliente : null} onCerrar={() => setMensaje(false)} />
      <TareaFormModal
        abierto={proyectos !== null}
        inicial={{ cliente_id: cliente.id }}
        proyectos={proyectos ?? []}
        clientes={clientesLista.some((c) => c.id === cliente.id) ? clientesLista : [...clientesLista, cliente]}
        onCerrar={() => setProyectos(null)}
        onGuardado={() => {
          setProyectos(null);
          cargar();
        }}
      />
      <CambioEstadoModal
        cliente={nuevoEstado ? cliente : null}
        nuevoEstado={nuevoEstado}
        onCerrar={() => setNuevoEstado(null)}
        onHecho={() => {
          setNuevoEstado(null);
          cargar();
        }}
      />
    </>
  );
}

function Dato({ nombre, children }: { nombre: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <dt className="text-zinc-500">{nombre}</dt>
      <dd className="col-span-2 min-w-0">{children || <span className="text-zinc-400">—</span>}</dd>
    </div>
  );
}

function ProximaAccionCard({ cliente, onCambio }: { cliente: Cliente; onCambio: () => void }) {
  const avisar = useAviso();
  const [editando, setEditando] = useState(false);
  const [accion, setAccion] = useState("");
  const [fecha, setFecha] = useState("");

  const empezar = () => {
    setAccion(cliente.proxima_accion ?? "");
    setFecha(cliente.fecha_proxima_accion ?? "");
    setEditando(true);
  };

  const guardar = async (a: string | null, f: string | null) => {
    if (a && !f) {
      avisar("Pon una fecha para la próxima acción.", "error");
      return;
    }
    try {
      await actualizarProximaAccion(cliente.id, a, f);
      setEditando(false);
      onCambio();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">Próxima acción</h2>
        {!editando && (
          <div className="flex gap-1">
            {(cliente.proxima_accion || cliente.fecha_proxima_accion) && (
              <Button tamano="sm" variante="fantasma" icono={Check} onClick={() => guardar(null, null)} title="Marcar como hecha (la borra)">
                Hecha
              </Button>
            )}
            <Button tamano="sm" variante="fantasma" icono={Pencil} onClick={empezar}>
              {cliente.proxima_accion ? "Cambiar" : "Añadir"}
            </Button>
          </div>
        )}
      </div>
      {editando ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            guardar(accion.trim() || null, fecha || null);
          }}
        >
          <Input autoFocus value={accion} onChange={(e) => setAccion(e.target.value)} placeholder="Qué hay que hacer" />
          <div className="flex gap-2">
            <Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            <Button onClick={() => setEditando(false)}>Cancelar</Button>
            <Button variante="primario" type="submit">
              Guardar
            </Button>
          </div>
        </form>
      ) : (
        <ProximaAccion accion={cliente.proxima_accion} fecha={cliente.fecha_proxima_accion} />
      )}
    </Card>
  );
}

const ETIQUETA_ESTADO_DOC: Record<string, string> = {
  borrador: "Borrador",
  enviado: "Enviado",
  aceptado: "Aceptado",
  rechazado: "Rechazado",
  caducado: "Caducado",
  pendiente: "Pendiente",
  cobrada: "Cobrada",
  vencida: "Vencida",
  en_curso: "En curso",
  hecha: "Hecha",
  activo: "Activo",
  en_pausa: "En pausa",
  terminado: "Terminado",
};

function VinculadosCards({
  v,
  clienteId,
  onNuevoProyecto,
  onNuevaTarea,
  onNuevoPresupuesto,
  onNuevaFactura,
}: {
  v: Vinculados;
  clienteId: number;
  onNuevoProyecto: () => void;
  onNuevaTarea: () => void;
  onNuevoPresupuesto: () => void;
  onNuevaFactura: () => void;
}) {
  const bloques = useMemo(
    () => [
      {
        titulo: "Proyectos",
        vacio: "Sin proyectos.",
        nueva: onNuevoProyecto,
        etiquetaNueva: "Nuevo proyecto para este cliente",
        filas: v.proyectos.map((p) => ({
          id: p.id,
          a: p.nombre,
          b: formatFecha(p.fecha_entrega),
          c: ETIQUETA_ESTADO_DOC[p.estado],
          enlace: `/proyectos/${p.id}`,
        })),
      },
      {
        titulo: "Presupuestos",
        vacio: "Sin presupuestos.",
        nueva: onNuevoPresupuesto,
        etiquetaNueva: "Nuevo presupuesto para este cliente",
        filas: v.presupuestos.map((p) => ({
          id: p.id,
          a: p.numero,
          b: formatFecha(p.fecha),
          c: ETIQUETA_ESTADO_DOC[p.estado],
          enlace: `/presupuestos/${p.id}`,
        })),
      },
      {
        titulo: "Facturas",
        vacio: "Sin facturas.",
        nueva: onNuevaFactura,
        etiquetaNueva: "Nueva factura para este cliente",
        filas: v.facturas.map((f) => ({
          id: f.id,
          a: f.numero ?? "Borrador",
          enlace: `/facturas?factura=${f.id}`,
          b: `${formatFecha(f.fecha)} · ${formatEuros(f.total_cent)}`,
          c: ETIQUETA_ESTADO_DOC[f.estado],
        })),
      },
      {
        titulo: "Tareas",
        vacio: "Sin tareas vinculadas.",
        nueva: onNuevaTarea,
        etiquetaNueva: "Nueva tarea para este cliente",
        filas: v.tareas.map((t) => ({
          id: t.id,
          a: t.titulo,
          b: formatFecha(t.fecha_limite),
          c: ETIQUETA_ESTADO_DOC[t.estado],
          enlace: `/tareas?tarea=${t.id}`,
        })),
      },
    ],
    [v, onNuevoProyecto, onNuevaTarea, onNuevoPresupuesto, onNuevaFactura],
  );

  return (
    <div className="grid gap-6 md:grid-cols-2">
      {bloques.map((b) => (
        <Card key={b.titulo} className="!p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold">{b.titulo}</h2>
            {"nueva" in b && b.nueva && (
              <button
                type="button"
                onClick={b.nueva}
                className="rounded p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                aria-label={b.etiquetaNueva}
                title={b.etiquetaNueva}
              >
                <Plus className="h-4 w-4" />
              </button>
            )}
          </div>
          {b.filas.length === 0 ? (
            <p className="text-xs text-zinc-500">{b.vacio}</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {b.filas.map((f) => (
                <li key={f.id} className="flex justify-between gap-2">
                  {"enlace" in f && f.enlace ? (
                    <Link to={f.enlace} className="truncate font-medium hover:text-marca-600 hover:underline">
                      {f.a}
                    </Link>
                  ) : (
                    <span className="truncate font-medium">{f.a}</span>
                  )}
                  <span className="shrink-0 text-zinc-500">
                    {[f.b, f.c].filter(Boolean).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}
      <DocumentosVinculados clienteId={clienteId} />
    </div>
  );
}
