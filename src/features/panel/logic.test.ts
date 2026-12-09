import { describe, expect, it } from "vitest";
import { clienteVacio, type Cliente } from "../clientes/types";
import type { Tarea } from "../tareas/types";
import {
  accionesPendientes,
  calcularEmbudo,
  calcularIndicadores,
  cobrosPendientes,
  entregasProximas,
  contactosNuevos,
  demosYReuniones,
  facturacion,
  mrr,
  periodos,
  revisionSemanal,
  tareasDeHoy,
} from "./logic";
import type { DatosPanel, FacturaPanel, InteraccionPanel } from "./types";

// Miércoles 9 de diciembre de 2026: semana del lunes 7 al domingo 13.
const HOY = "2026-12-09";
let sig = 1;

const OBJETIVOS = {
  objetivo_contactos_semana: 20,
  objetivo_demos_semana: 3,
  objetivo_presupuestos_mes: 4,
  objetivo_facturacion_mes_cent: 150000,
  objetivo_mrr_cent: 30000,
};

function cliente(p: Partial<Cliente> = {}): Cliente {
  return { ...clienteVacio(), id: sig++, archivado: 0, creado_en: "", actualizado_en: "", nombre_negocio: "Bar", ...p };
}
function inter(p: Partial<InteraccionPanel>): InteraccionPanel {
  return { id: sig++, cliente_id: 1, cliente_nombre: "Bar", fecha: `${HOY} 10:00`, tipo: "whatsapp", estado_cliente: "por_contactar", ...p };
}
function factura(p: Partial<FacturaPanel>): FacturaPanel {
  return { id: sig++, numero: "F-2026-001", cliente_id: 1, cliente_nombre: "Bar", fecha: HOY, base_cent: 10000, total_cent: 12100, estado: "pendiente", ...p };
}
function tarea(p: Partial<Tarea>): Tarea {
  return {
    id: sig++, proyecto_id: 1, cliente_id: null, titulo: "T", descripcion: null, mes: null, fecha_limite: null,
    prioridad: "media", estado: "pendiente", orden: 0, completada_en: null, creado_en: null,
    proyecto_nombre: "Plan", proyecto_color: "#000", proyecto_estado: "activo", cliente_nombre: null, ...p,
  };
}
function datos(p: Partial<DatosPanel> = {}): DatosPanel {
  return { objetivos: OBJETIVOS, clientes: [], interacciones: [], presupuestos: [], facturas: [], recurrentes: [], tareas: [], documentos: [], proyectos: [], ...p };
}

describe("periodos", () => {
  it("semana de lunes a domingo y mes natural", () => {
    expect(periodos(HOY)).toEqual({
      semana: { inicio: "2026-12-07", fin: "2026-12-13" },
      mes: { inicio: "2026-12-01", fin: "2026-12-31", nombre: "Diciembre 2026" },
    });
  });
});

describe("indicadores", () => {
  it("cuenta contactos nuevos una vez por cliente y solo si estaba por contactar", () => {
    const ints = [
      inter({ cliente_id: 1, fecha: "2026-12-07 09:00" }),
      inter({ cliente_id: 1, fecha: "2026-12-08 09:00" }), // mismo cliente
      inter({ cliente_id: 2, fecha: "2026-12-13 23:00" }), // domingo, cuenta
      inter({ cliente_id: 3, fecha: "2026-12-06 20:00" }), // semana anterior
      inter({ cliente_id: 4, estado_cliente: "contactado" }), // ya estaba contactado
    ];
    expect(contactosNuevos(ints, "2026-12-07", "2026-12-13").map((i) => i.cliente_id)).toEqual([1, 2]);
  });

  it("demos y reuniones de la semana", () => {
    const ints = [inter({ tipo: "demo" }), inter({ tipo: "reunion", estado_cliente: "respondio" }), inter({ tipo: "llamada" })];
    expect(demosYReuniones(ints, "2026-12-07", "2026-12-13")).toHaveLength(2);
  });

  it("facturación del mes sin borradores y MRR de cuotas vigentes", () => {
    const fs = [
      factura({ base_cent: 90000 }),
      factura({ base_cent: 50000, estado: "cobrada" }),
      factura({ base_cent: 70000, estado: "borrador" }),
      factura({ base_cent: 30000, fecha: "2026-11-30" }),
    ];
    expect(facturacion(fs, "2026-12-01", "2026-12-31")).toBe(140000);
    expect(
      mrr(
        [
          { importe_mensual_cent: 5900, activo: 1, fecha_inicio: "2026-11-01", fecha_fin: null },
          { importe_mensual_cent: 4500, activo: 1, fecha_inicio: "2026-12-01", fecha_fin: "2027-06-30" },
          { importe_mensual_cent: 4500, activo: 0, fecha_inicio: "2026-01-01", fecha_fin: null },
          { importe_mensual_cent: 4500, activo: 1, fecha_inicio: "2027-01-01", fecha_fin: null }, // aún no empieza
          { importe_mensual_cent: 4500, activo: 1, fecha_inicio: "2026-01-01", fecha_fin: "2026-11-30" }, // ya terminó
        ],
        HOY,
      ),
    ).toBe(10400);
  });

  it("calcula valor, objetivo, progreso y ritmo", () => {
    const ind = calcularIndicadores(
      datos({
        interacciones: [inter({ cliente_id: 1 }), inter({ cliente_id: 2, tipo: "demo" })],
        presupuestos: [
          { id: 1, numero: "P-1", cliente_id: 1, fecha: "2026-12-02", estado: "enviado", enviado_en: null },
          { id: 2, numero: "P-2", cliente_id: 1, fecha: "2026-12-03", estado: "borrador", enviado_en: null },
          // Fechado en noviembre pero enviado este mes: cuenta.
          { id: 3, numero: "P-3", cliente_id: 1, fecha: "2026-11-28", estado: "aceptado", enviado_en: "2026-12-01 09:00" },
          // Enviado en noviembre: no cuenta.
          { id: 4, numero: "P-4", cliente_id: 1, fecha: "2026-11-20", estado: "enviado", enviado_en: "2026-11-21 09:00" },
        ],
        facturas: [factura({ base_cent: 75000 })],
      }),
      HOY,
    );
    const por = Object.fromEntries(ind.map((i) => [i.clave, i]));
    expect(por.contactos).toMatchObject({ valor: 2, objetivo: 20, progreso: 0.1 });
    expect(por.demos.valor).toBe(1);
    expect(por.presupuestos.valor).toBe(2);
    expect(por.facturacion).toMatchObject({ valor: 75000, progreso: 0.5, formato: "euros" });
    expect(por.mrr).toMatchObject({ valor: 0, ritmo: null });
    // Miércoles = 3 de 7 días; día 9 de 31.
    expect(por.contactos.ritmo).toBeCloseTo(3 / 7);
    expect(por.facturacion.ritmo).toBeCloseTo(9 / 31);
  });

  it("sin objetivo, el progreso es null", () => {
    const ind = calcularIndicadores(datos({ objetivos: { ...OBJETIVOS, objetivo_demos_semana: 0 } }), HOY);
    expect(ind.find((i) => i.clave === "demos")?.progreso).toBeNull();
  });
});

describe("embudo", () => {
  it("cuenta clientes actuales y los que alcanzaron cada etapa, con conversión", () => {
    const cs = [
      cliente({ id: 1, estado: "por_contactar" }),
      cliente({ id: 2, estado: "por_contactar" }),
      cliente({ id: 3, estado: "contactado" }),
      cliente({ id: 4, estado: "demo_reunion" }),
      cliente({ id: 5, estado: "ganado" }),
      cliente({ id: 6, estado: "perdido" }), // llegó a "respondió" según sus interacciones
      cliente({ id: 7, estado: "perdido" }), // sin interacciones: cuenta en la primera etapa
      cliente({ id: 8, estado: "ganado", archivado: 1 }), // archivado: no cuenta
    ];
    const ints = [
      { cliente_id: 6, estado_cliente: "contactado" as const },
      { cliente_id: 6, estado_cliente: "respondio" as const },
    ];
    const e = calcularEmbudo(cs, ints);
    expect(e.total).toBe(7);
    expect(e.perdidos).toBe(2);
    expect(e.etapas.map((x) => x.actuales)).toEqual([2, 1, 0, 1, 0, 1]);
    expect(e.etapas.map((x) => x.alcanzaron)).toEqual([7, 4, 3, 2, 1, 1]);
    expect(e.etapas[0].conversion).toBeNull();
    expect(e.etapas[1].conversion).toBeCloseTo(4 / 7);
    expect(e.etapas[5].conversion).toBe(1);
  });

  it("sin clientes no divide por cero", () => {
    const e = calcularEmbudo([], []);
    expect(e.etapas.every((x) => x.alcanzaron === 0 && x.conversion === null)).toBe(true);
  });
});

describe("listas", () => {
  it("próximas acciones vencidas y de hoy, sin archivados", () => {
    const cs = [
      cliente({ nombre_negocio: "Hoy", fecha_proxima_accion: HOY }),
      cliente({ nombre_negocio: "Vencida", fecha_proxima_accion: "2026-12-01" }),
      cliente({ nombre_negocio: "Mañana", fecha_proxima_accion: "2026-12-10" }),
      cliente({ nombre_negocio: "Archivado", fecha_proxima_accion: "2026-12-01", archivado: 1 }),
    ];
    expect(accionesPendientes(cs, HOY).map((c) => c.nombre_negocio)).toEqual(["Vencida", "Hoy"]);
  });

  it("tareas de hoy y atrasadas sin hacer", () => {
    const ts = [
      tarea({ titulo: "hoy", fecha_limite: HOY }),
      tarea({ titulo: "atrasada", fecha_limite: "2026-12-01" }),
      tarea({ titulo: "hecha", fecha_limite: HOY, estado: "hecha" }),
      tarea({ titulo: "mañana", fecha_limite: "2026-12-10" }),
      tarea({ titulo: "terminado", fecha_limite: HOY, proyecto_estado: "terminado" }),
    ];
    expect(tareasDeHoy(ts, HOY).map((t) => t.titulo)).toEqual(["atrasada", "hoy"]);
  });

  it("cobros pendientes vencen a los 30 días", () => {
    const c = cobrosPendientes(
      [
        factura({ numero: "reciente", fecha: "2026-12-01" }),
        factura({ numero: "vieja", fecha: "2026-11-08" }), // 31 días
        factura({ numero: "cobrada", estado: "cobrada" }),
        factura({ numero: "borrador", estado: "borrador" }),
      ],
      HOY,
    );
    expect(c.map((x) => [x.numero, x.dias, x.vencida])).toEqual([
      ["vieja", 31, true],
      ["reciente", 8, false],
    ]);
  });
});

describe("revisión semanal", () => {
  it("genera el resumen para copiar", () => {
    const texto = revisionSemanal(
      datos({
        clientes: [cliente({ nombre_negocio: "Bar Sol", proxima_accion: "Enviar demo", fecha_proxima_accion: "2026-12-15" })],
        interacciones: [inter({ cliente_nombre: "Bar Sol", fecha: "2026-12-08 11:00" }), inter({ cliente_nombre: "Café Luna", tipo: "demo", estado_cliente: "respondio", fecha: "2026-12-09 17:00" })],
        tareas: [
          tarea({ titulo: "Portfolio", estado: "hecha", completada_en: "2026-12-08 18:00:00" }),
          tarea({ titulo: "Atrasada", fecha_limite: "2026-12-02" }),
        ],
      }),
      HOY,
    );
    expect(texto).toContain("REVISIÓN SEMANAL · 07/12/2026 – 13/12/2026");
    expect(texto).toContain("Contactos nuevos (esta semana): 1 de 20 (5 %)");
    expect(texto).toContain("Facturación (este mes · base imponible): 0,00 € de 1.500,00 €");
    expect(texto).toContain("CLIENTES CONTACTADOS POR PRIMERA VEZ (1)\n  • Bar Sol (whatsapp, 08/12)");
    expect(texto).toContain("09/12 · Demo con Café Luna");
    expect(texto).toContain("TAREAS HECHAS (1)\n  • Portfolio [Plan]");
    expect(texto).toContain("Atrasada (atrasada desde el 02/12)");
    expect(texto).toContain("15/12 · Bar Sol: Enviar demo");
  });
});

describe("entregasProximas", () => {
  it("solo proyectos activos con la entrega pasada o en 7 días, por fecha", () => {
    const p = (id: number, fecha_entrega: string | null, estado: "activo" | "en_pausa" = "activo") => ({ id, nombre: "P", color: "#000", estado, fecha_entrega, cliente_nombre: null });
    const lista = [p(1, "2027-01-17"), p(2, "2027-01-18"), p(3, "2027-01-02"), p(4, "2027-01-10", "en_pausa"), p(5, null)];
    expect(entregasProximas(lista, "2027-01-10").map((x) => x.id)).toEqual([3, 1]);
  });
});
