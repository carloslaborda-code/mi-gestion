import { describe, expect, it } from "vitest";
import {
  avisoEntrega,
  CARPETAS_SERIE,
  carpetaPadre,
  errorEstructura,
  errorNombreArchivo,
  esEjecutable,
  extension,
  FILTROS_PROYECTO,
  filtrarProyectos,
  formatBytes,
  leerLista,
  migas,
  mimeVistaPrevia,
  nombreTipo,
  ordenarEntradas,
  tipoEnlace,
  totalesDinero,
  trocear,
  unirRuta,
  urlValida,
  validarProyecto,
} from "./logic";
import type { Entrada, ProyectoConCuentas } from "./types";

const proyecto = (id: number, p: Partial<ProyectoConCuentas> = {}) =>
  ({ id, nombre: `P${id}`, cliente_id: null, cliente_nombre: null, estado: "activo", tipo: null, etiquetas: "[]", ...p }) as ProyectoConCuentas;

describe("listas y nombres", () => {
  it("lee listas JSON sin fiarse de ellas", () => {
    expect(leerLista('["a","b"]')).toEqual(["a", "b"]);
    for (const malo of [null, "", "{", "{}", "5"]) expect(leerLista(malo)).toEqual([]);
    expect(leerLista('["a",1,null,""]')).toEqual(["a"]);
  });

  it("trocea sin vacíos ni repetidos", () => {
    expect(trocear(" Urgente, web ,, URGENTE, ", /,/)).toEqual(["Urgente", "web"]);
    expect(trocear("Diseño\r\ndiseno\nWeb", /\n/)).toEqual(["Diseño", "Web"]);
  });

  it("valida nombres de Windows y la estructura de carpetas", () => {
    for (const n of ["Diseño final.fig", ".gitignore", "COMETA.txt"]) expect(errorNombreArchivo(n), n).toBeNull();
    for (const n of ["", "..", "a/b", "a\\b", "x.", "x ", " x", "con", "NUL.txt", "a?"]) expect(errorNombreArchivo(n), n).toBeTruthy();
    expect(errorEstructura([...CARPETAS_SERIE, "02 Diseño/Fuentes"])).toBeNull();
    expect(errorEstructura(["bien", "../fuera"])).toContain("../fuera");
    expect(errorEstructura(["/a"])).toBeTruthy();
  });

  it("valida el proyecto", () => {
    expect(validarProyecto({ nombre: " ", fecha_inicio: null, fecha_entrega: null }).nombre).toBeTruthy();
    expect(validarProyecto({ nombre: "x", fecha_inicio: "2027-02-01", fecha_entrega: "2027-01-01" }).fecha_entrega).toBeTruthy();
    expect(validarProyecto({ nombre: "x", fecha_inicio: "2027-01-01", fecha_entrega: "2027-01-01" })).toEqual({});
  });
});

describe("filtros", () => {
  const lista = [
    proyecto(1, { nombre: "Web cafetería", cliente_id: 7, cliente_nombre: "Sol", tipo: "Web", etiquetas: '["hostelería"]' }),
    proyecto(2, { nombre: "Vídeo", tipo: "Vídeo", estado: "en_pausa" }),
    proyecto(3, { nombre: "Antiguo", estado: "terminado" }),
  ];
  const ids = (f: Partial<typeof FILTROS_PROYECTO>, con = new Set<number>()) => filtrarProyectos(lista, { ...FILTROS_PROYECTO, ...f }, con).map((p) => p.id);

  it("por estado, tipo y cliente", () => {
    expect(ids({})).toEqual([1, 2]);
    expect(ids({ estado: "todos" })).toEqual([1, 2, 3]);
    expect(ids({ estado: "terminado" })).toEqual([3]);
    expect(ids({ tipo: "Vídeo" })).toEqual([2]);
    expect(ids({ cliente: 7 })).toEqual([1]);
  });

  it("por nombre, etiqueta o archivo, sin tildes", () => {
    expect(ids({ texto: "CAFETERIA web" })).toEqual([1]);
    expect(ids({ texto: "hosteleria" })).toEqual([1]);
    expect(ids({ texto: "contrato" }, new Set([2, 3]))).toEqual([2]);
    expect(ids({ texto: "nada" })).toEqual([]);
  });

  it("avisa de la entrega solo en los activos", () => {
    const a = (fecha_entrega: string | null, estado: "activo" | "terminado" = "activo") => avisoEntrega({ estado, fecha_entrega }, "2027-01-10");
    expect([a("2027-01-09"), a("2027-01-10"), a("2027-01-17"), a("2027-01-18"), a(null), a("2027-01-09", "terminado")]).toEqual(["pasada", "pronto", "pronto", null, null, null]);
  });
});

describe("enlaces", () => {
  it("solo admite direcciones web", () => {
    expect(urlValida("figma.com/file/x")).toBe("https://figma.com/file/x");
    expect(urlValida("http://localhost:3000")).toBe("http://localhost:3000");
    expect(urlValida("ejemplo.es:8080/x")).toBe("https://ejemplo.es:8080/x");
    for (const u of ["", "hola", "javascript:alert(1)", "file:///C:/x", "ftp://a.com", "C:\\x"]) expect(urlValida(u), u).toBeNull();
  });

  it("deduce el tipo por el dominio", () => {
    expect(tipoEnlace("www.figma.com/x")).toBe("figma");
    expect(tipoEnlace("https://github.com/a/b")).toBe("github");
    expect(tipoEnlace("https://drive.google.com/x")).toBe("drive");
    expect(tipoEnlace("https://nofigma.com")).toBe("web");
    expect(tipoEnlace("")).toBe("web");
  });
});

describe("archivos", () => {
  const e = (nombre: string, p: Partial<Entrada> = {}): Entrada => ({ nombre, carpeta: false, bytes: 0, modificado: 0, ...p });

  it("extensión, tipo, vista previa y ejecutables", () => {
    expect([extension("a.TAR.GZ"), extension(".gitignore"), extension("leeme")]).toEqual(["gz", "", ""]);
    expect([nombreTipo(e("a.png")), nombreTipo(e("b.PDF")), nombreTipo(e("c.xyz")), nombreTipo(e("d")), nombreTipo(e("v1.2", { carpeta: true }))]).toEqual([
      "Imagen PNG",
      "PDF",
      "Archivo XYZ",
      "Archivo",
      "Carpeta",
    ]);
    expect(mimeVistaPrevia("Foto.JPG")).toBe("image/jpeg");
    expect(mimeVistaPrevia("a.psd")).toBeNull();
    expect([esEjecutable("x.EXE"), esEjecutable("x.lnk"), esEjecutable("exe"), esEjecutable("x.pdf")]).toEqual([true, true, false, false]);
  });

  it("tamaños legibles", () => {
    expect([0, 1023, 1024, 1536, 10 * 1024, 1024 ** 2 - 1, 5.5 * 1024 ** 3].map(formatBytes)).toEqual(["0 B", "1023 B", "1 KB", "1,5 KB", "10 KB", "1 MB", "5,5 GB"]);
  });

  it("carpetas primero y orden natural", () => {
    const l = [e("foto 10.png", { bytes: 1 }), e("foto 2.png", { bytes: 9 }), e("zeta", { carpeta: true }), e("Álbum.txt", { bytes: 5 })];
    const n = (o: Parameters<typeof ordenarEntradas>[1]) => ordenarEntradas(l, o).map((x) => x.nombre);
    expect(n({ columna: "nombre", desc: false })).toEqual(["zeta", "Álbum.txt", "foto 2.png", "foto 10.png"]);
    expect(n({ columna: "nombre", desc: true })).toEqual(["zeta", "foto 10.png", "foto 2.png", "Álbum.txt"]);
    expect(n({ columna: "bytes", desc: true })).toEqual(["zeta", "foto 2.png", "Álbum.txt", "foto 10.png"]);
  });

  it("rutas y migas", () => {
    expect([unirRuta("", "a"), unirRuta("a", "b"), carpetaPadre("a/b"), carpetaPadre("a")]).toEqual(["a", "a/b", "a", ""]);
    expect(migas("a/b")).toEqual([
      { nombre: "a", ruta: "a" },
      { nombre: "b", ruta: "a/b" },
    ]);
    expect(migas("")).toEqual([]);
  });
});

it("los borradores no cuentan como facturado", () => {
  expect(
    totalesDinero([
      { estado: "borrador", total_cent: 1 },
      { estado: "pendiente", total_cent: 10 },
      { estado: "vencida", total_cent: 100 },
      { estado: "cobrada", total_cent: 1000 },
    ]),
  ).toEqual({ facturado: 1110, cobrado: 1000 });
});
