//! Copias cifradas con contraseña: Argon2id para la clave y AES-256-GCM por trozos.
//!
//! Archivo: cabecera (identificador, coste de Argon2, sal y prefijo) y trozos de
//! 1 MiB, cada uno con su sello. El nonce de un trozo es prefijo + número + «es el
//! último», así que no se pueden cambiar de orden, repetir ni recortar sin que se
//! note. La sal es nueva en cada copia y, con ella, la clave.

use std::io::{self, Read, Seek, SeekFrom, Write};

use aes_gcm::aead::{AeadInOut, KeyInit};
use aes_gcm::{Aes256Gcm, Key, Nonce};
use argon2::{Algorithm, Argon2, Params, Version};
use zeroize::Zeroizing;

const IDENTIFICADOR: &[u8; 8] = b"MGCOPIA1";
const CABECERA: usize = 8 + 3 * 4 + 16 + 7;
const TROZO: usize = 1024 * 1024;
const SELLO: usize = 16;
/// Memoria (KiB), pasadas e hilos: la segunda opción que recomienda el RFC 9106.
const COSTE: [u32; 3] = [64 * 1024, 3, 4];

type Cabecera = [u8; CABECERA];

pub fn esta_cifrado(inicio: &[u8]) -> bool {
    inicio.starts_with(IDENTIFICADOR)
}

fn mal(texto: &str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, texto)
}

fn preparar(cabecera: &Cabecera, contrasena: &str) -> io::Result<Aes256Gcm> {
    let n = |i: usize| u32::from_le_bytes(cabecera[8 + i * 4..12 + i * 4].try_into().unwrap());
    let (memoria, pasadas, hilos) = (n(0), n(1), n(2));
    // Un archivo manipulado no puede pedir toda la memoria ni horas de cálculo.
    if memoria > 1024 * 1024 || pasadas > 20 || hilos > 16 {
        return Err(mal("La copia está dañada."));
    }
    let coste = Params::new(memoria, pasadas, hilos, Some(32)).map_err(|_| mal("La copia está dañada."))?;
    let mut clave = Zeroizing::new([0u8; 32]);
    Argon2::new(Algorithm::Argon2id, Version::V0x13, coste)
        .hash_password_into(contrasena.as_bytes(), &cabecera[20..36], &mut *clave)
        .map_err(|e| io::Error::other(format!("No se pudo preparar la clave: {e}")))?;
    Ok(Aes256Gcm::new(&Key::<Aes256Gcm>::from(*clave)))
}

fn nonce(cabecera: &Cabecera, trozo: u64, ultimo: bool) -> io::Result<[u8; 12]> {
    let numero = u32::try_from(trozo).map_err(|_| mal("La copia es demasiado grande."))?;
    let mut n = [0; 12];
    n[..7].copy_from_slice(&cabecera[36..]);
    n[7..11].copy_from_slice(&numero.to_be_bytes());
    n[11] = ultimo as u8;
    Ok(n)
}

/// Cifra lo que se escribe. Hay que llamar a `terminar`: sin el último trozo, la copia no vale.
pub struct Cifrador<W: Write> {
    salida: W,
    cifra: Aes256Gcm,
    cabecera: Cabecera,
    pendiente: Vec<u8>,
    trozo: u64,
}

impl<W: Write> Cifrador<W> {
    pub fn nuevo(mut salida: W, contrasena: &str) -> io::Result<Self> {
        let mut cabecera = [0; CABECERA];
        cabecera[..8].copy_from_slice(IDENTIFICADOR);
        for (i, c) in COSTE.iter().enumerate() {
            cabecera[8 + i * 4..12 + i * 4].copy_from_slice(&c.to_le_bytes());
        }
        getrandom::fill(&mut cabecera[20..]).map_err(|e| io::Error::other(e.to_string()))?;
        let cifra = preparar(&cabecera, contrasena)?;
        salida.write_all(&cabecera)?;
        Ok(Self { salida, cifra, cabecera, pendiente: Vec::with_capacity(TROZO + SELLO), trozo: 0 })
    }

    fn sellar(&mut self, ultimo: bool) -> io::Result<()> {
        let n = nonce(&self.cabecera, self.trozo, ultimo)?;
        self.cifra
            .encrypt_in_place(&Nonce::from(n), &self.cabecera, &mut self.pendiente)
            .map_err(|_| io::Error::other("No se pudo cifrar la copia."))?;
        self.salida.write_all(&self.pendiente)?;
        self.pendiente.clear();
        self.trozo += 1;
        Ok(())
    }

    pub fn terminar(mut self) -> io::Result<W> {
        self.sellar(true)?;
        Ok(self.salida)
    }
}

impl<W: Write> Write for Cifrador<W> {
    fn write(&mut self, datos: &[u8]) -> io::Result<usize> {
        // Un trozo lleno espera a que llegue algo más: podría ser el último.
        if self.pendiente.len() == TROZO && !datos.is_empty() {
            self.sellar(false)?;
        }
        let n = datos.len().min(TROZO - self.pendiente.len());
        self.pendiente.extend_from_slice(&datos[..n]);
        Ok(n)
    }

    fn flush(&mut self) -> io::Result<()> {
        self.salida.flush()
    }
}

/// Lee una copia cifrada como si no lo estuviera, sin dejar el zip descifrado en el disco.
pub struct Descifrador<R: Read + Seek> {
    entrada: R,
    cifra: Aes256Gcm,
    cabecera: Cabecera,
    trozos: u64,
    largo: u64,
    posicion: u64,
    actual: Option<u64>,
    datos: Vec<u8>,
}

impl<R: Read + Seek> Descifrador<R> {
    /// Falla si la contraseña no es la de la copia.
    pub fn nuevo(mut entrada: R, contrasena: &str) -> io::Result<Self> {
        let incompleta = || mal("La copia está incompleta.");
        let cifrado = entrada.seek(SeekFrom::End(0))?.checked_sub(CABECERA as u64).ok_or_else(incompleta)?;
        let trozos = cifrado.div_ceil((TROZO + SELLO) as u64);
        let largo = cifrado.checked_sub(trozos * SELLO as u64).filter(|_| trozos > 0).ok_or_else(incompleta)?;
        entrada.seek(SeekFrom::Start(0))?;
        let mut cabecera = [0; CABECERA];
        entrada.read_exact(&mut cabecera)?;
        let cifra = preparar(&cabecera, contrasena)?;
        let mut d = Self { entrada, cifra, cabecera, trozos, largo, posicion: 0, actual: None, datos: Vec::new() };
        d.cargar(0).map_err(|_| mal("La contraseña no es la de esta copia, o la copia está dañada."))?;
        Ok(d)
    }

    fn cargar(&mut self, trozo: u64) -> io::Result<()> {
        if self.actual == Some(trozo) {
            return Ok(());
        }
        self.actual = None;
        let entero = (TROZO + SELLO) as u64;
        self.entrada.seek(SeekFrom::Start(CABECERA as u64 + trozo * entero))?;
        self.datos.clear();
        self.entrada.by_ref().take(entero).read_to_end(&mut self.datos)?;
        let n = nonce(&self.cabecera, trozo, trozo + 1 == self.trozos)?;
        self.cifra
            .decrypt_in_place(&Nonce::from(n), &self.cabecera, &mut self.datos)
            .map_err(|_| mal("La copia cifrada está dañada o incompleta."))?;
        self.actual = Some(trozo);
        Ok(())
    }
}

impl<R: Read + Seek> Read for Descifrador<R> {
    fn read(&mut self, destino: &mut [u8]) -> io::Result<usize> {
        if self.posicion >= self.largo || destino.is_empty() {
            return Ok(0);
        }
        self.cargar(self.posicion / TROZO as u64)?;
        let desde = (self.posicion % TROZO as u64) as usize;
        let n = destino.len().min(self.datos.len().saturating_sub(desde));
        destino[..n].copy_from_slice(&self.datos[desde..desde + n]);
        self.posicion += n as u64;
        Ok(n)
    }
}

impl<R: Read + Seek> Seek for Descifrador<R> {
    fn seek(&mut self, a: SeekFrom) -> io::Result<u64> {
        let nueva = match a {
            SeekFrom::Start(p) => Some(p),
            SeekFrom::End(d) => self.largo.checked_add_signed(d),
            SeekFrom::Current(d) => self.posicion.checked_add_signed(d),
        };
        self.posicion = nueva.ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "posición no válida"))?;
        Ok(self.posicion)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    fn cifrar(datos: &[u8], contrasena: &str) -> Vec<u8> {
        let mut c = Cifrador::nuevo(Vec::new(), contrasena).unwrap();
        c.write_all(datos).unwrap();
        c.terminar().unwrap()
    }

    fn leer(cifrado: &[u8], contrasena: &str) -> io::Result<Vec<u8>> {
        let mut v = Vec::new();
        Descifrador::nuevo(Cursor::new(cifrado), contrasena)?.read_to_end(&mut v)?;
        Ok(v)
    }

    fn datos(n: usize) -> Vec<u8> {
        (0..n).map(|i| (i / 7 % 251) as u8).collect()
    }

    #[test]
    fn ida_y_vuelta_con_cualquier_tamano() {
        for n in [0, 1, TROZO - 1, TROZO, TROZO + 1, 2 * TROZO] {
            let d = datos(n);
            let c = cifrar(&d, "contraseña larga");
            assert!(esta_cifrado(&c));
            assert_eq!(c.len(), CABECERA + n + SELLO * n.div_ceil(TROZO).max(1));
            assert!(leer(&c, "contraseña larga").unwrap() == d, "{n}");
        }
    }

    #[test]
    fn nota_otra_contrasena_y_cualquier_cambio() {
        let c = cifrar(&datos(2 * TROZO + 50), "buena");
        assert!(leer(&c, "mala").unwrap_err().to_string().contains("contraseña"));
        for i in [9, 25, 40, CABECERA + 3, CABECERA + TROZO + SELLO + 5, c.len() - 1] {
            let mut x = c.clone();
            x[i] ^= 1;
            assert!(leer(&x, "buena").is_err(), "byte {i}");
        }
        let entero = TROZO + SELLO;
        // Recortada justo entre dos trozos, y con dos trozos cambiados de orden.
        assert!(leer(&c[..CABECERA + 2 * entero], "buena").is_err());
        assert!(leer(&c[..CABECERA], "buena").is_err());
        let mut x = c.clone();
        x[CABECERA..CABECERA + 2 * entero].rotate_left(entero);
        assert!(leer(&x, "buena").is_err());
    }

    #[test]
    fn lee_desde_cualquier_punto() {
        let d = datos(2 * TROZO + 50);
        let c = cifrar(&d, "x");
        let mut l = Descifrador::nuevo(Cursor::new(&c), "x").unwrap();
        let mut b = [0; 40];
        for p in [2 * TROZO + 5, TROZO - 20, 0] {
            l.seek(SeekFrom::Start(p as u64)).unwrap();
            l.read_exact(&mut b).unwrap();
            assert_eq!(b, d[p..p + 40]);
        }
        assert_eq!(l.seek(SeekFrom::End(-10)).unwrap(), d.len() as u64 - 10);
        assert!(l.seek(SeekFrom::Current(-(d.len() as i64))).is_err());
    }

    #[test]
    fn dos_copias_iguales_no_se_parecen() {
        assert_ne!(cifrar(b"hola", "x")[CABECERA..], cifrar(b"hola", "x")[CABECERA..]);
    }
}
