import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { BuscadorGlobal } from "../BuscadorGlobal";
import { hayModalAbierto } from "../ui/Modal";
import { emitirNuevo } from "../../lib/atajos";
import { mensajeError, useAviso } from "../ui";
import { avisoOmitidos } from "../../features/ajustes/copias";
import { copiaDiariaSiToca } from "../../features/ajustes/copiasApi";

const UNA_HORA = 60 * 60 * 1000;

export function Layout() {
  const [buscador, setBuscador] = useState(false);
  const avisar = useAviso();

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
        <div className="mx-auto max-w-[1600px] px-8 py-8">
          <Outlet />
        </div>
      </main>
      <BuscadorGlobal abierto={buscador} onCerrar={() => setBuscador(false)} />
    </div>
  );
}
