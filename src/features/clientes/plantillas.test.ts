import { describe, expect, it } from "vitest";
import { rellenarPlantilla } from "./plantillas";

describe("rellenarPlantilla", () => {
  it("sustituye las variables", () => {
    const r = rellenarPlantilla("Hola {negocio}, he visto que {problema}. Soy {mi_nombre}.", {
      negocio: "Bar Pepe",
      problema: "no tenéis web",
      mi_nombre: "Carlos",
    });
    expect(r.texto).toBe("Hola Bar Pepe, he visto que no tenéis web. Soy Carlos.");
    expect(r.faltan).toEqual([]);
  });

  it("deja visibles las variables sin valor y las lista una vez", () => {
    const r = rellenarPlantilla("{negocio}: {problema} / {problema} {desconocida}", {
      negocio: "Bar",
      problema: "  ",
    });
    expect(r.texto).toBe("Bar: {problema} / {problema} {desconocida}");
    expect(r.faltan).toEqual(["problema", "desconocida"]);
  });
});
