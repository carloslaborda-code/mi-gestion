/** Genera el PDF de un presupuesto y lo guarda donde elija el usuario. */
import { createElement } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import type { DatosPresupuesto } from "../diseno/contenido";
import type { Diseno } from "../diseno/esquema";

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

async function generar(datos: DatosPresupuesto, diseno: Diseno): Promise<Uint8Array> {
  const [{ pdf }, { DocumentoPdf }, { registrarFuentes }, { cargarImagenes }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("./DocumentoPdf"),
    import("./fuentes"),
    import("./imagenes"),
  ]);
  registrarFuentes();
  const imagenes = await cargarImagenes(diseno, datos);
  // createElement en vez de JSX para que este archivo siga siendo .ts
  const blob = await pdf(createElement(DocumentoPdf, { ...datos, diseno, imagenes }) as Parameters<typeof pdf>[0]).toBlob();
  return new Uint8Array(await blob.arrayBuffer());
}

let cola: Promise<unknown> = Promise.resolve();

/** Genera el PDF. De uno en uno: varias vistas previas a la vez bloquearían la ventana. */
export function generarPdf(datos: DatosPresupuesto, diseno: Diseno): Promise<Uint8Array> {
  const r = cola.then(() => generar(datos, diseno));
  cola = r.catch(() => {});
  return r;
}

/** Devuelve la ruta guardada, o null si el usuario cancela. */
export async function exportarPdf(datos: DatosPresupuesto, diseno: Diseno): Promise<string | null> {
  const ruta = await save({
    title: "Guardar presupuesto en PDF",
    defaultPath: nombreArchivo(datos.presupuesto.numero, datos.cliente.nombre_negocio),
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (!ruta) return null;
  await writeFile(ruta, await generarPdf(datos, diseno));
  return ruta;
}
