mod cifrado;
mod contrasena;
mod copias;
mod documentos;
mod mcp;
mod proyectos;
mod respaldo;

use tauri_plugin_sql::{Migration, MigrationKind};

/// URL de la base de datos. El plugin la resuelve dentro de la carpeta de
/// configuración de la app (en Windows: %APPDATA%\com.carlos.migestion).
/// Debe coincidir con `DB_URL` en `src/lib/db.ts`.
const DB_URL: &str = "sqlite:mi-gestion.db";

/// Migraciones versionadas. Se aplican en orden al abrir la base de datos.
/// Para cambiar el esquema, añade un archivo nuevo en `migrations/` y una
/// entrada aquí con la versión siguiente. No edites migraciones ya aplicadas.
fn migraciones() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "esquema_inicial",
            sql: include_str!("../migrations/0001_esquema_inicial.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "clientes",
            sql: include_str!("../migrations/0002_clientes.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "tareas",
            sql: include_str!("../migrations/0003_tareas.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "presupuestos",
            sql: include_str!("../migrations/0004_presupuestos.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "facturas",
            sql: include_str!("../migrations/0005_facturas.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "plantillas_presupuesto",
            sql: include_str!("../migrations/0006_plantillas_presupuesto.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "proyectos",
            sql: include_str!("../migrations/0007_proyectos.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "documentos",
            sql: include_str!("../migrations/0008_documentos.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "copias",
            sql: include_str!("../migrations/0009_copias.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "claude",
            sql: include_str!("../migrations/0010_claude.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

fn contexto() -> tauri::Context {
    tauri::generate_context!()
}

/// `mi-gestion.exe --mcp`: servidor para Claude en lugar de la ventana.
/// Devuelve el código de salida.
pub fn servidor_mcp() -> i32 {
    mcp::servir(&contexto().config().identifier)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(DB_URL, migraciones())
                .build(),
        )
        .setup(|app| {
            copias::al_arrancar(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            respaldo::copiar_base_datos,
            respaldo::importar_respaldo,
            copias::crear_copia,
            copias::revisar_copia,
            copias::descartar_copia,
            copias::restaurar_copia,
            copias::limpiar_copias,
            copias::contar_copias_sin_cifrar,
            copias::retirar_copias_sin_cifrar,
            copias::medir_copias,
            contrasena::hay_contrasena_copias,
            contrasena::guardar_contrasena_copias,
            contrasena::borrar_contrasena_copias,
            proyectos::crear_carpeta_proyecto,
            proyectos::vincular_carpeta,
            proyectos::desvincular_carpeta,
            proyectos::listar_carpeta,
            proyectos::escanear_carpeta,
            proyectos::copiar_a_carpeta,
            proyectos::nueva_carpeta,
            proyectos::renombrar_archivo,
            proyectos::enviar_a_papelera,
            proyectos::abrir_archivo,
            proyectos::mostrar_en_explorador,
            proyectos::leer_archivo,
            documentos::inspeccionar_archivos,
            documentos::guardar_documento,
            documentos::mover_documento,
            mcp::conexion::info_mcp,
            mcp::conexion::leer_config_claude,
            mcp::conexion::guardar_config_claude,
        ])
        .run(contexto())
        .expect("error al arrancar Mi Gestión");
}
