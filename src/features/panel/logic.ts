/** Cálculos del panel sin UI ni base de datos (se prueban con Vitest). */
import { ESTADOS_CLIENTE, TIPOS_INTERACCION, etiqueta, type EstadoCliente } from "../../types";
import { diasSemana, finSemana, inicioSemana, limitesMes, mesDe, nombreMes, sumarMeses } from "../../lib/fechas";
import { formatEuros, formatFecha, sumarDias } from "../../lib/format";
import type { Cliente } from "../clientes/types";
import { avisoEntrega } from "../proyectos/logic";
import type { Tarea } from "../tareas/types";
import type { DatosPanel, FacturaPanel, InteraccionPanel, Objetivos, ProyectoPanel, RecurrentePanel } from "./types";

// ---------------------------------------------------------------- periodos

export interface Periodos {
  semana: { inicio: string; fin: string };
  mes: { inicio: string; fin: string; nombre: string };
}

export function periodos(hoy: string): Periodos {
  const m = limitesMes(mesDe(hoy));
  return {
    semana: { inicio: inicioSemana(hoy), fin: finSemana(hoy) },
    mes: { ...m, nombre: nombreMes(mesDe(hoy)) },
  };
}

/** ¿La fecha (o fecha y hora) cae entre inicio y fin, ambos incluidos? */
export function enRango(fecha: string | null | undefined, inicio: string, fin: string): boolean {
  if (!fecha) return false;
  const d = fecha.slice(0, 10);
  return d >= inicio && d <= fin;
}

// ---------------------------------------------------------------- indicadores

export interface Indicador {
  clave: "contactos" | "demos" | "presupuestos" | "facturacion" | "mrr";
  titulo: string;
  periodo: string;
  valor: number;
  objetivo: number;
  formato: "numero" | "euros";
  /** valor / objetivo (puede pasar de 1). null si no hay objetivo. */
  progreso: number | null;
  /** Parte del periodo ya transcurrida (0–1), para marcar el ritmo. null si no aplica. */
  ritmo: number | null;
}

/** Contactos nuevos: clientes distintos con alguna interacción esta semana cuando estaban "Por contactar". */
export function contactosNuevos(interacciones: InteraccionPanel[], inicio: string, fin: string): InteraccionPanel[] {
  const vistos = new Set<number>();
  return interacciones
    .filter((i) => i.estado_cliente === "por_contactar" && enRango(i.fecha, inicio, fin))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .filter((i) => !vistos.has(i.cliente_id) && vistos.add(i.cliente_id));
}

export function demosYReuniones(interacciones: InteraccionPanel[], inicio: string, fin: string): InteraccionPanel[] {
  return interacciones
    .filter((i) => (i.tipo === "demo" || i.tipo === "reunion") && enRango(i.fecha, inicio, fin))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Facturación (base imponible) de un periodo; no cuenta borradores. */
export function facturacion(facturas: FacturaPanel[], inicio: string, fin: string): number {
  return facturas
    .filter((f) => f.estado !== "borrador" && enRango(f.fecha, inicio, fin))
    .reduce((s, f) => s + f.base_cent, 0);
}

/** MRR: suma de cuotas recurrentes activas y vigentes en la fecha dada. */
export function mrr(recurrentes: RecurrentePanel[], fecha: string): number {
  return recurrentes
    .filter((r) => r.activo && r.fecha_inicio.slice(0, 10) <= fecha && (!r.fecha_fin || r.fecha_fin.slice(0, 10) >= fecha))
    .reduce((s, r) => s + r.importe_mensual_cent, 0);
}

function ritmoSemana(hoy: string): number {
  return (diasSemana(hoy).indexOf(hoy) + 1) / 7;
}

function ritmoMes(hoy: string): number {
  const { fin } = limitesMes(mesDe(hoy));
  return Number(hoy.slice(8, 10)) / Number(fin.slice(8, 10));
}

const prog = (valor: number, objetivo: number) => (objetivo > 0 ? valor / objetivo : null);

export function calcularIndicadores(d: DatosPanel, hoy: string): Indicador[] {
  const p = periodos(hoy);
  const o: Objetivos = d.objetivos;
  const contactos = contactosNuevos(d.interacciones, p.semana.inicio, p.semana.fin).length;
  const demos = demosYReuniones(d.interacciones, p.semana.inicio, p.semana.fin).length;
  // Cuenta por fecha de envío (si no consta, por la fecha del presupuesto).
  const presupuestos = d.presupuestos.filter(
    (x) => x.estado !== "borrador" && enRango(x.enviado_en ?? x.fecha, p.mes.inicio, p.mes.fin),
  ).length;
  const fact = facturacion(d.facturas, p.mes.inicio, p.mes.fin);
  const ingresosRecurrentes = mrr(d.recurrentes, hoy);
  const rs = ritmoSemana(hoy);
  const rm = ritmoMes(hoy);

  return [
    { clave: "contactos", titulo: "Contactos nuevos", periodo: "esta semana", valor: contactos, objetivo: o.objetivo_contactos_semana, formato: "numero", progreso: prog(contactos, o.objetivo_contactos_semana), ritmo: rs },
    { clave: "demos", titulo: "Demos o reuniones", periodo: "esta semana", valor: demos, objetivo: o.objetivo_demos_semana, formato: "numero", progreso: prog(demos, o.objetivo_demos_semana), ritmo: rs },
    { clave: "presupuestos", titulo: "Presupuestos enviados", periodo: "este mes", valor: presupuestos, objetivo: o.objetivo_presupuestos_mes, formato: "numero", progreso: prog(presupuestos, o.objetivo_presupuestos_mes), ritmo: rm },
    { clave: "facturacion", titulo: "Facturación", periodo: "este mes · base imponible", valor: fact, objetivo: o.objetivo_facturacion_mes_cent, formato: "euros", progreso: prog(fact, o.objetivo_facturacion_mes_cent), ritmo: rm },
    { clave: "mrr", titulo: "Ingresos recurrentes", periodo: "MRR · cuotas activas", valor: ingresosRecurrentes, objetivo: o.objetivo_mrr_cent, formato: "euros", progreso: prog(ingresosRecurrentes, o.objetivo_mrr_cent), ritmo: null },
  ];
}

export function formatIndicador(i: Pick<Indicador, "formato">, v: number): string {
  return i.formato === "euros" ? formatEuros(v) : String(v);
}

// ---------------------------------------------------------------- embudo

/** Etapas en orden; "Perdido" se trata aparte porque puede ocurrir en cualquier etapa. */
export const ETAPAS: EstadoCliente[] = ["por_contactar", "contactado", "respondio", "demo_reunion", "presupuesto_enviado", "ganado"];

export interface EtapaEmbudo {
  estado: EstadoCliente;
  /** Clientes que están ahora en esta etapa. */
  actuales: number;
  /** Clientes que han llegado al menos a esta etapa (aunque hayan seguido o se hayan perdido después). */
  alcanzaron: number;
  /** alcanzaron / alcanzaron de la etapa anterior. null en la primera o si la anterior es 0. */
  conversion: number | null;
}

export interface Embudo {
  etapas: EtapaEmbudo[];
  perdidos: number;
  total: number;
}

/**
 * Embudo de clientes no archivados. Para un cliente perdido, la etapa a la
 * que llegó se deduce de sus interacciones (el estado más avanzado en que
 * estaba al registrarlas); si no tiene, cuenta como "Por contactar".
 */
export function calcularEmbudo(clientes: Pick<Cliente, "id" | "estado" | "archivado">[], interacciones: Pick<InteraccionPanel, "cliente_id" | "estado_cliente">[]): Embudo {
  const rango = (e: EstadoCliente | null) => (e ? ETAPAS.indexOf(e) : -1);
  const maxPorCliente = new Map<number, number>();
  for (const i of interacciones) {
    const r = rango(i.estado_cliente);
    if (r > (maxPorCliente.get(i.cliente_id) ?? -1)) maxPorCliente.set(i.cliente_id, r);
  }

  const activos = clientes.filter((c) => !c.archivado);
  const alcanzado = activos.map((c) => (c.estado === "perdido" ? Math.max(0, maxPorCliente.get(c.id) ?? 0) : rango(c.estado)));

  const etapas = ETAPAS.map((estado, k) => ({
    estado,
    actuales: activos.filter((c) => c.estado === estado).length,
    alcanzaron: alcanzado.filter((r) => r >= k).length,
    conversion: null as number | null,
  }));
  etapas.forEach((e, k) => {
    if (k > 0 && etapas[k - 1].alcanzaron > 0) e.conversion = e.alcanzaron / etapas[k - 1].alcanzaron;
  });

  return { etapas, perdidos: activos.filter((c) => c.estado === "perdido").length, total: activos.length };
}

// ---------------------------------------------------------------- listas

export function accionesPendientes(clientes: Cliente[], hoy: string): Cliente[] {
  return clientes
    .filter((c) => !c.archivado && c.fecha_proxima_accion && c.fecha_proxima_accion.slice(0, 10) <= hoy)
    .sort((a, b) => a.fecha_proxima_accion!.localeCompare(b.fecha_proxima_accion!));
}

/** Tareas para hoy y atrasadas (sin hacer), de proyectos no terminados. */
export function tareasDeHoy(tareas: Tarea[], hoy: string): Tarea[] {
  return tareas
    .filter((t) => t.estado !== "hecha" && t.proyecto_estado !== "terminado" && t.fecha_limite && t.fecha_limite <= hoy)
    .sort((a, b) => a.fecha_limite!.localeCompare(b.fecha_limite!) || a.orden - b.orden);
}

/** Proyectos activos que se entregan en 7 días o con la entrega pasada. */
export function entregasProximas(proyectos: ProyectoPanel[], hoy: string): ProyectoPanel[] {
  return proyectos.filter((p) => avisoEntrega(p, hoy)).sort((a, b) => a.fecha_entrega!.localeCompare(b.fecha_entrega!));
}

export const DIAS_VENCIMIENTO = 30;

export interface Cobro extends FacturaPanel {
  dias: number;
  vencida: boolean;
}

function diasEntre(desde: string, hasta: string): number {
  const a = new Date(`${desde.slice(0, 10)}T00:00:00`);
  const b = new Date(`${hasta.slice(0, 10)}T00:00:00`);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/** Facturas sin cobrar, de la más antigua a la más reciente; vencidas a partir de 30 días. */
export function cobrosPendientes(facturas: FacturaPanel[], hoy: string): Cobro[] {
  return facturas
    .filter((f) => f.estado === "pendiente" || f.estado === "vencida")
    .map((f) => {
      const dias = diasEntre(f.fecha, hoy);
      return { ...f, dias, vencida: f.estado === "vencida" || dias > DIAS_VENCIMIENTO };
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// ---------------------------------------------------------------- revisión del viernes

function lista(items: string[], vacio = "  (nada)"): string {
  return items.length ? items.map((s) => `  • ${s}`).join("\n") : vacio;
}

const corta = (iso: string) => formatFecha(iso).slice(0, 5); // dd/mm

/** Resumen de la semana en texto plano, para copiar y pegar (notas, WhatsApp, email). */
export function revisionSemanal(d: DatosPanel, hoy: string): string {
  const p = periodos(hoy);
  const { inicio, fin } = p.semana;
  const ind = calcularIndicadores(d, hoy);
  const contactos = contactosNuevos(d.interacciones, inicio, fin);
  const demos = demosYReuniones(d.interacciones, inicio, fin);
  const hechas = d.tareas
    .filter((t) => t.estado === "hecha" && enRango(t.completada_en, inicio, fin))
    .sort((a, b) => (a.completada_en ?? "").localeCompare(b.completada_en ?? ""));
  const atrasadas = tareasDeHoy(d.tareas, hoy).filter((t) => t.fecha_limite! < hoy);
  const vencidas = accionesPendientes(d.clientes, hoy).filter((c) => c.fecha_proxima_accion!.slice(0, 10) < hoy);
  const embudo = calcularEmbudo(d.clientes, d.interacciones);

  const lunesQueViene = sumarDias(fin, 1);
  const domingoQueViene = sumarDias(fin, 7);
  const proximasTareas = d.tareas
    .filter((t) => t.estado !== "hecha" && enRango(t.fecha_limite, lunesQueViene, domingoQueViene))
    .sort((a, b) => a.fecha_limite!.localeCompare(b.fecha_limite!));
  const proximasAcciones = d.clientes
    .filter((c) => !c.archivado && enRango(c.fecha_proxima_accion, lunesQueViene, domingoQueViene))
    .sort((a, b) => a.fecha_proxima_accion!.localeCompare(b.fecha_proxima_accion!));
  const mesQueViene = sumarMeses(mesDe(hoy), 1);
  const tareasMesSinFecha = d.tareas.filter((t) => t.estado !== "hecha" && !t.fecha_limite && t.mes === mesDe(hoy)).length;

  const cobros = cobrosPendientes(d.facturas, hoy);

  const partes = [
    `REVISIÓN SEMANAL · ${formatFecha(inicio)} – ${formatFecha(fin)}`,
    "",
    "NÚMEROS",
    ...ind.map((i) => {
      const pct = i.progreso === null ? "" : ` (${Math.round(i.progreso * 100)} %)`;
      return `  • ${i.titulo} (${i.periodo}): ${formatIndicador(i, i.valor)} de ${formatIndicador(i, i.objetivo)}${pct}`;
    }),
    "",
    `EMBUDO (${embudo.total} clientes)`,
    `  ${embudo.etapas.map((e) => `${etiqueta(ESTADOS_CLIENTE, e.estado)} ${e.actuales}`).join(" · ")} · Perdido ${embudo.perdidos}`,
    "",
    `CLIENTES CONTACTADOS POR PRIMERA VEZ (${contactos.length})`,
    lista(contactos.map((i) => `${i.cliente_nombre} (${etiqueta(TIPOS_INTERACCION, i.tipo).toLowerCase()}, ${corta(i.fecha)})`)),
    "",
    `DEMOS Y REUNIONES (${demos.length})`,
    lista(demos.map((i) => `${corta(i.fecha)} · ${etiqueta(TIPOS_INTERACCION, i.tipo)} con ${i.cliente_nombre}`)),
    "",
    `TAREAS HECHAS (${hechas.length})`,
    lista(hechas.map((t) => `${t.titulo} [${t.proyecto_nombre}]`)),
    "",
    "PENDIENTE",
    lista(
      [
        ...vencidas.map((c) => `${c.nombre_negocio}: ${c.proxima_accion ?? "próxima acción"} (vencida el ${corta(c.fecha_proxima_accion!)})`),
        ...atrasadas.map((t) => `${t.titulo} (atrasada desde el ${corta(t.fecha_limite!)})`),
        ...cobros.map((c) => `Cobrar ${c.numero} a ${c.cliente_nombre}: ${formatEuros(c.total_cent)}${c.vencida ? " (vencida)" : ""}`),
        ...(tareasMesSinFecha ? [`${tareasMesSinFecha} tareas de ${p.mes.nombre.toLowerCase()} sin fecha concreta`] : []),
      ],
      "  (todo al día)",
    ),
    "",
    `SEMANA QUE VIENE (${corta(lunesQueViene)} – ${corta(domingoQueViene)})`,
    lista([
      ...proximasAcciones.map((c) => `${corta(c.fecha_proxima_accion!)} · ${c.nombre_negocio}: ${c.proxima_accion ?? "próxima acción"}`),
      ...proximasTareas.map((t) => `${corta(t.fecha_limite!)} · ${t.titulo}`),
    ]),
  ];
  // Si la semana que viene empieza un mes nuevo, recordarlo.
  if (mesDe(lunesQueViene) === mesQueViene || mesDe(domingoQueViene) === mesQueViene) {
    partes.push("", `Empieza ${nombreMes(mesQueViene).toLowerCase()}: revisa sus tareas en «Tareas → Por mes».`);
  }
  return partes.join("\n");
}
