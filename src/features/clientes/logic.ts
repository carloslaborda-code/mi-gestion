/**
 * Lógica del CRM sin UI ni base de datos (se prueba con Vitest).
 */
import { ESTADOS_CLIENTE, ORIGENES, SECTORES, etiqueta, type EstadoCliente, type Sector } from "../../types";
import { formatFecha } from "../../lib/format";
import { esEmailValido, esTelefonoValido, formatTelefono, normalizarTelefono, normalizarTexto } from "../../lib/validacion";
import { clienteVacio, type Cliente, type ClienteDatos, type FiltrosClientes } from "./types";

// ---------------------------------------------------------------- próxima acción

export type EstadoAccion = "vencida" | "hoy" | "futura";

/** Compara la fecha de la próxima acción con hoy (ambas "aaaa-mm-dd"). */
export function estadoProximaAccion(fecha: string | null | undefined, hoy: string): EstadoAccion | null {
  if (!fecha) return null;
  const f = fecha.slice(0, 10);
  if (f < hoy) return "vencida";
  if (f === hoy) return "hoy";
  return "futura";
}

// ---------------------------------------------------------------- filtros y orden

export function filtrarClientes(clientes: Cliente[], f: FiltrosClientes): Cliente[] {
  const palabras = normalizarTexto(f.texto).split(/\s+/).filter(Boolean);
  const digitos = f.texto.replace(/\D/g, "");
  return clientes.filter((c) => {
    if (!f.archivados && c.archivado) return false;
    if (f.estado && c.estado !== f.estado) return false;
    if (f.sector && c.sector !== f.sector) return false;
    if (f.origen && c.origen !== f.origen) return false;
    if (f.zona && normalizarTexto(c.zona) !== normalizarTexto(f.zona)) return false;
    if (palabras.length) {
      const pajar = normalizarTexto(
        [c.nombre_negocio, c.persona_contacto, c.zona, c.email, c.instagram, c.problema_detectado, c.notas].join(" "),
      );
      const porTexto = palabras.every((p) => pajar.includes(p));
      const porTelefono = digitos.length >= 3 && (c.telefono ?? "").replace(/\D/g, "").includes(digitos);
      if (!porTexto && !porTelefono) return false;
    }
    return true;
  });
}

export type CampoOrden = "nombre" | "estado" | "zona" | "proxima" | "valor" | "actualizado";
export type Direccion = "asc" | "desc";

const ORDEN_ESTADO = Object.fromEntries(ESTADOS_CLIENTE.map((e, i) => [e.valor, i])) as Record<EstadoCliente, number>;

export function ordenarClientes(clientes: Cliente[], campo: CampoOrden, dir: Direccion): Cliente[] {
  const signo = dir === "asc" ? 1 : -1;
  const clave = (c: Cliente): string | number => {
    switch (campo) {
      case "nombre":
        return normalizarTexto(c.nombre_negocio);
      case "estado":
        return ORDEN_ESTADO[c.estado];
      case "zona":
        return normalizarTexto(c.zona) || "\uFFFF"; // sin zona, al final
      case "proxima":
        return c.fecha_proxima_accion || "9999-99-99"; // sin fecha, al final
      case "valor":
        return c.valor_estimado_cent;
      case "actualizado":
        return c.actualizado_en;
    }
  };
  return [...clientes].sort((a, b) => {
    const ka = clave(a);
    const kb = clave(b);
    if (ka < kb) return -signo;
    if (ka > kb) return signo;
    return a.id - b.id;
  });
}

/** Agrupa por estado en el orden del embudo (todas las columnas, aunque estén vacías). */
export function agruparPorEstado(clientes: Cliente[]): Map<EstadoCliente, Cliente[]> {
  const grupos = new Map<EstadoCliente, Cliente[]>(ESTADOS_CLIENTE.map((e) => [e.valor, []]));
  for (const c of clientes) grupos.get(c.estado)?.push(c);
  return grupos;
}

// ---------------------------------------------------------------- validación

export type ErroresCliente = Partial<Record<keyof ClienteDatos, string>>;

export function validarCliente(d: ClienteDatos): ErroresCliente {
  const e: ErroresCliente = {};
  if (!d.nombre_negocio.trim()) e.nombre_negocio = "El nombre del negocio es obligatorio.";
  if (d.email && !esEmailValido(d.email)) e.email = "El email no es válido.";
  if (d.telefono && !esTelefonoValido(d.telefono))
    e.telefono = "Teléfono español no válido (9 cifras, empieza por 6, 7, 8 o 9).";
  if (!Number.isFinite(d.valor_estimado_cent) || d.valor_estimado_cent < 0)
    e.valor_estimado_cent = "El importe no es válido.";
  if (d.proxima_accion?.trim() && !d.fecha_proxima_accion)
    e.fecha_proxima_accion = "Pon una fecha para la próxima acción.";
  return e;
}

/** Limpia los datos antes de guardar: recorta espacios, vacíos a null y teléfono normalizado. */
export function limpiarCliente(d: ClienteDatos): ClienteDatos {
  const t = (v: string | null) => (v == null || v.trim() === "" ? null : v.trim());
  const tel = t(d.telefono);
  return {
    ...d,
    nombre_negocio: d.nombre_negocio.trim(),
    zona: t(d.zona),
    persona_contacto: t(d.persona_contacto),
    telefono: tel ? (normalizarTelefono(tel) ?? tel) : null,
    email: t(d.email)?.toLowerCase() ?? null,
    instagram: t(d.instagram)?.replace(/^@/, "") ?? null,
    web_actual: t(d.web_actual),
    problema_detectado: t(d.problema_detectado),
    proxima_accion: t(d.proxima_accion),
    fecha_proxima_accion: t(d.fecha_proxima_accion),
    notas: t(d.notas),
  };
}

// ---------------------------------------------------------------- importar CSV

type CampoImport = "nombre" | "telefono" | "zona" | "web" | "problema" | "sector" | "email" | "contacto" | "instagram";

const SINONIMOS: Record<CampoImport, string[]> = {
  nombre: ["nombre", "negocio", "nombre negocio", "nombre del negocio", "name", "title", "titulo", "empresa"],
  telefono: ["telefono", "tel", "movil", "phone", "phone number", "telefono movil"],
  zona: ["zona", "barrio", "zona/barrio", "localidad", "ciudad", "address", "direccion"],
  web: ["web", "web actual", "sitio web", "pagina web", "website", "url"],
  problema: ["problema", "problema detectado", "observaciones"],
  sector: ["sector", "categoria", "category", "tipo"],
  email: ["email", "correo", "e-mail", "mail"],
  contacto: ["contacto", "persona contacto", "persona de contacto"],
  instagram: ["instagram", "ig"],
};

/** Columnas por defecto si el CSV no tiene cabecera reconocible. */
const ORDEN_POR_DEFECTO: CampoImport[] = ["nombre", "telefono", "zona", "web", "problema"];

export interface MapaColumnas {
  conCabecera: boolean;
  columnas: Partial<Record<CampoImport, number>>;
}

export function mapearColumnas(primeraFila: string[]): MapaColumnas {
  const columnas: Partial<Record<CampoImport, number>> = {};
  primeraFila.forEach((cab, i) => {
    const n = normalizarTexto(cab).replace(/[_\s]+/g, " ");
    for (const [campo, sinonimos] of Object.entries(SINONIMOS) as [CampoImport, string[]][]) {
      if (columnas[campo] === undefined && sinonimos.includes(n)) {
        columnas[campo] = i;
        break;
      }
    }
  });
  if (columnas.nombre !== undefined) return { conCabecera: true, columnas };
  return {
    conCabecera: false,
    columnas: Object.fromEntries(ORDEN_POR_DEFECTO.map((c, i) => [c, i])),
  };
}

/** Deduce el sector a partir de un texto (columna sector o nombre del negocio). */
export function deducirSector(texto: string | null | undefined): Sector | null {
  const t = normalizarTexto(texto);
  if (!t) return null;
  if (/restaur|asador|marisquer|pizzer|arroc|trattoria|sushi|bistro/.test(t)) return "restaurante";
  if (/nautic|nautico|vela|marina|puerto deportivo/.test(t)) return "club_nautico";
  if (/\bbar\b|cafe|cervec|pub\b|taberna|tasca|gastrobar|cocteler|vermut|bodega/.test(t)) return "bar";
  if (/tienda|comercio|boutique|floristeria|libreria|panaderia|peluquer|zapater|ferreter/.test(t)) return "comercio";
  return null;
}

export interface FilaImportacion {
  datos: ClienteDatos;
  /** Motivo por el que se marcó como duplicado, si lo es. */
  duplicado: string | null;
  /** Avisos que no impiden importar (p. ej. teléfono raro). */
  avisos: string[];
}

/**
 * Convierte las filas del CSV en clientes nuevos (estado "Por contactar",
 * origen Google Maps) y marca duplicados frente a los existentes y dentro del
 * propio archivo, por nombre o por teléfono.
 */
export function prepararImportacion(filas: string[][], existentes: Cliente[]): FilaImportacion[] {
  if (filas.length === 0) return [];
  const { conCabecera, columnas } = mapearColumnas(filas[0]);
  const datosFilas = conCabecera ? filas.slice(1) : filas;

  const nombres = new Map(existentes.map((c) => [normalizarTexto(c.nombre_negocio), c.nombre_negocio]));
  const telefonos = new Map(
    existentes
      .map((c) => [c.telefono ? normalizarTelefono(c.telefono) : null, c.nombre_negocio] as const)
      .filter((p): p is [string, string] => p[0] !== null),
  );

  const resultado: FilaImportacion[] = [];
  for (const fila of datosFilas) {
    const v = (campo: CampoImport) => {
      const i = columnas[campo];
      const s = i === undefined ? "" : (fila[i] ?? "").trim();
      return s === "" ? null : s;
    };
    const nombre = v("nombre");
    if (!nombre) continue;

    const avisos: string[] = [];
    const telBruto = v("telefono");
    const tel = telBruto ? normalizarTelefono(telBruto) : null;
    if (telBruto && !tel) avisos.push(`Teléfono no válido: ${telBruto}`);
    const email = v("email");
    if (email && !esEmailValido(email)) avisos.push(`Email no válido: ${email}`);

    const datos: ClienteDatos = {
      ...clienteVacio(),
      nombre_negocio: nombre,
      sector: deducirSector(v("sector")) ?? deducirSector(nombre) ?? "otro",
      zona: v("zona"),
      telefono: tel ?? telBruto,
      web_actual: v("web"),
      problema_detectado: v("problema"),
      email: email && esEmailValido(email) ? email.toLowerCase() : null,
      persona_contacto: v("contacto"),
      instagram: v("instagram")?.replace(/^@/, "") ?? null,
      origen: "google_maps",
      estado: "por_contactar",
    };

    const claveNombre = normalizarTexto(nombre);
    let duplicado: string | null = null;
    if (nombres.has(claveNombre)) duplicado = `Ya existe «${nombres.get(claveNombre)}»`;
    else if (tel && telefonos.has(tel)) duplicado = `Mismo teléfono que «${telefonos.get(tel)}»`;

    if (!duplicado) {
      nombres.set(claveNombre, nombre);
      if (tel) telefonos.set(tel, nombre);
    }
    resultado.push({ datos, duplicado, avisos });
  }
  return resultado;
}

// ---------------------------------------------------------------- exportar CSV

export const CABECERAS_EXPORTACION = [
  "Nombre",
  "Sector",
  "Zona",
  "Persona de contacto",
  "Teléfono",
  "Email",
  "Instagram",
  "Web",
  "Problema",
  "Origen",
  "Estado",
  "Valor estimado (€)",
  "Próxima acción",
  "Fecha próxima acción",
  "Notas",
  "Archivado",
  "Creado",
];

export function filasExportacion(clientes: Cliente[]): (string | number | null)[][] {
  return [
    CABECERAS_EXPORTACION,
    ...clientes.map((c) => [
      c.nombre_negocio,
      etiqueta(SECTORES, c.sector),
      c.zona,
      c.persona_contacto,
      formatTelefono(c.telefono),
      c.email,
      c.instagram,
      c.web_actual,
      c.problema_detectado,
      etiqueta(ORIGENES, c.origen),
      etiqueta(ESTADOS_CLIENTE, c.estado),
      (c.valor_estimado_cent / 100).toFixed(2).replace(".", ","),
      c.proxima_accion,
      formatFecha(c.fecha_proxima_accion),
      c.notas,
      c.archivado ? "Sí" : "No",
      formatFecha(c.creado_en),
    ]),
  ];
}
