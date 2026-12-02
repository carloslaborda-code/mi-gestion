import { EnConstruccion, PageHeader } from "../../components/ui";
import { AvisoVerifactu } from "./AvisoVerifactu";

export function FacturasPage() {
  return (
    <>
      <PageHeader titulo="Facturas" descripcion="Lo que facturas y cobras, y tus cuotas recurrentes." />
      <AvisoVerifactu />
      <EnConstruccion
        fase={5}
        texto="Convertir presupuestos en factura, recurrentes mensuales (mantenimientos y suscripciones), estados de cobro y gráfica de facturación y MRR."
      />
    </>
  );
}
