/** Plantillas de mensaje con variables entre llaves. */

export const VARIABLES_PLANTILLA = [
  { clave: "negocio", descripcion: "Nombre del negocio" },
  { clave: "problema", descripcion: "Problema detectado" },
  { clave: "contacto", descripcion: "Persona de contacto" },
  { clave: "zona", descripcion: "Zona o barrio" },
  { clave: "mi_nombre", descripcion: "Tu nombre (Ajustes)" },
] as const;

export type VariablesPlantilla = Partial<Record<(typeof VARIABLES_PLANTILLA)[number]["clave"], string | null>>;

export interface PlantillaRellena {
  texto: string;
  /** Variables usadas en la plantilla que no tienen valor para este cliente. */
  faltan: string[];
}

/**
 * Sustituye `{variable}` por su valor. Las variables sin valor se dejan tal
 * cual (para que se vean y se corrijan antes de enviar) y se listan en `faltan`.
 */
export function rellenarPlantilla(plantilla: string, valores: VariablesPlantilla): PlantillaRellena {
  const faltan = new Set<string>();
  const texto = plantilla.replace(/\{(\w+)\}/g, (original, clave: string) => {
    const v = (valores as Record<string, string | null | undefined>)[clave];
    if (v == null || v.trim() === "") {
      faltan.add(clave);
      return original;
    }
    return v.trim();
  });
  return { texto, faltan: [...faltan] };
}
