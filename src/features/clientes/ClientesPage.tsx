import { EnConstruccion, PageHeader } from "../../components/ui";

export function ClientesPage() {
  return (
    <>
      <PageHeader titulo="Clientes" descripcion="Busca clientes y hazles seguimiento." />
      <EnConstruccion
        fase={1}
        texto="Embudo en Kanban y tabla con filtros, ficha con interacciones, próxima acción, importar/exportar CSV y plantillas de mensaje."
      />
    </>
  );
}
