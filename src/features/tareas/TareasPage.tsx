import { EnConstruccion, PageHeader } from "../../components/ui";

export function TareasPage() {
  return (
    <>
      <PageHeader titulo="Tareas" descripcion="Tu plan de negocio y tus proyectos." />
      <EnConstruccion
        fase={2}
        texto="Proyectos y tareas por mes, Kanban, vista «Hoy / Esta semana» y el plan de negocio precargado."
      />
    </>
  );
}
