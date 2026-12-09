<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="Mi Gestión" width="128" height="128">
</p>

<h1 align="center">Mi Gestión</h1>

<p align="center">
  App de escritorio para autónomos y pequeños negocios: clientes, proyectos, tareas, presupuestos, facturas, documentos y números del mes.<br>
  Todo en tu ordenador, sin internet, sin cuentas y sin cuotas.
</p>

<p align="center">
  <a href="https://github.com/carloslaborda-code/mi-gestion/releases/latest"><strong>⬇ Descargar para Windows</strong></a>
  ·
  <a href="#instalar-la-app-usuarios">Cómo instalarla</a>
  ·
  <a href="LICENSE">Licencia MIT</a>
</p>

**Requisitos:** Windows 10 u 11 (64 bits). Tus datos se guardan en un archivo SQLite en tu equipo; nada sale de él salvo las copias que tú elijas y, si activas la [conexión con Claude](#conectar-con-claude), lo que Claude consulte cuando le escribes.

**Stack:** Tauri 2 · React 19 + TypeScript + Vite · Tailwind CSS 4 · SQLite (`tauri-plugin-sql`) · Vitest.

## Funciones

| Módulo | Estado | Qué hace |
| --- | --- | --- |
| Clientes (CRM) | ✅ | Embudo en Kanban (arrastrar tarjetas) y tabla con filtros y orden; ficha con interacciones, próxima acción, WhatsApp y llamada; plantillas de mensaje; importar y exportar CSV; archivar. |
| Proyectos | ✅ | Rejilla o lista con filtros y búsqueda por nombre, etiqueta o archivo; ficha con datos, enlaces, archivos, tareas y dinero (presupuestos, facturas, total facturado y cobrado). Cada proyecto puede tener una carpeta creada por la app o vinculada a una tuya. |
| Tareas | ✅ | Tareas por mes, Kanban (arrastrar y reordenar) y vista «Hoy / Esta semana» que junta tareas con fecha y próximas acciones de clientes. |
| Panel | ✅ | Indicadores de la semana y el mes con objetivos editables y marca de ritmo; embudo con conversión entre pasos; próximas acciones vencidas, tareas de hoy, entregas de proyectos y cobros pendientes; revisión del viernes para copiar. Gráfica de facturación y MRR de los últimos 12 meses, con vista de tabla. |
| Presupuestos | ✅ | Catálogo de servicios editable; editor con líneas del catálogo o libres, descuento por línea y totales único y mensual por separado (IVA 21 %, retención IRPF 0/7/15 %); numeración P-aaaa-nnn sin huecos; estados (enviado mueve al cliente a «Presupuesto enviado», aceptado a «Ganado»); PDF con tus datos, logo y colores, en tres plantillas (Estudio, Editorial y Minimal) que editas sobre la propia hoja; cada presupuesto elige plantilla, introducción, imagen de portada y hojas adicionales (portada, sobre mí, condiciones y firma); vista previa. |
| Facturas | ✅ | Registro interno (no es un programa de facturación: ver aviso Verifactu en la app). Convertir un presupuesto aceptado en factura y crear su cuota recurrente; cuotas mensuales con aviso de las que toca cobrar y borrador en un clic; numeración F-aaaa-nnn al emitir; pendiente, vencida (a 30 días) y cobrada. |
| Documentos | ✅ | Archivo de contratos, impuestos, seguros y otros papeles por categorías editables; título, fecha, caducidad, etiquetas, notas, cliente y proyecto; miniaturas, vista previa de PDF e imágenes, filtros por año, cliente y proyecto, y aviso de duplicados. El Panel avisa de lo que caduca. |
| Conectar con Claude | ✅ | Opcional y apagado por defecto. Escríbele a Claude (Claude Desktop o Claude Code) en lenguaje normal: apunta contactos, clientes, tareas, proyectos y presupuestos en borrador, y te dice qué tienes esta semana o qué falta por cobrar. No borra, no emite facturas ni lee tus archivos. |
| Ajustes y copias | ✅ | «Tus datos» (emisor, NIF, IBAN, logo, pie del PDF), objetivos del panel, copia diaria automática con tus documentos en la carpeta que elijas (por ejemplo, OneDrive), copia completa con los proyectos, cifrado con contraseña, restaurar desde la app y exportar/importar los datos en JSON. |

**Atajos:** `Ctrl+K` busca en toda la app · `Ctrl+N` crea en la sección actual (un cliente en Clientes, un proyecto en Proyectos, una tarea en Tareas, un presupuesto en Presupuestos, una factura o una cuota en Facturas, guardar documentos en Documentos) · `Ctrl+S` guarda el presupuesto abierto.

**En los archivos de un proyecto:** flechas para moverte · `Intro` abre · `Retroceso` sube una carpeta · `Espacio` vista previa · `F2` cambia el nombre · `Supr` borra.

**En el editor de plantillas:** `Ctrl+Z` / `Ctrl+Y` deshacer y rehacer · `Ctrl+D` duplicar · `Supr` borrar · flechas 1 mm (con `Mayús`, 5 mm) · al arrastrar, `Mayús` mantiene la dirección o la proporción y `Alt` ignora la rejilla · `Esc` cancela.

### Carpetas de los proyectos

- **Carpeta nueva:** se crea en `%APPDATA%\com.carlos.migestion\archivos\proyectos`, con las subcarpetas de **Ajustes → Proyectos**. Lo que arrastras se copia; el original se queda donde está.
- **Carpeta vinculada:** la app trabaja sobre tus archivos originales. Al borrar el proyecto, la carpeta no se toca. En otro ordenador hay que volver a vincularla.
- Borrar un archivo lo envía a la Papelera de Windows. Borrar un proyecto envía también la carpeta que creó la app.
- El buscador encuentra hasta 20.000 archivos de cada proyecto y se salta `node_modules`, `__pycache__`, `venv` y las carpetas que empiezan por punto.

### Dónde se guardan los documentos

- Se copian a `%APPDATA%\com.carlos.migestion\archivos\documentos`, en una carpeta por categoría. El original se queda donde está.
- Solo salen de tu ordenador en las copias que configures. En tu ordenador **no van cifrados**: quien use tu sesión de Windows puede abrirlos. Para DNI, cuentas o datos muy delicados, activa el cifrado de las copias.
- Borrar un documento lo envía a la Papelera de Windows.

### Importar clientes desde CSV

Columnas `nombre, teléfono, zona, web, problema` (en ese orden si el archivo no tiene cabecera). También reconoce `sector`, `email`, `contacto` e `instagram`. Acepta separador `,` o `;` y archivos guardados con Excel (Windows-1252) o en UTF-8. Detecta posibles duplicados por nombre o teléfono antes de importar. Hay un archivo de prueba en [ejemplos/clientes-ejemplo.csv](ejemplos/clientes-ejemplo.csv).

### Importar un plan de tareas desde JSON

En **Proyectos → Importar plan…** eliges un archivo `.json` y se crea un proyecto con todas sus tareas. Sirve para pasar tu plan de negocio a la app de una vez. El formato está en [ejemplos/plan-ejemplo.json](ejemplos/plan-ejemplo.json): `proyecto.nombre` (y, si quieres, `proyecto.color`), y una lista de `tareas` con `mes` (`aaaa-mm`), `titulo` y, opcionalmente, `prioridad` (`alta`, `media`, `baja`) y `descripcion`. Si ya existe un proyecto con ese nombre, no se importa.

### Importar tu catálogo de servicios

En **Presupuestos → Catálogo → Importar catálogo…** eliges un `.json` con una lista `servicios`. Cada servicio lleva `nombre`, `precio` (en euros, sin IVA), `tipo` (`unico` o `mensual`) y, si quieres, `descripcion`. Ejemplo en [ejemplos/catalogo-ejemplo.json](ejemplos/catalogo-ejemplo.json). Los servicios con el mismo nombre se actualizan; el resto se añade.

> Si desarrollas la app, guarda tus archivos personales en la carpeta `privado/`: está en `.gitignore` y no se sube a Git. La app solo lee los archivos que eliges al importar; nunca los incluye al compilar.

### Numeración de presupuestos y facturas

Cada presupuesto recibe el siguiente número de su año al guardarlo por primera vez (`P-2027-001`, `P-2027-002`…). Para que no queden huecos, solo se puede borrar el último del año; los demás se marcan como rechazados. La fecha de un presupuesto no puede cambiar de año.

Las facturas siguen la misma regla con la serie `F-2027-001`, pero el número se asigna al **emitirlas**: los borradores (por ejemplo, los que genera una cuota mensual) no gastan número y se pueden borrar sin dejar huecos.

Las plantillas de mensaje admiten las variables `{negocio}`, `{problema}`, `{contacto}`, `{zona}` y `{mi_nombre}`.

## Instalar la app (usuarios)

Descarga el instalador de la [última versión](https://github.com/carloslaborda-code/mi-gestion/releases/latest) (sección **Assets**) y ábrelo:

- `Mi.Gestion_<versión>_x64-setup.exe`: se instala solo para tu usuario, sin pedir permisos de administrador. Es la opción recomendada.
- `Mi.Gestion_<versión>_x64_es-ES.msi`: instalador clásico de Windows (pide permisos de administrador).

Para actualizar, instala la versión nueva encima de la anterior.

Windows puede avisar de que el instalador «no es de un editor conocido» porque no está firmado: pulsa **Más información → Ejecutar de todas formas**. Tus datos están en `%APPDATA%\com.carlos.migestion`. No se borran al actualizar ni al desinstalar la app, salvo que al desinstalar marques la casilla para borrar los datos de la aplicación.

## Instalación para desarrollo en Windows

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
| `npm run prueba` | Igual, pero con una base de datos aparte (`%APPDATA%\com.carlos.migestion.prueba`). Úsalo si tienes la app instalada: `tauri dev` comparte sus datos y, si la versión en desarrollo los actualiza, la instalada ya no puede abrirlos. |
| `npm test` | Ejecuta los tests de la lógica (Vitest). |
| `npm run test:watch` | Tests en modo vigilancia. |
| `npm run typecheck` | Comprueba los tipos de la app y de los tests. |
| `npm run build` | Comprueba tipos y compila el frontend. |
| `npm run tauri build` | Genera los instaladores en `src-tauri/target/release/bundle/` (`msi/` y `nsis/`). La primera vez descarga WiX y NSIS y tarda varios minutos. |
| `cd src-tauri; cargo test` | Tests de los comandos Rust (copias de seguridad, cifrado, carpetas de proyecto y documentos). |

## Datos

- La base de datos es un archivo SQLite en `%APPDATA%\com.carlos.migestion\mi-gestion.db`. La ruta exacta se ve en **Ajustes → Base de datos**.
- Los importes se guardan en **céntimos** (enteros) y las fechas en formato ISO (`aaaa-mm-dd`). En pantalla se muestran como `1.234,56 €` y `dd/mm/aaaa`.
- **Migraciones**: están en [src-tauri/migrations/](src-tauri/migrations/) y se registran en [src-tauri/src/lib.rs](src-tauri/src/lib.rs). Se aplican solas al arrancar. Para cambiar el esquema, crea `000N_descripcion.sql` y añádelo a la lista con la versión siguiente. **Nunca edites una migración ya aplicada.**

## Copias de seguridad

En **Ajustes → Copias de seguridad**:

| | Datos | Documentos e imágenes | Carpetas de proyecto de la app | Carpetas vinculadas | Se puede cifrar |
| --- | --- | --- | --- | --- | --- |
| Copia diaria (automática) | ✅ | ✅ | — | — | ✅ |
| Copia completa (a mano) | ✅ | ✅ | ✅ | — | ✅ |
| Exportar datos (JSON) | ✅ | Solo las fichas y el logo | Solo las fichas | Solo las fichas | — |

- **Copia diaria:** elige una carpeta (mejor dentro de OneDrive u otra nube). Cada día, al abrir la app, guarda ahí `mi-gestion-aaaa-mm-dd.zip`. Se conservan las 10 últimas.
- **Cifrado:** con contraseña, las copias pasan a ser archivos `.migestion`, que solo abre la app. **Si pierdes la contraseña, no se pueden recuperar.** Windows la guarda en el Administrador de credenciales para que la copia diaria funcione sola; si falta, la app avisa y no hace copias sin cifrar. El cifrado protege las copias, no los archivos de tu ordenador.
- **Restaurar:** elige una copia `.zip`, `.migestion` o `.db` (las de la versión 1.0). La app comprueba la huella de cada archivo y te enseña qué contiene antes de cambiar nada. Después sustituye tus datos por los de la copia. Lo que tenías queda, sin cifrar, en `%APPDATA%\com.carlos.migestion\copias\antes-de-restaurar-….zip` (las 3 últimas) y se restaura igual.
- **Cambiar de ordenador:** haz una copia completa, instala la app en el nuevo y restáurala. La carpeta de copias y la contraseña se configuran en cada ordenador, y las carpetas vinculadas hay que volver a vincularlas.
- **Importar (JSON):** sustituye todos los datos en una sola transacción (si algo falla, no cambia nada). Antes guarda una copia de los datos en la misma carpeta `copias`.

<details>
<summary>Formato de las copias</summary>

El `.zip` contiene `mi-gestion.db` (SQLite), la carpeta `archivos/` y `manifest.json`, con la versión, la fecha y el tamaño y SHA-256 de cada archivo. El `.migestion` es ese mismo zip cifrado con AES-256-GCM en trozos de 1 MiB, con la clave derivada de la contraseña con Argon2id (64 MiB, 3 pasadas). Los detalles están en `src-tauri/src/cifrado.rs`.

</details>

## Conectar con Claude

En **Ajustes → Conectar con Claude**. Funciona con tu suscripción de Claude, sin claves de API ni pagos aparte.

1. Marca **Activar la conexión con Claude**. Lo que Claude consulte (nombres de clientes, importes, notas…) se envía a Anthropic para responderte, solo cuando tú le escribes.
2. **Claude Desktop:** pulsa **Conectar con Claude Desktop**. Se añade Mi Gestión a `claude_desktop_config.json` sin tocar lo demás (antes se guarda una copia del archivo). Cierra Claude Desktop del todo y vuelve a abrirlo.
3. **Claude Code:** copia el comando de la tarjeta y pégalo en una terminal: `claude mcp add --scope user mi-gestion -- "C:\…\mi-gestion.exe" --mcp`.

Prueba con frases como «Ayer llamé a Panadería Ñu, quieren la web para enero. Apúntalo y ponme una tarea para enviarles el presupuesto el viernes» o «¿Qué tengo que cobrar este mes y qué está vencido?».

- **Cómo funciona:** Claude arranca `mi-gestion.exe --mcp`, un servidor [MCP](https://modelcontextprotocol.io) que habla por la entrada y salida estándar. No abre puertos ni escucha en la red, y funciona aunque la app esté cerrada. Usa la misma base de datos con las mismas reglas: estados del embudo, numeración sin huecos y totales.
- **Lo que puede:** consultar el Panel, buscar, ver clientes, proyectos, tareas, presupuestos, facturas y el catálogo, y hacer la revisión del viernes. Apuntar clientes (avisa de duplicados), contactos, tareas y proyectos (sin carpeta), y crear presupuestos en **borrador**.
- **Lo que no puede:** borrar nada; emitir o cobrar facturas; enviar o aceptar presupuestos; abrir archivos (ni de proyectos ni de documentos); ver ajustes, NIF o IBAN. Los documentos solo si marcas «Compartir los documentos», y aun así solo el título, la categoría y la caducidad.
- **Lo ves todo:** cada cambio queda en el registro de la tarjeta, y la app recarga la pantalla con un aviso. Si estás escribiendo en un formulario, solo avisa, para que no pierdas nada.
- Desactivar la conexión corta a Claude al momento. Restaurar una copia no activa ni desactiva la conexión.

## Estructura

```
src/
  components/   layout (barra lateral) y componentes de UI comunes
  features/     un módulo por sección: panel, clientes, proyectos, tareas, presupuestos, facturas, documentos, ajustes
  lib/          lógica sin UI: base de datos, formatos (€, fechas), tema
  types/        tipos y catálogos compartidos (estados, sectores, orígenes...)
  test/         utilidades de test (SQLite en memoria con las migraciones reales)
src-tauri/
  migrations/   SQL versionado
  src/lib.rs    arranque de Tauri y registro de migraciones
  src/proyectos.rs  carpetas de proyecto: comprueba que ninguna ruta se salga de ellas
  src/documentos.rs  guardar y mover documentos
  src/copias.rs      crear, comprobar y restaurar copias (cifrado.rs, contrasena.rs)
  src/mcp.rs         servidor para Claude (mcp/datos.rs: herramientas; mcp/reglas.rs: reglas de la app en Rust)
scripts/        utilidades (lanzador de tests)
```

## Aviso sobre facturas

Las facturas de esta app son un **registro interno** para controlar lo que facturas y cobras. La factura legal debe emitirse con un programa homologado. Esta app no es un software de facturación (RRSIF / Verifactu).

## Problemas conocidos

- **Tests en Windows**: si la terminal abre en `c:\...` (minúscula), Vitest falla con `Cannot read properties of undefined (reading 'config')`. Por eso `npm test` pasa por [scripts/test.mjs](scripts/test.mjs), que corrige la letra de unidad. Usa siempre `npm test` en vez de `npx vitest`.
- **El puerto 1420 está ocupado**: cierra otra instancia de `npm run tauri dev`.

## Licencia

[MIT](LICENSE). Puedes usar, copiar, modificar y distribuir esta app libremente, también con fines comerciales, siempre que mantengas el aviso de copyright y de licencia. Se ofrece tal cual, sin garantías.

Las fuentes de los PDF (Inter, Archivo, Archivo Narrow, Source Serif 4 e IBM Plex Mono) tienen licencia [SIL OFL 1.1](src/assets/fonts/); cada una lleva al lado su texto.
