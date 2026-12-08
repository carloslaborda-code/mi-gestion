/** "Tus datos": lo que aparece como emisor en presupuestos y facturas. */
import { desdeDataUrl, guardarRecurso, leerImagen } from "../../lib/archivos";
import { getDb } from "../../lib/db";
import { esEmailValido, esIbanValido, esNifValido } from "../../lib/validacion";

export interface DatosEmisor {
  nombre: string | null;
  nif: string | null;
  direccion: string | null;
  email: string | null;
  telefono: string | null;
  /** Data URL. En disco es un archivo de `archivos/recursos/` (`ajustes.logo_ruta`). */
  logo: string | null;
  iban: string | null;
  texto_pie_presupuesto: string | null;
  /** Colores de marca (#rrggbb) de las plantillas de presupuesto. */
  color_primario: string;
  color_secundario: string;
}

const CAMPOS: Exclude<keyof DatosEmisor, "logo">[] = [
  "nombre",
  "nif",
  "direccion",
  "email",
  "telefono",
  "iban",
  "texto_pie_presupuesto",
  "color_primario",
  "color_secundario",
];

export type ErroresEmisor = Partial<Record<keyof DatosEmisor, string>>;

export function validarEmisor(d: DatosEmisor): ErroresEmisor {
  const e: ErroresEmisor = {};
  if (!d.nombre?.trim()) e.nombre = "Pon tu nombre o el de tu negocio.";
  if (d.nif && !esNifValido(d.nif)) e.nif = "NIF, NIE o CIF no válido.";
  if (d.email && !esEmailValido(d.email)) e.email = "Email no válido.";
  if (d.iban && !esIbanValido(d.iban)) e.iban = "IBAN no válido.";
  for (const c of ["color_primario", "color_secundario"] as const) if (!/^#[0-9a-f]{6}$/i.test(d[c])) e[c] = "Color no válido.";
  return e;
}

/** Campos que faltan para que un documento salga completo. */
export function faltanParaDocumentos(d: DatosEmisor): string[] {
  const faltan: string[] = [];
  if (!d.nombre?.trim()) faltan.push("nombre");
  if (!d.nif?.trim()) faltan.push("NIF");
  if (!d.direccion?.trim()) faltan.push("dirección");
  return faltan;
}

export async function leerEmisor(): Promise<DatosEmisor> {
  const db = await getDb();
  const [{ logo_ruta, ...d }] = await db.select<(DatosEmisor & { logo_ruta: string | null })[]>(
    `SELECT ${CAMPOS.join(", ")}, logo, logo_ruta FROM ajustes WHERE id = 1`,
  );
  if (d.logo) {
    // Logo de una versión anterior (o de una copia JSON): pasa a un archivo. Si no
    // se puede, se sigue usando tal cual y se reintenta la próxima vez.
    try {
      await guardarLogo(d.logo);
    } catch (e) {
      console.error("No se pudo pasar el logo a un archivo:", e);
    }
    return d;
  }
  return { ...d, logo: logo_ruta ? await leerImagen(logo_ruta) : null };
}

async function guardarLogo(logo: string | null): Promise<void> {
  let ruta: string | null = null;
  if (logo) {
    const { bytes, mime } = desdeDataUrl(logo);
    ruta = (await guardarRecurso(bytes, "logo", mime)).ruta;
  }
  const db = await getDb();
  await db.execute("UPDATE ajustes SET logo_ruta = $1, logo = NULL WHERE id = 1", [ruta]);
}

export async function guardarEmisor(d: DatosEmisor): Promise<void> {
  await guardarLogo(d.logo);
  const db = await getDb();
  const sets = CAMPOS.map((c, i) => `${c} = $${i + 1}`).join(", ");
  await db.execute(
    `UPDATE ajustes SET ${sets} WHERE id = 1`,
    CAMPOS.map((c) => {
      const v = d[c];
      return typeof v === "string" && v.trim() === "" ? null : v;
    }),
  );
}
