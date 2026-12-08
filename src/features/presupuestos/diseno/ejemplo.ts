/** Presupuesto de ejemplo para ver las plantillas sin depender de datos reales. */
import { hoyISO } from "../../../lib/format";
import type { DatosEmisor } from "../../ajustes/datos";
import type { DatosPresupuesto } from "./contenido";

export function presupuestoEjemplo(emisor: DatosEmisor): DatosPresupuesto {
  const fecha = hoyISO();
  const linea = (concepto: string, precio: number, tipo: "unico" | "mensual", cantidad = 1, descuento_pct = 0) => ({
    servicio_id: null,
    concepto,
    cantidad,
    precio_unitario_cent: precio,
    descuento_pct,
    tipo,
  });
  return {
    presupuesto: {
      id: 0,
      numero: `P-${fecha.slice(0, 4)}-012`,
      cliente_id: 0,
      fecha,
      validez_dias: 30,
      estado: "borrador",
      retencion_pct: 0,
      iva_pct: 21,
      notas: "Incluye dos rondas de cambios. Las fotografías las aporta el cliente.",
      condiciones: "50 % al aceptar el presupuesto y 50 % a la entrega.",
      enviado_en: null,
      creado_en: null,
      plantilla_id: null,
      portada_imagen_ruta: null,
      intro: null,
      paginas_json: null,
      proyecto_id: null,
    },
    lineas: [
      linea("Diseño y desarrollo de página web: hasta 5 secciones, adaptada a móvil", 75000, "unico"),
      linea("Sesión de fotos de producto", 12500, "unico", 2, 10),
      linea("Mantenimiento y hosting", 3000, "mensual"),
    ],
    cliente: {
      nombre_negocio: "Cafetería Sol y Sombra",
      persona_contacto: "Lucía Martín",
      email: "hola@solysombra.example",
      telefono: "612345678",
      zona: "Centro",
    },
    emisor: emisor.nombre ? emisor : { ...emisor, nombre: "Tu nombre" },
  };
}
