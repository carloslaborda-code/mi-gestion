/** Explorador de la carpeta de un proyecto. */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open } from "@tauri-apps/plugin-dialog";
import { ArrowDown, ArrowUp, ChevronRight, Eye, FolderOpen, FolderPlus, Pencil, Trash2, Upload } from "lucide-react";
import { Button, Card, mensajeError, useAviso, useConfirmar } from "../../../components/ui";
import { hayModalAbierto } from "../../../components/ui/Modal";
import { fechaHoraLocal, formatFechaHora } from "../../../lib/format";
import { indexarProyecto } from "../api";
import { abrirArchivo, copiarACarpeta, enviarAPapelera, listarCarpeta, mostrarEnExplorador, nuevaCarpeta, renombrarArchivo } from "../carpeta";
import {
  carpetaPadre,
  esEjecutable,
  extension,
  formatBytes,
  migas,
  mimeVistaPrevia,
  nombreTipo,
  ordenarEntradas,
  unirRuta,
  type ColumnaArchivos,
  type OrdenArchivos,
} from "../logic";
import type { Carpeta, Entrada } from "../types";
import { IconoArchivo } from "./comun";
import { NombreModal } from "./NombreModal";
import { VistaPreviaArchivo } from "./VistaPreviaArchivo";

const COLUMNAS: { clave: ColumnaArchivos; nombre: string; clase: string }[] = [
  { clave: "nombre", nombre: "Nombre", clase: "" },
  { clave: "tipo", nombre: "Tipo", clase: "w-36" },
  { clave: "bytes", nombre: "Tamaño", clase: "w-24 text-right" },
  { clave: "modificado", nombre: "Modificado", clase: "w-40" },
];

const BOTON_MIGA = "max-w-56 truncate rounded px-1.5 py-0.5 hover:bg-zinc-100 dark:hover:bg-zinc-800";
const ACCION = "rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-800 dark:hover:bg-zinc-700 dark:hover:text-zinc-100";

export function Archivos({
  proyectoId,
  carpeta,
  ruta,
  archivo,
  onIr,
  onIndexado,
}: {
  proyectoId: number;
  carpeta: Carpeta;
  /** Subcarpeta abierta ("" = la del proyecto). */
  ruta: string;
  /** Archivo que hay que señalar al llegar desde el buscador. */
  archivo: string | null;
  onIr: (ruta: string) => void;
  onIndexado: () => void;
}) {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [entradas, setEntradas] = useState<Entrada[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [truncado, setTruncado] = useState(false);
  const [orden, setOrden] = useState<OrdenArchivos>({ columna: "nombre", desc: false });
  const [sel, setSel] = useState<string | null>(archivo);
  const [nombrar, setNombrar] = useState<{ entrada: Entrada | null } | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [copiando, setCopiando] = useState(false);
  /** Carpeta sobre la que hay archivos de Windows a punto de soltarse. */
  const [sobre, setSobre] = useState<string | null>(null);
  const caja = useRef<HTMLDivElement>(null);
  const tabla = useRef<HTMLTableSectionElement>(null);
  /** Fila que recibe el foco al acabar de leer la carpeta ("" = la primera). */
  const enfocar = useRef<string | null>(null);
  const { modo, ruta: raiz } = carpeta;
  const c = useMemo<Carpeta>(() => ({ modo, ruta: raiz }), [modo, raiz]);

  // Solo vale la última lectura: si cambias de carpeta, la anterior se descarta.
  const turno = useRef(0);
  const cargar = useCallback(async () => {
    const mio = ++turno.current;
    try {
      const l = await listarCarpeta(c, ruta);
      if (mio !== turno.current) return;
      setEntradas(l);
      setError(null);
    } catch (e) {
      if (mio !== turno.current) return;
      setEntradas(null);
      setError(mensajeError(e));
    }
  }, [c, ruta]);

  const avisarIndexado = useRef(onIndexado);
  avisarIndexado.current = onIndexado;
  const indexar = useCallback(
    () =>
      indexarProyecto(proyectoId, c)
        .then((r) => {
          setTruncado(r.truncado);
          avisarIndexado.current();
        })
        .catch((e) => console.warn("No se pudo indexar la carpeta:", e)),
    [proyectoId, c],
  );

  useEffect(() => {
    setEntradas(null);
    cargar();
    return () => {
      turno.current++;
    };
  }, [cargar]);
  useEffect(() => {
    indexar();
  }, [indexar]);
  // Al volver del Explorador o de otro programa puede haber cambios.
  useEffect(() => {
    window.addEventListener("focus", cargar);
    return () => window.removeEventListener("focus", cargar);
  }, [cargar]);
  useEffect(() => setSel(archivo), [archivo, ruta]);

  const lista = useMemo(() => ordenarEntradas(entradas ?? [], orden), [entradas, orden]);
  const elegida = lista.find((e) => e.nombre === sel) ?? null;
  const porEnsenar = !!archivo && elegida?.nombre === archivo;
  useEffect(() => {
    if (porEnsenar) tabla.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "center" });
  }, [porEnsenar]);

  useEffect(() => {
    if (!entradas || enfocar.current === null) return;
    const i = Math.max(0, lista.findIndex((e) => e.nombre === enfocar.current));
    enfocar.current = null;
    (tabla.current?.querySelectorAll<HTMLElement>("tr")[i] ?? caja.current)?.focus();
  }, [entradas]); // eslint-disable-line react-hooks/exhaustive-deps

  const hacer = async (f: () => Promise<unknown>) => {
    try {
      await f();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };
  const trasCambio = async () => {
    await cargar();
    indexar();
  };

  const copiar = async (origenes: string[], destino: string) => {
    if (!origenes.length) return;
    setCopiando(true);
    await hacer(async () => {
      const r = await copiarACarpeta(c, destino, origenes);
      if (r.copiados.length) {
        avisar(r.copiados.length === 1 ? `«${r.copiados[0]}» copiado` : `${r.copiados.length} elementos copiados`);
        if (destino === ruta) setSel(r.copiados[0]);
      }
      if (r.errores.length) avisar(`No se pudo copiar: ${r.errores.slice(0, 3).join(" · ")}${r.errores.length > 3 ? "…" : ""}`, "error");
    });
    setCopiando(false);
    await trasCambio();
  };
  const copiarRef = useRef(copiar);
  copiarRef.current = copiar;

  const disponible = entradas !== null;
  useEffect(() => {
    if (!disponible) return;
    /** Carpeta bajo el puntero, o la que está abierta. */
    const destinoEn = (p: { x: number; y: number }) => {
      const k = window.devicePixelRatio;
      const fila = document.elementFromPoint(p.x / k, p.y / k)?.closest<HTMLElement>("[data-carpeta]");
      return fila ? unirRuta(ruta, fila.dataset.carpeta!) : ruta;
    };
    let fin = false;
    let dejar: (() => void) | undefined;
    getCurrentWebview()
      .onDragDropEvent(({ payload: p }) => {
        if (fin) return;
        if (p.type === "leave" || hayModalAbierto()) setSobre(null);
        else if (p.type === "drop") {
          setSobre(null);
          copiarRef.current(p.paths, destinoEn(p.position));
        } else setSobre(destinoEn(p.position));
      })
      .then((f) => {
        if (fin) f();
        else dejar = f;
      })
      .catch((e) => console.error("No se pueden recibir archivos arrastrados:", e));
    return () => {
      fin = true;
      dejar?.();
    };
  }, [disponible, ruta]);

  const anadir = () =>
    hacer(async () => {
      const r = await open({ multiple: true, title: "Archivos para copiar en el proyecto" });
      if (r) await copiar(r, ruta);
    });

  const abrir = async (e: Entrada) => {
    if (e.carpeta) return onIr(unirRuta(ruta, e.nombre));
    if (
      esEjecutable(e.nombre) &&
      !(await confirmar({
        titulo: "Abrir un programa",
        mensaje: `Windows puede ejecutar «${e.nombre}» en lugar de enseñarlo, porque es un .${extension(e.nombre)}. Ábrelo solo si sabes de dónde viene.`,
        confirmar: "Abrir",
      }))
    )
      return;
    hacer(() => abrirArchivo(c, unirRuta(ruta, e.nombre)));
  };

  const borrar = async (e: Entrada) => {
    const que = e.carpeta ? `la carpeta «${e.nombre}» y todo lo que contiene` : `«${e.nombre}»`;
    if (!(await confirmar({ titulo: "Borrar", mensaje: `¿Enviar ${que} a la Papelera de Windows?`, confirmar: "Borrar", peligro: true }))) return;
    if (
      modo === "externa" &&
      !(await confirmar({
        titulo: e.carpeta ? "Es tu carpeta original" : "Es tu archivo original",
        mensaje: (
          <>
            La carpeta del proyecto está vinculada: no es una copia. Vas a borrar el original:
            <span className="mt-2 block break-all font-mono text-xs">{[raiz, ...unirRuta(ruta, e.nombre).split("/")].join("\\")}</span>
          </>
        ),
        confirmar: "Borrar el original",
        peligro: true,
      }))
    )
      return;
    const i = lista.indexOf(e);
    await hacer(async () => {
      await enviarAPapelera(c, unirRuta(ruta, e.nombre));
      enfocar.current = (lista[i + 1] ?? lista[i - 1])?.nombre ?? "";
    });
    trasCambio();
  };

  const verPrevia = (e: Entrada) => {
    if (!e.carpeta && mimeVistaPrevia(e.nombre)) setPrevia(e.nombre);
  };

  const tecla = (ev: KeyboardEvent) => {
    if (ev.ctrlKey || ev.altKey || (ev.target as HTMLElement).closest("button")) return;
    const i = elegida ? lista.indexOf(elegida) : -1;
    const mover = (n: number) => {
      if (!lista.length) return;
      const j = Math.max(0, Math.min(lista.length - 1, n));
      setSel(lista[j].nombre);
      tabla.current?.querySelectorAll<HTMLElement>("tr")[j]?.focus();
    };
    const acciones: Record<string, (() => unknown) | undefined> = {
      ArrowDown: () => mover(i + 1),
      ArrowUp: () => mover(i - 1),
      Home: () => mover(0),
      End: () => mover(lista.length - 1),
      Backspace: ruta
        ? () => {
            enfocar.current = ruta.split("/").pop()!;
            onIr(carpetaPadre(ruta));
          }
        : undefined,
      Enter: elegida
        ? () => {
            if (elegida.carpeta) enfocar.current = "";
            abrir(elegida);
          }
        : undefined,
      " ": elegida ? () => verPrevia(elegida) : undefined,
      F2: elegida ? () => setNombrar({ entrada: elegida }) : undefined,
      Delete: elegida ? () => borrar(elegida) : undefined,
    };
    const accion = acciones[ev.key];
    if (!accion) return;
    ev.preventDefault();
    accion();
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Carpeta" className="flex min-w-0 flex-wrap items-center text-sm">
          <button type="button" onClick={() => onIr("")} className={`${BOTON_MIGA} ${ruta ? "text-zinc-500" : "font-medium"}`}>
            Carpeta del proyecto
          </button>
          {migas(ruta).map((m) => (
            <span key={m.ruta} className="flex min-w-0 items-center">
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
              <button type="button" onClick={() => onIr(m.ruta)} className={`${BOTON_MIGA} ${m.ruta === ruta ? "font-medium" : "text-zinc-500"}`}>
                {m.nombre}
              </button>
            </span>
          ))}
        </nav>
        {disponible && (
          <div className="flex flex-wrap gap-2">
            <Button
              tamano="sm"
              icono={FolderOpen}
              onClick={() => hacer(() => (elegida ? mostrarEnExplorador(c, unirRuta(ruta, elegida.nombre)) : abrirArchivo(c, ruta)))}
            >
              Mostrar en el Explorador
            </Button>
            <Button tamano="sm" icono={FolderPlus} onClick={() => setNombrar({ entrada: null })}>
              Nueva carpeta
            </Button>
            <Button tamano="sm" variante="primario" icono={Upload} onClick={anadir} disabled={copiando}>
              {copiando ? "Copiando…" : "Añadir archivos…"}
            </Button>
          </div>
        )}
      </div>

      <div ref={caja} tabIndex={-1} onKeyDown={tecla} className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-marca-500">
        <Card className={`overflow-x-auto !p-0 ${sobre === ruta ? "!border-marca-500 ring-2 ring-marca-500/40" : ""}`}>
          {error ? (
            <div className="px-4 py-12 text-center text-sm text-zinc-500">
              <p>{error}</p>
              {ruta && (
                <Button tamano="sm" className="mt-3" onClick={() => onIr("")}>
                  Ir a la carpeta del proyecto
                </Button>
              )}
            </div>
          ) : !entradas ? (
            <p className="px-4 py-12 text-center text-sm text-zinc-500">Leyendo la carpeta…</p>
          ) : lista.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
              <Upload className="h-8 w-8 text-zinc-400" />
              <p className="font-medium">Arrastra aquí tus archivos</p>
              <p className="text-sm text-zinc-500">Se copian a esta carpeta. Los originales se quedan donde están.</p>
            </div>
          ) : (
            <table className="w-full min-w-[640px] table-fixed text-sm">
              <thead className="border-b border-zinc-200 text-left text-xs text-zinc-500 dark:border-zinc-800">
                <tr>
                  {COLUMNAS.map(({ clave, nombre, clase }) => {
                    const activa = orden.columna === clave;
                    return (
                      <th key={clave} aria-sort={activa ? (orden.desc ? "descending" : "ascending") : undefined} className={`px-3 py-2 font-medium ${clase}`}>
                        <button
                          type="button"
                          onClick={() => setOrden({ columna: clave, desc: activa && !orden.desc })}
                          className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                        >
                          {nombre}
                          {activa && (orden.desc ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
                        </button>
                      </th>
                    );
                  })}
                  <th className="w-28">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody ref={tabla}>
                {lista.map((e, i) => (
                  <tr
                    key={e.nombre}
                    data-carpeta={e.carpeta ? e.nombre : undefined}
                    tabIndex={elegida ? (elegida === e ? 0 : -1) : i === 0 ? 0 : -1}
                    aria-selected={elegida === e}
                    onFocus={() => setSel(e.nombre)}
                    onClick={() => setSel(e.nombre)}
                    onDoubleClick={() => abrir(e)}
                    className={`group cursor-default select-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-marca-500 ${
                      e.carpeta && sobre === unirRuta(ruta, e.nombre)
                        ? "bg-marca-100 dark:bg-marca-500/30"
                        : elegida === e
                          ? "bg-marca-50 dark:bg-marca-500/15"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                    }`}
                  >
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-2" title={e.nombre}>
                        <IconoArchivo entrada={e} />
                        <span className="truncate">{e.nombre}</span>
                      </span>
                    </td>
                    <td className="truncate px-3 py-2 text-zinc-500">{nombreTipo(e)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-zinc-500">{!e.carpeta && formatBytes(e.bytes)}</td>
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums text-zinc-500">
                      {e.modificado !== null && formatFechaHora(fechaHoraLocal(new Date(e.modificado)))}
                    </td>
                    <td className="px-3 py-1 text-right" onDoubleClick={(ev) => ev.stopPropagation()}>
                      <span className={`inline-flex ${elegida === e ? "" : "opacity-0 group-hover:opacity-100"}`}>
                        {!e.carpeta && mimeVistaPrevia(e.nombre) && (
                          <button type="button" tabIndex={-1} className={ACCION} onClick={() => verPrevia(e)} title="Vista previa (Espacio)" aria-label={`Vista previa de ${e.nombre}`}>
                            <Eye className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          tabIndex={-1}
                          className={ACCION}
                          onClick={() => setNombrar({ entrada: e })}
                          title="Cambiar nombre (F2)"
                          aria-label={`Cambiar nombre de ${e.nombre}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" tabIndex={-1} className={`${ACCION} hover:!text-red-600`} onClick={() => borrar(e)} title="Borrar (Supr)" aria-label={`Borrar ${e.nombre}`}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
      {disponible && lista.length > 0 && (
        <p className="mt-2 text-xs text-zinc-500">
          Arrastra archivos desde Windows para copiarlos aquí o en una subcarpeta. Doble clic abre con su programa.
          {truncado && " Hay más de 20.000 archivos: el buscador solo encuentra los primeros."}
        </p>
      )}

      {nombrar && (
        <NombreModal
          inicial={nombrar.entrada}
          onCerrar={() => setNombrar(null)}
          onGuardar={async (nombre) => {
            if (nombrar.entrada) await renombrarArchivo(c, unirRuta(ruta, nombrar.entrada.nombre), nombre);
            else await nuevaCarpeta(c, ruta, nombre);
            setNombrar(null);
            enfocar.current = nombre;
            await trasCambio();
          }}
        />
      )}
      {previa && (
        <VistaPreviaArchivo
          carpeta={c}
          ruta={ruta}
          nombre={previa}
          onCerrar={() => setPrevia(null)}
          onAbrir={() => hacer(() => abrirArchivo(c, unirRuta(ruta, previa)))}
        />
      )}
    </>
  );
}
