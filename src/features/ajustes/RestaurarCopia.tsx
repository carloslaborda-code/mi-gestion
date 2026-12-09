import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { ArchiveRestore } from "lucide-react";
import { Button, Field, Input, Modal, mensajeError, useAviso } from "../../components/ui";
import { formatFechaHora } from "../../lib/format";
import { formatBytes } from "../proyectos/logic";
import { EXTENSIONES_COPIA } from "./copias";
import { descartarCopia, restaurarCopia, revisarCopia, type ResumenCopia } from "./copiasApi";

const FILAS: [string, string][] = [
  ["clientes", "Clientes"],
  ["proyectos", "Proyectos"],
  ["tareas", "Tareas"],
  ["presupuestos", "Presupuestos"],
  ["facturas", "Facturas"],
  ["documentos", "Documentos"],
];

type Paso =
  | { en: "revisando" }
  | { en: "contrasena"; origen: string; error?: string; probando?: boolean }
  | { en: "lista"; resumen: ResumenCopia }
  | { en: "restaurando" }
  | { en: "hecha"; previa: string };

/** Botón y ventana para restaurar: elegir, contraseña si hace falta, comprobar, confirmar. */
export function RestaurarCopia({ disabled }: { disabled: boolean }) {
  const avisar = useAviso();
  const [paso, setPaso] = useState<Paso | null>(null);
  const [contrasena, setContrasena] = useState("");

  const elegir = async () => {
    try {
      const origen = await open({ title: "Copia que quieres restaurar", filters: [{ name: "Copias de Mi Gestión", extensions: EXTENSIONES_COPIA }] });
      if (typeof origen !== "string") return;
      setContrasena("");
      setPaso({ en: "revisando" });
      const r = await revisarCopia(origen);
      setPaso(r.estado === "lista" ? { en: "lista", resumen: r.resumen } : { en: "contrasena", origen });
    } catch (e) {
      setPaso(null);
      avisar(mensajeError(e), "error");
    }
  };

  const probar = async (origen: string) => {
    if (!contrasena) return setPaso({ en: "contrasena", origen, error: "Escribe la contraseña." });
    setPaso({ en: "contrasena", origen, probando: true });
    try {
      const r = await revisarCopia(origen, contrasena);
      if (r.estado === "lista") {
        setContrasena("");
        setPaso({ en: "lista", resumen: r.resumen });
      }
    } catch (e) {
      setPaso({ en: "contrasena", origen, error: mensajeError(e) });
    }
  };

  const restaurar = async (resumen: ResumenCopia) => {
    setPaso({ en: "restaurando" });
    try {
      setPaso({ en: "hecha", previa: await restaurarCopia() });
    } catch (e) {
      // La copia sigue revisada: se puede cerrar el programa que molesta y volver a intentarlo.
      setPaso({ en: "lista", resumen });
      avisar(mensajeError(e), "error");
    }
  };

  const cerrar = () => {
    if (!paso || paso.en === "revisando" || paso.en === "restaurando" || (paso.en === "contrasena" && paso.probando)) return;
    if (paso.en === "hecha") return window.location.reload();
    if (paso.en === "lista") descartarCopia().catch(() => {});
    setContrasena("");
    setPaso(null);
  };

  const pie =
    paso?.en === "lista" ? (
      <>
        <Button variante="fantasma" onClick={cerrar}>
          Cancelar
        </Button>
        <Button variante="peligro" onClick={() => restaurar(paso.resumen)}>
          Sustituir mis datos
        </Button>
      </>
    ) : paso?.en === "contrasena" ? (
      <>
        <Button variante="fantasma" onClick={cerrar} disabled={paso.probando}>
          Cancelar
        </Button>
        <Button variante="primario" type="submit" form="abrir-copia" disabled={paso.probando}>
          {paso.probando ? "Comprobando…" : "Abrir la copia"}
        </Button>
      </>
    ) : paso?.en === "hecha" ? (
      <Button variante="primario" onClick={cerrar} autoFocus>
        Recargar
      </Button>
    ) : undefined;

  return (
    <>
      <Button icono={ArchiveRestore} onClick={elegir} disabled={disabled || paso !== null}>
        Restaurar una copia…
      </Button>
      <Modal abierto={paso !== null} onCerrar={cerrar} titulo={paso?.en === "hecha" ? "Copia restaurada" : "Restaurar una copia"} pie={pie}>
        <div className="text-sm">
          {paso?.en === "revisando" && <p role="status">Comprobando la copia. Si es grande, puede tardar unos minutos…</p>}
          {paso?.en === "restaurando" && <p role="status">Guardando lo que tienes ahora y restaurando la copia. No cierres la app…</p>}
          {paso?.en === "contrasena" && (
            <form
              id="abrir-copia"
              onSubmit={(e) => {
                e.preventDefault();
                probar(paso.origen);
              }}
            >
              <Field etiqueta="Contraseña de la copia" error={paso.error} ayuda="La que tenías puesta cuando se hizo.">
                <Input
                  autoFocus
                  type="password"
                  autoComplete="off"
                  value={contrasena}
                  invalido={!!paso.error}
                  disabled={paso.probando}
                  onChange={(e) => setContrasena(e.target.value)}
                />
              </Field>
            </form>
          )}
          {paso?.en === "lista" && <Detalle r={paso.resumen} />}
          {paso?.en === "hecha" && (
            <p>
              Lo que tenías antes está en <span className="break-all font-mono text-xs">{paso.previa}</span>. Si te has equivocado de copia, restaura
              ese archivo. La app se recargará para mostrar los datos restaurados.
            </p>
          )}
        </div>
      </Modal>
    </>
  );
}

function Detalle({ r }: { r: ResumenCopia }) {
  const avisos = [
    !r.con_archivos && "Es una copia de la versión 1.0: solo trae datos. Los documentos e imágenes que tienes ahora no se tocan.",
    r.con_archivos && !r.completa && "No trae archivos de proyectos. Los que tienes ahora no se tocan.",
    r.sin_archivo > 0 && `${r.sin_archivo === 1 ? "Un documento tiene" : `${r.sin_archivo} documentos tienen`} su ficha en la copia, pero no el archivo.`,
    r.omitidos.length > 0 && `Al hacer la copia no se pudieron leer ${r.omitidos.length} archivos o enlaces: ${r.omitidos.slice(0, 5).join(", ")}${r.omitidos.length > 5 ? "…" : ""}`,
  ].filter((a): a is string => !!a);
  return (
    <div className="space-y-4">
      <p className="rounded-lg bg-red-50 px-3 py-2 text-red-800 dark:bg-red-500/10 dark:text-red-300">
        Restaurar <strong>sustituye tus datos{r.con_archivos && ", documentos e imágenes"}{r.completa && " y las carpetas de proyecto de la app"}</strong> por
        los de la copia. Antes se guarda una copia de lo que tienes ahora. Si algo falla, todo se queda como estaba.
      </p>
      <p className="text-zinc-500">
        {r.creada_en ? `Copia del ${formatFechaHora(r.creada_en)}` : "Copia"}, comprobada y sin daños. Contiene:
      </p>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-1">
        {FILAS.map(([t, nombre]) => (
          <li key={t} className="flex justify-between">
            <span>{nombre}</span>
            <span className="tabular-nums text-zinc-500">{r.filas[t] ?? 0}</span>
          </li>
        ))}
      </ul>
      {r.con_archivos && (
        <p>
          {r.archivos === 1 ? "1 archivo" : `${r.archivos} archivos`} · {formatBytes(r.bytes)}
        </p>
      )}
      {avisos.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs text-amber-700 dark:text-amber-300">
          {avisos.map((a) => (
            <li key={a} className="break-words">
              {a}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
