/** Integración con el sistema: abrir enlaces y portapapeles. */
import { openUrl } from "@tauri-apps/plugin-opener";

/** Abre un enlace (https, mailto, tel) con la app predeterminada de Windows. */
export async function abrirEnlace(url: string): Promise<void> {
  await openUrl(url);
}

export async function copiarAlPortapapeles(texto: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    // Alternativa si el portapapeles moderno no está disponible.
    const area = document.createElement("textarea");
    area.value = texto;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}
