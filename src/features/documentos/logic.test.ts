import { describe, expect, it } from "vitest";
import {
  carpetaCategoria,
  errorCategorias,
  estadoCaducidad,
  fechaPropuesta,
  FILTROS_DOCUMENTO,
  filtrarDocumentos,
  mimeDe,
  nombreEnDisco,
  ordenarDocumentos,
  queCaducan,
  rutaEnCarpeta,
  tituloPropuesto,
  todasLasCategorias,
  validarDocumento,
} from "./logic";
import type { DocumentoListado } from "./types";

const HOY = "2027-01-10";
const doc = (id: number, p: Partial<DocumentoListado> = {}) =>
  ({
    id,
    titulo: `D${id}`,
    categoria: "Otros",
    nombre_original: "x.pdf",
    fecha_documento: "2027-01-01",
    fecha_caducidad: null,
    avisar_caducidad: 1,
    etiquetas: "[]",
    cliente_id: null,
    proyecto_id: null,
    notas: null,
    ...p,
  }) as DocumentoListado;

describe("nombres en disco", () => {
  it("no dejan pasar nada que no sea seguro", () => {
    expect(nombreEnDisco("Póliza del coche (2027)", "Scan.PDF")).toBe("poliza-del-coche-2027.pdf");
    expect(nombreEnDisco("../../Windows\\x", "a.p/../df")).toBe("windows-x.df");
    expect(nombreEnDisco("con", "sin extension")).toBe("con-1");
    expect(nombreEnDisco("¿?", "a.txt")).toBe("archivo.txt");
    expect(carpetaCategoria("Formación y títulos")).toBe("formacion-y-titulos");
    expect(carpetaCategoria("../..")).toBe("archivo");
    expect(carpetaCategoria("CON")).toBe("con-1");
  });

  it("ruta, tipo, título y fecha propuestos", () => {
    expect(rutaEnCarpeta({ ruta: "documentos/banco/a.pdf" })).toBe("banco/a.pdf");
    expect([mimeDe("a.PDF"), mimeDe("a.docx").includes("wordprocessingml"), mimeDe("a.xyz")]).toEqual(["application/pdf", true, "application/octet-stream"]);
    expect([tituloPropuesto("póliza_coche  2027.pdf"), tituloPropuesto(".env"), tituloPropuesto("LEEME")]).toEqual(["Póliza coche 2027", ".env", "LEEME"]);
    expect(fechaPropuesta({ modificado: new Date(2026, 4, 3, 23, 30).getTime() }, HOY)).toBe("2026-05-03");
    expect(fechaPropuesta({ modificado: null }, HOY)).toBe(HOY);
  });
});

it("valida el formulario", () => {
  const d = { titulo: "a", categoria: "Otros", fecha_documento: "2027-01-01", fecha_caducidad: null };
  expect(validarDocumento(d)).toEqual({});
  expect(Object.keys(validarDocumento({ titulo: " ", categoria: "", fecha_documento: "", fecha_caducidad: "2027-01-01" }))).toEqual(["titulo", "categoria", "fecha_documento"]);
  expect(validarDocumento({ ...d, fecha_caducidad: "2026-12-31" }).fecha_caducidad).toBeTruthy();
});

it("caducidad: el último día vale y se avisa con 30 de antelación", () => {
  const e = (fecha_caducidad: string | null) => estadoCaducidad({ fecha_caducidad }, HOY);
  expect([e("2027-01-09"), e("2027-01-10"), e("2027-02-09"), e("2027-02-10"), e(null)]).toEqual(["caducado", "pronto", "pronto", null, null]);
  const l = [doc(1, { fecha_caducidad: "2027-02-01" }), doc(2, { fecha_caducidad: "2026-01-01" }), doc(3, { fecha_caducidad: "2026-01-01", avisar_caducidad: 0 }), doc(4)];
  expect(queCaducan(l, HOY).map((d) => d.id)).toEqual([2, 1]);
});

describe("lista", () => {
  const l = [
    doc(1, { titulo: "Renta", categoria: "Hacienda", fecha_documento: "2026-06-01", etiquetas: '["IRPF"]', fecha_caducidad: "2028-01-01" }),
    doc(2, { titulo: "Álbum", cliente_id: 5, notas: "firmado en Año Nuevo", nombre_original: "scan_004.pdf", fecha_caducidad: "2027-03-01" }),
    doc(3, { titulo: "Seguro", proyecto_id: 8 }),
  ];
  const ids = (f: Partial<typeof FILTROS_DOCUMENTO>) => filtrarDocumentos(l, { ...FILTROS_DOCUMENTO, ...f }).map((d) => d.id);

  it("filtra y busca en título, etiquetas, notas y nombre original", () => {
    expect(ids({})).toEqual([1, 2, 3]);
    expect([ids({ categoria: "Hacienda" }), ids({ anio: "2027" }), ids({ cliente: 5 }), ids({ proyecto: 8 })]).toEqual([[1], [2, 3], [2], [3]]);
    expect([ids({ texto: "album" }), ids({ texto: "irpf RENTA" }), ids({ texto: "ano nuevo" }), ids({ texto: "scan_004" }), ids({ texto: "nada" })]).toEqual([[2], [1], [2], [2], []]);
  });

  it("ordena", () => {
    const o = (x: Parameters<typeof ordenarDocumentos>[1]) => ordenarDocumentos(l, x).map((d) => d.id);
    expect([o("recientes"), o("titulo"), o("caducidad")]).toEqual([
      [3, 2, 1],
      [2, 1, 3],
      [2, 1, 3],
    ]);
  });
});

it("categorías", () => {
  expect(todasLasCategorias(["A", "B"], [{ categoria: "B" }, { categoria: "C" }])).toEqual(["A", "B", "C"]);
  const f = (...n: string[]) => errorCategorias(n.map((nombre) => ({ antes: null, nombre })));
  expect(f("A", "B")).toBeNull();
  expect([f(), f("A", " "), f("Día", "dia ")].every(Boolean)).toBe(true);
});
