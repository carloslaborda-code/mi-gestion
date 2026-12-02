/** Genera el PDF de un presupuesto y lo guarda donde elija el usuario. */
import { createElement } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import type { DatosPdf } from "./PresupuestoPdf";

/** Nombre de archivo seguro para Windows: "P-2027-001 Bar Pepe.pdf" */
export function nombreArchivo(numero: string, cliente: string): string {
  const limpio = cliente
    .replace(/[<>:"/\\|?*]/g, "")
    .split("")
    .filter((c) => c.charCodeAt(0) >= 32)
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return `${numero}${limpio ? " " + limpio : ""}.pdf`;
}

export async function generarPdf(datos: DatosPdf): Promise<Uint8Array> {
  const [{ pdf }, { PresupuestoPdf }] = await Promise.all([import("@react-pdf/renderer"), import("./PresupuestoPdf")]);
  // createElement en vez de JSX para que este archivo siga siendo .ts
  const blob = await pdf(createElement(PresupuestoPdf, datos) as Parameters<typeof pdf>[0]).toBlob();
  return new Uint8Array(await blob.arrayBuffer());
}

/** Devuelve la ruta guardada, o null si el usuario cancela. */
export async function exportarPdf(datos: DatosPdf): Promise<string | null> {
  const ruta = await save({
    title: "Guardar presupuesto en PDF",
    defaultPath: nombreArchivo(datos.presupuesto.numero, datos.cliente.nombre_negocio),
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (!ruta) return null;
  await writeFile(ruta, await generarPdf(datos));
  return ruta;
}
