//! Copia del archivo SQLite e importación del JSON: lo que el plugin SQL no puede
//! hacer con garantías. Las copias con archivos están en `copias.rs`.

use std::path::{Path, PathBuf};
use std::time::Duration;

use sqlx::sqlite::SqliteConnectOptions;
use sqlx::{Connection, SqliteConnection};
use tauri::{AppHandle, Manager};

/// Nombre del archivo de la base de datos dentro de la carpeta de configuración.
pub const ARCHIVO_DB: &str = "mi-gestion.db";

fn ruta_db(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(dir.join(ARCHIVO_DB))
}

pub async fn conectar(db: &Path) -> Result<SqliteConnection, String> {
    let opciones = SqliteConnectOptions::new().filename(db).foreign_keys(true).busy_timeout(Duration::from_secs(10));
    SqliteConnection::connect_with(&opciones).await.map_err(|e| e.to_string())
}

/// Copia coherente de la base de datos (VACUUM INTO) en `destino`, aunque la
/// app la esté usando. Se escribe en un temporal y se renombra al final, así
/// nunca queda una copia a medias y se puede repetir el mismo día.
#[tauri::command]
pub async fn copiar_base_datos(app: AppHandle, destino: String) -> Result<(), String> {
    let destino = PathBuf::from(destino);
    if let Some(dir) = destino.parent() {
        std::fs::create_dir_all(dir).map_err(|e| format!("No se pudo crear la carpeta: {e}"))?;
    }
    let temporal = destino.with_extension("db.tmp");
    let _ = std::fs::remove_file(&temporal);
    let mut conexion = conectar(&ruta_db(&app)?).await?;
    sqlx::query("VACUUM INTO ?")
        .bind(temporal.display().to_string())
        .execute(&mut conexion)
        .await
        .map_err(|e| format!("No se pudo copiar la base de datos: {e}"))?;
    conexion.close().await.map_err(|e| e.to_string())?;
    std::fs::rename(&temporal, &destino).map_err(|e| format!("No se pudo guardar la copia: {e}"))?;
    Ok(())
}

/// Ejecuta el guion de importación (generado y validado en TypeScript) dentro
/// de UNA transacción en una conexión propia: si cualquier sentencia falla,
/// no se cambia nada. El plugin SQL no sirve para esto porque reparte las
/// sentencias entre las conexiones de su pool.
#[tauri::command]
pub async fn importar_respaldo(app: AppHandle, sql: String) -> Result<(), String> {
    let mut conexion = conectar(&ruta_db(&app)?).await?;
    let mut tx = conexion.begin().await.map_err(|e| e.to_string())?;
    sqlx::raw_sql(sqlx::AssertSqlSafe(sql))
        .execute(&mut *tx)
        .await
        .map_err(|e| format!("No se importó nada: {e}"))?;
    tx.commit().await.map_err(|e| format!("No se importó nada: {e}"))?;
    conexion.close().await.map_err(|e| e.to_string())?;
    Ok(())
}
