# Mi Gestión

App de escritorio local (Windows) para autónomos y pequeños negocios: clientes (CRM), tareas, presupuestos, registro interno de facturas y panel de números. Funciona sin internet y sin servidor.

**Stack:** Tauri 2 · React 19 + TypeScript + Vite · Tailwind CSS 4 · SQLite (`tauri-plugin-sql`) · Vitest.

## Instalación en Windows

Guía oficial de requisitos de Tauri: <https://tauri.app/start/prerequisites/>

1. **Microsoft C++ Build Tools**: instala [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) con la carga de trabajo **"Desarrollo para el escritorio con C++"** (incluye MSVC y el SDK de Windows).
2. **WebView2**: ya viene en Windows 10/11. Si no, instala el *Evergreen Bootstrapper* desde <https://developer.microsoft.com/microsoft-edge/webview2/>.
3. **Rust** (toolchain MSVC):
   ```powershell
   winget install --id Rustlang.Rustup -e
   rustup default stable
   ```
   Cierra y vuelve a abrir la terminal para que `cargo` esté en el PATH.
4. **Node.js LTS** (22 o superior):
   ```powershell
   winget install --id OpenJS.NodeJS.LTS -e
   ```
5. **Dependencias del proyecto** (en la carpeta del proyecto):
   ```powershell
   npm install
   ```

Comprueba que todo está bien con `node -v`, `cargo --version` y `npx tauri info`.

## Uso diario

| Comando | Qué hace |
| --- | --- |
| `npm run tauri dev` | Abre la app en modo desarrollo (recarga al guardar). La primera vez compila Rust y tarda unos minutos. |
| `npm test` | Ejecuta los tests de la lógica (Vitest). |
| `npm run test:watch` | Tests en modo vigilancia. |
| `npm run build` | Comprueba tipos y compila el frontend. |
| `npm run tauri build` | Genera el instalador `.msi`/`.exe` (fase 6). |

## Datos

- La base de datos es un archivo SQLite en `%APPDATA%\com.carlos.migestion\mi-gestion.db`. La ruta exacta se ve en **Ajustes → Base de datos**.
- Los importes se guardan en **céntimos** (enteros) y las fechas en formato ISO (`aaaa-mm-dd`). En pantalla se muestran como `1.234,56 €` y `dd/mm/aaaa`.
- **Migraciones**: están en [src-tauri/migrations/](src-tauri/migrations/) y se registran en [src-tauri/src/lib.rs](src-tauri/src/lib.rs). Se aplican solas al arrancar. Para cambiar el esquema, crea `000N_descripcion.sql` y añádelo a la lista con la versión siguiente. **Nunca edites una migración ya aplicada.**

## Estructura

```
src/
  components/   layout (barra lateral) y componentes de UI comunes
  features/     un módulo por sección: panel, clientes, tareas, presupuestos, facturas, ajustes
  lib/          lógica sin UI: base de datos, formatos (€, fechas), tema
  types/        tipos y catálogos compartidos (estados, sectores, orígenes...)
src-tauri/
  migrations/   SQL versionado
  src/lib.rs    arranque de Tauri y registro de migraciones
scripts/        utilidades (lanzador de tests)
```

## Aviso sobre facturas

Las facturas de esta app son un **registro interno** para controlar lo que facturas y cobras. La factura legal debe emitirse con un programa homologado. Esta app no es un software de facturación (RRSIF / Verifactu).

## Problemas conocidos

- **Tests en Windows**: si la terminal abre en `c:\...` (minúscula), Vitest falla con `Cannot read properties of undefined (reading 'config')`. Por eso `npm test` pasa por [scripts/test.mjs](scripts/test.mjs), que corrige la letra de unidad. Usa siempre `npm test` en vez de `npx vitest`.
- **El puerto 1420 está ocupado**: cierra otra instancia de `npm run tauri dev`.

## Licencia

[MIT](LICENSE). Puedes usar, copiar, modificar y distribuir esta app libremente, también con fines comerciales, siempre que mantengas el aviso de copyright y de licencia. Se ofrece tal cual, sin garantías.
