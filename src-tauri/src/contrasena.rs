//! Contraseña de las copias, en el Administrador de credenciales de Windows.
//! La interfaz la puede poner y quitar, pero nunca leer.

use std::collections::HashMap;

use keyring_core::{Entry, Error, api::CredentialStoreApi};
use tauri::AppHandle;
use windows_native_keyring_store::Store;
use zeroize::Zeroizing;

use crate::proyectos::Res;

const MINIMO: usize = 10;

fn fallo(e: Error) -> String {
    format!("Windows no deja usar la contraseña guardada de las copias: {e}")
}

/// Una por identificador de app, para que la de pruebas no pise la de verdad.
fn entrada(servicio: &str) -> Res<Entry> {
    // «Local»: se queda en este ordenador aunque la cuenta de Windows sea de empresa.
    let opciones = HashMap::from([("persistence", "Local")]);
    Store::new().and_then(|s| s.build(servicio, "copias", Some(&opciones))).map_err(fallo)
}

fn leer_de(servicio: &str) -> Res<Option<Zeroizing<String>>> {
    match entrada(servicio)?.get_password() {
        Ok(c) => Ok(Some(Zeroizing::new(c))),
        Err(Error::NoEntry) => Ok(None),
        Err(e) => Err(fallo(e)),
    }
}

pub fn leer(app: &AppHandle) -> Res<Option<Zeroizing<String>>> {
    leer_de(&app.config().identifier)
}

fn guardar_en(servicio: &str, contrasena: &str) -> Res<()> {
    if contrasena.chars().count() < MINIMO {
        return Err(format!("La contraseña debe tener al menos {MINIMO} caracteres."));
    }
    entrada(servicio)?.set_password(contrasena).map_err(fallo)?;
    // Sin esta comprobación, se podría cifrar con algo distinto de lo que se ha escrito.
    if leer_de(servicio)?.is_none_or(|c| *c != contrasena) {
        return Err("Windows no ha guardado bien la contraseña. Prueba con otra.".into());
    }
    Ok(())
}

fn borrar_de(servicio: &str) -> Res<()> {
    match entrada(servicio)?.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(e) => Err(fallo(e)),
    }
}

#[tauri::command(async)]
pub fn hay_contrasena_copias(app: AppHandle) -> Res<bool> {
    Ok(leer(&app)?.is_some())
}

#[tauri::command(async)]
pub fn guardar_contrasena_copias(app: AppHandle, contrasena: String) -> Res<()> {
    guardar_en(&app.config().identifier, &Zeroizing::new(contrasena))
}

#[tauri::command(async)]
pub fn borrar_contrasena_copias(app: AppHandle) -> Res<()> {
    borrar_de(&app.config().identifier)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn guarda_cambia_y_borra() {
        let s = format!("mi-gestion-test-{}", std::process::id());
        assert!(leer_de(&s).unwrap().is_none());
        assert!(guardar_en(&s, "corta").is_err());
        guardar_en(&s, "contraseña ñ 1").unwrap();
        guardar_en(&s, "otra contraseña").unwrap();
        assert_eq!(*leer_de(&s).unwrap().unwrap(), "otra contraseña");
        borrar_de(&s).unwrap();
        borrar_de(&s).unwrap();
        assert!(leer_de(&s).unwrap().is_none());
    }
}
