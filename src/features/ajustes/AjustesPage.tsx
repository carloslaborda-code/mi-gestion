import { useEffect, useState } from "react";
import { CircleCheck, CircleX, Database, Palette } from "lucide-react";
import { Card, PageHeader } from "../../components/ui";
import { estadoBaseDatos, type EstadoBaseDatos } from "../../lib/db";
import { formatFecha } from "../../lib/format";
import { useTema, type Tema } from "../../lib/theme";
import { TusDatosCard } from "./TusDatosCard";
import { CopiasCard } from "./CopiasCard";
import { ClaudeCard } from "./ClaudeCard";
import { ObjetivosCard } from "./ObjetivosCard";
import { ProyectosCard } from "./ProyectosCard";

const OPCIONES_TEMA: { valor: Tema; nombre: string }[] = [
  { valor: "claro", nombre: "Claro" },
  { valor: "oscuro", nombre: "Oscuro" },
  { valor: "sistema", nombre: "Igual que Windows" },
];

export function AjustesPage() {
  const { tema, setTema } = useTema();
  const [bd, setBd] = useState<EstadoBaseDatos | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    estadoBaseDatos()
      .then(setBd)
      .catch((e) => setError(String(e)));
  }, []);

  return (
    <>
      <PageHeader titulo="Ajustes" descripcion="Tus datos, objetivos del panel, copias de seguridad y conexión con Claude." />

      <div className="grid gap-6 md:grid-cols-2">
        <TusDatosCard />
        <CopiasCard />
        <ClaudeCard />
        <ObjetivosCard />
        <ProyectosCard />
        <Card>
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <Palette className="h-4 w-4" /> Apariencia
          </h2>
          <fieldset className="space-y-2">
            <legend className="sr-only">Tema</legend>
            {OPCIONES_TEMA.map((o) => (
              <label key={o.valor} className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="tema"
                  value={o.valor}
                  checked={tema === o.valor}
                  onChange={() => setTema(o.valor)}
                  className="accent-marca-600"
                />
                {o.nombre}
              </label>
            ))}
          </fieldset>
        </Card>

        <Card>
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <Database className="h-4 w-4" /> Base de datos
          </h2>
          {error ? (
            <p className="flex items-start gap-2 text-sm text-red-600 dark:text-red-400">
              <CircleX className="mt-0.5 h-4 w-4 shrink-0" />
              No se pudo abrir la base de datos: {error}
            </p>
          ) : !bd ? (
            <p className="text-sm text-zinc-500">Comprobando…</p>
          ) : (
            <div className="space-y-3 text-sm">
              <p className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                <CircleCheck className="h-4 w-4" />
                Conectada · esquema v{bd.version}
              </p>
              <div>
                <p className="text-zinc-500 dark:text-zinc-400">Archivo</p>
                <p className="break-all font-mono text-xs">{bd.ruta}</p>
              </div>
              <div>
                <p className="text-zinc-500 dark:text-zinc-400">Migraciones aplicadas</p>
                <ul className="mt-1 space-y-0.5">
                  {bd.migraciones.map((m) => (
                    <li key={m.version} className="font-mono text-xs">
                      {String(m.version).padStart(4, "0")} · {m.descripcion} · {formatFecha(m.aplicada)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </Card>
      </div>

    </>
  );
}
