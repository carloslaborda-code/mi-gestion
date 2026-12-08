import { describe, expect, it } from "vitest";
import {
  anadirElemento,
  bajoElPunto,
  borrarElemento,
  buscarElemento,
  cajaZona,
  cambiarElemento,
  cambiarProps,
  contiene,
  conZona,
  crearElemento,
  deshacer,
  duplicarElemento,
  guiasDe,
  mover,
  moverZona,
  nuevoHistorial,
  ordenarElemento,
  porCapas,
  redimensionar,
  registrar,
  rehacer,
  ZONA,
  type Asa,
} from "./edicion";
import { TIPOS_ELEMENTO, validarDiseno, type Diseno } from "./esquema";
import { SERIES } from "./series";

const estudio = () => SERIES[0].crear();
const orden = (d: Diseno) => porCapas(d.paginas.primera.elementos).map((e) => e.id);

describe("historial", () => {
  const con = (tamBase: number) => ({ ...estudio(), tema: { ...estudio().tema, tamBase } });

  it("deshace y rehace, y un cambio nuevo borra lo rehacible", () => {
    const [a, b, c] = [con(9), con(10), con(11)];
    let h = registrar(registrar(nuevoHistorial(a), b), c);
    h = deshacer(h);
    expect(h.presente).toBe(b);
    expect(deshacer(deshacer(h)).presente).toBe(a);
    expect(rehacer(h).presente).toBe(c);
    expect(rehacer(registrar(h, a)).presente).toBe(a);
  });

  it("junta los cambios seguidos del mismo grupo", () => {
    const [a, b, c, d] = [con(9), con(9.5), con(10), con(11)];
    let h = registrar(nuevoHistorial(a), b, "tam", 1000);
    h = registrar(h, c, "tam", 1500);
    expect(h.pasado).toEqual([a]);
    expect(registrar(h, d, "otro", 1600).pasado).toEqual([a, c]);
    expect(registrar(h, d, "tam", 9000).pasado).toEqual([a, c]);
    // Después de deshacer, el siguiente cambio es un paso nuevo.
    expect(registrar(deshacer(h), d, "tam", 1600).pasado).toEqual([a]);
  });

  it("no guarda pasos sin cambios ni más de cien", () => {
    let h = nuevoHistorial(con(9));
    expect(registrar(h, h.presente)).toBe(h);
    for (let i = 0; i < 150; i++) h = registrar(h, con(10));
    expect(h.pasado).toHaveLength(100);
  });
});

describe("elementos", () => {
  it.each(TIPOS_ELEMENTO)("un elemento nuevo de tipo %s es válido y queda delante", (tipo) => {
    const d = anadirElemento(estudio(), "primera", crearElemento(tipo, "nuevo"));
    expect(() => validarDiseno(d)).not.toThrow();
    expect(orden(d).pop()).toBe("nuevo");
  });

  it("una imagen nueva respeta su proporción", () => {
    for (const p of [0.5, 1, 3]) {
      const e = crearElemento("imagen", "i", { proporcion: p });
      expect(e.w / e.h).toBeCloseTo(p, 1);
      expect(Math.max(e.w, e.h)).toBeLessThanOrEqual(80);
    }
  });

  it("cambia, duplica y borra sin tocar el original", () => {
    const d = estudio();
    const copia = structuredClone(d);
    const [id] = orden(d);
    const bloqueado = cambiarElemento(d, "primera", id, { bloqueado: true });
    const dup = duplicarElemento(bloqueado, "primera", id, "copia");
    const original = buscarElemento(dup, "primera", id)!;
    expect(buscarElemento(dup, "primera", "copia")).toMatchObject({ x: original.x + 5, y: original.y + 5, bloqueado: false, props: original.props });
    expect(() => validarDiseno(dup)).not.toThrow();
    expect(orden(borrarElemento(dup, "primera", id))).not.toContain(id);
    expect(buscarElemento(cambiarProps(d, "primera", id, { color: "#123456" }), "primera", id)!.props).toMatchObject({ color: "#123456", opacidad: 1 });
    expect(d).toEqual(copia);
  });

  it("ordena las capas", () => {
    const d = estudio();
    const [a, b, c, ...resto] = orden(d);
    expect(orden(ordenarElemento(d, "primera", a, "adelante"))).toEqual([b, a, c, ...resto]);
    expect(orden(ordenarElemento(d, "primera", a, "frente"))).toEqual([b, c, ...resto, a]);
    expect(orden(ordenarElemento(d, "primera", c, "atras"))).toEqual([a, c, b, ...resto]);
    expect(orden(ordenarElemento(d, "primera", c, "fondo"))).toEqual([c, a, b, ...resto]);
    expect(ordenarElemento(d, "primera", a, "fondo")).toBe(d);
  });
});

describe("mover y redimensionar", () => {
  const guias = guiasDe(estudio()); // márgenes: 24 arriba y abajo, 18 a los lados
  const c = { x: 50, y: 50, w: 40, h: 20 };

  it("se pega a la rejilla de 5 mm", () => {
    expect(mover(c, 7, 11, guias).caja).toEqual({ ...c, x: 55, y: 60 });
    expect(mover(c, 7.3, 11.4, null).caja).toEqual({ ...c, x: 57.3, y: 61.4 });
    // En el eje que no se mueve, no salta a la rejilla.
    expect(mover({ ...c, y: 51 }, 10, 0, guias).caja.y).toBe(51);
  });

  it("las guías de márgenes y centro mandan sobre la rejilla", () => {
    expect(mover(c, -31, 0, guias)).toMatchObject({ caja: { x: 18 }, guiaX: 18, guiaY: null });
    expect(mover(c, 34.2, 0, guias)).toMatchObject({ caja: { x: 85 }, guiaX: 105 });
    expect(mover(c, 101, 0, guias)).toMatchObject({ caja: { x: 152 }, guiaX: 192 });
  });

  it("nunca se pierde fuera de la hoja", () => {
    expect(mover(c, 999, 999, null).caja).toMatchObject({ x: 205, y: 292 });
    expect(mover(c, -999, -999, null).caja).toMatchObject({ x: -35, y: -15 });
    const grande = { x: 0, y: 0, w: 420, h: 594 };
    expect(mover(grande, -999, -999, null).caja).toMatchObject({ x: -210, y: -297 });
  });

  it("el lado contrario al asa no se mueve", () => {
    expect(redimensionar(c, "se", 12, 8, null).caja).toEqual({ x: 50, y: 50, w: 52, h: 28 });
    expect(redimensionar(c, "no", 12, 8, null).caja).toEqual({ x: 62, y: 58, w: 28, h: 12 });
    expect(redimensionar(c, "e", 12, 8, null).caja).toEqual({ ...c, w: 52 });
    expect(redimensionar(c, "o", 999, 0, null).caja).toMatchObject({ w: 0.2, x: 89.8 });
    expect(redimensionar(c, "e", 101, 0, guias)).toMatchObject({ caja: { x: 50, w: 142 }, guiaX: 192 });
  });

  it("mantiene la proporción en las esquinas", () => {
    const { caja } = redimensionar(c, "se", 20, 0, guias, true);
    expect(caja).toEqual({ x: 50, y: 50, w: 60, h: 30 });
  });

  it("con la caja girada, la esquina contraria sigue en su sitio", () => {
    const esquina = (k: { x: number; y: number; w: number; h: number }, rot: number, sx: number, sy: number) => {
      const a = (rot * Math.PI) / 180;
      const [ex, ey] = [(sx * k.w) / 2, (sy * k.h) / 2];
      return [k.x + k.w / 2 + ex * Math.cos(a) - ey * Math.sin(a), k.y + k.h / 2 + ex * Math.sin(a) + ey * Math.cos(a)];
    };
    for (const rot of [30, 90, -45, 200]) {
      for (const [asa, sx, sy] of [["se", -1, -1], ["no", 1, 1], ["ne", -1, 1]] as [Asa, number, number][]) {
        const r = redimensionar({ ...c, rot }, asa, 6, 4, null).caja;
        const [antes, despues] = [esquina(c, rot, sx, sy), esquina(r, rot, sx, sy)];
        expect(despues[0]).toBeCloseTo(antes[0], 1);
        expect(despues[1]).toBeCloseTo(antes[1], 1);
      }
    }
    // Girada 90°, tirar hacia abajo del lado «este» la alarga.
    expect(redimensionar({ ...c, rot: 90 }, "e", 0, 10, null).caja).toMatchObject({ w: 50, h: 20 });
  });
});

describe("selección en la hoja", () => {
  it("cuenta el giro y da margen a las líneas finas", () => {
    const linea = { x: 50, y: 100, w: 100, h: 0.5 };
    expect(contiene(linea, 100, 101)).toBe(false);
    expect(contiene(linea, 100, 101, 1)).toBe(true);
    expect(contiene({ ...linea, rot: 90 }, 100.25, 60, 1)).toBe(true);
    expect(contiene({ ...linea, rot: 90 }, 60, 100.25, 1)).toBe(false);
  });

  it("de delante atrás, la zona al final, sin lo oculto ni lo bloqueado", () => {
    const d = estudio();
    const banda = orden(d)[0];
    const enLogo = bajoElPunto(d, "primera", 30, 20);
    expect(enLogo).toHaveLength(2);
    expect(enLogo[1]).toBe(banda);
    expect(bajoElPunto(cambiarElemento(d, "primera", banda, { bloqueado: true }), "primera", 30, 20)).toEqual([enLogo[0]]);
    expect(bajoElPunto(cambiarElemento(d, "primera", banda, { oculto: true }), "primera", 30, 20)).toEqual([enLogo[0]]);
    expect(bajoElPunto(d, "primera", 100, 150)).toEqual([ZONA]);
    expect(bajoElPunto(d, "portada", 100, 150)).toEqual([]);
  });
});

describe("zona de contenido", () => {
  it("al cambiarla cambian los márgenes de todas las hojas", () => {
    const d = conZona(estudio(), "primera", { x: 30, y: 110, w: 150, h: 157 });
    expect(d.tema.margenes).toEqual({ sup: 24, inf: 30, izq: 30, der: 30 });
    expect(cajaZona(d, "primera")).toEqual({ x: 30, y: 110, w: 150, h: 157 });
    expect(cajaZona(d, "siguientes")).toEqual({ x: 30, y: 24, w: 150, h: 243 });
    const s = conZona(d, "siguientes", { x: 30, y: 40, w: 150, h: 227 });
    expect(s.tema.margenes.sup).toBe(40);
    expect(cajaZona(s, "primera")!.y).toBe(110);
  });

  it("se haga lo que se haga, el diseño sigue siendo válido", () => {
    const extremos = [-50, 0, 4, 59, 61, 130, 290, 400];
    for (const pagina of ["primera", "siguientes"] as const)
      for (const x of extremos) for (const y of extremos) for (const w of extremos) for (const h of extremos) {
        expect(() => validarDiseno(conZona(estudio(), pagina, { x, y, w, h }))).not.toThrow();
      }
  });

  it("al moverla se para en los límites sin deformarse", () => {
    const d = estudio();
    const z = cajaZona(d, "primera")!;
    for (const [dx, dy] of [[99, 99], [-99, -999], [5, -10]]) {
      const c = moverZona("primera", z, dx, dy);
      const r = cajaZona(conZona(d, "primera", c), "primera")!;
      expect(r.w).toBeCloseTo(z.w);
      expect(r.h).toBeCloseTo(z.h);
    }
  });
});
