//! Carpetas de proyecto: listar, copiar, renombrar, borrar y abrir archivos.
//!
//! La interfaz nunca da una ruta de destino completa: indica la carpeta del
//! proyecto y una ruta relativa, y aquí se comprueba que el resultado queda dentro.
//!  - Modo `app`: `<datos>/archivos/proyectos/<nombre>`.
//!  - Modo `externa`: solo carpetas que el usuario eligió en el diálogo, apuntadas
//!    en `carpetas-vinculadas.json` (fuera del alcance de la interfaz).
//!  - Modo `documentos`: el archivo de documentos (ver `documentos.rs`).

use std::fs;
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::{Deserialize, Serialize};
use tauri::ipc::Response;
use tauri::{AppHandle, Manager};
use tauri_plugin_fs::FsExt;

pub type Res<T> = Result<T, String>;

const REGISTRO: &str = "carpetas-vinculadas.json";
const MAX_INDICE: usize = 20_000;
const MAX_VISTA_PREVIA: u64 = 100 * 1024 * 1024;

#[derive(Deserialize, Clone)]
pub struct Carpeta {
    modo: String,
    ruta: String,
}

#[derive(Serialize)]
pub struct Entrada {
    nombre: String,
    carpeta: bool,
    bytes: u64,
    /// Milisegundos desde 1970.
    modificado: Option<u64>,
}

#[derive(Serialize)]
pub struct Indexado {
    ruta: String,
    bytes: u64,
    modificado: Option<u64>,
}

#[derive(Serialize)]
pub struct Escaneo {
    archivos: Vec<Indexado>,
    /// Hay más archivos de los que se guardan en el índice.
    truncado: bool,
}

#[derive(Serialize, Default)]
pub struct Copia {
    copiados: Vec<String>,
    errores: Vec<String>,
}

// ---------------------------------------------------------------- rutas

/// Nombres que Windows reserva para dispositivos, con o sin extensión.
pub fn es_reservado(nombre: &str) -> bool {
    let base = nombre.split('.').next().unwrap_or("").trim_end().to_ascii_uppercase();
    matches!(base.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (base.len() == 4 && (base.starts_with("COM") || base.starts_with("LPT")) && base.ends_with(|c: char| c.is_ascii_digit()))
}

/// ¿Vale como nombre de archivo o carpeta en Windows?
pub fn comprobar_nombre(nombre: &str) -> Res<()> {
    let malo = nombre.is_empty()
        || nombre.starts_with(' ')
        || nombre.ends_with(['.', ' '])
        || nombre.chars().any(|c| c.is_control() || r#"\/:*?"<>|"#.contains(c));
    if malo || es_reservado(nombre) {
        return Err(format!("«{nombre}» no vale como nombre. No uses \\ / : * ? \" < > | ni acabes en punto o espacio."));
    }
    if nombre.encode_utf16().count() > 200 {
        return Err("El nombre es demasiado largo.".into());
    }
    Ok(())
}

/// Une una ruta relativa con "/" a la raíz (ya canónica) y comprueba que existe y
/// que no sale de ella, ni con `..` ni a través de un enlace.
pub fn dentro(raiz: &Path, relativa: &str) -> Res<PathBuf> {
    if relativa.is_empty() {
        return Ok(raiz.to_path_buf());
    }
    let normal = !relativa.contains(['\\', ':'])
        && relativa.split('/').all(|p| !p.is_empty() && p != "." && p != "..")
        && Path::new(relativa).components().all(|c| matches!(c, Component::Normal(_)));
    if !normal {
        return Err("Ruta no válida.".into());
    }
    let mut ruta = raiz.to_path_buf();
    ruta.extend(relativa.split('/'));
    let real = ruta.canonicalize().map_err(|_| format!("Ya no existe «{relativa}»."))?;
    if !real.starts_with(raiz) {
        return Err("Es un enlace que apunta fuera de la carpeta. Ábrelo desde el Explorador.".into());
    }
    // Si hay un enlace de por medio, se trabaja con él y no con aquello a lo que apunta.
    let padre = ruta.parent().ok_or("Ruta no válida.")?.canonicalize().map_err(|e| e.to_string())?;
    Ok(padre.join(ruta.file_name().ok_or("Ruta no válida.")?))
}

pub fn archivos_app(app: &AppHandle) -> Res<PathBuf> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join("archivos"))
}

fn ruta_registro(app: &AppHandle) -> Res<PathBuf> {
    Ok(app.path().app_config_dir().map_err(|e| e.to_string())?.join(REGISTRO))
}

fn leer_registro(archivo: &Path) -> Vec<String> {
    fs::read_to_string(archivo).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

fn escribir_registro(archivo: &Path, rutas: &[String]) -> Res<()> {
    if let Some(dir) = archivo.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let temporal = archivo.with_extension("tmp");
    fs::write(&temporal, serde_json::to_string_pretty(rutas).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    fs::rename(&temporal, archivo).map_err(|e| e.to_string())
}

/// Nombre de la carpeta en `proyectos/<nombre>`, o error si no tiene esa forma.
fn nombre_en_app(ruta: &str) -> Res<&str> {
    let nombre = ruta.strip_prefix("proyectos/").ok_or("Carpeta de proyecto no válida.")?;
    comprobar_nombre(nombre)?;
    Ok(nombre)
}

const NO_ESTA: &str = "No se encuentra la carpeta del proyecto";

/// Raíz canónica del proyecto, si la app puede usarla.
fn raiz(app: &AppHandle, c: &Carpeta) -> Res<PathBuf> {
    if c.modo == "app" {
        let base = archivos_app(app)?.join("proyectos");
        let nombre = nombre_en_app(&c.ruta)?;
        let base = base.canonicalize().map_err(|_| format!("{NO_ESTA}."))?;
        let real = base.join(nombre).canonicalize().map_err(|_| format!("{NO_ESTA}."))?;
        if real.parent() != Some(base.as_path()) {
            return Err("Carpeta de proyecto no válida.".into());
        }
        return Ok(real);
    }
    if c.modo == "documentos" {
        return crate::documentos::carpeta(app)?.canonicalize().map_err(|_| "Ya no existe la carpeta de documentos.".into());
    }
    if !leer_registro(&ruta_registro(app)?).contains(&c.ruta) {
        return Err(format!("{NO_ESTA}: «{}» no está vinculada en este ordenador. Vuelve a vincularla.", c.ruta));
    }
    PathBuf::from(&c.ruta)
        .canonicalize()
        .map_err(|_| format!("{NO_ESTA}: «{}». ¿Está conectado el disco?", c.ruta))
}

pub async fn en_segundo_plano<T: Send + 'static>(f: impl FnOnce() -> Res<T> + Send + 'static) -> Res<T> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

// ---------------------------------------------------------------- operaciones

pub fn milisegundos(m: &fs::Metadata) -> Option<u64> {
    Some(m.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64)
}

/// Archivos del sistema que el Explorador tampoco enseña.
pub fn es_de_sistema(nombre: &str) -> bool {
    ["desktop.ini", "thumbs.db", ".ds_store"].contains(&nombre.to_lowercase().as_str())
}

fn listar(dir: &Path) -> Res<Vec<Entrada>> {
    let mut lista = Vec::new();
    for e in fs::read_dir(dir).map_err(|e| format!("No se pudo leer la carpeta: {e}"))?.flatten() {
        let nombre = e.file_name().to_string_lossy().into_owned();
        if es_de_sistema(&nombre) {
            continue;
        }
        // Sigue los enlaces para saber si llevan a una carpeta; si está roto, sale como archivo.
        let Ok(m) = fs::metadata(e.path()).or_else(|_| e.metadata()) else { continue };
        lista.push(Entrada { nombre, carpeta: m.is_dir(), bytes: if m.is_dir() { 0 } else { m.len() }, modificado: milisegundos(&m) });
    }
    Ok(lista)
}

/// Carpetas que no se indexan: dependencias y datos de herramientas.
fn sin_indexar(nombre: &str) -> bool {
    nombre.starts_with('.') || ["node_modules", "__pycache__", "venv"].contains(&nombre)
}

/// Archivos de la carpeta y sus subcarpetas, sin seguir enlaces. Primero los menos profundos.
fn escanear(raiz: &Path, max: usize) -> Res<Escaneo> {
    let mut archivos = Vec::new();
    let mut nivel = vec![(raiz.to_path_buf(), String::new())];
    while !nivel.is_empty() {
        let mut siguiente = Vec::new();
        for (dir, prefijo) in nivel {
            let contenido = match fs::read_dir(&dir) {
                Ok(c) => c,
                Err(e) if prefijo.is_empty() => return Err(format!("No se pudo leer la carpeta: {e}")),
                Err(_) => continue,
            };
            for e in contenido.flatten() {
                let Ok(tipo) = e.file_type() else { continue };
                let nombre = e.file_name().to_string_lossy().into_owned();
                let ruta = format!("{prefijo}{nombre}");
                if tipo.is_dir() {
                    if !sin_indexar(&nombre) {
                        siguiente.push((e.path(), format!("{ruta}/")));
                    }
                } else if tipo.is_file() && !es_de_sistema(&nombre) {
                    if archivos.len() == max {
                        return Ok(Escaneo { archivos, truncado: true });
                    }
                    let Ok(m) = e.metadata() else { continue };
                    archivos.push(Indexado { ruta, bytes: m.len(), modificado: milisegundos(&m) });
                }
            }
        }
        nivel = siguiente;
    }
    Ok(Escaneo { archivos, truncado: false })
}

fn existe(p: &Path) -> bool {
    p.symlink_metadata().is_ok()
}

/// Primer nombre libre: "foto.jpg", "foto (2).jpg"…
pub fn nombre_libre(dir: &Path, nombre: &str, es_carpeta: bool) -> String {
    if !existe(&dir.join(nombre)) {
        return nombre.to_string();
    }
    let (base, ext) = match nombre.rfind('.') {
        Some(i) if i > 0 && !es_carpeta => nombre.split_at(i),
        _ => (nombre, ""),
    };
    (2..).map(|n| format!("{base} ({n}){ext}")).find(|n| !existe(&dir.join(n))).unwrap()
}

fn copiar_arbol(origen: &Path, destino: &Path) -> std::io::Result<()> {
    if origen.is_dir() {
        fs::create_dir(destino)?;
        for e in fs::read_dir(origen)? {
            let e = e?;
            if e.file_type()?.is_symlink() {
                continue; // un enlace podría meter media unidad de disco
            }
            copiar_arbol(&e.path(), &destino.join(e.file_name()))?;
        }
    } else {
        fs::copy(origen, destino)?;
    }
    Ok(())
}

fn quitar(p: &Path) {
    let _ = if p.is_dir() { fs::remove_dir_all(p) } else { fs::remove_file(p) };
}

/// Copia un archivo o carpeta dentro de `dir` sin pisar nada. Mientras dura se
/// llama «….copiando»: si se corta, no queda algo a medias con el nombre bueno.
fn copiar_en(dir: &Path, origen: &Path) -> Res<String> {
    let nombre = origen.file_name().ok_or("No se puede copiar una unidad entera.")?.to_string_lossy().into_owned();
    let real = origen.canonicalize().map_err(|_| format!("{nombre}: ya no existe."))?;
    if real.is_dir() && dir.starts_with(&real) {
        return Err(format!("{nombre}: no se puede copiar una carpeta dentro de sí misma."));
    }
    let temporal = dir.join(nombre_libre(dir, &format!("{nombre}.copiando"), true));
    if let Err(e) = copiar_arbol(&real, &temporal) {
        quitar(&temporal);
        return Err(format!("{nombre}: {e}"));
    }
    let libre = nombre_libre(dir, &nombre, real.is_dir());
    if let Err(e) = fs::rename(&temporal, dir.join(&libre)) {
        quitar(&temporal);
        return Err(format!("{nombre}: {e}"));
    }
    Ok(libre)
}

fn renombrar(ruta: &Path, nombre: &str) -> Res<()> {
    comprobar_nombre(nombre)?;
    let destino = ruta.with_file_name(nombre);
    // En Windows, cambiar solo mayúsculas encuentra el propio archivo. `rename` pisaría cualquier otro.
    let mismo = ruta.file_name().is_some_and(|n| n.to_string_lossy().to_lowercase() == nombre.to_lowercase());
    if !mismo && existe(&destino) {
        return Err(format!("Ya existe «{nombre}» en esta carpeta."));
    }
    fs::rename(ruta, destino).map_err(|e| format!("No se pudo cambiar el nombre. ¿Está abierto en otro programa? ({e})"))
}

/// Crea `<base>/<nombre>` (o «nombre-2» si ya existe) con sus subcarpetas.
fn crear_estructura(base: &Path, nombre: &str, estructura: &[String]) -> Res<String> {
    comprobar_nombre(nombre)?;
    for s in estructura {
        s.split('/').try_for_each(comprobar_nombre)?;
    }
    fs::create_dir_all(base).map_err(|e| format!("No se pudo crear la carpeta: {e}"))?;
    let mut libre = nombre.to_string();
    let mut n = 2;
    while existe(&base.join(&libre)) {
        libre = format!("{nombre}-{n}");
        n += 1;
    }
    let raiz = base.join(&libre);
    let crear = || {
        fs::create_dir(&raiz)?;
        estructura.iter().try_for_each(|s| fs::create_dir_all(raiz.join(s)))
    };
    if let Err(e) = crear() {
        quitar(&raiz);
        return Err(format!("No se pudo crear la carpeta: {e}"));
    }
    Ok(libre)
}

/// Una unidad entera, los datos de la app o una carpeta que los contiene no se pueden vincular.
fn vinculable(ruta: &Path, datos: &[PathBuf]) -> Res<()> {
    if ruta.parent().is_none() {
        return Err("No se puede vincular una unidad entera. Elige la carpeta del proyecto.".into());
    }
    for d in datos.iter().filter_map(|d| d.canonicalize().ok()) {
        if d.starts_with(ruta) || ruta.starts_with(&d) {
            return Err("Esa carpeta contiene los datos de Mi Gestión. Elige la carpeta del proyecto.".into());
        }
    }
    Ok(())
}

// ---------------------------------------------------------------- comandos

/// Crea la carpeta de un proyecto y devuelve su ruta relativa a `archivos/`.
#[tauri::command(async)]
pub fn crear_carpeta_proyecto(app: AppHandle, nombre: String, estructura: Vec<String>) -> Res<String> {
    let base = archivos_app(&app)?.join("proyectos");
    Ok(format!("proyectos/{}", crear_estructura(&base, &nombre, &estructura)?))
}

/// Apunta una carpeta que el usuario acaba de elegir en el diálogo.
#[tauri::command(async)]
pub fn vincular_carpeta(app: AppHandle, ruta: String) -> Res<String> {
    let elegida = PathBuf::from(&ruta);
    if !app.fs_scope().is_allowed(&elegida) {
        return Err("Elige la carpeta con el botón «Elegir carpeta…».".into());
    }
    let real = elegida.canonicalize().map_err(|e| format!("No se pudo abrir la carpeta: {e}"))?;
    if !real.is_dir() {
        return Err("Eso no es una carpeta.".into());
    }
    let p = app.path();
    let datos: Vec<PathBuf> = [p.app_data_dir(), p.app_config_dir(), p.app_local_data_dir()].into_iter().flatten().collect();
    vinculable(&real, &datos)?;
    let registro = ruta_registro(&app)?;
    let mut rutas = leer_registro(&registro);
    if !rutas.contains(&ruta) {
        rutas.push(ruta.clone());
        escribir_registro(&registro, &rutas)?;
    }
    Ok(ruta)
}

/// La app deja de tener acceso a la carpeta. No toca los archivos.
#[tauri::command(async)]
pub fn desvincular_carpeta(app: AppHandle, ruta: String) -> Res<()> {
    let registro = ruta_registro(&app)?;
    let mut rutas = leer_registro(&registro);
    rutas.retain(|r| *r != ruta);
    escribir_registro(&registro, &rutas)
}

#[tauri::command]
pub async fn listar_carpeta(app: AppHandle, carpeta: Carpeta, ruta: String) -> Res<Vec<Entrada>> {
    en_segundo_plano(move || listar(&dentro(&raiz(&app, &carpeta)?, &ruta)?)).await
}

#[tauri::command]
pub async fn escanear_carpeta(app: AppHandle, carpeta: Carpeta) -> Res<Escaneo> {
    en_segundo_plano(move || escanear(&raiz(&app, &carpeta)?, MAX_INDICE)).await
}

/// Copia en la carpeta lo que el usuario ha soltado en la ventana o elegido en el diálogo.
#[tauri::command]
pub async fn copiar_a_carpeta(app: AppHandle, carpeta: Carpeta, ruta: String, origenes: Vec<String>) -> Res<Copia> {
    en_segundo_plano(move || {
        let dir = dentro(&raiz(&app, &carpeta)?, &ruta)?.canonicalize().map_err(|e| e.to_string())?;
        let permitido = app.fs_scope();
        let mut r = Copia::default();
        for o in origenes {
            let origen = PathBuf::from(&o);
            let hecho = if permitido.is_allowed(&origen) { copiar_en(&dir, &origen) } else { Err(format!("{}: sin permiso.", origen.file_name().map_or(o.clone().into(), |n| n.to_string_lossy()))) };
            match hecho {
                Ok(n) => r.copiados.push(n),
                Err(e) => r.errores.push(e),
            }
        }
        Ok(r)
    })
    .await
}

#[tauri::command(async)]
pub fn nueva_carpeta(app: AppHandle, carpeta: Carpeta, ruta: String, nombre: String) -> Res<()> {
    comprobar_nombre(&nombre)?;
    let destino = dentro(&raiz(&app, &carpeta)?, &ruta)?.join(&nombre);
    if existe(&destino) {
        return Err(format!("Ya existe «{nombre}» en esta carpeta."));
    }
    fs::create_dir(destino).map_err(|e| format!("No se pudo crear la carpeta: {e}"))
}

#[tauri::command(async)]
pub fn renombrar_archivo(app: AppHandle, carpeta: Carpeta, ruta: String, nombre: String) -> Res<()> {
    if ruta.is_empty() {
        return Err("Ruta no válida.".into());
    }
    renombrar(&dentro(&raiz(&app, &carpeta)?, &ruta)?, &nombre)
}

/// Manda un archivo o carpeta a la Papelera. La carpeta entera (`ruta` vacía) solo si es de la app.
#[tauri::command]
pub async fn enviar_a_papelera(app: AppHandle, carpeta: Carpeta, ruta: String) -> Res<()> {
    if ruta.is_empty() && carpeta.modo != "app" {
        return Err("Esa carpeta no se borra desde la app.".into());
    }
    en_segundo_plano(move || {
        let p = dentro(&raiz(&app, &carpeta)?, &ruta)?;
        trash::delete(dunce::simplified(&p)).map_err(|e| format!("No se pudo enviar a la Papelera. ¿Está abierto en otro programa? ({e})"))
    })
    .await
}

/// Abre un archivo con su programa, o una carpeta en el Explorador.
#[tauri::command(async)]
pub fn abrir_archivo(app: AppHandle, carpeta: Carpeta, ruta: String) -> Res<()> {
    let p = dentro(&raiz(&app, &carpeta)?, &ruta)?;
    tauri_plugin_opener::open_path(dunce::simplified(&p), None::<&str>).map_err(|e| format!("No se pudo abrir: {e}"))
}

#[tauri::command(async)]
pub fn mostrar_en_explorador(app: AppHandle, carpeta: Carpeta, ruta: String) -> Res<()> {
    let p = dentro(&raiz(&app, &carpeta)?, &ruta)?;
    tauri_plugin_opener::reveal_item_in_dir(dunce::simplified(&p)).map_err(|e| format!("No se pudo abrir el Explorador: {e}"))
}

/// Contenido de un archivo, para la vista previa.
#[tauri::command]
pub async fn leer_archivo(app: AppHandle, carpeta: Carpeta, ruta: String) -> Res<Response> {
    en_segundo_plano(move || {
        let p = dentro(&raiz(&app, &carpeta)?, &ruta)?;
        if fs::metadata(&p).map_err(|e| e.to_string())?.len() > MAX_VISTA_PREVIA {
            return Err("Es demasiado grande para verlo aquí. Ábrelo con su programa.".into());
        }
        Ok(Response::new(fs::read(&p).map_err(|e| format!("No se pudo leer: {e}"))?))
    })
    .await
}

#[cfg(test)]
pub mod tests {
    use super::*;

    /// Carpeta temporal que se borra al terminar, aunque el test falle.
    pub struct Temporal(pub PathBuf);
    impl Temporal {
        pub fn nueva(nombre: &str) -> Self {
            let d = std::env::temp_dir().join(format!("mi-gestion-{nombre}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&d);
            fs::create_dir_all(&d).unwrap();
            Self(d.canonicalize().unwrap())
        }
        pub fn con(&self, ruta: &str, texto: &str) -> PathBuf {
            let p = self.0.join(ruta);
            fs::create_dir_all(p.parent().unwrap()).unwrap();
            fs::write(&p, texto).unwrap();
            p
        }
    }
    impl Drop for Temporal {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn nombres() {
        for n in ["Diseño final.fig", "01 Brief y documentación", ".gitignore", "COMETA.txt", "a.b.c"] {
            assert!(comprobar_nombre(n).is_ok(), "{n}");
        }
        for n in ["", ".", "..", "a/b", "a\\b", "C:", "x.", "x ", " x", "con", "NUL.txt", "lpt1", "a\nb", "a?"] {
            assert!(comprobar_nombre(n).is_err(), "{n}");
        }
        assert!(comprobar_nombre(&"a".repeat(201)).is_err());
    }

    #[test]
    fn no_se_sale_de_la_carpeta() {
        let t = Temporal::nueva("dentro");
        t.con("secreto.txt", "x");
        t.con("p/sub/a.txt", "x");
        t.con("p-otro/b.txt", "x");
        let raiz = t.0.join("p");
        assert_eq!(dentro(&raiz, "").unwrap(), raiz);
        assert_eq!(dentro(&raiz, "sub/a.txt").unwrap(), raiz.join("sub").join("a.txt"));
        for r in ["..", "../secreto.txt", "sub/../../secreto.txt", "..\\secreto.txt", "/secreto.txt", "C:/Windows", "sub//a.txt", "./sub", "../p-otro/b.txt", "no-existe"] {
            assert!(dentro(&raiz, r).is_err(), "{r}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn un_enlace_no_sirve_para_salir() {
        let t = Temporal::nueva("enlace");
        t.con("fuera/secreto.txt", "x");
        t.con("p/a.txt", "x");
        let raiz = t.0.join("p");
        // Las uniones (junction) no necesitan permisos de administrador.
        let ok = std::process::Command::new("cmd")
            .args(["/C", "mklink", "/J"])
            .arg(dunce::simplified(&raiz.join("union")))
            .arg(dunce::simplified(&t.0.join("fuera")))
            .output()
            .unwrap();
        assert!(ok.status.success());
        assert!(dentro(&raiz, "union").is_err());
        assert!(dentro(&raiz, "union/secreto.txt").is_err());
        let rutas: Vec<_> = escanear(&raiz, 100).unwrap().archivos.into_iter().map(|a| a.ruta).collect();
        assert_eq!(rutas, ["a.txt"]);
        // Al copiar una carpeta tampoco se arrastra lo que hay detrás.
        let destino = t.0.join("destino");
        fs::create_dir(&destino).unwrap();
        copiar_en(&destino, &raiz).unwrap();
        assert!(destino.join("p/a.txt").exists());
        assert!(!destino.join("p/union").exists());
        fs::remove_dir(raiz.join("union")).unwrap();
        assert!(t.0.join("fuera/secreto.txt").exists());
    }

    #[test]
    fn solo_carpetas_de_proyecto() {
        assert_eq!(nombre_en_app("proyectos/3-web").unwrap(), "3-web");
        for r in ["recursos/x", "proyectos/", "proyectos/..", "proyectos/a/b", "proyectos/../recursos", "3-web"] {
            assert!(nombre_en_app(r).is_err(), "{r}");
        }
    }

    #[test]
    fn copiar_no_pisa_ni_deja_restos() {
        let t = Temporal::nueva("copiar");
        let origen = t.con("o/foto.jpg", "nueva");
        t.con("o/dir/sub/x.txt", "x");
        t.con("d/foto.jpg", "vieja");
        let d = t.0.join("d");
        assert_eq!(copiar_en(&d, &origen).unwrap(), "foto (2).jpg");
        assert_eq!(copiar_en(&d, &origen).unwrap(), "foto (3).jpg");
        assert_eq!(fs::read_to_string(d.join("foto.jpg")).unwrap(), "vieja");
        assert_eq!(fs::read_to_string(d.join("foto (2).jpg")).unwrap(), "nueva");
        assert_eq!(copiar_en(&d, &t.0.join("o/dir")).unwrap(), "dir");
        assert!(d.join("dir/sub/x.txt").exists());
        assert!(origen.exists());
        assert!(copiar_en(&d.join("dir/sub"), &d).unwrap_err().contains("sí misma"));
        assert!(copiar_en(&d, &t.0.join("no-existe.txt")).is_err());
        assert!(listar(&d).unwrap().iter().all(|e| !e.nombre.contains("copiando")));
    }

    #[test]
    fn renombrar_no_pisa() {
        let t = Temporal::nueva("renombrar");
        let a = t.con("a.txt", "a");
        t.con("b.txt", "b");
        assert!(renombrar(&a, "b.txt").unwrap_err().contains("Ya existe"));
        assert!(renombrar(&a, "../c.txt").is_err());
        renombrar(&a, "A.txt").unwrap();
        renombrar(&t.0.join("A.txt"), "c.txt").unwrap();
        assert_eq!(fs::read_to_string(t.0.join("b.txt")).unwrap(), "b");
        assert_eq!(fs::read_to_string(t.0.join("c.txt")).unwrap(), "a");
    }

    #[test]
    fn escanea_sin_dependencias_y_con_tope() {
        let t = Temporal::nueva("escanear");
        for r in ["leeme.md", "src/app.ts", "node_modules/x/i.js", ".git/HEAD", "src/Thumbs.db", "a/b/c.txt"] {
            t.con(r, "123");
        }
        let e = escanear(&t.0, 100).unwrap();
        let mut rutas: Vec<_> = e.archivos.iter().map(|a| a.ruta.as_str()).collect();
        rutas.sort();
        assert_eq!(rutas, ["a/b/c.txt", "leeme.md", "src/app.ts"]);
        assert!(!e.truncado && e.archivos[0].bytes == 3 && e.archivos[0].modificado.is_some());
        let corto = escanear(&t.0, 2).unwrap();
        assert!(corto.truncado && corto.archivos.len() == 2);
        assert!(!escanear(&t.0, 3).unwrap().truncado);
    }

    #[test]
    fn crea_la_estructura_sin_usar_una_carpeta_ajena() {
        let t = Temporal::nueva("estructura");
        let base = t.0.join("proyectos");
        let e = ["01 Brief y documentación".to_string(), "02 Diseño/Fuentes".to_string()];
        assert_eq!(crear_estructura(&base, "1-web", &e).unwrap(), "1-web");
        assert!(base.join("1-web/02 Diseño/Fuentes").is_dir());
        assert_eq!(crear_estructura(&base, "1-web", &[]).unwrap(), "1-web-2");
        assert!(crear_estructura(&base, "2-x", &["../fuera".to_string()]).is_err());
        assert!(!base.join("2-x").exists());
    }

    #[test]
    fn que_se_puede_vincular() {
        let t = Temporal::nueva("vincular");
        t.con("datos/app/x.db", "x");
        t.con("trabajo/p/x", "x");
        let datos = [t.0.join("datos/app")];
        assert!(vinculable(&t.0.join("trabajo"), &datos).is_ok());
        assert!(vinculable(&t.0.join("datos"), &datos).is_err());
        assert!(vinculable(&t.0.join("datos").join("app"), &datos).is_err());
        assert!(vinculable(t.0.ancestors().last().unwrap(), &[]).is_err());
        let registro = t.0.join("cfg/r.json");
        assert!(leer_registro(&registro).is_empty());
        escribir_registro(&registro, &["D:\\Ñ".to_string()]).unwrap();
        escribir_registro(&registro, &["D:\\Ñ".to_string(), "E:\\x".to_string()]).unwrap();
        assert_eq!(leer_registro(&registro), ["D:\\Ñ", "E:\\x"]);
    }
}
