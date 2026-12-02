import { EnConstruccion, PageHeader } from "../../components/ui";

export function PanelPage() {
  return (
    <>
      <PageHeader titulo="Panel" descripcion="Tus números clave de la semana (lunes a domingo)." />
      <EnConstruccion
        fase={3}
        texto="Indicadores semanales y mensuales con objetivos, embudo de clientes, listas de pendientes y revisión del viernes."
      />
    </>
  );
}
