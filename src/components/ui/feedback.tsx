/**
 * Confirmaciones y avisos globales.
 *   const confirmar = useConfirmar();  if (await confirmar({...})) ...
 *   const avisar = useAviso();         avisar("Copiado");
 */
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CircleAlert, CircleCheck } from "lucide-react";
import { Button } from "./Button";
import { Modal } from "./Modal";

interface OpcionesConfirmar {
  titulo: string;
  mensaje: ReactNode;
  confirmar?: string;
  cancelar?: string;
  peligro?: boolean;
}

interface Aviso {
  id: number;
  texto: string;
  tipo: "ok" | "error";
}

const ConfirmarCtx = createContext<((o: OpcionesConfirmar) => Promise<boolean>) | null>(null);
const AvisoCtx = createContext<((texto: string, tipo?: Aviso["tipo"]) => void) | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [pregunta, setPregunta] = useState<OpcionesConfirmar | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const siguiente = useRef(1);

  const confirmar = useCallback((o: OpcionesConfirmar) => {
    setPregunta(o);
    return new Promise<boolean>((res) => {
      resolver.current = res;
    });
  }, []);

  const responder = useCallback((v: boolean) => {
    resolver.current?.(v);
    resolver.current = null;
    setPregunta(null);
  }, []);

  const avisar = useCallback((texto: string, tipo: Aviso["tipo"] = "ok") => {
    const id = siguiente.current++;
    setAvisos((a) => [...a, { id, texto, tipo }]);
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), tipo === "error" ? 6000 : 2500);
  }, []);

  return (
    <ConfirmarCtx.Provider value={confirmar}>
      <AvisoCtx.Provider value={avisar}>
        {children}
        <Modal
          abierto={pregunta !== null}
          onCerrar={() => responder(false)}
          titulo={pregunta?.titulo ?? ""}
          ancho="sm"
          pie={
            <>
              <Button onClick={() => responder(false)}>{pregunta?.cancelar ?? "Cancelar"}</Button>
              <Button variante={pregunta?.peligro ? "peligro" : "primario"} onClick={() => responder(true)} autoFocus>
                {pregunta?.confirmar ?? "Aceptar"}
              </Button>
            </>
          }
        >
          <div className="text-sm text-zinc-700 dark:text-zinc-300">{pregunta?.mensaje}</div>
        </Modal>
        {createPortal(
          <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex flex-col gap-2">
            {avisos.map((a) => (
              <div
                key={a.id}
                role="status"
                className={`flex max-w-sm items-start gap-2 rounded-lg px-4 py-2.5 text-sm text-white shadow-lg ${
                  a.tipo === "error" ? "bg-red-600" : "bg-zinc-900 dark:bg-zinc-700"
                }`}
              >
                {a.tipo === "error" ? (
                  <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                )}
                <span className="min-w-0 break-words">{a.texto}</span>
              </div>
            ))}
          </div>,
          document.body,
        )}
      </AvisoCtx.Provider>
    </ConfirmarCtx.Provider>
  );
}

export function useConfirmar() {
  const c = useContext(ConfirmarCtx);
  if (!c) throw new Error("useConfirmar necesita <FeedbackProvider>");
  return c;
}

export function useAviso() {
  const c = useContext(AvisoCtx);
  if (!c) throw new Error("useAviso necesita <FeedbackProvider>");
  return c;
}

/** Texto legible de un error (incluidos los que devuelve Tauri como string). */
export function mensajeError(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}
