import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CircleCheck, CornerDownLeft, File, FileLock, FileText, Receipt, FolderKanban, Search, UserRound, type LucideIcon } from "lucide-react";
import { createPortal } from "react-dom";
import { SECCIONES } from "./layout/Sidebar";
import { listarClientes } from "../features/clientes/api";
import { filtrarClientes } from "../features/clientes/logic";
import { FILTROS_VACIOS, type Cliente } from "../features/clientes/types";
import { ESTADOS_CLIENTE, etiqueta } from "../types";
import { normalizarTexto } from "../lib/validacion";
import { formatFecha } from "../lib/format";
import { nombreMes } from "../lib/fechas";
import { buscarArchivos, indexarTodos, listarProyectos } from "../features/proyectos/api";
import { carpetaPadre, leerLista } from "../features/proyectos/logic";
import { ESTADOS_PROYECTO, type ArchivoEncontrado, type ProyectoConCuentas } from "../features/proyectos/types";
import { listarDocumentos } from "../features/documentos/api";
import { FILTROS_DOCUMENTO, filtrarDocumentos } from "../features/documentos/logic";
import type { DocumentoListado } from "../features/documentos/types";
import { listarTareas } from "../features/tareas/api";
import type { Tarea } from "../features/tareas/types";
import { listarPresupuestos } from "../features/presupuestos/api";
import { ESTADOS_PRESUPUESTO, type PresupuestoListado } from "../features/presupuestos/types";
import { listarFacturas } from "../features/facturas/api";
import { ESTADOS_FACTURA, type FacturaListado } from "../features/facturas/types";

interface Resultado {
  clave: string;
  grupo: string;
  titulo: string;
  detalle?: string;
  icono: LucideIcon;
  ir: string;
}

/** Buscador de toda la app (Ctrl+K). Cada fase añade sus fuentes aquí. */
export function BuscadorGlobal({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const navigate = useNavigate();
  const [texto, setTexto] = useState("");
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [tareas, setTareas] = useState<Tarea[]>([]);
  const [proyectos, setProyectos] = useState<ProyectoConCuentas[]>([]);
  const [presupuestos, setPresupuestos] = useState<PresupuestoListado[]>([]);
  const [facturas, setFacturas] = useState<FacturaListado[]>([]);
  const [documentos, setDocumentos] = useState<DocumentoListado[]>([]);
  const [archivos, setArchivos] = useState<ArchivoEncontrado[]>([]);
  const [activo, setActivo] = useState(0);
  const lista = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!abierto) return;
    setTexto("");
    setActivo(0);
    listarClientes().then(setClientes).catch(() => setClientes([]));
    listarTareas().then(setTareas).catch(() => setTareas([]));
    listarProyectos().then(setProyectos).catch(() => setProyectos([]));
    listarPresupuestos().then(setPresupuestos).catch(() => setPresupuestos([]));
    listarFacturas().then(setFacturas).catch(() => setFacturas([]));
    listarDocumentos().then(setDocumentos).catch(() => setDocumentos([]));
    indexarTodos().catch(() => {});
  }, [abierto]);

  // Los archivos pueden ser miles: se buscan en la base de datos, no en memoria.
  useEffect(() => {
    let vigente = true;
    const t = setTimeout(
      () =>
        (abierto && texto.trim().length > 1 ? buscarArchivos(texto) : Promise.resolve([]))
          .catch(() => [])
          .then((r) => vigente && setArchivos(r)),
      120,
    );
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [abierto, texto]);

  const resultados = useMemo<Resultado[]>(() => {
    const t = normalizarTexto(texto);
    const secciones = SECCIONES.filter((s) => !t || normalizarTexto(s.nombre).includes(t)).map((s) => ({
      clave: `s${s.ruta}`,
      grupo: "Ir a",
      titulo: s.nombre,
      icono: s.icono,
      ir: s.ruta,
    }));
    const cli = t
      ? filtrarClientes(clientes, { ...FILTROS_VACIOS, texto, archivados: true })
          .slice(0, 8)
          .map((c) => ({
            clave: `c${c.id}`,
            grupo: "Clientes",
            titulo: c.nombre_negocio,
            detalle: [etiqueta(ESTADOS_CLIENTE, c.estado), c.zona, c.archivado ? "archivado" : null]
              .filter(Boolean)
              .join(" · "),
            icono: UserRound,
            ir: `/clientes/${c.id}`,
          }))
      : [];
    const palabras = t.split(/\s+/).filter(Boolean);
    const coincide = (s: string) => {
      const n = normalizarTexto(s);
      return palabras.every((p) => n.includes(p));
    };
    const tar = t
      ? tareas
          .filter((x) => coincide(x.titulo))
          .sort((a, b) => Number(a.estado === "hecha") - Number(b.estado === "hecha"))
          .slice(0, 8)
          .map((x) => ({
            clave: `t${x.id}`,
            grupo: "Tareas",
            titulo: x.titulo,
            detalle: [
              x.proyecto_nombre,
              x.fecha_limite ? formatFecha(x.fecha_limite) : x.mes ? nombreMes(x.mes) : null,
              x.estado === "hecha" ? "hecha" : null,
            ]
              .filter(Boolean)
              .join(" · "),
            icono: CircleCheck,
            ir: `/tareas?tarea=${x.id}`,
          }))
      : [];
    const pro = t
      ? proyectos
          .filter((p) => coincide([p.nombre, ...leerLista(p.etiquetas)].join(" ")))
          .slice(0, 5)
          .map((p) => ({
            clave: `p${p.id}`,
            grupo: "Proyectos",
            titulo: p.nombre,
            detalle: [p.cliente_nombre, etiqueta(ESTADOS_PROYECTO, p.estado)].filter(Boolean).join(" · "),
            icono: FolderKanban,
            ir: `/proyectos/${p.id}`,
          }))
      : [];
    const pre = t
      ? presupuestos
          .filter((p) => coincide(`${p.numero} ${p.cliente_nombre}`))
          .slice(0, 6)
          .map((p) => ({
            clave: `q${p.id}`,
            grupo: "Presupuestos",
            titulo: `${p.numero} · ${p.cliente_nombre}`,
            detalle: [formatFecha(p.fecha), etiqueta(ESTADOS_PRESUPUESTO, p.estado)].join(" · "),
            icono: FileText,
            ir: `/presupuestos/${p.id}`,
          }))
      : [];
    const fac = t
      ? facturas
          .filter((f) => coincide(`${f.numero ?? "borrador"} ${f.cliente_nombre} ${f.concepto ?? ""}`))
          .slice(0, 6)
          .map((f) => ({
            clave: `f${f.id}`,
            grupo: "Facturas",
            titulo: `${f.numero ?? "Borrador"} · ${f.cliente_nombre}`,
            detalle: [formatFecha(f.fecha), etiqueta(ESTADOS_FACTURA, f.estado)].join(" · "),
            icono: Receipt,
            ir: `/facturas?factura=${f.id}`,
          }))
      : [];
    const doc = t
      ? filtrarDocumentos(documentos, { ...FILTROS_DOCUMENTO, texto })
          .slice(0, 6)
          .map((d) => ({
            clave: `d${d.id}`,
            grupo: "Documentos",
            titulo: d.titulo,
            detalle: [d.categoria, formatFecha(d.fecha_documento)].join(" · "),
            icono: FileLock,
            ir: `/documentos?doc=${d.id}`,
          }))
      : [];
    const arc = t
      ? archivos.map((a) => ({
          clave: `a${a.proyecto_id}/${a.ruta_relativa}`,
          grupo: "Archivos",
          titulo: a.nombre,
          detalle: [a.proyecto_nombre, carpetaPadre(a.ruta_relativa)].filter(Boolean).join(" · "),
          icono: File,
          ir: `/proyectos/${a.proyecto_id}?${new URLSearchParams({ ver: "archivos", ruta: carpetaPadre(a.ruta_relativa), archivo: a.nombre })}`,
        }))
      : [];
    return [...cli, ...pro, ...pre, ...fac, ...doc, ...tar, ...arc, ...secciones];
  }, [texto, clientes, tareas, proyectos, presupuestos, facturas, documentos, archivos]);

  useEffect(() => setActivo(0), [texto]);
  useEffect(() => {
    lista.current?.querySelector(`[data-indice="${activo}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activo]);

  if (!abierto) return null;

  const elegir = (r: Resultado | undefined) => {
    if (!r) return;
    onCerrar();
    navigate(r.ir);
  };

  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActivo((a) => Math.min(a + 1, resultados.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActivo((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      elegir(resultados[activo]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onCerrar();
    }
  };

  let grupoAnterior = "";

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-zinc-950/50 p-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}
    >
      <div
        role="dialog"
        aria-label="Buscar"
        className="w-full max-w-xl overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex items-center gap-3 border-b border-zinc-200 px-4 dark:border-zinc-800">
          <Search className="h-4 w-4 text-zinc-400" />
          <input
            autoFocus
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={tecla}
            placeholder="Buscar clientes, proyectos, presupuestos, facturas, documentos…"
            className="w-full bg-transparent py-3.5 text-sm outline-none placeholder:text-zinc-400"
          />
          <kbd className="rounded border border-zinc-300 px-1.5 text-[10px] text-zinc-500 dark:border-zinc-700">Esc</kbd>
        </div>
        <ul ref={lista} className="max-h-[50vh] overflow-y-auto p-2">
          {resultados.length === 0 && <li className="px-3 py-6 text-center text-sm text-zinc-500">Sin resultados</li>}
          {resultados.map((r, i) => {
            const cabecera = r.grupo !== grupoAnterior ? r.grupo : null;
            grupoAnterior = r.grupo;
            const Icono = r.icono;
            return (
              <li key={r.clave}>
                {cabecera && (
                  <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                    {cabecera}
                  </p>
                )}
                <button
                  type="button"
                  data-indice={i}
                  onMouseMove={() => setActivo(i)}
                  onClick={() => elegir(r)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm ${
                    i === activo ? "bg-marca-50 text-marca-700 dark:bg-marca-500/15 dark:text-marca-100" : ""
                  }`}
                >
                  <Icono className="h-4 w-4 shrink-0 opacity-70" />
                  <span className="flex-1 truncate">
                    {r.titulo}
                    {r.detalle && <span className="ml-2 text-xs text-zinc-500">{r.detalle}</span>}
                  </span>
                  {i === activo && <CornerDownLeft className="h-3.5 w-3.5 opacity-60" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
