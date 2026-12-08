import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check, Eye, FileX, Grid3x3, LoaderCircle, Plus, Redo2, TriangleAlert, Undo2 } from "lucide-react";
import { Button, Card, Input, Select, mensajeError, useAviso } from "../../components/ui";
import { hayModalAbierto } from "../../components/ui/Modal";
import { guardarRecurso } from "../../lib/archivos";
import { prepararImagen } from "../../lib/imagen";
import { leerEmisor, type DatosEmisor } from "../ajustes/datos";
import { obtenerCliente } from "../clientes/api";
import { listarPresupuestos, obtenerPresupuesto } from "./api";
import { Lienzo, type Zoom } from "./components/editor/Lienzo";
import { PanelElementos, type Anadir } from "./components/editor/PanelElementos";
import { PanelTema } from "./components/editor/PanelTema";
import { useAutoguardado, type EstadoGuardado } from "./components/editor/useAutoguardado";
import { useImagenes } from "./components/editor/useImagenes";
import { VistaPreviaModal } from "./components/VistaPreviaModal";
import type { DatosPresupuesto } from "./diseno/contenido";
import {
  anadirElemento,
  borrarElemento,
  buscarElemento,
  cajaZona,
  cambiarElemento,
  cambiarProps,
  conZona,
  crearElemento,
  deshacer,
  duplicarElemento,
  mover,
  moverZona,
  nuevoHistorial,
  registrar,
  rehacer,
  ZONA,
} from "./diseno/edicion";
import { presupuestoEjemplo } from "./diseno/ejemplo";
import type { Diseno, Elemento, Margenes, NombrePagina } from "./diseno/esquema";
import { cargarFuentesWeb } from "./diseno/fuentes";
import { coloresDe } from "./diseno/medidas";
import type { PaginaOpcional } from "./diseno/paginas";
import { guardarPlantilla, obtenerPlantilla, type Plantilla } from "./diseno/plantillas";
import { hojaCondiciones, hojaPortada, hojaSobreMi, SERIES } from "./diseno/series";

const VOLVER = "/presupuestos?ver=plantillas";

const HOJAS: { valor: NombrePagina; nombre: string }[] = [
  { valor: "portada", nombre: "Portada" },
  { valor: "primera", nombre: "Primera hoja" },
  { valor: "siguientes", nombre: "Siguientes" },
  { valor: "sobreMi", nombre: "Sobre mí" },
  { valor: "condiciones", nombre: "Condiciones" },
];

const esOpcional = (h: NombrePagina): h is PaginaOpcional => h !== "primera" && h !== "siguientes";

/** Con qué empieza cada hoja opcional al añadirla por primera vez. */
const HOJA_INICIAL: Record<PaginaOpcional, { ayuda: string; crear: (m: Margenes) => Elemento[] }> = {
  portada: { ayuda: "Una hoja entera con imagen, título y tu logo.", crear: hojaPortada },
  sobreMi: { ayuda: "Quién eres y algunos trabajos con foto. Va detrás del presupuesto.", crear: hojaSobreMi },
  condiciones: { ayuda: "Condiciones, forma de pago y espacio para la firma. Va al final.", crear: (m) => hojaCondiciones(m) },
};

export function EditorPlantillaPage() {
  const id = Number(useParams().id);
  const avisar = useAviso();
  const [cargada, setCargada] = useState<{ plantilla: Plantilla; diseno: Diseno; emisor: DatosEmisor } | null>(null);
  const [problema, setProblema] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    const fuentes = cargarFuentesWeb().catch((e) => console.error("No se pudieron cargar las fuentes:", e));
    Promise.all([obtenerPlantilla(id), leerEmisor(), fuentes])
      .then(([plantilla, emisor]) => {
        if (!vigente) return;
        if (plantilla?.diseno) setCargada({ plantilla, diseno: plantilla.diseno, emisor });
        else setProblema(plantilla ? "Esta plantilla está dañada y no se puede abrir." : "Esta plantilla no existe.");
      })
      .catch((e) => vigente && avisar(mensajeError(e), "error"));
    return () => {
      vigente = false;
    };
  }, [id, avisar]);

  if (problema) {
    return (
      <Card className="py-16 text-center">
        <p className="font-medium">{problema}</p>
        <Link to={VOLVER} className="mt-2 inline-block text-sm text-marca-600 hover:underline">
          Volver a plantillas
        </Link>
      </Card>
    );
  }
  return cargada && <Editor key={cargada.plantilla.id} {...cargada} />;
}

function Editor({ plantilla, diseno: inicial, emisor }: { plantilla: Plantilla; diseno: Diseno; emisor: DatosEmisor }) {
  const navigate = useNavigate();
  const avisar = useAviso();
  const [nombre, setNombre] = useState(plantilla.nombre);
  const [historial, setHistorial] = useState(() => nuevoHistorial(inicial));
  const [hoja, setHoja] = useState<NombrePagina>("primera");
  const [sel, setSel] = useState<string | null>(null);
  const [panel, setPanel] = useState<"elementos" | "tema">("elementos");
  const [zoom, setZoom] = useState<Zoom>("ajustar");
  const [rejilla, setRejilla] = useState(true);
  const [previa, setPrevia] = useState(false);
  const campoTexto = useRef<HTMLTextAreaElement>(null);

  const ejemplo = useMemo(() => presupuestoEjemplo(emisor), [emisor]);
  const [datos, setDatos] = useState<DatosPresupuesto>(ejemplo);
  const [presupuestos, setPresupuestos] = useState<{ id: number; nombre: string }[]>([]);

  const diseno = historial.presente;
  const imagenes = useImagenes(diseno, datos);
  const colores = coloresDe(diseno, datos.emisor);
  const serie = SERIES.find((s) => s.serie === plantilla.serie);
  const activa = !esOpcional(hoja) || diseno.paginas[hoja].activa;

  // Sin nombre no se puede guardar: mientras está vacío, se conserva el último.
  const [nombreValido, setNombreValido] = useState(nombre);
  const valor = useMemo(() => ({ nombre: nombreValido, diseno }), [nombreValido, diseno]);
  const { estado, volcar } = useAutoguardado(valor, (v) => guardarPlantilla(plantilla.id, v));

  useEffect(() => {
    listarPresupuestos()
      .then((l) => setPresupuestos(l.slice(0, 30).map((p) => ({ id: p.id, nombre: `${p.numero} · ${p.cliente_nombre}` }))))
      .catch((e) => console.error("No se pudieron listar los presupuestos:", e));
  }, []);

  const cambiar = useCallback((d: Diseno, grupo?: string) => setHistorial((h) => registrar(h, d, grupo)), []);

  const elegir = (id: string | null) => {
    setSel(id);
    if (id) setPanel("elementos");
  };

  const elegirDatos = async (id: string) => {
    if (!id) return setDatos(ejemplo);
    try {
      const r = await obtenerPresupuesto(Number(id));
      const cliente = r && (await obtenerCliente(r.presupuesto.cliente_id));
      if (!r || !cliente) throw new Error("No se encontró el presupuesto.");
      // Aquí mandan las hojas de la plantilla, no las que quitó ese presupuesto.
      setDatos({ ...r, presupuesto: { ...r.presupuesto, paginas_json: null }, cliente, emisor: ejemplo.emisor });
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const anadir = (que: Anadir) => {
    const id = crypto.randomUUID();
    cambiar(anadirElemento(diseno, hoja, que === "linea" ? crearElemento("forma", id, { linea: true }) : crearElemento(que, id)));
    elegir(id);
  };

  const ponerImagen = async (archivo: File, id?: string) => {
    try {
      const { bytes, mime, ancho, alto } = await prepararImagen(archivo, 2400, 2400);
      const { ruta } = await guardarRecurso(bytes, archivo.name, mime);
      const nuevo = crypto.randomUUID();
      // Se parte del diseño más reciente: preparar la imagen puede tardar.
      setHistorial((h) =>
        registrar(
          h,
          id ? cambiarProps(h.presente, hoja, id, { ruta }) : anadirElemento(h.presente, hoja, crearElemento("imagen", nuevo, { ruta, proporcion: ancho / alto })),
        ),
      );
      if (!id) elegir(nuevo);
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const duplicar = () => {
    if (!buscarElemento(diseno, hoja, sel)) return;
    const id = crypto.randomUUID();
    const d = duplicarElemento(diseno, hoja, sel!, id);
    if (d === diseno) return;
    cambiar(d);
    setSel(id);
  };

  const empujar = (dx: number, dy: number) => {
    if (sel === ZONA) {
      const z = cajaZona(diseno, hoja);
      if (z) cambiar(conZona(diseno, hoja, moverZona(hoja, z, dx, dy)), "flechas:zona");
      return;
    }
    const e = buscarElemento(diseno, hoja, sel);
    if (!e || e.bloqueado) return;
    const { x, y } = mover(e, dx, dy, null).caja;
    cambiar(cambiarElemento(diseno, hoja, e.id, { x, y }), `flechas:${e.id}`);
  };

  const ponerHoja = (poner: boolean) => {
    if (!esOpcional(hoja)) return;
    const previos = diseno.paginas[hoja].elementos;
    const elementos = poner && !previos.length ? HOJA_INICIAL[hoja].crear(diseno.tema.margenes) : previos;
    cambiar({ ...diseno, paginas: { ...diseno.paginas, [hoja]: { activa: poner, elementos } } });
    setSel(null);
  };

  const restablecer = () => {
    if (!serie) return;
    cambiar(serie.crear());
    setSel(null);
    avisar("Diseño original recuperado. Con Ctrl+Z vuelves al tuyo.");
  };

  // Atajos de teclado
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (hayModalAbierto()) return;
      const t = e.target as HTMLElement;
      const ctrl = e.ctrlKey && !e.altKey;
      const k = e.key.toLowerCase();
      const hacer = (f: () => unknown) => {
        e.preventDefault();
        f();
      };
      if (ctrl && k === "s") return hacer(volcar);
      // El nombre no forma parte del diseño: ahí, deshacer es el del propio campo.
      if (t.dataset.nombre === undefined) {
        if (ctrl && k === "z" && !e.shiftKey) return hacer(() => setHistorial(deshacer));
        if (ctrl && (k === "y" || (k === "z" && e.shiftKey))) return hacer(() => setHistorial(rehacer));
      }
      if (t.closest("input, textarea, select") || !activa) return;
      if (ctrl && k === "d") return hacer(duplicar);
      if (ctrl || e.altKey) return;
      if (e.key === "Escape") return setSel(null);
      if (e.key === "Delete" || e.key === "Backspace") {
        const el = buscarElemento(diseno, hoja, sel);
        if (!el || el.bloqueado) return;
        return hacer(() => {
          cambiar(borrarElemento(diseno, hoja, el.id));
          setSel(null);
        });
      }
      const paso = e.shiftKey ? 5 : 1;
      const flecha = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, -paso], ArrowDown: [0, paso] }[e.key];
      if (flecha && sel) hacer(() => empujar(flecha[0], flecha[1]));
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  const pestana = (activo: boolean) =>
    `rounded-md px-3 py-1 text-sm whitespace-nowrap ${
      activo ? "bg-white font-medium shadow-sm dark:bg-zinc-700" : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
    }`;

  return (
    <div className="-mx-8 -my-8 flex h-screen flex-col">
      <header className="flex items-center gap-2 border-b border-zinc-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <Button
          variante="fantasma"
          icono={ArrowLeft}
          aria-label="Volver a plantillas"
          onClick={async () => {
            await volcar();
            navigate(VOLVER);
          }}
          className="shrink-0 !px-2"
        />
        <Input
          data-nombre=""
          value={nombre}
          invalido={!nombre.trim()}
          onChange={(e) => {
            setNombre(e.target.value);
            if (e.target.value.trim()) setNombreValido(e.target.value);
          }}
          onBlur={() => !nombre.trim() && setNombre(nombreValido)}
          maxLength={60}
          aria-label="Nombre de la plantilla"
          className="!w-48 min-w-24 shrink font-semibold"
        />
        <Guardado estado={estado} />
        <span className="flex-1" />
        <Button
          variante="fantasma"
          icono={Undo2}
          aria-label="Deshacer"
          title="Deshacer (Ctrl+Z)"
          disabled={!historial.pasado.length}
          onClick={() => setHistorial(deshacer)}
          className="!px-2"
        />
        <Button
          variante="fantasma"
          icono={Redo2}
          aria-label="Rehacer"
          title="Rehacer (Ctrl+Y)"
          disabled={!historial.futuro.length}
          onClick={() => setHistorial(rehacer)}
          className="!px-2"
        />
        <Select
          value={datos === ejemplo ? "" : datos.presupuesto.id}
          onChange={(e) => elegirDatos(e.target.value)}
          aria-label="Datos con los que se ve la plantilla"
          title="Datos con los que se ve la plantilla"
          className="!w-52 min-w-24 shrink"
        >
          <option value="">Datos de ejemplo</option>
          {presupuestos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </Select>
        <Button icono={Eye} onClick={() => setPrevia(true)} className="whitespace-nowrap">
          Vista previa
        </Button>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 px-4 py-2 dark:border-zinc-800">
            <div className="flex rounded-lg bg-zinc-200/70 p-0.5 dark:bg-zinc-800">
              {HOJAS.map((h) => (
                <button
                  key={h.valor}
                  type="button"
                  aria-pressed={hoja === h.valor}
                  onClick={() => {
                    setHoja(h.valor);
                    setSel(null);
                  }}
                  className={`${pestana(hoja === h.valor)} !px-2 !text-[13px] whitespace-nowrap`}
                >
                  {h.nombre}
                </button>
              ))}
            </div>
            {esOpcional(hoja) && activa && (
              <Button
                variante="fantasma"
                tamano="sm"
                icono={FileX}
                onClick={() => ponerHoja(false)}
                title="La plantilla deja de llevar esta hoja. Su diseño se conserva y cada presupuesto la puede poner."
                className="whitespace-nowrap"
              >
                Quitar hoja
              </Button>
            )}
            <div className="ml-auto flex items-center gap-2">
              <Button
                variante="fantasma"
                tamano="sm"
                icono={Grid3x3}
                aria-pressed={rejilla}
                title="Ajustar a la rejilla de 5 mm, los márgenes y el centro. Con Alt pulsado, mueves libremente."
                onClick={() => setRejilla(!rejilla)}
                className={rejilla ? "!text-marca-600 dark:!text-marca-300" : "line-through"}
              >
                Ajustar
              </Button>
              <Select
                value={String(zoom)}
                onChange={(e) => setZoom(e.target.value === "ajustar" ? "ajustar" : (Number(e.target.value) as Zoom))}
                aria-label="Zoom"
                className="!w-32 !py-1"
              >
                <option value="ajustar">Hoja entera</option>
                <option value="1">100 %</option>
                <option value="1.5">150 %</option>
              </Select>
            </div>
          </div>
          {activa ? (
            <Lienzo
              key={hoja}
              diseno={diseno}
              pagina={hoja}
              datos={datos}
              imagenes={imagenes}
              sel={sel}
              onSel={elegir}
              onCambio={cambiar}
              onEditar={() => {
                campoTexto.current?.focus();
                campoTexto.current?.select();
              }}
              zoom={zoom}
              rejilla={rejilla}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-zinc-200 text-sm text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
              <p className="font-medium">Esta plantilla no lleva esta hoja.</p>
              <p>{esOpcional(hoja) && HOJA_INICIAL[hoja].ayuda}</p>
              <Button variante="primario" icono={Plus} onClick={() => ponerHoja(true)}>
                Añadir hoja
              </Button>
              <p className="text-xs">Después, cada presupuesto puede quitarla.</p>
            </div>
          )}
        </div>

        <aside className="flex w-[300px] shrink-0 flex-col border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <div className="border-b border-zinc-200 px-4 py-2 dark:border-zinc-800">
            <div className="flex rounded-lg bg-zinc-200/70 p-0.5 dark:bg-zinc-800">
              {(["elementos", "tema"] as const).map((p) => (
                <button key={p} type="button" aria-pressed={panel === p} onClick={() => setPanel(p)} className={`flex-1 ${pestana(panel === p)}`}>
                  {p === "elementos" ? "Elementos" : "Tema"}
                </button>
              ))}
            </div>
          </div>
          <div className="relative min-h-0 flex-1 overflow-y-auto">
            {panel === "tema" ? (
              <PanelTema diseno={diseno} marca={datos.emisor} onCambio={cambiar} onRestablecer={serie && restablecer} />
            ) : (
              activa && (
                <PanelElementos
                  diseno={diseno}
                  pagina={hoja}
                  colores={colores}
                  sel={sel}
                  onSel={elegir}
                  onCambio={cambiar}
                  onAnadir={anadir}
                  onImagen={ponerImagen}
                  onDuplicar={duplicar}
                  campoTexto={campoTexto}
                />
              )
            )}
          </div>
        </aside>
      </div>
      {previa && <VistaPreviaModal datos={datos} diseno={diseno} onCerrar={() => setPrevia(false)} />}
    </div>
  );
}

function Guardado({ estado }: { estado: EstadoGuardado }) {
  const [Icono, texto] =
    estado.tipo === "guardado"
      ? ([Check, "Guardado"] as const)
      : estado.tipo === "guardando"
        ? ([LoaderCircle, "Guardando…"] as const)
        : ([TriangleAlert, "No se pudo guardar"] as const);
  return (
    <span
      role="status"
      title={estado.tipo === "error" ? estado.mensaje : undefined}
      className={`flex items-center gap-1.5 text-xs whitespace-nowrap ${estado.tipo === "error" ? "text-red-600 dark:text-red-400" : "text-zinc-500"}`}
    >
      <Icono className="h-3.5 w-3.5" /> {texto}
    </span>
  );
}
