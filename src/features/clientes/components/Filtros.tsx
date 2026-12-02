import { Search, X } from "lucide-react";
import { Button, Input, Select } from "../../../components/ui";
import { ESTADOS_CLIENTE, ORIGENES, SECTORES } from "../../../types";
import { FILTROS_VACIOS, type FiltrosClientes } from "../types";

export function Filtros({
  filtros,
  onCambio,
  zonas,
  mostrarEstado,
}: {
  filtros: FiltrosClientes;
  onCambio: (f: FiltrosClientes) => void;
  zonas: string[];
  mostrarEstado: boolean;
}) {
  const set = <K extends keyof FiltrosClientes>(k: K, v: FiltrosClientes[K]) => onCambio({ ...filtros, [k]: v });
  const activos =
    filtros.texto || (mostrarEstado && filtros.estado) || filtros.sector || filtros.zona || filtros.origen || filtros.archivados;

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <div className="relative w-64">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <Input
          value={filtros.texto}
          onChange={(e) => set("texto", e.target.value)}
          placeholder="Buscar nombre, teléfono, notas…"
          className="pl-9"
          aria-label="Buscar clientes"
        />
      </div>
      {mostrarEstado && (
        <Select
          value={filtros.estado}
          onChange={(e) => set("estado", e.target.value as FiltrosClientes["estado"])}
          className="w-auto"
          aria-label="Estado"
        >
          <option value="">Todos los estados</option>
          {ESTADOS_CLIENTE.map((s) => (
            <option key={s.valor} value={s.valor}>
              {s.etiqueta}
            </option>
          ))}
        </Select>
      )}
      <Select
        value={filtros.sector}
        onChange={(e) => set("sector", e.target.value as FiltrosClientes["sector"])}
        className="w-auto"
        aria-label="Sector"
      >
        <option value="">Todos los sectores</option>
        {SECTORES.map((s) => (
          <option key={s.valor} value={s.valor}>
            {s.etiqueta}
          </option>
        ))}
      </Select>
      <Select value={filtros.zona} onChange={(e) => set("zona", e.target.value)} className="w-auto" aria-label="Zona">
        <option value="">Todas las zonas</option>
        {zonas.map((z) => (
          <option key={z} value={z}>
            {z}
          </option>
        ))}
      </Select>
      <Select
        value={filtros.origen}
        onChange={(e) => set("origen", e.target.value as FiltrosClientes["origen"])}
        className="w-auto"
        aria-label="Origen"
      >
        <option value="">Todos los orígenes</option>
        {ORIGENES.map((s) => (
          <option key={s.valor} value={s.valor}>
            {s.etiqueta}
          </option>
        ))}
      </Select>
      <label className="flex items-center gap-2 px-1 text-sm text-zinc-600 dark:text-zinc-400">
        <input
          type="checkbox"
          checked={filtros.archivados}
          onChange={(e) => set("archivados", e.target.checked)}
          className="accent-marca-600"
        />
        Archivados
      </label>
      {activos && (
        <Button variante="fantasma" tamano="sm" icono={X} onClick={() => onCambio(FILTROS_VACIOS)}>
          Limpiar
        </Button>
      )}
    </div>
  );
}
