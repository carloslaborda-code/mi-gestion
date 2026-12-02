import { useState } from "react";
import { Package, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { Button, Card, mensajeError, useAviso, useConfirmar } from "../../../components/ui";
import { formatEuros } from "../../../lib/format";
import { borrarServicio, cargarCatalogo } from "../api";
import { CATALOGOS_LOCALES } from "../catalogoLocal";
import type { Servicio } from "../types";
import { TipoBadge } from "./comun";
import { ServicioFormModal } from "./ServicioFormModal";

export function CatalogoServicios({ servicios, onCambio }: { servicios: Servicio[]; onCambio: () => void }) {
  const avisar = useAviso();
  const confirmar = useConfirmar();
  const [form, setForm] = useState<{ servicio?: Servicio } | null>(null);

  const catalogo = CATALOGOS_LOCALES.find((c) => c.servicios);
  const errorCatalogo = CATALOGOS_LOCALES.find((c) => c.error);

  const cargar = async () => {
    if (!catalogo?.servicios) return;
    if (
      servicios.length > 0 &&
      !(await confirmar({
        titulo: "Cargar catálogo",
        mensaje: `Se añadirán los servicios de «${catalogo.archivo}» y se actualizarán los que tengan el mismo nombre. Los demás no se tocan.`,
        confirmar: "Cargar",
      }))
    )
      return;
    try {
      const r = await cargarCatalogo(catalogo.servicios);
      avisar(`Catálogo cargado: ${r.nuevos} nuevos, ${r.actualizados} actualizados`);
      onCambio();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const borrar = async (s: Servicio) => {
    const ok = await confirmar({
      titulo: "Borrar servicio",
      mensaje: `¿Borrar «${s.nombre}» del catálogo? Los presupuestos que ya lo usan no cambian. Si solo quieres ocultarlo, desactívalo.`,
      confirmar: "Borrar",
      peligro: true,
    });
    if (!ok) return;
    try {
      await borrarServicio(s.id);
      onCambio();
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Precios sin IVA. Al añadirlos a un presupuesto puedes cambiarlos.</p>
        <div className="flex gap-2">
          {catalogo && (
            <Button icono={Upload} onClick={cargar}>
              Cargar «{catalogo.archivo}»
            </Button>
          )}
          <Button variante="primario" icono={Plus} onClick={() => setForm({})}>
            Nuevo servicio
          </Button>
        </div>
      </div>
      {errorCatalogo && (
        <p className="mb-4 text-sm text-red-600 dark:text-red-400">
          No se pudo leer «{errorCatalogo.archivo}»: {errorCatalogo.error}
        </p>
      )}

      {servicios.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-14 text-center">
          <Package className="h-10 w-10 text-zinc-400" />
          <p className="font-medium">Tu catálogo está vacío</p>
          <p className="max-w-md text-sm text-zinc-500">
            Añade los servicios que vendes con su precio para montar presupuestos en segundos.
            {!catalogo && " También puedes poner un catalogo.json en la carpeta privado/ (mira ejemplos/catalogo-ejemplo.json)."}
          </p>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-2.5 font-medium">Servicio</th>
                <th className="px-4 py-2.5 font-medium">Tipo</th>
                <th className="px-4 py-2.5 text-right font-medium">Precio</th>
                <th className="w-24 px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {servicios.map((s) => (
                <tr key={s.id} className={`group ${s.activo ? "" : "opacity-55"}`}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium">
                      {s.nombre}
                      {!s.activo && <span className="ml-2 text-xs font-normal text-zinc-500">(inactivo)</span>}
                    </p>
                    {s.descripcion && <p className="text-xs text-zinc-500">{s.descripcion}</p>}
                  </td>
                  <td className="px-4 py-2.5">
                    <TipoBadge tipo={s.tipo} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                    {formatEuros(s.precio_base_cent)}
                    {s.tipo === "mensual" && <span className="text-zinc-500">/mes</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="flex justify-end gap-1 opacity-60 group-hover:opacity-100">
                      <Button variante="fantasma" tamano="sm" icono={Pencil} aria-label="Editar" onClick={() => setForm({ servicio: s })} />
                      <Button variante="fantasma" tamano="sm" icono={Trash2} aria-label="Borrar" onClick={() => borrar(s)} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ServicioFormModal abierto={form !== null} servicio={form?.servicio} onCerrar={() => setForm(null)} onGuardado={onCambio} />
    </>
  );
}
