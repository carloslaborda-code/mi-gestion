//! Comandos de copia de seguridad que el plugin SQL no puede hacer con garantías.

use std::path::{Path, PathBuf};
use std::str::FromStr;
use std::time::Duration;

use sqlx::sqlite::SqliteConnectOptions;
use sqlx::{Connection, SqliteConnection};
use tauri::{AppHandle, Manager};

/// Nombre del archivo de la base de datos dentro de la carpeta de configuración.
const ARCHIVO_DB: &str = "mi-gestion.db";

fn ruta_db(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
    Ok(dir.join(ARCHIVO_DB))
}

async fn conectar(app: &AppHandle) -> Result<SqliteConnection, String> {
    let opciones = SqliteConnectOptions::from_str(&format!("sqlite:{}", ruta_db(app)?.display()))
        .map_err(|e| e.to_string())?
        .foreign_keys(true)
        .busy_timeout(Duration::from_secs(10));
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
    let mut conexion = conectar(&app).await?;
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
    let mut conexion = conectar(&app).await?;
    let mut tx = conexion.begin().await.map_err(|e| e.to_string())?;
    sqlx::raw_sql(sqlx::AssertSqlSafe(sql))
        .execute(&mut *tx)
        .await
        .map_err(|e| format!("No se importó nada: {e}"))?;
    tx.commit().await.map_err(|e| format!("No se importó nada: {e}"))?;
    conexion.close().await.map_err(|e| e.to_string())?;
    Ok(())
}

/// ¿Es un archivo de copia diaria? `mi-gestion-aaaa-mm-dd.db`
fn es_copia_diaria(nombre: &str) -> bool {
    let Some(fecha) = nombre.strip_prefix("mi-gestion-").and_then(|r| r.strip_suffix(".db")) else {
        return false;
    };
    let b = fecha.as_bytes();
    b.len() == 10
        && b[4] == b'-'
        && b[7] == b'-'
        && b.iter().enumerate().all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
}

/// Borra las copias diarias más antiguas de la carpeta y deja las `conservar`
/// más recientes. Solo toca archivos con el nombre exacto de las copias.
#[tauri::command]
pub fn limpiar_copias(carpeta: String, conservar: usize) -> Result<usize, String> {
    let dir = Path::new(&carpeta);
    let mut copias: Vec<String> = std::fs::read_dir(dir)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok())
        .filter(|e| e.file_type().map(|t| t.is_file()).unwrap_or(false))
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|n| es_copia_diaria(n))
        .collect();
    copias.sort(); // la fecha en el nombre ordena de más antigua a más reciente
    let sobran = copias.len().saturating_sub(conservar);
    for nombre in &copias[..sobran] {
        std::fs::remove_file(dir.join(nombre)).map_err(|e| e.to_string())?;
    }
    Ok(sobran)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reconoce_solo_copias_diarias() {
        assert!(es_copia_diaria("mi-gestion-2027-01-31.db"));
        assert!(!es_copia_diaria("mi-gestion.db"));
        assert!(!es_copia_diaria("mi-gestion-2027-1-31.db"));
        assert!(!es_copia_diaria("otra-2027-01-31.db"));
        assert!(!es_copia_diaria("mi-gestion-2027-01-31.db.bak"));
    }

    #[test]
    fn limpia_las_antiguas_y_respeta_lo_demas() {
        let dir = std::env::temp_dir().join(format!("mi-gestion-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        for n in ["mi-gestion-2027-01-01.db", "mi-gestion-2027-01-02.db", "mi-gestion-2027-01-03.db", "notas.txt"] {
            std::fs::write(dir.join(n), b"x").unwrap();
        }
        assert_eq!(limpiar_copias(dir.display().to_string(), 2).unwrap(), 1);
        assert!(!dir.join("mi-gestion-2027-01-01.db").exists());
        assert!(dir.join("mi-gestion-2027-01-03.db").exists());
        assert!(dir.join("notas.txt").exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
