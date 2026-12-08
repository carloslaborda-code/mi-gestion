import { useEffect, useRef, useState } from "react";
import { ImagePlus, Trash2, UserRound } from "lucide-react";
import { Button, Card, Field, Input, Textarea, mensajeError, useAviso } from "../../components/ui";
import { SelectorColor } from "../presupuestos/components/SelectorColor";
import { formatIban } from "../../lib/validacion";
import { guardarEmisor, leerEmisor, validarEmisor, type DatosEmisor, type ErroresEmisor } from "./datos";

const MAX_ANCHO = 1200;
const MAX_ALTO = 480;

/** Lee una imagen y la reduce a PNG (máx. 1200×480), suficiente para imprimir. */
function leerLogo(archivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, MAX_ANCHO / img.width, MAX_ALTO / img.height);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * escala));
      canvas.height = Math.max(1, Math.round(img.height * escala));
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer la imagen."));
    };
    img.src = url;
  });
}

export function TusDatosCard() {
  const avisar = useAviso();
  const [d, setD] = useState<DatosEmisor | null>(null);
  const [errores, setErrores] = useState<ErroresEmisor>({});
  const [sucio, setSucio] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    leerEmisor()
      .then(setD)
      .catch((e) => avisar(mensajeError(e), "error"));
  }, [avisar]);

  if (!d) return null;

  const cambiar = (c: Partial<DatosEmisor>) => {
    setD({ ...d, ...c });
    setSucio(true);
  };
  const texto = (campo: keyof DatosEmisor) => ({
    value: d[campo] ?? "",
    invalido: !!errores[campo],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => cambiar({ [campo]: e.target.value }),
  });

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const limpio: DatosEmisor = {
      ...d,
      nif: d.nif?.trim().toUpperCase().replace(/[\s-]/g, "") || null,
      iban: d.iban ? d.iban.replace(/\s/g, "").toUpperCase() : null,
    };
    const err = validarEmisor(limpio);
    setErrores(err);
    if (Object.keys(err).length) return;
    try {
      await guardarEmisor(limpio);
      setD(limpio);
      setSucio(false);
      avisar("Datos guardados");
    } catch (e) {
      avisar(mensajeError(e), "error");
    }
  };

  const elegirLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      cambiar({ logo: await leerLogo(f) });
    } catch (err) {
      avisar(mensajeError(err), "error");
    }
  };

  return (
    <Card className="md:col-span-2">
      <h2 className="mb-1 flex items-center gap-2 font-semibold">
        <UserRound className="h-4 w-4" /> Tus datos
      </h2>
      <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">Aparecen como emisor en los presupuestos (y en las facturas).</p>
      <form onSubmit={guardar} className="grid gap-4 sm:grid-cols-6">
        <Field etiqueta="Nombre o razón social" error={errores.nombre} className="sm:col-span-3">
          <Input {...texto("nombre")} />
        </Field>
        <Field etiqueta="NIF / NIE / CIF" error={errores.nif} className="sm:col-span-3">
          <Input {...texto("nif")} placeholder="12345678Z" />
        </Field>
        <Field etiqueta="Dirección fiscal" className="sm:col-span-6">
          <Input {...texto("direccion")} placeholder="Calle, número, CP y localidad" />
        </Field>
        <Field etiqueta="Email" error={errores.email} className="sm:col-span-2">
          <Input type="email" {...texto("email")} />
        </Field>
        <Field etiqueta="Teléfono" className="sm:col-span-2">
          <Input type="tel" {...texto("telefono")} />
        </Field>
        <Field etiqueta="IBAN" error={errores.iban} ayuda="Para la forma de pago del PDF." className="sm:col-span-2">
          <Input
            {...texto("iban")}
            onBlur={() => d.iban && cambiar({ iban: formatIban(d.iban) })}
            placeholder="ES00 0000 0000 0000 0000 0000"
          />
        </Field>
        <Field etiqueta="Pie de los presupuestos" ayuda="Texto pequeño al final de cada página." className="sm:col-span-4">
          <Textarea rows={2} {...texto("texto_pie_presupuesto")} />
        </Field>
        <div className="sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">Logo</span>
          <div className="flex items-center gap-3">
            {d.logo ? (
              <img src={d.logo} alt="Logo" className="h-14 max-w-32 rounded border border-zinc-200 bg-white object-contain p-1 dark:border-zinc-700" />
            ) : (
              <div className="flex h-14 w-20 items-center justify-center rounded border border-dashed border-zinc-300 text-xs text-zinc-400 dark:border-zinc-700">
                Sin logo
              </div>
            )}
            <div className="flex flex-col gap-1">
              <Button tamano="sm" icono={ImagePlus} onClick={() => archivo.current?.click()}>
                {d.logo ? "Cambiar" : "Elegir imagen"}
              </Button>
              {d.logo && (
                <Button tamano="sm" variante="fantasma" icono={Trash2} onClick={() => cambiar({ logo: null })}>
                  Quitar
                </Button>
              )}
            </div>
            <input ref={archivo} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden onChange={elegirLogo} />
          </div>
        </div>
        <div className="grid gap-4 sm:col-span-6 sm:grid-cols-4">
          <SelectorColor etiqueta="Color principal" valor={d.color_primario} onCambio={(v) => cambiar({ color_primario: v })} />
          <SelectorColor etiqueta="Color secundario" valor={d.color_secundario} onCambio={(v) => cambiar({ color_secundario: v })} />
          <p className="self-end pb-2 text-xs text-zinc-500 sm:col-span-2">Los usan las plantillas de presupuesto (Presupuestos → Plantillas).</p>
        </div>
        <div className="flex justify-end sm:col-span-6">
          <Button variante="primario" type="submit" disabled={!sucio}>
            Guardar datos
          </Button>
        </div>
      </form>
    </Card>
  );
}
