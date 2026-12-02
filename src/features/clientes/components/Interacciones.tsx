import { useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { Button, Card, Input, mensajeError, useAviso, useConfirmar } from "../../../components/ui";
import { ESTADOS_CLIENTE, TIPOS_INTERACCION, etiqueta, type TipoInteraccion } from "../../../types";
import { fechaHoraLocal, formatFechaHora } from "../../../lib/format";
import { borrarInteraccion, crearInteraccion } from "../api";
import type { Cliente, Interaccion } from "../types";
import { ICONO_INTERACCION } from "./comun";

/**
 * Historial de interacciones. Añadir una son 2 clics: elegir el tipo y
 * pulsar "Guardar" (el resumen es opcional; Enter también guarda).
 */
export function Interacciones({
  cliente,
  interacciones,
  onCambio,
}: {
  cliente: Cliente;
  interacciones: Interaccion[];
  onCambio: () => void;
}) {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [tipo, setTipo] = useState<TipoInteraccion | null>(null);
  const [resumen, setResumen] = useState("");
  const [resultado, setResultado] = useState("");
  const [fecha, setFecha] = useState("");
  const [pasarAContactado, setPasarAContactado] = useState(true);
  const [guardando, setGuardando] = useState(false);

  const empezar = (t: TipoInteraccion) => {
    setTipo(t);
    setResumen("");
    setResultado("");
    setFecha(fechaHoraLocal().replace(" ", "T"));
    setPasarAContactado(true);
  };

  const guardar = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!tipo) return;
    setGuardando(true);
    try {
      await crearInteraccion(
        {
          cliente_id: cliente.id,
          tipo,
          fecha: (fecha || fechaHoraLocal()).replace("T", " ").slice(0, 16),
          resumen: resumen.trim() || null,
          resultado: resultado.trim() || null,
        },
        cliente,
        pasarAContactado,
      );
      setTipo(null);
      avisar("Interacción registrada");
      onCambio();
    } catch (err) {
      avisar(mensajeError(err), "error");
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async (i: Interaccion) => {
    const ok = await confirmar({
      titulo: "Borrar interacción",
      mensaje: `¿Borrar la ${etiqueta(TIPOS_INTERACCION, i.tipo).toLowerCase()} del ${formatFechaHora(i.fecha)}?`,
      confirmar: "Borrar",
      peligro: true,
    });
    if (!ok) return;
    try {
      await borrarInteraccion(i.id);
      onCambio();
    } catch (err) {
      avisar(mensajeError(err), "error");
    }
  };

  return (
    <Card>
      <h2 className="mb-3 font-semibold">Interacciones</h2>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {TIPOS_INTERACCION.map((t) => {
          const Icono = ICONO_INTERACCION[t.valor];
          return (
            <button
              key={t.valor}
              type="button"
              onClick={() => empezar(t.valor)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                tipo === t.valor
                  ? "border-marca-500 bg-marca-50 text-marca-700 dark:bg-marca-500/15 dark:text-marca-100"
                  : "border-zinc-300 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
            >
              <Icono className="h-3.5 w-3.5" />
              {t.etiqueta}
            </button>
          );
        })}
      </div>

      {tipo && (
        <form
          onSubmit={guardar}
          className="mb-4 space-y-2 rounded-lg border border-marca-200 bg-marca-50/50 p-3 dark:border-marca-500/30 dark:bg-marca-500/5"
        >
          <Input autoFocus value={resumen} onChange={(e) => setResumen(e.target.value)} placeholder="Resumen (opcional)" />
          <div className="flex gap-2">
            <Input value={resultado} onChange={(e) => setResultado(e.target.value)} placeholder="Resultado (opcional)" />
            <Input
              type="datetime-local"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="w-56 shrink-0"
              aria-label="Fecha y hora"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            {cliente.estado === "por_contactar" ? (
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={pasarAContactado}
                  onChange={(e) => setPasarAContactado(e.target.checked)}
                  className="accent-marca-600"
                />
                Pasar a «Contactado»
              </label>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button tamano="sm" variante="fantasma" onClick={() => setTipo(null)}>
                Cancelar
              </Button>
              <Button tamano="sm" variante="primario" type="submit" disabled={guardando}>
                Guardar {etiqueta(TIPOS_INTERACCION, tipo).toLowerCase()}
              </Button>
            </div>
          </div>
        </form>
      )}

      {interacciones.length === 0 ? (
        <p className="py-4 text-center text-sm text-zinc-500">Aún no hay interacciones.</p>
      ) : (
        <ol className="relative space-y-4 border-l border-zinc-200 pl-5 dark:border-zinc-800">
          {interacciones.map((i) => {
            const Icono = ICONO_INTERACCION[i.tipo];
            return (
              <li key={i.id} className="group relative">
                <span className="absolute -left-[31px] flex h-5 w-5 items-center justify-center rounded-full border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
                  <Icono className="h-3 w-3 text-zinc-500" />
                </span>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm">
                      <span className="font-medium">{etiqueta(TIPOS_INTERACCION, i.tipo)}</span>
                      <span className="ml-2 text-xs text-zinc-500">{formatFechaHora(i.fecha)}</span>
                      {i.estado_cliente && (
                        <span className="ml-2 text-xs text-zinc-400">
                          (estaba en {etiqueta(ESTADOS_CLIENTE, i.estado_cliente)})
                        </span>
                      )}
                    </p>
                    {i.resumen && <p className="mt-0.5 text-sm text-zinc-700 dark:text-zinc-300">{i.resumen}</p>}
                    {i.resultado && <p className="mt-0.5 text-xs text-zinc-500">→ {i.resultado}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => borrar(i)}
                    className="rounded p-1 text-zinc-400 opacity-0 hover:text-red-600 group-hover:opacity-100"
                    aria-label="Borrar interacción"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
