/** "Tus datos": lo que aparece como emisor en presupuestos y facturas. */
import { getDb } from "../../lib/db";
import { esEmailValido, esIbanValido, esNifValido } from "../../lib/validacion";

export interface DatosEmisor {
  nombre: string | null;
  nif: string | null;
  direccion: string | null;
  email: string | null;
  telefono: string | null;
  logo: string | null; // data URL
  iban: string | null;
  texto_pie_presupuesto: string | null;
}

const CAMPOS: (keyof DatosEmisor)[] = [
  "nombre",
  "nif",
  "direccion",
  "email",
  "telefono",
  "logo",
  "iban",
  "texto_pie_presupuesto",
];

export type ErroresEmisor = Partial<Record<keyof DatosEmisor, string>>;

export function validarEmisor(d: DatosEmisor): ErroresEmisor {
  const e: ErroresEmisor = {};
  if (!d.nombre?.trim()) e.nombre = "Pon tu nombre o el de tu negocio.";
  if (d.nif && !esNifValido(d.nif)) e.nif = "NIF, NIE o CIF no válido.";
  if (d.email && !esEmailValido(d.email)) e.email = "Email no válido.";
  if (d.iban && !esIbanValido(d.iban)) e.iban = "IBAN no válido.";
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
  const [d] = await db.select<DatosEmisor[]>(`SELECT ${CAMPOS.join(", ")} FROM ajustes WHERE id = 1`);
  return d;
}

export async function guardarEmisor(d: DatosEmisor): Promise<void> {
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
