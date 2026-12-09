//! Servidor MCP local para conectar Mi Gestión con Claude (Claude Desktop y
//! Claude Code). Lo arranca Claude con `mi-gestion.exe --mcp` y habla por la
//! entrada y salida estándar: no abre puertos ni escucha en la red.
//!
//! Solo lee y escribe la base de datos, nunca archivos, y no borra nada. Todo
//! se niega mientras la conexión no esté activada en Ajustes.
pub mod args;
pub mod conexion;
pub mod datos;
pub mod reglas;
#[cfg(test)]
mod tests;

use args::*;
use datos::{Db, Res};
use rmcp::handler::server::{router::tool::ToolRouter, wrapper::Parameters};
use rmcp::model::{CallToolResult, ContentBlock, Implementation, ServerCapabilities, ServerConfig};
use rmcp::{ServerHandler, ServiceExt, tool, tool_handler, tool_router};
use serde_json::Value;
use std::path::PathBuf;
use std::sync::Arc;

pub const ARCHIVO_DB: &str = "mi-gestion.db";

const INSTRUCCIONES: &str = "Mi Gestión es la app de gestión del usuario: clientes (CRM con embudo), proyectos, tareas, presupuestos, facturas y documentos. \
Responde en español y con el formato de España: importes «1.234,56 €», fechas dd/mm/aaaa. \
Hacia las herramientas, en cambio: fechas aaaa-mm-dd e importes en euros con punto decimal (1234.56). \
Antes de apuntar algo sobre un cliente o proyecto, búscalo (buscar) para usar su id y no crear duplicados. \
Si el usuario habla de fechas relativas («ayer», «el viernes»), calcúlalas desde la fecha de hoy que da «resumen». \
Al terminar, di en pocas palabras qué has apuntado. \
No se puede borrar, emitir ni cobrar facturas, enviar ni aceptar presupuestos, ni ver archivos o ajustes: eso se hace en la app.";

#[derive(Clone)]
pub struct Servidor {
    db: Arc<Db>,
    #[allow(dead_code)] // lo usa la macro tool_handler
    tool_router: ToolRouter<Self>,
}

/// Errores como resultado de la herramienta: Claude los lee y se los explica al usuario.
fn respuesta(r: Res<Value>) -> CallToolResult {
    match r {
        Ok(Value::String(s)) => CallToolResult::success(vec![ContentBlock::text(s)]),
        Ok(v) => CallToolResult::success(vec![ContentBlock::text(serde_json::to_string_pretty(&v).unwrap_or_default())]),
        Err(e) => CallToolResult::error(vec![ContentBlock::text(e)]),
    }
}

#[tool_router]
impl Servidor {
    pub fn new(db: Db) -> Self {
        Self { db: Arc::new(db), tool_router: Self::tool_router() }
    }

    // ---------------------------------------------------------------- consultar

    #[tool(
        description = "Lo del Panel: fecha de hoy, indicadores de la semana y del mes frente a los objetivos, embudo de clientes, próximas acciones con clientes, tareas para hoy o atrasadas, cobros pendientes y entregas próximas (y documentos que caducan, si están compartidos). Úsalo para «¿qué tengo hoy / esta semana?».",
        annotations(read_only_hint = true)
    )]
    async fn resumen(&self) -> CallToolResult {
        respuesta(self.db.resumen().await)
    }

    #[tool(
        description = "Busca en clientes, proyectos, tareas, presupuestos y facturas (y documentos, si están compartidos), sin distinguir tildes ni mayúsculas. Devuelve ids para las demás herramientas.",
        annotations(read_only_hint = true)
    )]
    async fn buscar(&self, Parameters(a): Parameters<Buscar>) -> CallToolResult {
        respuesta(self.db.buscar(a).await)
    }

    #[tool(
        description = "Ficha completa de un cliente: datos, interacciones, proyectos, tareas, presupuestos (con totales) y facturas.",
        annotations(read_only_hint = true)
    )]
    async fn ver_cliente(&self, Parameters(a): Parameters<Id>) -> CallToolResult {
        respuesta(self.db.ver_cliente(a).await)
    }

    #[tool(
        description = "Lista de clientes con filtros: estado del embudo, sector, zona, con la próxima acción para hoy o atrasada, archivados.",
        annotations(read_only_hint = true)
    )]
    async fn listar_clientes(&self, Parameters(a): Parameters<ListarClientes>) -> CallToolResult {
        respuesta(self.db.listar_clientes(a).await)
    }

    #[tool(
        description = "Tareas: para hoy, esta semana, atrasadas, pendientes o todas; de un proyecto o de un cliente.",
        annotations(read_only_hint = true)
    )]
    async fn listar_tareas(&self, Parameters(a): Parameters<ListarTareas>) -> CallToolResult {
        respuesta(self.db.listar_tareas(a).await)
    }

    #[tool(description = "Proyectos (por defecto los abiertos), con su cliente y tareas pendientes.", annotations(read_only_hint = true))]
    async fn listar_proyectos(&self, Parameters(a): Parameters<ListarProyectos>) -> CallToolResult {
        respuesta(self.db.listar_proyectos(a).await)
    }

    #[tool(
        description = "Un proyecto: datos, enlaces, tareas, presupuestos, facturas y dinero (facturado, cobrado, pendiente). No incluye sus archivos.",
        annotations(read_only_hint = true)
    )]
    async fn ver_proyecto(&self, Parameters(a): Parameters<Id>) -> CallToolResult {
        respuesta(self.db.ver_proyecto(a).await)
    }

    #[tool(description = "Presupuestos con su estado y totales (pago único y cuota mensual).", annotations(read_only_hint = true))]
    async fn listar_presupuestos(&self, Parameters(a): Parameters<ListarPresupuestos>) -> CallToolResult {
        respuesta(self.db.listar_presupuestos(a).await)
    }

    #[tool(description = "Un presupuesto con sus líneas, notas, condiciones y totales. Por id o por número (P-2027-004).", annotations(read_only_hint = true))]
    async fn ver_presupuesto(&self, Parameters(a): Parameters<VerPresupuesto>) -> CallToolResult {
        respuesta(self.db.ver_presupuesto(a).await)
    }

    #[tool(
        description = "Facturas: sin cobrar, pendientes, vencidas (más de 30 días), cobradas o borradores; por mes (aaaa-mm) o por cliente. Incluye la suma.",
        annotations(read_only_hint = true)
    )]
    async fn listar_facturas(&self, Parameters(a): Parameters<ListarFacturas>) -> CallToolResult {
        respuesta(self.db.listar_facturas(a).await)
    }

    #[tool(description = "Servicios activos del catálogo con su precio (euros sin IVA) y tipo (pago único o mensual), para preparar presupuestos.", annotations(read_only_hint = true))]
    async fn catalogo(&self) -> CallToolResult {
        respuesta(self.db.catalogo().await)
    }

    #[tool(description = "El texto de la «Revisión del viernes»: números de la semana, embudo, contactos, demos, tareas hechas, pendiente y semana que viene.", annotations(read_only_hint = true))]
    async fn revision_semanal(&self) -> CallToolResult {
        respuesta(self.db.revision_semanal().await)
    }

    // ---------------------------------------------------------------- apuntar

    #[tool(
        description = "Crea un cliente (con las validaciones de la ficha). Si ya hay uno con nombre o teléfono parecido, no lo crea y avisa: pregunta al usuario antes de repetir con forzar = true.",
        annotations(read_only_hint = false, destructive_hint = false, idempotent_hint = false)
    )]
    async fn crear_cliente(&self, Parameters(a): Parameters<CrearCliente>) -> CallToolResult {
        respuesta(self.db.crear_cliente(a).await)
    }

    #[tool(
        description = "Cambia datos de un cliente: los campos que se envíen (\"\" borra un texto). También estado, próxima acción con su fecha y archivar.",
        annotations(read_only_hint = false, destructive_hint = false, idempotent_hint = true)
    )]
    async fn actualizar_cliente(&self, Parameters(a): Parameters<ActualizarCliente>) -> CallToolResult {
        respuesta(self.db.actualizar_cliente(a).await)
    }

    #[tool(
        description = "Apunta un contacto con un cliente (visita, llamada, WhatsApp, email, demo, reunión) con resumen y resultado. Como en la app: si estaba «por contactar» pasa a «contactado», o al nuevo_estado indicado. Puede fijar la próxima acción.",
        annotations(read_only_hint = false, destructive_hint = false, idempotent_hint = false)
    )]
    async fn registrar_interaccion(&self, Parameters(a): Parameters<RegistrarInteraccion>) -> CallToolResult {
        respuesta(self.db.registrar_interaccion(a).await)
    }

    #[tool(
        description = "Crea una tarea en un proyecto, con cliente, fecha límite, prioridad y estado opcionales. Si no se sabe el proyecto, el error lista los abiertos.",
        annotations(read_only_hint = false, destructive_hint = false, idempotent_hint = false)
    )]
    async fn crear_tarea(&self, Parameters(a): Parameters<CrearTarea>) -> CallToolResult {
        respuesta(self.db.crear_tarea(a).await)
    }

    #[tool(
        description = "Cambia una tarea: título, proyecto, cliente, fecha límite, prioridad o estado (estado = \"hecha\" la marca como hecha).",
        annotations(read_only_hint = false, destructive_hint = false, idempotent_hint = true)
    )]
    async fn actualizar_tarea(&self, Parameters(a): Parameters<ActualizarTarea>) -> CallToolResult {
        respuesta(self.db.actualizar_tarea(a).await)
    }

    #[tool(
        description = "Crea un proyecto sin carpeta (la carpeta se crea o vincula desde la app).",
        annotations(read_only_hint = false, destructive_hint = false, idempotent_hint = false)
    )]
    async fn crear_proyecto(&self, Parameters(a): Parameters<CrearProyecto>) -> CallToolResult {
        respuesta(self.db.crear_proyecto(a).await)
    }

    #[tool(
        description = "Crea un presupuesto en BORRADOR con el número siguiente del año, como la app. Líneas del catálogo (servicio_id) o libres (concepto y precio en euros sin IVA). Devuelve número y totales con IVA. Enviarlo se hace en la app.",
        annotations(read_only_hint = false, destructive_hint = false, idempotent_hint = false)
    )]
    async fn crear_presupuesto(&self, Parameters(a): Parameters<CrearPresupuesto>) -> CallToolResult {
        respuesta(self.db.crear_presupuesto(a).await)
    }
}

#[tool_handler]
impl ServerHandler for Servidor {
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(ServerCapabilities::builder().enable_tools().build())
            .with_server_info(Implementation::new("mi-gestion", env!("CARGO_PKG_VERSION")).with_title("Mi Gestión"))
            .with_instructions(INSTRUCCIONES)
    }
}

/// Carpeta de datos de la app (la misma que usa Tauri: %APPDATA%\<identificador>).
pub fn carpeta_datos(identificador: &str) -> Option<PathBuf> {
    std::env::var_os("APPDATA").map(|a| PathBuf::from(a).join(identificador))
}

/// Arranca el servidor por stdio hasta que Claude cierra la conexión.
pub fn servir(identificador: &str) -> i32 {
    let Some(carpeta) = carpeta_datos(identificador) else {
        eprintln!("No se encuentra la carpeta de datos de Mi Gestión (falta APPDATA).");
        return 1;
    };
    let rt = match tokio::runtime::Builder::new_multi_thread().worker_threads(2).enable_all().build() {
        Ok(rt) => rt,
        Err(e) => {
            eprintln!("No se pudo arrancar el servidor de Mi Gestión: {e}");
            return 1;
        }
    };
    let r = rt.block_on(async {
        let db = Db::abrir(carpeta.join(ARCHIVO_DB));
        let servicio = Servidor::new(db).serve(rmcp::transport::stdio()).await?;
        servicio.waiting().await?;
        Ok::<_, Box<dyn std::error::Error>>(())
    });
    match r {
        Ok(()) => 0,
        Err(e) => {
            eprintln!("El servidor de Mi Gestión se ha parado: {e}");
            1
        }
    }
}
