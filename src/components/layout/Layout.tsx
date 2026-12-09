import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Bot } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { BuscadorGlobal } from "../BuscadorGlobal";
import { hayModalAbierto } from "../ui/Modal";
import { emitirNuevo } from "../../lib/atajos";
import { mensajeError, useAviso } from "../ui";
import { avisoOmitidos } from "../../features/ajustes/copias";
import { copiaDiariaSiToca } from "../../features/ajustes/copiasApi";
import { queHacerConCambios, vigilarCambios, type Vigilante } from "../../features/ajustes/claude";
import { leerCambiosExternos } from "../../features/ajustes/claudeApi";
import { Button } from "../ui";

const UNA_HORA = 60 * 60 * 1000;

export function Layout() {
  const [buscador, setBuscador] = useState(false);
  const avisar = useAviso();
  const { pathname } = useLocation();
  // Cambia al recargar la pantalla por cambios hechos desde Claude (vuelve a montar la página).
  const [version, setVersion] = useState(0);
  const [cambiosPendientes, setCambiosPendientes] = useState(false);
  const ruta = useRef(pathname);
  ruta.current = pathname;
  const vigilante = useRef<Vigilante | null>(null);

  // Cambios hechos desde Claude: se recarga la pantalla, salvo que haya algo a medio escribir.
  useEffect(() => {
    const v = vigilarCambios(leerCambiosExternos, () => {
      if (queHacerConCambios(ruta.current, hayModalAbierto()) === "recargar") {
        setVersion((n) => n + 1);
        setCambiosPendientes(false);
        avisar("Claude ha cambiado datos: pantalla actualizada");
      } else {
        setCambiosPendientes(true);
      }
    });
    vigilante.current = v;
    return v.parar;
  }, [avisar]);

  // Al cambiar de pantalla ya se cargan los datos nuevos.
  useEffect(() => {
    setCambiosPendientes(false);
    vigilante.current?.reiniciar();
  }, [pathname]);

  // Copia diaria: al abrir la app y, si se queda abierta, cada hora (por si cambia el día).
  useEffect(() => {
    let avisado = false;
    const comprobar = () =>
      copiaDiariaSiToca()
        .then((c) => {
          const aviso = c && avisoOmitidos(c.omitidos);
          if (aviso) avisar(aviso, "error");
        })
        .catch((e) => {
          if (avisado) return;
          avisado = true;
          avisar(`Copia diaria: ${mensajeError(e)}`, "error");
        });
    comprobar();
    const t = window.setInterval(comprobar, UNA_HORA);
    return () => window.clearInterval(t);
  }, [avisar]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k === "k") {
        e.preventDefault();
        setBuscador((b) => !b);
      } else if (k === "n") {
        // Evita también que WebView2 abra una ventana nueva.
        e.preventDefault();
        if (!buscador && !hayModalAbierto()) emitirNuevo();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [buscador]);

  return (
    <div className="flex h-full">
      <Sidebar onBuscar={() => setBuscador(true)} />
      <main className="relative flex-1 overflow-y-auto">
        {cambiosPendientes && (
          <div
            role="status"
            className="sticky top-0 z-20 flex items-center justify-center gap-3 border-b border-marca-200 bg-marca-50 px-4 py-2 text-sm text-marca-700 dark:border-marca-500/30 dark:bg-marca-500/15 dark:text-marca-100"
          >
            <Bot className="h-4 w-4" /> Claude ha cambiado datos. Guarda lo que estés haciendo y actualiza para verlos.
            <Button
              tamano="sm"
              onClick={() => {
                setCambiosPendientes(false);
                setVersion((v) => v + 1);
              }}
            >
              Actualizar
            </Button>
          </div>
        )}
        <div key={version} className="mx-auto max-w-[1600px] px-8 py-8">
          <Outlet />
        </div>
      </main>
      <BuscadorGlobal abierto={buscador} onCerrar={() => setBuscador(false)} />
    </div>
  );
}
