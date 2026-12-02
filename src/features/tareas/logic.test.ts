import { describe, expect, it } from "vitest";
import {
  agendaSemana,
  agruparPorMes,
  columnaKanban,
  mesEfectivo,
  moverTarea,
  tareaVencida,
  validarPlan,
  validarTarea,
  type AccionCliente,
} from "./logic";
import type { Tarea } from "./types";

let sig = 1;
function tarea(p: Partial<Tarea> = {}): Tarea {
  return {
    id: sig++,
    proyecto_id: 1,
    cliente_id: null,
    titulo: "T",
    descripcion: null,
    mes: null,
    fecha_limite: null,
    prioridad: "media",
    estado: "pendiente",
    orden: 0,
    completada_en: null,
    creado_en: null,
    proyecto_nombre: "Plan",
    proyecto_color: "#000000",
    proyecto_estado: "activo",
    cliente_nombre: null,
    ...p,
  };
}

describe("mes y vencimiento", () => {
  it("usa el mes de la fecha si no tiene mes", () => {
    expect(mesEfectivo({ mes: "2027-01", fecha_limite: "2027-02-03" })).toBe("2027-01");
    expect(mesEfectivo({ mes: null, fecha_limite: "2027-02-03" })).toBe("2027-02");
    expect(mesEfectivo({ mes: null, fecha_limite: null })).toBeNull();
  });
  it("una tarea hecha nunca está vencida", () => {
    expect(tareaVencida({ estado: "pendiente", fecha_limite: "2027-01-01" }, "2027-01-02")).toBe(true);
    expect(tareaVencida({ estado: "hecha", fecha_limite: "2027-01-01" }, "2027-01-02")).toBe(false);
    expect(tareaVencida({ estado: "pendiente", fecha_limite: "2027-01-02" }, "2027-01-02")).toBe(false);
  });
});

describe("agruparPorMes", () => {
  const ts = [
    tarea({ titulo: "sin mes" }),
    tarea({ titulo: "ene baja", mes: "2027-01", prioridad: "baja" }),
    tarea({ titulo: "dic hecha", mes: "2026-12", estado: "hecha" }),
    tarea({ titulo: "ene alta", mes: "2027-01", prioridad: "alta" }),
    tarea({ titulo: "ene en curso", mes: "2027-01", estado: "en_curso", prioridad: "baja" }),
    tarea({ titulo: "por fecha", fecha_limite: "2026-12-20" }),
  ];
  it("ordena meses cronológicamente y deja sin mes al final", () => {
    const g = agruparPorMes(ts, false);
    expect(g.map((x) => x.mes)).toEqual(["2026-12", "2027-01", null]);
    expect(g[0].pendientes).toBe(1);
  });
  it("dentro del mes: en curso, luego por prioridad", () => {
    const ene = agruparPorMes(ts, false)[1].tareas.map((t) => t.titulo);
    expect(ene).toEqual(["ene en curso", "ene alta", "ene baja"]);
  });
  it("puede ocultar las hechas", () => {
    expect(agruparPorMes(ts, true)[0].tareas.map((t) => t.titulo)).toEqual(["por fecha"]);
  });
});

describe("moverTarea (Kanban)", () => {
  const a = tarea({ id: 101, estado: "pendiente", orden: 0 });
  const b = tarea({ id: 102, estado: "pendiente", orden: 1 });
  const c = tarea({ id: 103, estado: "pendiente", orden: 2 });
  const x = tarea({ id: 104, estado: "en_curso", orden: 0 });
  const todas = [a, b, c, x];

  it("reordena dentro de la misma columna", () => {
    expect(moverTarea(todas, 103, "pendiente", 101)).toEqual([
      { id: 103, estado: "pendiente", orden: 0 },
      { id: 101, estado: "pendiente", orden: 1 },
      { id: 102, estado: "pendiente", orden: 2 },
    ]);
  });
  it("mueve a otra columna al final o antes de una tarjeta", () => {
    expect(moverTarea(todas, 102, "en_curso", null)).toEqual([{ id: 102, estado: "en_curso", orden: 1 }]);
    expect(moverTarea(todas, 102, "en_curso", 104)).toEqual([
      { id: 102, estado: "en_curso", orden: 0 },
      { id: 104, estado: "en_curso", orden: 1 },
    ]);
  });
  it("no cambia nada si se suelta en el mismo sitio", () => {
    expect(moverTarea(todas, 103, "pendiente", null)).toEqual([]);
    expect(moverTarea(todas, 101, "pendiente", 101)).toEqual([]);
  });
  it("columnaKanban ordena por orden manual", () => {
    expect(columnaKanban([c, a, b, x], "pendiente").map((t) => t.id)).toEqual([101, 102, 103]);
  });
});

describe("agendaSemana", () => {
  // Miércoles 2 de diciembre de 2026; la semana acaba el domingo 6.
  const hoy = "2026-12-02";
  const cli = (p: Partial<AccionCliente>): AccionCliente => ({
    id: sig++,
    nombre_negocio: "Bar",
    proxima_accion: "Llamar",
    fecha_proxima_accion: null,
    archivado: 0,
    ...p,
  });

  it("separa atrasado, hoy, resto de la semana y el mes sin fecha", () => {
    const ag = agendaSemana(
      [
        tarea({ titulo: "atrasada", fecha_limite: "2026-11-28" }),
        tarea({ titulo: "hoy", fecha_limite: hoy }),
        tarea({ titulo: "viernes", fecha_limite: "2026-12-04" }),
        tarea({ titulo: "semana que viene", fecha_limite: "2026-12-07" }),
        tarea({ titulo: "hecha hoy", fecha_limite: hoy, estado: "hecha" }),
        tarea({ titulo: "diciembre", mes: "2026-12" }),
        tarea({ titulo: "enero", mes: "2027-01" }),
      ],
      [
        cli({ nombre_negocio: "Bar vencido", fecha_proxima_accion: "2026-12-01" }),
        cli({ nombre_negocio: "Bar hoy", fecha_proxima_accion: hoy }),
        cli({ nombre_negocio: "Archivado", fecha_proxima_accion: hoy, archivado: 1 }),
        cli({ nombre_negocio: "Sin fecha" }),
      ],
      hoy,
    );
    const nombre = (e: (typeof ag.hoy)[number]) => (e.tipo === "tarea" ? e.tarea.titulo : e.cliente.nombre_negocio);
    expect(ag.atrasado.map(nombre)).toEqual(["atrasada", "Bar vencido"]);
    expect(ag.hoy.map(nombre)).toEqual(["Bar hoy", "hoy"]);
    expect(ag.semana.map((d) => d.dia)).toEqual(["2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(ag.semana[1].elementos.map(nombre)).toEqual(["viernes"]);
    expect(ag.mesSinFecha.map((t) => t.titulo)).toEqual(["diciembre"]);
  });
});

describe("validación", () => {
  it("valida la tarea", () => {
    const base = { proyecto_id: 1, cliente_id: null, titulo: "X", descripcion: null, mes: null, fecha_limite: null, prioridad: "media" as const, estado: "pendiente" as const };
    expect(validarTarea(base)).toEqual({});
    expect(Object.keys(validarTarea({ ...base, titulo: " ", proyecto_id: 0, mes: "2027-13" })).sort()).toEqual([
      "mes",
      "proyecto_id",
      "titulo",
    ]);
  });
  it("valida y normaliza el plan", () => {
    const p = validarPlan({ proyecto: { nombre: " Plan " }, tareas: [{ mes: "2026-12", titulo: " Hacer algo " }] });
    expect(p.proyecto.nombre).toBe("Plan");
    expect(p.proyecto.color).toMatch(/^#/);
    expect(p.tareas[0]).toEqual({ mes: "2026-12", titulo: "Hacer algo", prioridad: "media", descripcion: undefined });
    expect(() => validarPlan({ proyecto: { nombre: "P" }, tareas: [{ mes: "dic", titulo: "x" }] })).toThrow(/mes no válido/);
    expect(() => validarPlan({ proyecto: {}, tareas: [] })).toThrow(/proyecto.nombre/);
  });
});
