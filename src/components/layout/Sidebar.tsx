import { NavLink } from "react-router-dom";
import {
  FileText,
  FolderArchive,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  Monitor,
  Moon,
  Receipt,
  Search,
  Settings,
  Sun,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useTema, type Tema } from "../../lib/theme";
import logo from "../../../src-tauri/icons/128x128@2x.png";

interface Seccion {
  ruta: string;
  nombre: string;
  icono: LucideIcon;
}

export const SECCIONES: Seccion[] = [
  { ruta: "/", nombre: "Panel", icono: LayoutDashboard },
  { ruta: "/clientes", nombre: "Clientes", icono: Users },
  { ruta: "/proyectos", nombre: "Proyectos", icono: FolderKanban },
  { ruta: "/tareas", nombre: "Tareas", icono: ListTodo },
  { ruta: "/presupuestos", nombre: "Presupuestos", icono: FileText },
  { ruta: "/facturas", nombre: "Facturas", icono: Receipt },
  { ruta: "/documentos", nombre: "Documentos", icono: FolderArchive },
  { ruta: "/ajustes", nombre: "Ajustes", icono: Settings },
];

const TEMAS: { valor: Tema; nombre: string; icono: LucideIcon }[] = [
  { valor: "claro", nombre: "Claro", icono: Sun },
  { valor: "oscuro", nombre: "Oscuro", icono: Moon },
  { valor: "sistema", nombre: "Sistema", icono: Monitor },
];

export function Sidebar({ onBuscar }: { onBuscar: () => void }) {
  const { tema, setTema } = useTema();

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center gap-2 px-5 py-5">
        <img src={logo} alt="" className="h-8 w-8" />
        <span className="text-base font-semibold">Mi Gestión</span>
      </div>

      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={onBuscar}
          className="flex w-full items-center gap-2 rounded-lg border border-zinc-200 px-3 py-1.5 text-sm text-zinc-500 hover:border-zinc-300 hover:text-zinc-700 dark:border-zinc-700 dark:hover:border-zinc-600 dark:hover:text-zinc-300"
        >
          <Search className="h-4 w-4" />
          <span className="flex-1 text-left">Buscar</span>
          <kbd className="text-[10px]">Ctrl K</kbd>
        </button>
      </div>

      <nav className="flex-1 space-y-1 px-3">
        {SECCIONES.map(({ ruta, nombre, icono: Icono }) => (
          <NavLink
            key={ruta}
            to={ruta}
            end={ruta === "/"}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-marca-50 text-marca-700 dark:bg-marca-500/15 dark:text-marca-100"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              }`
            }
          >
            <Icono className="h-4 w-4" />
            {nombre}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
        <div
          role="radiogroup"
          aria-label="Tema"
          className="flex rounded-lg bg-zinc-100 p-1 dark:bg-zinc-800"
        >
          {TEMAS.map(({ valor, nombre, icono: Icono }) => (
            <button
              key={valor}
              role="radio"
              aria-checked={tema === valor}
              title={nombre}
              onClick={() => setTema(valor)}
              className={`flex flex-1 items-center justify-center rounded-md py-1.5 transition-colors ${
                tema === valor
                  ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              <Icono className="h-4 w-4" />
              <span className="sr-only">{nombre}</span>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
