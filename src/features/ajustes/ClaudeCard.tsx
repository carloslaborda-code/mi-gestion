import { useEffect, useState } from "react";
import { Bot, Copy, History, MessageSquareText, Plug, RefreshCw, Unplug } from "lucide-react";
import { Button, Card, mensajeError, useAviso, useConfirmar } from "../../components/ui";
import { formatFechaHora } from "../../lib/format";
import { FRASES_EJEMPLO, NOMBRES_HERRAMIENTA, comandoClaudeCode, comandoQuitarClaudeCode } from "./claude";
import {
  conectarClaudeDesktop,
  desconectarClaudeDesktop,
  estadoClaudeDesktop,
  guardarAjusteClaude,
  infoMcp,
  leerAjustesClaude,
  leerRegistro,
  type AjustesClaude,
  type EntradaRegistro,
  type EstadoClaudeDesktop,
  type InfoMcp,
} from "./claudeApi";

const PRIVACIDAD =
  "Lo que Claude consulte (nombres de clientes, importes, notas…) se envía a Anthropic para responderte. Solo cuando tú le escribes.";

const REINICIAR = "Cierra Claude Desktop del todo (también desde el icono junto al reloj) y vuelve a abrirlo.";

export function ClaudeCard() {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [ajustes, setAjustes] = useState<AjustesClaude | null>(null);
  const [info, setInfo] = useState<InfoMcp | null>(null);
  const [desktop, setDesktop] = useState<EstadoClaudeDesktop | null>(null);
  const [registro, setRegistro] = useState<EntradaRegistro[]>([]);
  const [ocupado, setOcupado] = useState(false);

  const cargar = async () => {
    try {
      setAjustes(await leerAjustesClaude());
      setRegistro(await leerRegistro());
      const i = await infoMcp();
      setInfo(i);
      setDesktop(await estadoClaudeDesktop(i));
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };
  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const trabajo = async (fn: () => Promise<void>) => {
    setOcupado(true);
    try {
      await fn();
    } catch (e) {
      avisar(mensajeError(e), "error");
    } finally {
      setOcupado(false);
      await cargar();
    }
  };

  const activar = async (si: boolean) => {
    if (si) {
      const ok = await confirmar({
        titulo: "Activar la conexión con Claude",
        mensaje: (
          <>
            <span className="block">{PRIVACIDAD}</span>
            <span className="mt-2 block">
              Claude podrá consultar y apuntar clientes, contactos, tareas, proyectos y presupuestos en borrador. No podrá borrar nada, ni emitir o
              cobrar facturas, ni enviar presupuestos, ni ver tus archivos, tus ajustes, tu NIF o tu IBAN. Todo lo que apunte queda en el registro.
            </span>
          </>
        ),
        confirmar: "Activar",
      });
      if (!ok) return;
    }
    trabajo(async () => {
      await guardarAjusteClaude("claude_activo", si);
      avisar(si ? "Conexión con Claude activada" : "Conexión con Claude desactivada");
    });
  };

  const compartirDocumentos = (si: boolean) =>
    trabajo(async () => {
      await guardarAjusteClaude("claude_documentos", si);
    });

  const conectarDesktop = () =>
    trabajo(async () => {
      if (!info) return;
      await conectarClaudeDesktop(info);
      await confirmar({ titulo: "Mi Gestión añadida a Claude Desktop", mensaje: `${REINICIAR} Luego prueba a escribirle: «¿Qué tengo esta semana?»`, confirmar: "Entendido", cancelar: "Cerrar" });
    });

  const desconectarDesktop = async () => {
    if (!info) return;
    const ok = await confirmar({
      titulo: "Desconectar de Claude Desktop",
      mensaje: `Se quita Mi Gestión de la configuración de Claude Desktop. Lo demás que tengas configurado se queda igual. ${REINICIAR}`,
      confirmar: "Desconectar",
    });
    if (ok)
      trabajo(async () => {
        await desconectarClaudeDesktop(info);
        avisar("Desconectado de Claude Desktop");
      });
  };

  const copiar = async (texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      avisar("Comando copiado");
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const activo = !!ajustes?.claude_activo;
  const comando = info ? comandoClaudeCode(info.nombre, info.ejecutable) : "";

  return (
    <Card className="md:col-span-2">
      <h2 className="mb-1 flex items-center gap-2 font-semibold">
        <Bot className="h-4 w-4" /> Conectar con Claude
      </h2>
      <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">
        Escríbele a Claude en lenguaje normal y que lo apunte aquí: contactos, tareas, presupuestos… Usa tu suscripción de Claude, sin claves ni pagos
        aparte. Claude habla con Mi Gestión dentro de tu ordenador, sin abrir nada a internet.
      </p>

      <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
        <section>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="h-4 w-4 accent-marca-600" checked={activo} disabled={!ajustes || ocupado} onChange={(e) => activar(e.target.checked)} />
            Activar la conexión con Claude
          </label>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{PRIVACIDAD}</p>
          <label className={`mt-3 flex items-start gap-2 text-sm ${activo ? "cursor-pointer" : "opacity-60"}`}>
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-marca-600"
              checked={!!ajustes?.claude_documentos}
              disabled={!activo || ocupado}
              onChange={(e) => compartirDocumentos(e.target.checked)}
            />
            <span>
              Compartir los documentos (solo título, categoría y caducidad)
              <span className="block text-xs text-zinc-500">Claude nunca abre los archivos: ni los documentos ni los de los proyectos.</span>
            </span>
          </label>
        </section>

        <section>
          <h3 className="mb-1 text-sm font-medium">Claude Desktop</h3>
          {!desktop ? null : !desktop.instalado ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Claude Desktop no está instalado en este ordenador. Puedes usar Claude Code (abajo).</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-zinc-500 dark:text-zinc-400">
                {desktop.estado === "conectado"
                  ? `Conectado. Si Claude no ve Mi Gestión: ${REINICIAR.charAt(0).toLowerCase()}${REINICIAR.slice(1)}`
                  : desktop.estado === "otra_ruta"
                    ? "Claude Desktop apunta a otra copia de Mi Gestión (por ejemplo, de antes de moverla). Actualízalo."
                    : "Añade Mi Gestión a su configuración (se guarda una copia del archivo antes de tocarlo)."}
              </p>
              <div className="flex flex-wrap gap-2">
                {desktop.estado === "conectado" ? (
                  <Button variante="fantasma" icono={Unplug} onClick={desconectarDesktop} disabled={ocupado}>
                    Desconectar
                  </Button>
                ) : (
                  <Button variante="primario" icono={desktop.estado === "otra_ruta" ? RefreshCw : Plug} onClick={conectarDesktop} disabled={ocupado || !info}>
                    {desktop.estado === "otra_ruta" ? "Actualizar la conexión" : "Conectar con Claude Desktop"}
                  </Button>
                )}
              </div>
            </>
          )}
        </section>

        <section>
          <h3 className="mb-1 text-sm font-medium">Claude Code</h3>
          <p className="mb-2 text-sm text-zinc-500 dark:text-zinc-400">Pega este comando en una terminal una vez:</p>
          <div className="flex items-start gap-2">
            <code className="flex-1 break-all rounded-lg bg-zinc-50 px-3 py-2 font-mono text-xs dark:bg-zinc-800/60">{comando}</code>
            <Button tamano="sm" icono={Copy} onClick={() => copiar(comando)} disabled={!info} aria-label="Copiar el comando">
              Copiar
            </Button>
          </div>
          {info && <p className="mt-2 break-all text-xs text-zinc-500">Para quitarlo: {comandoQuitarClaudeCode(info.nombre)}</p>}
        </section>

        <section>
          <h3 className="mb-1 flex items-center gap-1.5 text-sm font-medium">
            <MessageSquareText className="h-3.5 w-3.5" /> Para empezar, pídele por ejemplo
          </h3>
          <ul className="space-y-1 text-sm text-zinc-600 dark:text-zinc-300">
            {FRASES_EJEMPLO.map((f) => (
              <li key={f}>«{f}»</li>
            ))}
          </ul>
        </section>

        <section className="md:col-span-2">
          <h3 className="mb-1 flex items-center gap-1.5 text-sm font-medium">
            <History className="h-3.5 w-3.5" /> Lo que ha apuntado Claude
          </h3>
          {registro.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">Aún nada.</p>
          ) : (
            <ul className="max-h-64 divide-y divide-zinc-100 overflow-y-auto text-sm dark:divide-zinc-800">
              {registro.map((r) => (
                <li key={r.id} className="flex gap-3 py-1.5">
                  <span className="w-32 shrink-0 tabular-nums text-zinc-500">{formatFechaHora(r.fecha)}</span>
                  <span className="w-36 shrink-0 font-medium">{NOMBRES_HERRAMIENTA[r.herramienta] ?? r.herramienta}</span>
                  <span className="min-w-0 break-words">{r.resumen}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Card>
  );
}
