import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearDbPrueba, type DbPrueba } from "../../../test/dbPrueba";

let db: DbPrueba;
vi.mock("../../../lib/db", () => ({ getDb: async () => db }));

const api = await import("./plantillas");

beforeEach(() => {
  db = crearDbPrueba();
});

const predeterminadas = async () => (await api.listarPlantillasPresupuesto()).filter((p) => p.es_predeterminada).map((p) => p.nombre);

describe("plantillas de presupuesto", () => {
  it("crea las tres de serie una sola vez, aunque se pidan a la vez", async () => {
    await Promise.all([api.listarPlantillasPresupuesto(), api.listarPlantillasPresupuesto()]);
    const lista = await api.listarPlantillasPresupuesto();
    expect(lista.map((p) => p.serie)).toEqual(["estudio", "editorial", "minimal"]);
    expect(lista.every((p) => p.diseno)).toBe(true);
    expect(await predeterminadas()).toEqual([lista[0].nombre]);
  });

  it("una de serie borrada no vuelve a aparecer", async () => {
    const [, b] = await api.listarPlantillasPresupuesto();
    await api.borrarPlantillaPresupuesto(b.id);
    expect((await api.listarPlantillasPresupuesto()).map((p) => p.serie)).toEqual(["estudio", "minimal"]);
  });

  it("guarda nombre y diseño, y rechaza los no válidos", async () => {
    const [p] = await api.listarPlantillasPresupuesto();
    const diseno = { ...p.diseno!, tema: { ...p.diseno!.tema, tamBase: 11 } };
    await api.guardarPlantilla(p.id, { nombre: "  La mía ", diseno });
    expect(await api.obtenerPlantilla(p.id)).toMatchObject({ nombre: "La mía", diseno: { tema: { tamBase: 11 } } });
    await expect(api.guardarPlantilla(p.id, { nombre: " ", diseno })).rejects.toThrow(/nombre/);
    await expect(api.guardarPlantilla(p.id, { nombre: "x", diseno: { ...diseno, tema: { ...diseno.tema, tamBase: 50 } } })).rejects.toThrow(/tamBase/);
    await expect(api.guardarPlantilla(999, { nombre: "x", diseno })).rejects.toThrow(/ya no existe/);
  });

  it("duplica con un nombre libre y sin ser de serie", async () => {
    const [p] = await api.listarPlantillasPresupuesto();
    await api.duplicarPlantilla(p.id);
    await api.duplicarPlantilla(p.id);
    const copias = (await api.listarPlantillasPresupuesto()).slice(3);
    expect(copias.map((c) => c.nombre)).toEqual([`${p.nombre} (copia)`, `${p.nombre} (copia 2)`]);
    expect(copias[0]).toMatchObject({ serie: null, es_predeterminada: 0, diseno: p.diseno });
  });

  it("siempre hay una sola predeterminada y no se puede borrar", async () => {
    const [, b] = await api.listarPlantillasPresupuesto();
    await api.marcarPredeterminada(b.id);
    expect(await predeterminadas()).toEqual([b.nombre]);
    await api.marcarPredeterminada(999);
    expect(await predeterminadas()).toEqual([b.nombre]);
    await expect(api.borrarPlantillaPresupuesto(b.id)).rejects.toThrow(/predeterminada/);
  });

  it("al borrar una en uso, sus presupuestos pasan a la predeterminada", async () => {
    const [a, b] = await api.listarPlantillasPresupuesto();
    const cliente = db.raw.prepare("INSERT INTO clientes (nombre_negocio) VALUES ('Bar Pepe')").run().lastInsertRowid;
    db.raw.prepare("INSERT INTO presupuestos (numero, cliente_id, fecha, plantilla_id) VALUES ('P-2027-001', ?, '2027-01-10', ?)").run(cliente, b.id);
    expect(await api.usosPlantilla(b.id)).toBe(1);
    await api.borrarPlantillaPresupuesto(b.id);
    const { plantilla_id } = db.raw.prepare("SELECT plantilla_id FROM presupuestos").get() as { plantilla_id: number | null };
    expect(plantilla_id).toBeNull();
    expect(api.elegirPlantilla(await api.listarPlantillasPresupuesto(), plantilla_id)?.id).toBe(a.id);
  });

  it("una plantilla dañada no impide ver las demás", async () => {
    const [a, b] = await api.listarPlantillasPresupuesto();
    db.raw.prepare("UPDATE plantillas_presupuesto SET diseno_json = '{}' WHERE id = ?").run(b.id);
    const lista = await api.listarPlantillasPresupuesto();
    expect(lista[1].diseno).toBeNull();
    expect(() => api.disenoDe(lista, b.id)).toThrow(/dañada/);
    expect(api.disenoDe(lista, a.id)).toEqual(a.diseno);
  });
});
