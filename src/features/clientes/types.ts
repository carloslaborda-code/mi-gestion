import type { EstadoCliente, Origen, Sector, TipoInteraccion } from "../../types";

export interface Cliente {
  id: number;
  nombre_negocio: string;
  sector: Sector;
  zona: string | null;
  persona_contacto: string | null;
  telefono: string | null;
  email: string | null;
  instagram: string | null;
  web_actual: string | null;
  problema_detectado: string | null;
  origen: Origen;
  estado: EstadoCliente;
  valor_estimado_cent: number;
  proxima_accion: string | null;
  fecha_proxima_accion: string | null;
  notas: string | null;
  archivado: number; // 0 | 1
  creado_en: string;
  actualizado_en: string;
}

/** Campos editables de un cliente. */
export type ClienteDatos = Omit<Cliente, "id" | "archivado" | "creado_en" | "actualizado_en">;

export interface Interaccion {
  id: number;
  cliente_id: number;
  fecha: string; // "aaaa-mm-dd hh:mm"
  tipo: TipoInteraccion;
  resumen: string | null;
  resultado: string | null;
  estado_cliente: EstadoCliente | null;
}

export type InteraccionDatos = Omit<Interaccion, "id" | "estado_cliente">;

export interface Plantilla {
  id: number;
  nombre: string;
  texto: string;
  orden: number;
}

export interface FiltrosClientes {
  texto: string;
  estado: EstadoCliente | "";
  sector: Sector | "";
  zona: string;
  origen: Origen | "";
  archivados: boolean;
}

export const FILTROS_VACIOS: FiltrosClientes = {
  texto: "",
  estado: "",
  sector: "",
  zona: "",
  origen: "",
  archivados: false,
};

export function clienteVacio(): ClienteDatos {
  return {
    nombre_negocio: "",
    sector: "bar",
    zona: null,
    persona_contacto: null,
    telefono: null,
    email: null,
    instagram: null,
    web_actual: null,
    problema_detectado: null,
    origen: "google_maps",
    estado: "por_contactar",
    valor_estimado_cent: 0,
    proxima_accion: null,
    fecha_proxima_accion: null,
    notas: null,
  };
}
