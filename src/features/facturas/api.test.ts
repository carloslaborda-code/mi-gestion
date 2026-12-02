import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearDbPrueba, type DbPrueba } from "../../test/dbPrueba";
import type { FacturaDatos, RecurrenteDatos } from "./types";

let db: DbPrueba;
vi.mock("../../lib/db", () => ({ getDb: async () => db }));

const api = await import("./api");
const presupuestos = await import("../presupuestos/api");

let clienteId: number;

const factura = (p: Partial<FacturaDatos> = {}): FacturaDatos => ({
  cliente_id: clienteId,
  fecha: "2027-02-01",
  concepto: "Web",
  base_cent: 90000,
  iva_pct: 21,
  retencion_pct: 0,
  presupuesto_id: null,
  recurrente_id: null,
  periodo: null,
  ...p,
});

const recurrente = (p: Partial<RecurrenteDatos> = {}): RecurrenteDatos => ({
  cliente_id: clienteId,
  concepto: "Mantenimiento web",
  importe_mensual_cent: 4500,
  dia_cobro: 1,
  fecha_inicio: "2027-01-15",
  fecha_fin: null,
  activo: 1,
  iva_pct: 21,
  retencion_pct: 0,
  presupuesto_id: null,
  ...p,
});

beforeEach(() => {
  db = crearDbPrueba();
  clienteId = Number(db.raw.prepare("INSERT INTO clientes (nombre_negocio) VALUES ('Bar Pepe')").run().lastInsertRowid);
});

describe("facturas", () => {
  it("los borradores no gastan número; al emitir se numera en orden", async () => {
    const b = await api.crearFactura(factura(), false, "2027-02-01");
    expect(b.numero).toBeNull();
    expect((await api.crearFactura(factura(), true, "2027-02-01")).numero).toBe("F-2027-001");
    expect(await api.emitirFactura(b.id, "2027-02-01")).toBe("F-2027-002");
    await expect(api.emitirFactura(b.id)).rejects.toThrow(/emitida/);
    const f = await api.obtenerFactura(b.id);
    expect(f).toMatchObject({ estado: "pendiente", total_cent: 108900 });
  });

  it("borrar: borradores siempre; emitidas solo la última del año", async () => {
    const a = await api.crearFactura(factura(), true);
    const b = await api.crearFactura(factura(), true);
    const borrador = await api.crearFactura(factura(), false);
    await expect(api.borrarFactura(a.id)).rejects.toThrow(/última/);
    await api.borrarFactura(borrador.id);
    await api.borrarFactura(b.id);
    expect((await api.crearFactura(factura(), true)).numero).toBe("F-2027-002");
  });

  it("vence a los 30 días, se cobra y se puede deshacer el cobro", async () => {
    const { id } = await api.crearFactura(factura({ fecha: "2027-01-01" }), true, "2027-01-01");
    let [f] = await api.listarFacturas({ hoy: "2027-02-15" });
    expect(f.estado).toBe("vencida");
    await api.marcarCobrada(id, "2027-02-16");
    [f] = await api.listarFacturas({ hoy: "2027-02-20" });
    expect(f).toMatchObject({ estado: "cobrada", fecha_cobro: "2027-02-16" });
    await api.deshacerCobro(id, "2027-02-20");
    expect((await api.obtenerFactura(id))).toMatchObject({ estado: "vencida", fecha_cobro: null });
  });

  it("al editar recalcula el total y mantiene el año del número", async () => {
    const { id } = await api.crearFactura(factura(), true, "2027-02-01");
    await api.actualizarFactura(id, factura({ base_cent: 100000, retencion_pct: 15 }), "2027-02-01");
    expect((await api.obtenerFactura(id))?.total_cent).toBe(106000);
    await expect(api.actualizarFactura(id, factura({ fecha: "2028-01-05" }))).rejects.toThrow(/2027/);
  });

  it("no se puede marcar como cobrado un borrador", async () => {
    const { id } = await api.crearFactura(factura(), false);
    await expect(api.marcarCobrada(id, "2027-02-02")).rejects.toThrow(/Emite/);
  });
});

describe("recurrentes y cuotas", () => {
  it("lista las cuotas que tocan, genera borradores y no las repite", async () => {
    await api.crearRecurrente(recurrente());
    const cuotas = await api.cuotasPorGenerar("2027-03-10");
    expect(cuotas.map((c) => c.periodo)).toEqual(["2027-02", "2027-03"]);
    await api.generarCuotas(cuotas);
    expect(await api.cuotasPorGenerar("2027-03-10")).toEqual([]);
    const lista = await api.listarFacturas({ hoy: "2027-03-10" });
    expect(lista.map((f) => [f.estado, f.numero, f.concepto])).toEqual([
      ["borrador", null, "Mantenimiento web · Marzo 2027"],
      ["borrador", null, "Mantenimiento web · Febrero 2027"],
    ]);
    // La base de datos impide dos facturas de la misma cuota y mes.
    await expect(api.generarCuotas([cuotas[0]])).rejects.toThrow();
  });

  it("dar de baja guarda la fecha de fin; no se borra si ya tiene facturas", async () => {
    const id = await api.crearRecurrente(recurrente());
    await api.generarCuotas(await api.cuotasPorGenerar("2027-02-01"));
    await expect(api.borrarRecurrente(id)).rejects.toThrow(/baja/);
    await api.finalizarRecurrente(id, "2027-04-30");
    expect((await api.listarRecurrentes())[0]).toMatchObject({ activo: 0, fecha_fin: "2027-04-30" });
    await api.reactivarRecurrente(id);
    expect((await api.listarRecurrentes())[0]).toMatchObject({ activo: 1, fecha_fin: null });
  });

  it("valida los datos", async () => {
    await expect(api.crearRecurrente(recurrente({ dia_cobro: 30 }))).rejects.toThrow(/día/);
  });
});

describe("desde presupuestos", () => {
  it("un presupuesto con factura o cuota no se borra ni se desacepta", async () => {
    const p = await presupuestos.crearPresupuesto({
      cliente_id: clienteId,
      fecha: "2027-01-10",
      validez_dias: 30,
      retencion_pct: 0,
      notas: null,
      condiciones: null,
      lineas: [{ servicio_id: null, concepto: "Web", cantidad: 1, precio_unitario_cent: 90000, descuento_pct: 0, tipo: "unico" }],
    });
    await presupuestos.cambiarEstadoPresupuesto(p.id, "aceptado");
    await api.crearFactura(factura({ presupuesto_id: p.id }), true);
    expect((await api.vinculosPresupuesto(p.id)).facturas).toHaveLength(1);
    await expect(presupuestos.cambiarEstadoPresupuesto(p.id, "enviado")).rejects.toThrow(/aceptación/);
    await expect(presupuestos.borrarPresupuesto(p.id)).rejects.toThrow(/facturas/);
  });
});
