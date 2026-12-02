import { useEffect, useState } from "react";
import { Copy, MessageCircle, Settings2, TriangleAlert } from "lucide-react";
import { Button, Modal, Textarea, mensajeError, useAviso } from "../../../components/ui";
import { abrirEnlace, copiarAlPortapapeles } from "../../../lib/sistema";
import { enlaceWhatsApp } from "../../../lib/validacion";
import { listarPlantillas, miNombre } from "../api";
import { rellenarPlantilla } from "../plantillas";
import type { Cliente, Plantilla } from "../types";
import { PlantillasModal } from "./PlantillasModal";

/** Elige una plantilla, la rellena con los datos del cliente y la copia o la envía por WhatsApp. */
export function MensajeModal({ cliente, onCerrar }: { cliente: Cliente | null; onCerrar: () => void }) {
  const avisar = useAviso();
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [nombre, setNombre] = useState<string | null>(null);
  const [elegida, setElegida] = useState<number | null>(null);
  const [texto, setTexto] = useState("");
  const [faltan, setFaltan] = useState<string[]>([]);
  const [gestionar, setGestionar] = useState(false);

  const cargar = async () => {
    try {
      const [ps, n] = await Promise.all([listarPlantillas(), miNombre()]);
      setPlantillas(ps);
      setNombre(n);
      return ps;
    } catch (e) {
      avisar(mensajeError(e), "error");
      return [];
    }
  };

  useEffect(() => {
    if (!cliente) return;
    setElegida(null);
    cargar().then((ps) => ps[0] && setElegida(ps[0].id));
    // Solo al abrir para otro cliente.
  }, [cliente]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const p = plantillas.find((x) => x.id === elegida);
    if (!p || !cliente) {
      setTexto("");
      setFaltan([]);
      return;
    }
    const r = rellenarPlantilla(p.texto, {
      negocio: cliente.nombre_negocio,
      problema: cliente.problema_detectado,
      contacto: cliente.persona_contacto,
      zona: cliente.zona,
      mi_nombre: nombre,
    });
    setTexto(r.texto);
    setFaltan(r.faltan);
  }, [elegida, plantillas, cliente, nombre]);

  if (!cliente) return null;
  const wa = enlaceWhatsApp(cliente.telefono, texto);

  const copiar = async () => {
    await copiarAlPortapapeles(texto);
    avisar("Mensaje copiado al portapapeles");
  };

  const enviarWhatsApp = async () => {
    if (!wa) return;
    await copiarAlPortapapeles(texto);
    try {
      await abrirEnlace(wa);
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  return (
    <>
      <Modal
        abierto={!gestionar}
        onCerrar={onCerrar}
        titulo={`Mensaje para ${cliente.nombre_negocio}`}
        ancho="lg"
        pie={
          <>
            <Button variante="fantasma" icono={Settings2} onClick={() => setGestionar(true)} className="mr-auto">
              Gestionar plantillas
            </Button>
            <Button icono={Copy} onClick={copiar} disabled={!texto}>
              Copiar
            </Button>
            <Button
              variante="primario"
              icono={MessageCircle}
              onClick={enviarWhatsApp}
              disabled={!wa || !texto}
              title={wa ? "Copia el mensaje y abre WhatsApp con él escrito" : "El cliente no tiene un teléfono válido"}
            >
              Abrir en WhatsApp
            </Button>
          </>
        }
      >
        {plantillas.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500">No hay plantillas. Crea una en «Gestionar plantillas».</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {plantillas.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setElegida(p.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${
                    elegida === p.id
                      ? "border-marca-500 bg-marca-50 text-marca-700 dark:bg-marca-500/15 dark:text-marca-100"
                      : "border-zinc-300 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  }`}
                >
                  {p.nombre}
                </button>
              ))}
            </div>
            <Textarea rows={7} value={texto} onChange={(e) => setTexto(e.target.value)} />
            {faltan.length > 0 && (
              <p className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-400">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Faltan datos del cliente para: {faltan.map((f) => `{${f}}`).join(", ")}. Complétalos en la ficha o
                edita el texto antes de enviarlo.
              </p>
            )}
          </div>
        )}
      </Modal>
      <PlantillasModal
        abierto={gestionar}
        onCerrar={() => {
          setGestionar(false);
          cargar();
        }}
      />
    </>
  );
}
