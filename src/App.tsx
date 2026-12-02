import { HashRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/layout/Layout";
import { PanelPage } from "./features/panel/PanelPage";
import { ClientesPage } from "./features/clientes/ClientesPage";
import { TareasPage } from "./features/tareas/TareasPage";
import { PresupuestosPage } from "./features/presupuestos/PresupuestosPage";
import { FacturasPage } from "./features/facturas/FacturasPage";
import { AjustesPage } from "./features/ajustes/AjustesPage";
import { ThemeProvider } from "./lib/theme";

export default function App() {
  return (
    <ThemeProvider>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<PanelPage />} />
            <Route path="clientes" element={<ClientesPage />} />
            <Route path="tareas" element={<TareasPage />} />
            <Route path="presupuestos" element={<PresupuestosPage />} />
            <Route path="facturas" element={<FacturasPage />} />
            <Route path="ajustes" element={<AjustesPage />} />
            <Route path="*" element={<PanelPage />} />
          </Route>
        </Routes>
      </HashRouter>
    </ThemeProvider>
  );
}
