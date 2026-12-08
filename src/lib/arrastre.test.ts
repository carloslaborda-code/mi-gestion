import { describe, expect, it } from "vitest";
import { desplazamiento } from "./arrastre";

describe("desplazamiento al arrastrar cerca de un borde", () => {
  it("solo se mueve cerca del borde, y más rápido cuanto más cerca", () => {
    expect(desplazamiento(500, 0, 1000)).toBe(0);
    expect(desplazamiento(40, 0, 1000)).toBe(-2);
    expect(desplazamiento(0, 0, 1000)).toBe(-12);
    expect(desplazamiento(-300, 0, 1000)).toBe(-12);
    expect(desplazamiento(1000, 0, 1000)).toBe(12);
  });
});
