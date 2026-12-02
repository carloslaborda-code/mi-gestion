import { describe, expect, it } from "vitest";
import { crearDbPrueba } from "./dbPrueba";

describe("instalación nueva", () => {
  it("no trae nombre ni textos personales", async () => {
    const db = crearDbPrueba();
    const [ajustes] = await db.select<{ nombre: string | null }[]>("SELECT nombre FROM ajustes WHERE id = 1");
    expect(ajustes.nombre).toBeNull();
    const plantillas = await db.select<{ texto: string }[]>("SELECT texto FROM plantillas");
    expect(plantillas).toHaveLength(1);
    expect(plantillas[0].texto).toContain("{mi_nombre}");
    expect(plantillas[0].texto).toContain("{problema}");
  });
});
