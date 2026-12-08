import { HashRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/layout/Layout";
import { PanelPage } from "./features/panel/PanelPage";
import { ClientesPage } from "./features/clientes/ClientesPage";
import { FichaClientePage } from "./features/clientes/FichaClientePage";
import { ProyectosPage } from "./features/proyectos/ProyectosPage";
import { FichaProyectoPage } from "./features/proyectos/FichaProyectoPage";
import { TareasPage } from "./features/tareas/TareasPage";
import { PresupuestosPage } from "./features/presupuestos/PresupuestosPage";
import { EditorPresupuestoPage } from "./features/presupuestos/EditorPresupuestoPage";
import { EditorPlantillaPage } from "./features/presupuestos/EditorPlantillaPage";
import { FacturasPage } from "./features/facturas/FacturasPage";
import { DocumentosPage } from "./features/documentos/DocumentosPage";
import { AjustesPage } from "./features/ajustes/AjustesPage";
import { ThemeProvider } from "./lib/theme";
import { FeedbackProvider } from "./components/ui";

export default function App() {
  return (
    <ThemeProvider>
      <FeedbackProvider>
        <HashRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<PanelPage />} />
              <Route path="clientes" element={<ClientesPage />} />
              <Route path="clientes/:id" element={<FichaClientePage />} />
              <Route path="proyectos" element={<ProyectosPage />} />
              <Route path="proyectos/:id" element={<FichaProyectoPage />} />
              <Route path="tareas" element={<TareasPage />} />
              <Route path="presupuestos" element={<PresupuestosPage />} />
              <Route path="presupuestos/nuevo" element={<EditorPresupuestoPage key="nuevo" />} />
              <Route path="presupuestos/plantillas/:id" element={<EditorPlantillaPage />} />
              <Route path="presupuestos/:id" element={<EditorPresupuestoPage />} />
              <Route path="facturas" element={<FacturasPage />} />
              <Route path="documentos" element={<DocumentosPage />} />
              <Route path="ajustes" element={<AjustesPage />} />
              <Route path="*" element={<PanelPage />} />
            </Route>
          </Routes>
        </HashRouter>
      </FeedbackProvider>
    </ThemeProvider>
  );
}
