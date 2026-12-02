import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Tema = "claro" | "oscuro" | "sistema";

interface TemaContexto {
  tema: Tema;
  oscuro: boolean;
  setTema: (t: Tema) => void;
}

const Ctx = createContext<TemaContexto | null>(null);
const CLAVE = "tema";
const consulta = () => window.matchMedia("(prefers-color-scheme: dark)");

function leerTema(): Tema {
  const t = localStorage.getItem(CLAVE);
  return t === "claro" || t === "oscuro" ? t : "sistema";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [tema, setTemaState] = useState<Tema>(leerTema);
  const [sistemaOscuro, setSistemaOscuro] = useState(() => consulta().matches);

  useEffect(() => {
    const mq = consulta();
    const cambio = (e: MediaQueryListEvent) => setSistemaOscuro(e.matches);
    mq.addEventListener("change", cambio);
    return () => mq.removeEventListener("change", cambio);
  }, []);

  const oscuro = tema === "oscuro" || (tema === "sistema" && sistemaOscuro);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", oscuro);
  }, [oscuro]);

  const setTema = useCallback((t: Tema) => {
    localStorage.setItem(CLAVE, t);
    setTemaState(t);
  }, []);

  return <Ctx.Provider value={{ tema, oscuro, setTema }}>{children}</Ctx.Provider>;
}

export function useTema(): TemaContexto {
  const c = useContext(Ctx);
  if (!c) throw new Error("useTema debe usarse dentro de <ThemeProvider>");
  return c;
}
