import { describe, expect, it } from "vitest";
import {
  agruparPorEstado,
  deducirSector,
  estadoProximaAccion,
  filasExportacion,
  filtrarClientes,
  limpiarCliente,
  mapearColumnas,
  ordenarClientes,
  prepararImportacion,
  validarCliente,
} from "./logic";
import { FILTROS_VACIOS, clienteVacio, type Cliente } from "./types";

let siguienteId = 1;
function cliente(p: Partial<Cliente> = {}): Cliente {
  return {
    ...clienteVacio(),
    id: siguienteId++,
    archivado: 0,
    creado_en: "2027-01-01 10:00:00",
    actualizado_en: "2027-01-01 10:00:00",
    nombre_negocio: "Bar",
    ...p,
  };
}

describe("estadoProximaAccion", () => {
  it("clasifica respecto a hoy", () => {
    expect(estadoProximaAccion("2027-01-09", "2027-01-10")).toBe("vencida");
    expect(estadoProximaAccion("2027-01-10", "2027-01-10")).toBe("hoy");
    expect(estadoProximaAccion("2027-01-11", "2027-01-10")).toBe("futura");
    expect(estadoProximaAccion(null, "2027-01-10")).toBeNull();
  });
});

describe("filtrarClientes", () => {
  const lista = [
    cliente({ nombre_negocio: "Cafetería Ángel", zona: "Centro", sector: "bar", telefono: "612345678" }),
    cliente({ nombre_negocio: "Restaurante Mar", zona: "Playa San Juan", sector: "restaurante", estado: "contactado" }),
    cliente({ nombre_negocio: "Viejo bar", zona: "centro", archivado: 1 }),
  ];

  it("oculta archivados salvo que se pidan", () => {
    expect(filtrarClientes(lista, FILTROS_VACIOS)).toHaveLength(2);
    expect(filtrarClientes(lista, { ...FILTROS_VACIOS, archivados: true })).toHaveLength(3);
  });
  it("busca sin tildes ni mayúsculas, y por teléfono", () => {
    expect(filtrarClientes(lista, { ...FILTROS_VACIOS, texto: "angel" }).map((c) => c.nombre_negocio)).toEqual([
      "Cafetería Ángel",
    ]);
    expect(filtrarClientes(lista, { ...FILTROS_VACIOS, texto: "612 34" })).toHaveLength(1);
  });
  it("filtra por estado, sector y zona", () => {
    expect(filtrarClientes(lista, { ...FILTROS_VACIOS, estado: "contactado" })).toHaveLength(1);
    expect(filtrarClientes(lista, { ...FILTROS_VACIOS, sector: "bar" })).toHaveLength(1);
    expect(filtrarClientes(lista, { ...FILTROS_VACIOS, zona: "CENTRO", archivados: true })).toHaveLength(2);
  });
});

describe("ordenarClientes y agruparPorEstado", () => {
  const a = cliente({ nombre_negocio: "b", estado: "ganado", fecha_proxima_accion: null, valor_estimado_cent: 100 });
  const b = cliente({ nombre_negocio: "A", estado: "por_contactar", fecha_proxima_accion: "2027-02-01" });
  it("ordena por nombre, estado del embudo y fecha (vacías al final)", () => {
    expect(ordenarClientes([a, b], "nombre", "asc").map((c) => c.nombre_negocio)).toEqual(["A", "b"]);
    expect(ordenarClientes([a, b], "estado", "asc")[0]).toBe(b);
    expect(ordenarClientes([a, b], "proxima", "asc")[0]).toBe(b);
    expect(ordenarClientes([a, b], "valor", "desc")[0]).toBe(a);
  });
  it("agrupa en las 7 columnas del embudo", () => {
    const g = agruparPorEstado([a, b]);
    expect([...g.keys()]).toHaveLength(7);
    expect(g.get("ganado")).toEqual([a]);
    expect(g.get("respondio")).toEqual([]);
  });
});

describe("validación", () => {
  it("exige nombre y valida email, teléfono y fecha de la próxima acción", () => {
    const e = validarCliente({
      ...clienteVacio(),
      email: "malo",
      telefono: "123",
      proxima_accion: "Llamar",
    });
    expect(Object.keys(e).sort()).toEqual(["email", "fecha_proxima_accion", "nombre_negocio", "telefono"]);
    expect(validarCliente({ ...clienteVacio(), nombre_negocio: "Bar", telefono: "+34 612 345 678" })).toEqual({});
  });
  it("limpia los datos antes de guardar", () => {
    const d = limpiarCliente({
      ...clienteVacio(),
      nombre_negocio: "  Bar  ",
      telefono: "+34 612 34 56 78",
      email: " Hola@Bar.ES ",
      instagram: "@barpepe",
      zona: "  ",
    });
    expect(d).toMatchObject({
      nombre_negocio: "Bar",
      telefono: "612345678",
      email: "hola@bar.es",
      instagram: "barpepe",
      zona: null,
    });
  });
});

describe("importación CSV", () => {
  it("reconoce cabeceras con tildes y sinónimos", () => {
    const m = mapearColumnas(["Nombre del negocio", "Teléfono", "Barrio", "Sitio web", "Problema"]);
    expect(m).toEqual({ conCabecera: true, columnas: { nombre: 0, telefono: 1, zona: 2, web: 3, problema: 4 } });
  });
  it("sin cabecera usa el orden nombre, teléfono, zona, web, problema", () => {
    const m = mapearColumnas(["Bar Pepe", "612345678", "Centro"]);
    expect(m.conCabecera).toBe(false);
    expect(m.columnas.zona).toBe(2);
  });
  it("deduce el sector", () => {
    expect(deducirSector("Bar Manolo")).toBe("bar");
    expect(deducirSector("Cafetería Sol")).toBe("bar");
    expect(deducirSector("Restaurante y bar La Lonja")).toBe("restaurante");
    expect(deducirSector("Real Club Náutico")).toBe("club_nautico");
    expect(deducirSector("Barrio")).toBeNull();
  });
  it("crea clientes por contactar y marca duplicados", () => {
    const existentes = [cliente({ nombre_negocio: "Bar Pepe", telefono: "612345678" })];
    const filas = [
      ["nombre", "telefono", "zona", "web", "problema"],
      ["Bar PEPE", "", "Centro", "", ""],
      ["Taberna Nueva", "+34 612 345 678", "", "", ""],
      ["Cafetería Sol", "965 11 22 33", "Benalúa", "cafesol.es", "carta en PDF"],
      ["Cafeteria sol", "", "", "", ""],
      ["", "600000000", "", "", ""],
      ["Bar Raro", "123", "", "", ""],
    ];
    const r = prepararImportacion(filas, existentes);
    expect(r).toHaveLength(5); // la fila sin nombre se ignora
    expect(r[0].duplicado).toMatch(/Ya existe/);
    expect(r[1].duplicado).toMatch(/Mismo teléfono/);
    expect(r[2].duplicado).toBeNull();
    expect(r[2].datos).toMatchObject({
      nombre_negocio: "Cafetería Sol",
      sector: "bar",
      telefono: "965112233",
      zona: "Benalúa",
      web_actual: "cafesol.es",
      problema_detectado: "carta en PDF",
      estado: "por_contactar",
      origen: "google_maps",
    });
    expect(r[3].duplicado).toMatch(/Cafetería Sol/); // repetido dentro del archivo
    expect(r[4].avisos[0]).toMatch(/Teléfono no válido/);
  });
});

describe("exportación CSV", () => {
  it("usa etiquetas en español y formatos de la app", () => {
    const [cab, fila] = filasExportacion([
      cliente({
        nombre_negocio: "Bar",
        estado: "demo_reunion",
        telefono: "612345678",
        valor_estimado_cent: 123456,
        fecha_proxima_accion: "2027-03-05",
      }),
    ]);
    expect(cab[0]).toBe("Nombre");
    expect(fila).toContain("Demo/Reunión");
    expect(fila).toContain("612 345 678");
    expect(fila).toContain("1234,56");
    expect(fila).toContain("05/03/2027");
  });
});
