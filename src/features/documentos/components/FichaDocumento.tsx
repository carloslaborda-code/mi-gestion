import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, FolderOpen, Pencil, Trash2 } from "lucide-react";
import { Button, Modal, mensajeError, useAviso, useConfirmar } from "../../../components/ui";
import { formatFecha } from "../../../lib/format";
import { mostrarEnExplorador } from "../../proyectos/carpeta";
import { Etiquetas, IconoArchivo } from "../../proyectos/components/comun";
import { useAbrirArchivo } from "../../proyectos/components/useAbrirArchivo";
import { ContenidoArchivo } from "../../proyectos/components/VistaPreviaArchivo";
import { formatBytes, leerLista, mimeVistaPrevia } from "../../proyectos/logic";
import { actualizarDocumento, borrarDocumento } from "../api";
import { CARPETA_DOCUMENTOS, rutaEnCarpeta } from "../logic";
import type { DocumentoListado } from "../types";
import { Caducidad } from "./comun";
import { DocumentoFormModal } from "./DocumentoFormModal";

/** Vista previa y datos de un documento. */
export function FichaDocumento({ documento: d, onCambio, onCerrar }: { documento: DocumentoListado; onCambio: () => void; onCerrar: () => void }) {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const abrir = useAbrirArchivo();
  const [editar, setEditar] = useState(false);
  const ruta = rutaEnCarpeta(d);

  if (editar)
    return (
      <DocumentoFormModal
        titulo="Editar documento"
        inicial={{
          titulo: d.titulo,
          categoria: d.categoria,
          fecha_documento: d.fecha_documento,
          fecha_caducidad: d.fecha_caducidad,
          avisar_caducidad: !!d.avisar_caducidad,
          etiquetas: leerLista(d.etiquetas),
          cliente_id: d.cliente_id,
          proyecto_id: d.proyecto_id,
          notas: d.notas,
        }}
        onCerrar={() => setEditar(false)}
        onGuardar={async (datos) => {
          await actualizarDocumento(d.id, datos);
          onCambio();
          setEditar(false);
        }}
      />
    );

  const borrar = async () => {
    if (
      !(await confirmar({
        titulo: "Borrar documento",
        mensaje: `¿Borrar «${d.titulo}»? El archivo irá a la Papelera de Windows.`,
        confirmar: "Borrar",
        peligro: true,
      }))
    )
      return;
    try {
      await borrarDocumento(d);
      avisar("Documento borrado");
      onCerrar();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
    onCambio();
  };

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      titulo={d.titulo}
      ancho="xl"
      pie={
        <>
          <Button variante="fantasma" icono={Trash2} onClick={borrar} className="mr-auto hover:!text-red-600">
            Borrar
          </Button>
          <Button icono={FolderOpen} onClick={() => mostrarEnExplorador(CARPETA_DOCUMENTOS, ruta).catch((e) => avisar(mensajeError(e), "error"))}>
            Mostrar en el Explorador
          </Button>
          <Button icono={Pencil} onClick={() => setEditar(true)}>
            Editar
          </Button>
          <Button variante="primario" icono={ExternalLink} onClick={() => abrir(CARPETA_DOCUMENTOS, ruta)}>
            Abrir
          </Button>
        </>
      }
    >
      <div className="grid gap-5 md:grid-cols-3">
        <div className="min-w-0 md:col-span-2">
          {mimeVistaPrevia(ruta) ? (
            <ContenidoArchivo carpeta={CARPETA_DOCUMENTOS} ruta={ruta} />
          ) : (
            <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-lg bg-zinc-100 p-6 text-center text-sm text-zinc-500 dark:bg-zinc-800 [&_svg]:h-10 [&_svg]:w-10">
              <IconoArchivo entrada={{ nombre: d.nombre_original, carpeta: false }} />
              Este tipo de archivo no se ve aquí. Pulsa «Abrir» para verlo con su programa.
            </div>
          )}
        </div>
        <dl className="min-w-0 space-y-3 text-sm">
          <Dato nombre="Categoría">{d.categoria}</Dato>
          <Dato nombre="Fecha">{formatFecha(d.fecha_documento)}</Dato>
          <Dato nombre="Caduca">
            {d.fecha_caducidad && (
              <>
                <Caducidad documento={d} />
                {!d.avisar_caducidad && <span className="block text-xs text-zinc-500">Sin aviso en el Panel</span>}
              </>
            )}
          </Dato>
          <Dato nombre="Cliente">
            {d.cliente_id && (
              <Link to={`/clientes/${d.cliente_id}`} className="text-marca-600 hover:underline dark:text-marca-300">
                {d.cliente_nombre}
              </Link>
            )}
          </Dato>
          <Dato nombre="Proyecto">
            {d.proyecto_id && (
              <Link to={`/proyectos/${d.proyecto_id}`} className="text-marca-600 hover:underline dark:text-marca-300">
                {d.proyecto_nombre}
              </Link>
            )}
          </Dato>
          <Dato nombre="Etiquetas">{d.etiquetas !== "[]" && <Etiquetas lista={leerLista(d.etiquetas)} />}</Dato>
          <Dato nombre="Archivo original">
            {d.nombre_original} <span className="whitespace-nowrap text-zinc-500">({formatBytes(d.bytes)})</span>
          </Dato>
          {d.notas && <Dato nombre="Notas">{<span className="whitespace-pre-wrap">{d.notas}</span>}</Dato>}
        </dl>
      </div>
    </Modal>
  );
}

function Dato({ nombre, children }: { nombre: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <div>
      <dt className="text-xs text-zinc-500">{nombre}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}
