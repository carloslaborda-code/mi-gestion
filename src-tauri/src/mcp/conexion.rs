//! Lo que necesita la pantalla «Conectar con Claude» de Ajustes: qué ejecutable
//! y nombre registrar, y leer y guardar la configuración de Claude Desktop.
//! La edición del JSON se hace en TypeScript (`src/features/ajustes/claude.ts`);
//! aquí solo se lee y se escribe con cuidado: copia antes, nunca JSON roto y
//! sin dejar el archivo a medias.
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::AppHandle;

const ARCHIVO: &str = "claude_desktop_config.json";
/// Copias del archivo de Claude Desktop hechas antes de tocarlo.
const COPIAS_A_CONSERVAR: usize = 3;
const PREFIJO_COPIA: &str = "claude_desktop_config.antes-de-mi-gestion-";

#[derive(Serialize)]
pub struct InfoMcp {
    /// Nombre con el que se registra: «mi-gestion» (o «mi-gestion-prueba» en la copia de pruebas).
    nombre: String,
    ejecutable: String,
}

#[derive(Serialize)]
pub struct ConfigClaude {
    ruta: String,
    /// None si el archivo aún no existe (Claude Desktop instalado pero sin configurar).
    contenido: Option<String>,
}

/// «com.carlos.migestion» → «mi-gestion»; «com.carlos.migestion.prueba» → «mi-gestion-prueba».
pub fn nombre_servidor(identificador: &str) -> String {
    match identificador.rsplit_once("migestion") {
        Some((_, resto)) if !resto.is_empty() => format!("mi-gestion-{}", resto.trim_start_matches('.').replace('.', "-")),
        _ => "mi-gestion".into(),
    }
}

#[tauri::command]
pub fn info_mcp(app: AppHandle) -> Result<InfoMcp, String> {
    let exe = std::env::current_exe().map_err(|e| format!("No se encuentra el ejecutable de Mi Gestión: {e}"))?;
    Ok(InfoMcp { nombre: nombre_servidor(&app.config().identifier), ejecutable: dunce::simplified(&exe).display().to_string() })
}

/// Carpeta de configuración de Claude Desktop: la de la versión de la Microsoft
/// Store si está, si no la normal. None si Claude Desktop no está instalado.
fn carpeta_claude() -> Option<PathBuf> {
    // Para las pruebas: nunca se toca la configuración de verdad.
    if let Some(r) = std::env::var_os("MI_GESTION_CONFIG_CLAUDE") {
        return PathBuf::from(r).parent().map(Path::to_path_buf);
    }
    let local = std::env::var_os("LOCALAPPDATA").map(PathBuf::from);
    if let Some(paquetes) = local.map(|l| l.join("Packages"))
        && let Ok(lista) = fs::read_dir(paquetes)
    {
        for e in lista.flatten() {
            let d = e.path().join("LocalCache").join("Roaming").join("Claude");
            if e.file_name().to_string_lossy().starts_with("Claude_") && d.is_dir() {
                return Some(d);
            }
        }
    }
    let normal = PathBuf::from(std::env::var_os("APPDATA")?).join("Claude");
    normal.is_dir().then_some(normal)
}

#[tauri::command]
pub fn leer_config_claude() -> Result<Option<ConfigClaude>, String> {
    let Some(dir) = carpeta_claude() else { return Ok(None) };
    let ruta = dir.join(ARCHIVO);
    let contenido = match fs::read_to_string(&ruta) {
        Ok(t) => Some(t),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => None,
        Err(e) => return Err(format!("No se pudo leer la configuración de Claude Desktop: {e}")),
    };
    Ok(Some(ConfigClaude { ruta: ruta.display().to_string(), contenido }))
}

#[tauri::command]
pub fn guardar_config_claude(contenido: String) -> Result<(), String> {
    let dir = carpeta_claude().ok_or("Claude Desktop no está instalado en este ordenador.")?;
    guardar(&dir, &contenido)
}

pub fn guardar(dir: &Path, contenido: &str) -> Result<(), String> {
    // Nunca se escribe un archivo que Claude Desktop no pueda leer.
    let v: serde_json::Value = serde_json::from_str(contenido).map_err(|e| format!("Configuración no válida, no se ha guardado: {e}"))?;
    if !v.is_object() {
        return Err("Configuración no válida, no se ha guardado.".into());
    }
    let fallo = |e: std::io::Error| format!("No se pudo guardar la configuración de Claude Desktop: {e}");
    let ruta = dir.join(ARCHIVO);
    if ruta.exists() {
        let marca = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
        fs::copy(&ruta, dir.join(format!("{PREFIJO_COPIA}{marca}.json"))).map_err(fallo)?;
        limpiar_copias(dir);
    }
    let temporal = dir.join(format!("{ARCHIVO}.mi-gestion-tmp"));
    fs::write(&temporal, contenido).map_err(fallo)?;
    fs::rename(&temporal, &ruta).map_err(|e| {
        let _ = fs::remove_file(&temporal);
        fallo(e)
    })
}

fn limpiar_copias(dir: &Path) {
    let Ok(lista) = fs::read_dir(dir) else { return };
    let mut copias: Vec<PathBuf> =
        lista.flatten().map(|e| e.path()).filter(|p| p.file_name().is_some_and(|n| n.to_string_lossy().starts_with(PREFIJO_COPIA))).collect();
    // El nombre lleva la hora en milisegundos: ordenar por nombre es ordenar por fecha.
    copias.sort();
    let sobran = copias.len().saturating_sub(COPIAS_A_CONSERVAR);
    for p in copias.into_iter().take(sobran) {
        let _ = fs::remove_file(p);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::proyectos::tests::Temporal;

    #[test]
    fn nombres_por_instalacion() {
        assert_eq!(nombre_servidor("com.carlos.migestion"), "mi-gestion");
        assert_eq!(nombre_servidor("com.carlos.migestion.prueba"), "mi-gestion-prueba");
        assert_eq!(nombre_servidor("com.carlos.migestion.auto"), "mi-gestion-auto");
    }

    #[test]
    fn guarda_con_copia_y_nunca_json_roto() {
        let t = Temporal::nueva("config-claude");
        let ruta = t.0.join(ARCHIVO);
        guardar(&t.0, r#"{"mcpServers":{}}"#).unwrap();
        assert_eq!(fs::read_to_string(&ruta).unwrap(), r#"{"mcpServers":{}}"#);
        assert!(guardar(&t.0, "{roto").is_err());
        assert!(guardar(&t.0, "[]").is_err());
        assert_eq!(fs::read_to_string(&ruta).unwrap(), r#"{"mcpServers":{}}"#, "el archivo no cambia si lo nuevo no vale");
        for i in 0..5 {
            std::thread::sleep(std::time::Duration::from_millis(3));
            guardar(&t.0, &format!(r#"{{"n":{i}}}"#)).unwrap();
        }
        let copias: Vec<_> = fs::read_dir(&t.0).unwrap().flatten().filter(|e| e.file_name().to_string_lossy().starts_with(PREFIJO_COPIA)).collect();
        assert_eq!(copias.len(), COPIAS_A_CONSERVAR);
        assert_eq!(fs::read_to_string(&ruta).unwrap(), r#"{"n":4}"#);
        assert!(!t.0.join(format!("{ARCHIVO}.mi-gestion-tmp")).exists());
    }
}
