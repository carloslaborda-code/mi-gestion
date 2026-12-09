# Cambios

## 1.2.0 (2026-12-09)

- **Conectar con Claude:** escríbele a Claude en lenguaje normal y lo apunta en Mi Gestión: contactos con clientes (mueve el embudo igual que la app), clientes nuevos (avisa de duplicados), tareas, proyectos y presupuestos en borrador con el número siguiente. También responde qué tienes esta semana, qué falta por cobrar y hace la revisión del viernes. Funciona con Claude Desktop y Claude Code y tu suscripción, sin claves de API.
- Servidor MCP local dentro de la propia app (`mi-gestion.exe --mcp`): no abre puertos y funciona con la app cerrada. Está apagado por defecto. No puede borrar, emitir ni cobrar facturas, enviar presupuestos ni leer archivos, y los documentos solo los ve si lo permites.
- **Ajustes → Conectar con Claude:** activar, conectar o desconectar Claude Desktop (con copia de su configuración), comando para Claude Code, compartir documentos, registro de lo que ha hecho Claude y frases de ejemplo.
- La app recarga la pantalla cuando Claude cambia algo. Si hay un formulario abierto, solo avisa.
- Restaurar una copia o importar el JSON no cambia el permiso de Claude de ese ordenador.

## 1.1.0 (2026-12-09)

- **Plantillas de presupuesto:** tres diseños de PDF (Estudio, Editorial y Minimal) que puedes personalizar (colores, tipografía, tabla, totales y márgenes) y duplicar. Una es la predeterminada y cada presupuesto puede usar otra. Los presupuestos que ya tenías salen ahora con la predeterminada.
- **Editor visual de plantillas:** mueve y estira los elementos sobre la hoja con rejilla y guías; añade textos con variables, imágenes, formas, tu logo y los bloques de datos; capas, bloqueo, portada, zoom, deshacer y guardado automático.
- **Diseño de cada presupuesto:** elige la plantilla por su miniatura, escribe una introducción con variables, pon una imagen de portada propia y decide qué hojas adicionales lleva.
- **Hojas adicionales:** portada, «Sobre mí» con trabajos y «Condiciones y firma». Si las condiciones salen en su hoja, no se repiten detrás de la tabla. Al exportar, la app avisa si quedan textos de muestra sin rellenar.
- **Vista previa** del PDF dentro de la app, sin guardar ni exportar.
- **Proyectos:** sección propia con cliente, tipo, fechas, etiquetas y enlaces, en rejilla o lista. Cada proyecto puede tener su carpeta, creada por la app con las subcarpetas que elijas en Ajustes o vinculada a una que ya tengas.
- **Archivos del proyecto:** explorador con vista previa de imágenes y PDF. Copia lo que arrastras desde Windows, abre, cambia el nombre, crea carpetas y borra a la Papelera. En una carpeta vinculada, borrar pide confirmación dos veces.
- **Dinero del proyecto:** presupuestos y facturas se pueden asignar a un proyecto, que suma lo facturado y lo cobrado.
- **Documentos:** guarda contratos, impuestos, seguros y otros papeles por categorías que puedes editar, con etiquetas, notas, cliente y proyecto. Miniaturas y vista previa de PDF e imágenes, buscador, filtros y aviso si el archivo ya estaba guardado.
- **Caducidades:** el Panel avisa de los documentos caducados o que caducan en los próximos 30 días. El aviso se puede quitar en cada documento.
- `Ctrl+K` encuentra también proyectos, documentos y archivos.
- **Copias de seguridad con archivos:** la copia diaria es ahora un `.zip` con los datos, los documentos y las imágenes, y se conservan las 10 últimas (antes, 30 de solo datos; las `.db` antiguas cuentan y se van borrando). La copia completa, que se hace a mano, añade los archivos de los proyectos. Las carpetas vinculadas no van en ninguna copia.
- **Cifrado opcional** de las copias con contraseña (AES-256-GCM y Argon2id). Windows guarda la contraseña para que la copia diaria funcione sola. Si se pierde, las copias cifradas no se pueden recuperar.
- **Restaurar desde la app:** comprueba la copia entera antes de cambiar nada, guarda antes lo que tienes y, si algo falla, lo deja como estaba. También abre las copias `.db` de la versión 1.0.
- **Entregas en el Panel:** proyectos activos que se entregan en 7 días o con la entrega pasada.
- La exportación JSON sigue llevando solo los datos y las fichas, sin archivos. Importarla ya no cambia la configuración de copias del ordenador.
- **Colores de marca** en Ajustes → Tus datos.
- El logo se guarda con más resolución y en un archivo aparte (`archivos/recursos/`). La exportación JSON también lo incluye.
- Arreglado: los filtros de Clientes ocupaban una línea cada uno y los avisos largos se salían de su recuadro.
- Arreglado: doble barra de desplazamiento en Ajustes y columna «Concepto» demasiado estrecha en el editor de presupuestos.

## 1.0.0 (2026-12-03)

Primera versión.

- **Clientes (CRM):** embudo en Kanban y tabla con filtros; ficha con interacciones, próxima acción, WhatsApp y llamada; plantillas de mensaje; importar y exportar CSV.
- **Tareas:** proyectos con color; vista por mes, Kanban y «Hoy / Esta semana» con las próximas acciones de clientes; importar un plan entero desde JSON.
- **Panel:** indicadores de la semana y el mes con objetivos, embudo con conversión, pendientes del día, revisión del viernes y gráfica de facturación y cuotas mensuales de los últimos 12 meses.
- **Presupuestos:** catálogo de servicios (también importable desde JSON), descuentos, IVA y retención IRPF, importes únicos y mensuales, numeración sin huecos y PDF con tus datos y logo.
- **Facturas:** registro interno de facturas y cuotas recurrentes, con aviso de las que toca cobrar, vencidas y cobradas. No sustituye a un programa de facturación homologado (Verifactu).
- **Copias de seguridad:** copia diaria automática en la carpeta que elijas (por ejemplo, OneDrive) y exportar o importar todo en JSON.
- Búsqueda global (`Ctrl+K`), crear con `Ctrl+N`, tema claro, oscuro o del sistema.
