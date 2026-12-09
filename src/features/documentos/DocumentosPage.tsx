import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarClock, Files, LayoutGrid, List, Lock, Search, Settings2, Upload, type LucideIcon } from "lucide-react";
import { Button, Card, Input, PageHeader, Select, mensajeError, useAviso } from "../../components/ui";
import { useAtajoNuevo } from "../../lib/atajos";
import { formatFecha, hoyISO } from "../../lib/format";
import { useSoltarArchivos } from "../../lib/soltar";
import { notaCopias as textoCopias } from "../ajustes/copias";
import { leerConfigCopias } from "../ajustes/copiasApi";
import { Etiquetas, IconoArchivo } from "../proyectos/components/comun";
import { formatBytes, leerLista } from "../proyectos/logic";
import { leerCategorias, listarDocumentos } from "./api";
import { CategoriasModal } from "./components/CategoriasModal";
import { Caducidad, elegirDocumentos, Miniatura } from "./components/comun";
import { FichaDocumento } from "./components/FichaDocumento";
import { SubirDocumentos } from "./components/SubirDocumentos";
import { FILTROS_DOCUMENTO, filtrarDocumentos, ordenarDocumentos, queCaducan, todasLasCategorias, type FiltrosDocumento, type OrdenDocumentos } from "./logic";
import type { DocumentoListado } from "./types";

type Vista = "rejilla" | "lista";

/** Se conservan al salir y volver, hasta cerrar la app. */
let filtrosMemoria = FILTROS_DOCUMENTO;

export function DocumentosPage() {
  const avisar = useAviso();
  const [params, setParams] = useSearchParams();
  const [docs, setDocs] = useState<DocumentoListado[] | null>(null);
  const [guardadas, setGuardadas] = useState<string[]>([]);
  const [filtros, setFiltrosState] = useState(filtrosMemoria);
  const [orden, setOrden] = useState<OrdenDocumentos>("recientes");
  const [vista, setVistaState] = useState<Vista>(localStorage.getItem("documentos.vista") === "lista" ? "lista" : "rejilla");
  const [subir, setSubir] = useState<string[] | null>(null);
  const [editarCategorias, setEditarCategorias] = useState(false);
  const [sobre, setSobre] = useState(false);
  const [notaCopias, setNotaCopias] = useState("");
  const caducan = params.get("ver") === "caducan";
  const hoy = hoyISO();

  const cargar = useCallback(async () => {
    try {
      const [d, c] = await Promise.all([listarDocumentos(), leerCategorias()]);
      setDocs(d);
      setGuardadas(c);
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  }, [avisar]);
  useEffect(() => {
    cargar();
  }, [cargar]);
  useEffect(() => {
    leerConfigCopias()
      .then((c) => setNotaCopias(textoCopias(c)))
      .catch(() => {});
  }, []);

  const setFiltros = (c: Partial<FiltrosDocumento>) => setFiltrosState((f) => (filtrosMemoria = { ...f, ...c }));
  const setVista = (v: Vista) => {
    localStorage.setItem("documentos.vista", v);
    setVistaState(v);
  };
  /** `null` cierra la ficha. Conserva el resto de la dirección. */
  const verDocumento = (id: number | null) =>
    setParams(
      (p) => {
        if (id) p.set("doc", String(id));
        else p.delete("doc");
        return p;
      },
      { replace: true },
    );
  const verCategoria = (categoria: string) => {
    setFiltros({ categoria });
    setParams({}, { replace: true });
  };

  const elegir = () =>
    elegirDocumentos()
      .then(setSubir)
      .catch((e) => avisar(mensajeError(e), "error"));
  useAtajoNuevo(elegir);
  useSoltarArchivos({ activo: docs !== null, onSobre: (bajo) => setSobre(bajo !== null), onSoltar: setSubir });

  const lista = useMemo(() => docs ?? [], [docs]);
  const porCaducar = useMemo(() => queCaducan(lista, hoy), [lista, hoy]);
  const cuantos = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of lista) m.set(d.categoria, (m.get(d.categoria) ?? 0) + 1);
    return m;
  }, [lista]);
  const visibles = useMemo(
    () =>
      caducan
        ? filtrarDocumentos(porCaducar, { ...filtros, categoria: "" })
        : ordenarDocumentos(filtrarDocumentos(lista, filtros), orden),
    [caducan, porCaducar, lista, filtros, orden],
  );
  const categorias = todasLasCategorias(guardadas, lista);
  const anios = [...new Set(lista.map((d) => d.fecha_documento.slice(0, 4)))].sort().reverse();
  const deClientes = new Map(lista.flatMap((d) => (d.cliente_id ? [[d.cliente_id, d.cliente_nombre ?? ""] as const] : [])));
  const deProyectos = new Map(lista.flatMap((d) => (d.proyecto_id ? [[d.proyecto_id, d.proyecto_nombre ?? ""] as const] : [])));
  const abierto = lista.find((d) => d.id === Number(params.get("doc")));
  const filtrado = !!(filtros.texto || filtros.anio || filtros.cliente || filtros.proyecto);

  const entrada = (nombre: string, n: number, activa: boolean, onClick: () => void, Icono?: LucideIcon) => (
    <li key={nombre}>
      <button
        type="button"
        aria-current={activa || undefined}
        onClick={onClick}
        className={`flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm ${
          activa
            ? "bg-marca-50 font-medium text-marca-700 dark:bg-marca-500/15 dark:text-marca-100"
            : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
        }`}
      >
        {Icono && <Icono className="h-4 w-4 shrink-0" />}
        <span className="min-w-0 flex-1 truncate">{nombre}</span>
        <span className="text-xs tabular-nums opacity-60">{n || ""}</span>
      </button>
    </li>
  );

  return (
    <>
      <PageHeader
        titulo="Documentos"
        descripcion="Contratos, impuestos, seguros y otros papeles, con aviso de lo que caduca."
        acciones={
          <Button variante="primario" icono={Upload} onClick={elegir} title="Ctrl+N" className="whitespace-nowrap">
            Guardar documentos…
          </Button>
        }
      />

      <div className="flex gap-6">
        <aside className="w-40 shrink-0 lg:w-48">
          <nav aria-label="Categorías">
            <ul className="space-y-0.5">
              {entrada("Todos", lista.length, !caducan && !filtros.categoria, () => verCategoria(""), Files)}
              {(porCaducar.length > 0 || caducan) &&
                entrada("Caducan", porCaducar.length, caducan, () => setParams({ ver: "caducan" }, { replace: true }), CalendarClock)}
              <li aria-hidden className="!my-2 border-t border-zinc-200 dark:border-zinc-800" />
              {categorias.map((c) => entrada(c, cuantos.get(c) ?? 0, !caducan && filtros.categoria === c, () => verCategoria(c)))}
            </ul>
          </nav>
          <Button tamano="sm" variante="fantasma" icono={Settings2} className="mt-2" onClick={() => setEditarCategorias(true)} disabled={!docs}>
            Editar categorías
          </Button>
        </aside>

        <div className="min-w-0 flex-1">
          {lista.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <div className="relative min-w-48 flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
                <Input
                  value={filtros.texto}
                  onChange={(e) => setFiltros({ texto: e.target.value })}
                  placeholder="Título, etiqueta, nota o archivo…"
                  aria-label="Buscar documentos"
                  className="!pl-9"
                />
              </div>
              {(anios.length > 1 || filtros.anio) && (
                <Select aria-label="Año" value={filtros.anio} onChange={(e) => setFiltros({ anio: e.target.value })} className="w-auto">
                  <option value="">Todos los años</option>
                  {anios.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </Select>
              )}
              {(deClientes.size > 0 || filtros.cliente) && (
                <Select aria-label="Cliente" value={filtros.cliente ?? ""} onChange={(e) => setFiltros({ cliente: Number(e.target.value) || null })} className="w-auto max-w-44">
                  <option value="">Todos los clientes</option>
                  {[...deClientes].map(([id, nombre]) => (
                    <option key={id} value={id}>
                      {nombre}
                    </option>
                  ))}
                </Select>
              )}
              {(deProyectos.size > 0 || filtros.proyecto) && (
                <Select aria-label="Proyecto" value={filtros.proyecto ?? ""} onChange={(e) => setFiltros({ proyecto: Number(e.target.value) || null })} className="w-auto max-w-44">
                  <option value="">Todos los proyectos</option>
                  {[...deProyectos].map(([id, nombre]) => (
                    <option key={id} value={id}>
                      {nombre}
                    </option>
                  ))}
                </Select>
              )}
              {!caducan && (
                <Select aria-label="Orden" value={orden} onChange={(e) => setOrden(e.target.value as OrdenDocumentos)} className="w-auto">
                  <option value="recientes">Más recientes</option>
                  <option value="titulo">Por título</option>
                  <option value="caducidad">Por caducidad</option>
                </Select>
              )}
              <div className="flex rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-800" role="group" aria-label="Vista">
                {(
                  [
                    ["rejilla", "Rejilla", LayoutGrid],
                    ["lista", "Lista", List],
                  ] as const
                ).map(([v, nombre, Icono]) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={vista === v}
                    aria-label={nombre}
                    title={nombre}
                    onClick={() => setVista(v)}
                    className={`rounded-md p-1.5 ${vista === v ? "bg-white shadow-sm dark:bg-zinc-700" : "text-zinc-500"}`}
                  >
                    <Icono className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className={`rounded-xl ${sobre ? "ring-2 ring-marca-500 ring-offset-4 ring-offset-zinc-50 dark:ring-offset-zinc-950" : ""}`}>
            {!docs ? (
              <p className="text-sm text-zinc-500">Cargando…</p>
            ) : visibles.length > 0 ? (
              vista === "rejilla" ? (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
                  {visibles.map((d) => (
                    <li key={d.id}>
                      <Tarjeta d={d} conCategoria={caducan || !filtros.categoria} onAbrir={() => verDocumento(d.id)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Lista docs={visibles} onAbrir={verDocumento} />
              )
            ) : lista.length > 0 && filtrado ? (
              <div className="py-16 text-center text-sm text-zinc-500">
                <p>Ningún documento coincide.</p>
                <Button tamano="sm" className="mt-3" onClick={() => setFiltros({ ...FILTROS_DOCUMENTO, categoria: filtros.categoria })}>
                  Quitar filtros
                </Button>
              </div>
            ) : caducan ? (
              <p className="py-16 text-center text-sm text-zinc-500">Nada caduca en los próximos 30 días.</p>
            ) : (
              <Card className="flex flex-col items-center gap-2 py-16 text-center">
                <Upload className="h-8 w-8 text-zinc-400" />
                <p className="font-medium">Arrastra aquí tus archivos</p>
                <p className="max-w-md text-sm text-zinc-500">
                  Se guarda una copia{filtros.categoria && ` en «${filtros.categoria}»`}. Los originales se quedan donde están.
                </p>
              </Card>
            )}
          </div>

          <p className="mt-5 flex gap-2 text-xs text-zinc-500">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Tus documentos solo salen de este ordenador en las copias que tú configures. Aquí se guardan sin cifrar: quien use tu sesión de Windows
              puede abrirlos. {notaCopias}{" "}
              <Link to="/ajustes" className="text-marca-600 hover:underline dark:text-marca-300">
                Ajustes → Copias de seguridad
              </Link>
            </span>
          </p>
        </div>
      </div>

      {subir && (
        <SubirDocumentos
          rutas={subir}
          inicial={{ categoria: caducan ? undefined : filtros.categoria || undefined, cliente_id: filtros.cliente, proyecto_id: filtros.proyecto }}
          onGuardado={cargar}
          onCerrar={() => setSubir(null)}
        />
      )}
      {abierto && <FichaDocumento key={abierto.id} documento={abierto} onCambio={cargar} onCerrar={() => verDocumento(null)} />}
      {editarCategorias && (
        <CategoriasModal
          categorias={categorias}
          cuantos={cuantos}
          onCerrar={() => setEditarCategorias(false)}
          onGuardado={(filas) => {
            setEditarCategorias(false);
            // Si cambia el nombre de la que está abierta, sigue abierta; si se ha quitado, se ven todos.
            if (filtros.categoria) setFiltros({ categoria: filas.find((f) => f.antes === filtros.categoria)?.nombre.trim() ?? "" });
            cargar();
          }}
        />
      )}
    </>
  );
}

function Tarjeta({ d, conCategoria, onAbrir }: { d: DocumentoListado; conCategoria: boolean; onAbrir: () => void }) {
  return (
    <button
      type="button"
      onClick={onAbrir}
      className="flex h-full w-full flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white text-left shadow-sm transition hover:border-marca-400 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-marca-500"
    >
      <Miniatura documento={d} />
      <span className="flex w-full flex-1 flex-col gap-1 p-3">
        <span className="line-clamp-2 break-words text-sm font-medium">{d.titulo}</span>
        <span className="truncate text-xs text-zinc-500">{[conCategoria && d.categoria, formatFecha(d.fecha_documento)].filter(Boolean).join(" · ")}</span>
        {d.fecha_caducidad && (
          <span className="text-xs text-zinc-500">
            <Caducidad documento={d} prefijo="Caduca " />
          </span>
        )}
      </span>
    </button>
  );
}

function Lista({ docs, onAbrir }: { docs: DocumentoListado[]; onAbrir: (id: number) => void }) {
  return (
    <Card className="overflow-x-auto !p-0">
      <table className="w-full text-sm">
        <thead className="border-b border-zinc-200 text-left text-xs text-zinc-500 dark:border-zinc-800">
          <tr>
            {["Documento", "Categoría", "Fecha", "Caduca", "Tamaño"].map((t) => (
              <th key={t} className={`px-3 py-2.5 font-medium ${t === "Tamaño" ? "hidden text-right xl:table-cell" : ""}`}>
                {t}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {docs.map((d) => (
            <tr key={d.id} onClick={() => onAbrir(d.id)} className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
              <td className="max-w-64 px-3 py-2.5">
                <span className="flex items-center gap-2">
                  <IconoArchivo entrada={{ nombre: d.nombre_original, carpeta: false }} />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAbrir(d.id);
                    }}
                    className="truncate font-medium hover:underline"
                  >
                    {d.titulo}
                  </button>
                </span>
                <Etiquetas lista={leerLista(d.etiquetas)} />
              </td>
              <td className="max-w-32 truncate px-3 py-2.5 text-zinc-500 xl:max-w-none">{d.categoria}</td>
              <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-zinc-500">{formatFecha(d.fecha_documento)}</td>
              <td className="px-3 py-2.5 tabular-nums text-zinc-500">
                <Caducidad documento={d} />
              </td>
              <td className="hidden whitespace-nowrap px-3 py-2.5 text-right tabular-nums xl:table-cell text-zinc-500">{formatBytes(d.bytes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
