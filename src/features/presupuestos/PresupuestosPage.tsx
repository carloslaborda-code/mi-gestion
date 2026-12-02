import { EnConstruccion, PageHeader } from "../../components/ui";

export function PresupuestosPage() {
  return (
    <>
      <PageHeader titulo="Presupuestos" descripcion="Catálogo de servicios y presupuestos para tus clientes." />
      <EnConstruccion
        fase={4}
        texto="Catálogo editable, editor de presupuestos con total único y mensual, IVA y retención, numeración P-aaaa-nnn y PDF."
      />
    </>
  );
}
