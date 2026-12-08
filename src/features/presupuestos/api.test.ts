import { beforeEach, describe, expect, it, vi } from "vitest";
import { crearDbPrueba, type DbPrueba } from "../../test/dbPrueba";
import type { PresupuestoDatos } from "./types";

let db: DbPrueba;
vi.mock("../../lib/db", () => ({ getDb: async () => db }));

const api = await import("./api");
const emisor = await import("../ajustes/datos");

let clienteId: number;

function datos(p: Partial<PresupuestoDatos> = {}): PresupuestoDatos {
  return {
    cliente_id: clienteId,
    fecha: "2027-01-10",
    validez_dias: 30,
    retencion_pct: 0,
    notas: null,
    condiciones: "50 % al inicio.",
    lineas: [
      { servicio_id: null, concepto: "Web", cantidad: 1, precio_unitario_cent: 90000, descuento_pct: 10, tipo: "unico" },
      { servicio_id: null, concepto: "Mantenimiento", cantidad: 1, precio_unitario_cent: 4500, descuento_pct: 0, tipo: "mensual" },
    ],
    ...p,
  };
}

const estadoCliente = () =>
  db.raw.prepare("SELECT estado FROM clientes WHERE id = ?").get(clienteId) as { estado: string };

beforeEach(() => {
  db = crearDbPrueba();
  clienteId = Number(
    db.raw.prepare("INSERT INTO clientes (nombre_negocio, estado) VALUES ('Bar Pepe', 'demo_reunion')").run().lastInsertRowid,
  );
});

describe("numeración", () => {
  it("numera correlativo por año, sin repetir", async () => {
    expect((await api.crearPresupuesto(datos())).numero).toBe("P-2027-001");
    expect((await api.crearPresupuesto(datos())).numero).toBe("P-2027-002");
    expect((await api.crearPresupuesto(datos({ fecha: "2028-01-02" }))).numero).toBe("P-2028-001");
    expect((await api.crearPresupuesto(datos())).numero).toBe("P-2027-003");
  });

  it("solo deja borrar el último del año", async () => {
    const a = await api.crearPresupuesto(datos());
    const b = await api.crearPresupuesto(datos());
    await expect(api.borrarPresupuesto(a.id)).rejects.toThrow(/último/);
    await api.borrarPresupuesto(b.id);
    // Tras borrar el último, el siguiente reutiliza su número: no queda hueco.
    expect((await api.crearPresupuesto(datos())).numero).toBe("P-2027-002");
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM presupuesto_lineas").get()).toEqual({ n: 4 });
  });

  it("al editar, la fecha debe seguir en el año del número", async () => {
    const { id } = await api.crearPresupuesto(datos());
    await expect(api.actualizarPresupuesto(id, datos({ fecha: "2028-03-01" }))).rejects.toThrow(/2027/);
  });
});

describe("guardar y listar", () => {
  it("guarda líneas en orden y lista con totales único y mensual", async () => {
    const { id } = await api.crearPresupuesto(datos({ retencion_pct: 15 }));
    const p = await api.obtenerPresupuesto(id);
    expect(p?.presupuesto).toMatchObject({ estado: "borrador", iva_pct: 21, retencion_pct: 15 });
    expect(p?.lineas.map((l) => l.concepto)).toEqual(["Web", "Mantenimiento"]);

    const [fila] = await api.listarPresupuestos({ hoy: "2027-01-10" });
    // Único: 810 € + 21 % − 15 % = 858,60 €. Mensual: 45 € + 9,45 − 6,75 = 47,70 €
    expect(fila).toMatchObject({ cliente_nombre: "Bar Pepe", total_unico_cent: 85860, total_mensual_cent: 4770 });
  });

  it("al editar reemplaza las líneas", async () => {
    const { id } = await api.crearPresupuesto(datos());
    await api.actualizarPresupuesto(id, datos({ lineas: [datos().lineas[1]] }));
    expect((await api.obtenerPresupuesto(id))?.lineas).toHaveLength(1);
  });

  it("rechaza datos no válidos", async () => {
    await expect(api.crearPresupuesto(datos({ lineas: [] }))).rejects.toThrow(/línea/);
  });

  it("duplica como borrador nuevo con fecha de hoy", async () => {
    const { id } = await api.crearPresupuesto(datos());
    await api.cambiarEstadoPresupuesto(id, "enviado");
    const copia = await api.duplicarPresupuesto(id, "2027-02-01");
    const p = await api.obtenerPresupuesto(copia.id);
    expect(copia.numero).toBe("P-2027-002");
    expect(p?.presupuesto).toMatchObject({ estado: "borrador", fecha: "2027-02-01", enviado_en: null });
    expect(p?.lineas).toHaveLength(2);
  });

  it("filtra por cliente", async () => {
    const otro = Number(db.raw.prepare("INSERT INTO clientes (nombre_negocio) VALUES ('Otro')").run().lastInsertRowid);
    await api.crearPresupuesto(datos());
    await api.crearPresupuesto(datos({ cliente_id: otro }));
    expect(await api.listarPresupuestos({ clienteId: otro, hoy: "2027-01-10" })).toHaveLength(1);
  });
});

describe("estados", () => {
  it("enviar guarda la fecha de envío y mueve al cliente", async () => {
    const { id } = await api.crearPresupuesto(datos());
    expect(await api.cambiarEstadoPresupuesto(id, "enviado")).toBe("presupuesto_enviado");
    expect((await api.obtenerPresupuesto(id))?.presupuesto.enviado_en).toBeTruthy();
    expect(estadoCliente().estado).toBe("presupuesto_enviado");
  });

  it("aceptar pasa el cliente a Ganado y bloquea la edición", async () => {
    const { id } = await api.crearPresupuesto(datos());
    await api.cambiarEstadoPresupuesto(id, "aceptado");
    expect(estadoCliente().estado).toBe("ganado");
    await expect(api.actualizarPresupuesto(id, datos())).rejects.toThrow(/aceptado/);
  });

  it("los enviados caducan al pasar su validez", async () => {
    const { id } = await api.crearPresupuesto(datos());
    await api.cambiarEstadoPresupuesto(id, "enviado");
    expect((await api.listarPresupuestos({ hoy: "2027-02-09" }))[0].estado).toBe("enviado");
    expect((await api.listarPresupuestos({ hoy: "2027-02-10" }))[0].estado).toBe("caducado");
  });
});

describe("catálogo", () => {
  it("carga servicios y actualiza los que ya existen por nombre", async () => {
    await api.crearServicio({ nombre: "Web", descripcion: null, precio_base_cent: 80000, tipo: "unico", activo: 0 });
    const r = await api.cargarCatalogo([
      { nombre: "web", descripcion: "Diseño", precio_base_cent: 90000, tipo: "unico", activo: 1 },
      { nombre: "Mantenimiento", descripcion: null, precio_base_cent: 4500, tipo: "mensual", activo: 1 },
    ]);
    expect(r).toEqual({ nuevos: 1, actualizados: 1 });
    const s = await api.listarServicios();
    expect(s).toHaveLength(2);
    expect(s.find((x) => x.descripcion === "Diseño")).toMatchObject({ precio_base_cent: 90000, activo: 1 });
  });

  it("borrar un servicio conserva las líneas que lo usaban", async () => {
    const sid = await api.crearServicio({ nombre: "Web", descripcion: null, precio_base_cent: 90000, tipo: "unico", activo: 1 });
    const { id } = await api.crearPresupuesto(datos({ lineas: [{ ...datos().lineas[0], servicio_id: sid }] }));
    await api.borrarServicio(sid);
    expect((await api.obtenerPresupuesto(id))?.lineas[0]).toMatchObject({ servicio_id: null, concepto: "Web" });
  });
});

describe("tus datos", () => {
  it("guarda y lee los datos del emisor (vacíos como null)", async () => {
    await emisor.guardarEmisor({
      nombre: "Carlos",
      nif: "12345678Z",
      direccion: "",
      email: null,
      telefono: null,
      logo: null,
      iban: null,
      texto_pie_presupuesto: "Gracias",
      color_primario: "#4338ca",
      color_secundario: "#ea580c",
    });
    expect(await emisor.leerEmisor()).toMatchObject({ nombre: "Carlos", nif: "12345678Z", direccion: null });
    expect(emisor.validarEmisor({ ...(await emisor.leerEmisor()), nif: "123" }).nif).toBeTruthy();
  });
});

describe("diseño del presupuesto", () => {
  it("guarda, cambia, duplica y vacía la introducción, la imagen y las hojas", async () => {
    const campos = { intro: "Hola {cliente}", portada_imagen_ruta: "recursos/a.png", paginas_json: '{"portada":false}' };
    const { id } = await api.crearPresupuesto(datos(campos));
    expect((await api.obtenerPresupuesto(id))!.presupuesto).toMatchObject(campos);
    const copia = await api.duplicarPresupuesto(id, "2027-02-01");
    await api.actualizarPresupuesto(id, datos({ intro: "Otra" }));
    expect((await api.obtenerPresupuesto(id))!.presupuesto).toMatchObject({ intro: "Otra", portada_imagen_ruta: null, paginas_json: null });
    expect((await api.obtenerPresupuesto(copia.id))!.presupuesto).toMatchObject(campos);
  });
});
