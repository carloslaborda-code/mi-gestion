//! Archivo de documentos: `<datos>/archivos/documentos/<categoría>/<nombre>`.
//!
//! Aquí solo se guardan y se mueven. Abrir, leer y borrar usa los comandos de
//! `proyectos.rs` con el modo `documentos`.

use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};

use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::AppHandle;
use tauri_plugin_fs::FsExt;

use crate::proyectos::{Res, archivos_app, comprobar_nombre, dentro, en_segundo_plano, milisegundos, nombre_libre};

#[derive(Serialize)]
pub struct Inspeccionado {
    /// Ruta de origen, para pedir después que se guarde.
    origen: String,
    nombre: String,
    bytes: u64,
    sha256: String,
    modificado: Option<u64>,
}

#[derive(Serialize, Default)]
pub struct Inspeccion {
    archivos: Vec<Inspeccionado>,
    errores: Vec<String>,
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Guardado {
    /// `<categoría>/<nombre>`.
    ruta: String,
    bytes: u64,
    sha256: String,
}

pub fn carpeta(app: &AppHandle) -> Res<PathBuf> {
    Ok(archivos_app(app)?.join("documentos"))
}

/// Pasa `origen` a `destino` y devuelve tamaño y huella de lo que ha pasado.
pub fn volcar(mut origen: impl Read, mut destino: impl Write) -> io::Result<(u64, String)> {
    let mut h = Sha256::new();
    let mut total = 0;
    let mut trozo = vec![0; 256 * 1024];
    loop {
        let n = origen.read(&mut trozo)?;
        if n == 0 {
            break;
        }
        h.update(&trozo[..n]);
        destino.write_all(&trozo[..n])?;
        total += n as u64;
    }
    Ok((total, h.finalize().iter().map(|b| format!("{b:02x}")).collect()))
}

fn nombre_de(origen: &Path) -> String {
    origen.file_name().map_or_else(|| origen.display().to_string(), |n| n.to_string_lossy().into_owned())
}

fn inspeccionar(origen: &Path) -> Res<Inspeccionado> {
    let nombre = nombre_de(origen);
    let m = fs::metadata(origen).map_err(|_| format!("{nombre}: ya no existe."))?;
    if m.is_dir() {
        return Err(format!("{nombre}: es una carpeta. Añade los archivos que contiene."));
    }
    let (bytes, sha256) = File::open(origen).and_then(|f| volcar(f, io::sink())).map_err(|e| format!("{nombre}: {e}"))?;
    Ok(Inspeccionado { origen: origen.to_string_lossy().into_owned(), nombre, bytes, sha256, modificado: milisegundos(&m) })
}

/// Copia `origen` en `<base>/<categoria>/` sin pisar nada. Hasta que está entero se llama «….copiando».
fn guardar(base: &Path, origen: &Path, categoria: &str, nombre: &str) -> Res<Guardado> {
    comprobar_nombre(categoria)?;
    comprobar_nombre(nombre)?;
    let dir = base.join(categoria);
    let fallo = |e: io::Error| format!("No se pudo guardar el documento: {e}");
    fs::create_dir_all(&dir).map_err(fallo)?;
    let temporal = dir.join(nombre_libre(&dir, &format!("{nombre}.copiando"), true));
    let copiar = || {
        let mut salida = File::create_new(&temporal)?;
        let r = volcar(File::open(origen)?, &mut salida)?;
        salida.sync_all()?;
        drop(salida);
        let libre = nombre_libre(&dir, nombre, false);
        fs::rename(&temporal, dir.join(&libre))?;
        Ok((libre, r))
    };
    match copiar() {
        Ok((libre, (bytes, sha256))) => Ok(Guardado { ruta: format!("{categoria}/{libre}"), bytes, sha256 }),
        Err(e) => {
            let _ = fs::remove_file(&temporal);
            Err(fallo(e))
        }
    }
}

/// Cambia un documento de categoría y devuelve su ruta nueva.
fn mover(base: &Path, ruta: &str, categoria: &str) -> Res<String> {
    comprobar_nombre(categoria)?;
    let base = base.canonicalize().map_err(|e| e.to_string())?;
    let actual = dentro(&base, ruta)?;
    if !actual.is_file() {
        return Err("Ruta no válida.".into());
    }
    if ruta.split('/').next() == Some(categoria) {
        return Ok(ruta.into());
    }
    let dir = base.join(categoria);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let libre = nombre_libre(&dir, &nombre_de(&actual), false);
    fs::rename(&actual, dir.join(&libre)).map_err(|e| format!("No se pudo mover. ¿Está abierto en otro programa? ({e})"))?;
    // Si era el último de su categoría, la carpeta vacía sobra (`remove_dir` no borra nada más).
    if let Some(vieja) = actual.parent().filter(|p| *p != base) {
        let _ = fs::remove_dir(vieja);
    }
    Ok(format!("{categoria}/{libre}"))
}

/// Tamaño y huella de lo que el usuario ha soltado en la ventana o elegido en el diálogo.
#[tauri::command]
pub async fn inspeccionar_archivos(app: AppHandle, origenes: Vec<String>) -> Res<Inspeccion> {
    en_segundo_plano(move || {
        let permitido = app.fs_scope();
        let mut r = Inspeccion::default();
        for o in origenes.iter().map(PathBuf::from) {
            match if permitido.is_allowed(&o) { inspeccionar(&o) } else { Err(format!("{}: sin permiso.", nombre_de(&o))) } {
                Ok(a) => r.archivos.push(a),
                Err(e) => r.errores.push(e),
            }
        }
        Ok(r)
    })
    .await
}

#[tauri::command]
pub async fn guardar_documento(app: AppHandle, origen: String, categoria: String, nombre: String) -> Res<Guardado> {
    en_segundo_plano(move || {
        let o = PathBuf::from(origen);
        if !app.fs_scope().is_allowed(&o) {
            return Err(format!("{}: sin permiso.", nombre_de(&o)));
        }
        guardar(&carpeta(&app)?, &o, &categoria, &nombre)
    })
    .await
}

#[tauri::command(async)]
pub fn mover_documento(app: AppHandle, ruta: String, categoria: String) -> Res<String> {
    mover(&carpeta(&app)?, &ruta, &categoria)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::proyectos::tests::Temporal;

    const HOLA: &str = "b221d9dbb083a7f33428d7c2a3c3198ae925614d70210e28716ccaa7cd4ddb79";

    #[test]
    fn guarda_sin_pisar_y_con_su_huella() {
        let t = Temporal::nueva("doc-guardar");
        let origen = t.con("o/Póliza.PDF", "hola");
        let base = t.0.join("documentos");
        assert_eq!(inspeccionar(&origen).unwrap().sha256, HOLA);
        let a = guardar(&base, &origen, "seguros", "poliza.pdf").unwrap();
        assert_eq!(a, Guardado { ruta: "seguros/poliza.pdf".into(), bytes: 4, sha256: HOLA.into() });
        assert_eq!(guardar(&base, &origen, "seguros", "poliza.pdf").unwrap().ruta, "seguros/poliza (2).pdf");
        assert!(origen.exists());
        assert!(inspeccionar(&t.0.join("o")).err().unwrap().contains("carpeta"));
        assert!(guardar(&base, &t.0.join("no-existe"), "seguros", "x.pdf").is_err());
        for (c, n) in [("..", "x.pdf"), ("a/b", "x.pdf"), ("a", "../x.pdf"), ("a", "..\\x.pdf"), ("", "x.pdf"), ("C:", "x.pdf")] {
            assert!(guardar(&base, &origen, c, n).is_err(), "{c} {n}");
        }
        assert_eq!(fs::read_dir(base.join("seguros")).unwrap().count(), 2);
    }

    #[test]
    fn mueve_de_categoria() {
        let t = Temporal::nueva("doc-mover");
        let base = t.0.join("documentos");
        t.con("documentos/otros/a.pdf", "1");
        t.con("documentos/banco/a.pdf", "2");
        t.con("secreto.txt", "x");
        assert_eq!(mover(&base, "otros/a.pdf", "otros").unwrap(), "otros/a.pdf");
        assert_eq!(mover(&base, "otros/a.pdf", "banco").unwrap(), "banco/a (2).pdf");
        assert!(!base.join("otros").exists());
        assert_eq!(fs::read_to_string(base.join("banco/a.pdf")).unwrap(), "2");
        for (r, c) in [("../secreto.txt", "banco"), ("banco", "otros"), ("banco/a.pdf", ".."), ("banco/no.pdf", "otros")] {
            assert!(mover(&base, r, c).is_err(), "{r} {c}");
        }
        assert!(t.0.join("secreto.txt").exists());
    }
}
