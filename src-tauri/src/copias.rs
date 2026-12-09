//! Copias de seguridad en .zip (cifradas, «.migestion»): la base de datos, los
//! archivos de la app y un `manifest.json` con la huella de cada uno.
//!
//! Restaurar tiene dos pasos. `revisar` saca la copia a una carpeta de trabajo,
//! comprueba todas las huellas y la base de datos, y no toca los datos. `restaurar`
//! guarda antes una copia de lo que hay, cambia las carpetas y vuelca la base de
//! datos en una sola transacción. Si algo falla, o se apaga el ordenador a medias,
//! las carpetas de antes vuelven a su sitio (`recuperar`).

use std::collections::{BTreeMap, HashSet};
use std::ffi::OsString;
use std::fs::{self, File};
use std::io::{self, BufReader, BufWriter, Read, Seek, Write};
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use sqlx::{Connection, Row, SqliteConnection};
use tauri::async_runtime::Mutex;
use tauri::{AppHandle, Manager};
use tauri_plugin_fs::FsExt;
use zeroize::Zeroizing;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

use crate::cifrado::{Cifrador, Descifrador, esta_cifrado};
use crate::contrasena;
use crate::documentos::volcar;
use crate::proyectos::{Res, archivos_app, en_segundo_plano, es_de_sistema, es_reservado, milisegundos, nombre_libre};
use crate::respaldo::{ARCHIVO_DB, conectar};

const MANIFIESTO: &str = "manifest.json";
const FORMATO: u32 = 1;
const CIFRADA: &str = "migestion";
/// Carpetas de `archivos/` que van siempre. La de proyectos, solo en la copia completa.
const SIEMPRE: [&str; 2] = ["documentos", "recursos"];
const PROYECTOS: &str = "proyectos";
const SEGURIDAD: &str = "antes-de-restaurar-";
const SEGURIDAD_A_CONSERVAR: usize = 3;

type Contrasena = Option<Zeroizing<String>>;

fn partes(completa: bool) -> Vec<&'static str> {
    SIEMPRE.into_iter().chain(completa.then_some(PROYECTOS)).collect()
}

fn texto(e: impl ToString) -> String {
    e.to_string()
}

#[derive(Serialize, Deserialize)]
struct Manifiesto {
    app: String,
    formato: u32,
    /// Versión de la app y de su base de datos.
    version: String,
    esquema: i64,
    creada_en: String,
    /// Lleva también los archivos de los proyectos.
    completa: bool,
    total_archivos: usize,
    archivos: Vec<Archivo>,
    /// Todas las carpetas, para que vuelvan también las vacías.
    carpetas: Vec<String>,
    /// Lo que no se pudo leer al hacer la copia.
    omitidos: Vec<String>,
}

#[derive(Serialize, Deserialize)]
struct Archivo {
    ruta: String,
    bytes: u64,
    sha256: String,
    /// Milisegundos desde 1970.
    modificado: Option<u64>,
}

/// Dónde está todo, para poder probarlo sin la app.
#[derive(Clone)]
struct Sitio {
    db: PathBuf,
    archivos: PathBuf,
    /// Temporales. Está junto a `archivos` para poder mover carpetas sin copiarlas.
    trabajo: PathBuf,
    /// Copias que se hacen antes de restaurar.
    seguridad: PathBuf,
}

impl Sitio {
    fn de(app: &AppHandle) -> Res<Self> {
        let config = app.path().app_config_dir().map_err(texto)?;
        let archivos = archivos_app(app)?;
        Ok(Self {
            db: config.join(ARCHIVO_DB),
            trabajo: archivos.with_file_name("copias-trabajo"),
            archivos,
            seguridad: config.join("copias"),
        })
    }

    fn revisada(&self) -> PathBuf {
        self.trabajo.join("revisada")
    }

    /// Carpetas de antes de restaurar, mientras aún se puede volver atrás.
    fn viejo(&self) -> PathBuf {
        self.trabajo.join("viejo")
    }

    /// Está cuando la base de datos ya es la restaurada y no hay que volver atrás.
    fn terminada(&self) -> PathBuf {
        self.viejo().join("terminada")
    }

    /// Evita que dos ventanas de la app usen a la vez la carpeta de trabajo. Se suelta al cerrar el archivo.
    fn candado(&self) -> Res<File> {
        let ruta = self.trabajo.with_extension("lock");
        fs::create_dir_all(ruta.parent().ok_or("Ruta no válida.")?).map_err(texto)?;
        let f = File::options().create(true).truncate(false).write(true).open(ruta).map_err(texto)?;
        f.try_lock().map_err(|_| "Otra ventana de Mi Gestión está trabajando con las copias. Espera a que acabe.")?;
        Ok(f)
    }
}

/// Copia revisada, a falta de que el usuario confirme.
struct Preparada {
    completa: bool,
    /// Las copias diarias de la versión 1.0 (.db) no llevan archivos.
    con_archivos: bool,
}

/// Solo una operación a la vez: la copia diaria no puede coincidir con una restauración.
static TURNO: Mutex<Option<Preparada>> = Mutex::const_new(None);

// ---------------------------------------------------------------- crear

#[derive(Serialize, Debug)]
pub struct Hecha {
    ruta: String,
    bytes: u64,
    omitidos: Vec<String>,
}

/// Ruta con "/" que se puede escribir en el zip y volver a sacar sin salir de su carpeta.
fn ruta_valida(ruta: &str) -> bool {
    ruta.split('/').all(|p| {
        !p.is_empty() && !p.ends_with(['.', ' ']) && !p.chars().any(|c| c.is_control() || r#"\:*?"<>|"#.contains(c)) && !es_reservado(p)
    })
}

#[derive(Default)]
struct Contenido {
    /// Ruta dentro de `archivos/` y en el disco.
    archivos: Vec<(String, PathBuf)>,
    carpetas: Vec<String>,
    omitidos: Vec<String>,
}

/// Apunta lo que hay en `dir`. No sigue enlaces: podrían llevar a media unidad de disco.
fn recorrer(dir: &Path, prefijo: &str, c: &mut Contenido) {
    let Ok(lista) = fs::read_dir(dir) else {
        c.omitidos.push(prefijo.into());
        return;
    };
    c.carpetas.push(prefijo.into());
    for e in lista {
        let Ok(e) = e else {
            c.omitidos.push(prefijo.into());
            continue;
        };
        let nombre = e.file_name().to_string_lossy().into_owned();
        let ruta = format!("{prefijo}/{nombre}");
        if es_de_sistema(&nombre) || nombre.ends_with(".copiando") {
            continue;
        }
        match e.file_type() {
            Ok(t) if t.is_dir() && ruta_valida(&ruta) => recorrer(&e.path(), &ruta, c),
            Ok(t) if t.is_file() && ruta_valida(&ruta) && e.file_name().to_str().is_some() => c.archivos.push((ruta, e.path())),
            _ => c.omitidos.push(ruta),
        }
    }
}

/// Los formatos que ya van comprimidos se guardan tal cual: comprimirlos otra vez solo gasta tiempo.
fn metodo(ruta: &str) -> CompressionMethod {
    const COMPRIMIDOS: &[&str] = &[
        "jpg", "jpeg", "png", "webp", "gif", "heic", "mp4", "mov", "mkv", "webm", "mp3", "m4a", "zip", "7z", "rar", "gz", "docx", "xlsx", "pptx",
    ];
    let ext = ruta.rsplit('.').next().unwrap_or("").to_lowercase();
    if COMPRIMIDOS.contains(&ext.as_str()) { CompressionMethod::Stored } else { CompressionMethod::Deflated }
}

fn anadir<W: Write + Seek>(zip: &mut ZipWriter<W>, ruta: String, mut f: File) -> Res<Archivo> {
    let fallo = |e: String| format!("«{ruta}»: {e}");
    let m = f.metadata().map_err(|e| fallo(texto(e)))?;
    // Margen por si crece mientras se copia: a partir de 4 GB el zip necesita otro formato.
    let opciones = SimpleFileOptions::default().compression_method(metodo(&ruta)).large_file(m.len() > 3 << 30);
    zip.start_file(&ruta, opciones).map_err(|e| fallo(texto(e)))?;
    let (bytes, sha256) = volcar(&mut f, &mut *zip).map_err(|e| fallo(texto(e)))?;
    Ok(Archivo { bytes, sha256, modificado: milisegundos(&m), ruta })
}

/// Escribe la base de datos, los archivos y, al final, el manifiesto con sus huellas.
fn empaquetar<W: Write + Seek>(mut zip: ZipWriter<W>, db: &Path, contenido: Contenido, estricta: bool, mut m: Manifiesto) -> Res<(W, Vec<String>)> {
    m.carpetas = contenido.carpetas.into_iter().map(|c| format!("archivos/{c}")).collect();
    m.omitidos = contenido.omitidos;
    m.archivos.push(anadir(&mut zip, ARCHIVO_DB.into(), File::open(db).map_err(texto)?)?);
    for (ruta, origen) in contenido.archivos {
        match File::open(&origen) {
            Ok(f) => m.archivos.push(anadir(&mut zip, format!("archivos/{ruta}"), f)?),
            Err(_) => m.omitidos.push(ruta),
        }
    }
    if estricta && !m.omitidos.is_empty() {
        return Err(format!("No se pudo leer «{}». Si está abierto en otro programa, ciérralo.", m.omitidos[0]));
    }
    m.total_archivos = m.archivos.len();
    zip.start_file(MANIFIESTO, SimpleFileOptions::default().compression_method(CompressionMethod::Deflated)).map_err(texto)?;
    zip.write_all(&serde_json::to_vec_pretty(&m).map_err(texto)?).map_err(texto)?;
    Ok((zip.finish().map_err(texto)?, m.omitidos))
}

struct Encargo {
    destino: PathBuf,
    completa: bool,
    contrasena: Contrasena,
    /// Si falta un solo archivo, no hay copia.
    estricta: bool,
    ahora: String,
}

/// Hace la copia en un temporal y la renombra al final: nunca queda una a medias
/// con el nombre bueno. Con contraseña, ni el temporal está sin cifrar.
async fn crear(s: &Sitio, e: Encargo) -> Res<Hecha> {
    let carpeta = e.destino.parent().ok_or("Elige una carpeta para la copia.")?;
    fs::create_dir_all(carpeta).map_err(|e| format!("No se pudo usar la carpeta de las copias: {e}"))?;
    let real = carpeta.canonicalize().map_err(texto)?;
    if s.archivos.canonicalize().is_ok_and(|a| real.starts_with(a)) {
        return Err("La copia no puede estar dentro de los archivos de la app. Elige otra carpeta.".into());
    }
    fs::create_dir_all(&s.trabajo).map_err(texto)?;
    let db = s.trabajo.join("copia.db");
    let _ = fs::remove_file(&db);
    let r = crear_con(s.clone(), db.clone(), e).await;
    let _ = fs::remove_file(&db);
    r
}

async fn crear_con(s: Sitio, db: PathBuf, e: Encargo) -> Res<Hecha> {
    let mut c = conectar(&s.db).await?;
    let esquema = version(&mut c).await?;
    sqlx::query("VACUUM INTO ?")
        .bind(db.display().to_string())
        .execute(&mut c)
        .await
        .map_err(|e| format!("No se pudo copiar la base de datos: {e}"))?;
    c.close().await.map_err(texto)?;

    en_segundo_plano(move || {
        let mut contenido = Contenido::default();
        for p in partes(e.completa) {
            let dir = s.archivos.join(p);
            if dir.exists() {
                recorrer(&dir, p, &mut contenido);
            }
        }
        let m = Manifiesto {
            app: "mi-gestion".into(),
            formato: FORMATO,
            version: env!("CARGO_PKG_VERSION").into(),
            esquema,
            creada_en: e.ahora,
            completa: e.completa,
            total_archivos: 0,
            archivos: vec![],
            carpetas: vec![],
            omitidos: vec![],
        };
        let mut temporal = OsString::from(&e.destino);
        temporal.push(".tmp");
        let temporal = PathBuf::from(temporal);
        let escribir = || -> Res<Vec<String>> {
            let salida = BufWriter::new(File::create(&temporal).map_err(texto)?);
            let (salida, omitidos) = match &e.contrasena {
                Some(c) => {
                    let cifrador = Cifrador::nuevo(salida, c).map_err(texto)?;
                    let (w, o) = empaquetar(ZipWriter::new_stream(cifrador), &db, contenido, e.estricta, m)?;
                    (w.into_inner().terminar().map_err(texto)?, o)
                }
                None => empaquetar(ZipWriter::new(salida), &db, contenido, e.estricta, m)?,
            };
            salida.into_inner().map_err(texto)?.sync_all().map_err(texto)?;
            fs::rename(&temporal, &e.destino).map_err(texto)?;
            Ok(omitidos)
        };
        let omitidos = escribir().map_err(|e| {
            let _ = fs::remove_file(&temporal);
            format!("No se pudo hacer la copia: {e}")
        })?;
        let bytes = fs::metadata(&e.destino).map_err(texto)?.len();
        Ok(Hecha { ruta: e.destino.to_string_lossy().into_owned(), bytes, omitidos })
    })
    .await
}

// ---------------------------------------------------------------- revisar

#[derive(Serialize, Debug, Default)]
pub struct Resumen {
    creada_en: Option<String>,
    version: Option<String>,
    completa: bool,
    con_archivos: bool,
    cifrada: bool,
    /// Filas de las tablas que se enseñan.
    filas: BTreeMap<String, i64>,
    archivos: usize,
    bytes: u64,
    omitidos: Vec<String>,
    /// Documentos con ficha pero sin archivo en la copia.
    sin_archivo: usize,
}

#[derive(Serialize, Debug)]
#[serde(tag = "estado", rename_all = "snake_case")]
pub enum Revision {
    /// Está cifrada y hace falta que el usuario escriba la contraseña.
    Contrasena,
    Lista { resumen: Resumen },
}

trait Fuente: Read + Seek {}
impl<T: Read + Seek> Fuente for T {}

const NO_ES: &str = "Este archivo no es una copia de seguridad de Mi Gestión, o está dañado.";
const MAS_NUEVA: &str = "La copia es de una versión más nueva de la app. Actualiza la app antes de restaurarla.";

/// Saca todo lo que dice el manifiesto y comprueba su huella. Nada fuera de `destino`.
fn extraer(fuente: Box<dyn Fuente>, destino: &Path) -> Res<Manifiesto> {
    let danada = |r: &str| format!("La copia está dañada: «{r}» no coincide con su huella. No se ha cambiado nada.");
    let mut zip = ZipArchive::new(BufReader::new(fuente)).map_err(|_| NO_ES)?;
    let m: Manifiesto = {
        let f = zip.by_name(MANIFIESTO).map_err(|_| NO_ES)?;
        serde_json::from_reader(f.take(256 << 20)).map_err(|_| NO_ES)?
    };
    if m.app != "mi-gestion" {
        return Err(NO_ES.into());
    }
    if m.formato > FORMATO {
        return Err(MAS_NUEVA.into());
    }
    let dentro = |ruta: &str| {
        let parte = ruta.strip_prefix("archivos/").and_then(|r| r.split('/').next());
        ruta_valida(ruta) && parte.is_some_and(|p| partes(m.completa).contains(&p))
    };
    let rutas: HashSet<&str> = m.archivos.iter().map(|a| a.ruta.as_str()).collect();
    if !rutas.contains(ARCHIVO_DB)
        || rutas.len() != m.archivos.len()
        || m.total_archivos != m.archivos.len()
        || zip.len() != m.archivos.len() + 1
        || !rutas.iter().all(|r| *r == ARCHIVO_DB || dentro(r))
        || !m.carpetas.iter().all(|c| dentro(c))
    {
        return Err("La copia está dañada: su contenido no coincide con su lista. No se ha cambiado nada.".into());
    }
    let sin_sitio = |e: io::Error, si_no: String| match e.kind() {
        io::ErrorKind::StorageFull => "No hay sitio en el disco para abrir la copia. No se ha cambiado nada.".into(),
        _ => si_no,
    };
    let en_disco = |ruta: &str| ruta.split('/').fold(destino.to_path_buf(), |d, p| d.join(p));
    for c in &m.carpetas {
        fs::create_dir_all(en_disco(c)).map_err(texto)?;
    }
    for a in &m.archivos {
        let ruta = en_disco(&a.ruta);
        fs::create_dir_all(ruta.parent().ok_or(NO_ES)?).map_err(texto)?;
        let mut salida = File::create_new(&ruta).map_err(|e| {
            let m = format!("No se pudo sacar «{}»: {e}", a.ruta);
            sin_sitio(e, m)
        })?;
        let entrada = zip.by_name(&a.ruta).map_err(|_| danada(&a.ruta))?;
        // Un byte de más basta para saber que no es el que dice la lista.
        let (bytes, sha256) = volcar(entrada.take(a.bytes.saturating_add(1)), &mut salida).map_err(|e| sin_sitio(e, danada(&a.ruta)))?;
        if bytes != a.bytes || sha256 != a.sha256 {
            return Err(danada(&a.ruta));
        }
        if let Some(t) = a.modificado.and_then(|ms| UNIX_EPOCH.checked_add(Duration::from_millis(ms))) {
            let _ = salida.set_modified(t.min(SystemTime::now()));
        }
    }
    Ok(m)
}

async fn version(c: &mut SqliteConnection) -> Res<i64> {
    sqlx::query_scalar::<_, Option<i64>>("SELECT MAX(version) FROM _sqlx_migrations WHERE success = 1")
        .fetch_one(c)
        .await
        .ok()
        .flatten()
        .ok_or_else(|| NO_ES.into())
}

/// Comprueba la base de datos de la copia, la pone al día con las migraciones que le
/// falten y devuelve cuántas filas tiene y las rutas de sus documentos.
async fn preparar_db(db: &Path) -> Res<(BTreeMap<String, i64>, Vec<String>)> {
    let danada = |e: sqlx::Error| format!("La base de datos de la copia está dañada ({e}). No se ha cambiado nada.");
    let mut c = conectar(db).await?;
    let suya = version(&mut c).await?;
    let estado: String = sqlx::query_scalar("PRAGMA integrity_check(1)").fetch_one(&mut c).await.map_err(danada)?;
    if estado != "ok" {
        return Err(format!("La base de datos de la copia está dañada ({estado}). No se ha cambiado nada."));
    }
    let mut migraciones = crate::migraciones();
    migraciones.sort_by_key(|m| m.version);
    if migraciones.last().is_some_and(|m| suya > m.version) {
        return Err(MAS_NUEVA.into());
    }
    for m in migraciones.iter().filter(|m| m.version > suya) {
        let mut tx = c.begin().await.map_err(danada)?;
        sqlx::raw_sql(m.sql).execute(&mut *tx).await.map_err(danada)?;
        tx.commit().await.map_err(danada)?;
    }
    let mut filas = BTreeMap::new();
    for (tabla, sql) in [
        ("clientes", "SELECT COUNT(*) FROM clientes"),
        ("proyectos", "SELECT COUNT(*) FROM proyectos"),
        ("tareas", "SELECT COUNT(*) FROM tareas"),
        ("presupuestos", "SELECT COUNT(*) FROM presupuestos"),
        ("facturas", "SELECT COUNT(*) FROM facturas"),
        ("documentos", "SELECT COUNT(*) FROM documentos"),
    ] {
        filas.insert(tabla.to_string(), sqlx::query_scalar(sql).fetch_one(&mut c).await.map_err(danada)?);
    }
    let documentos = sqlx::query_scalar("SELECT ruta FROM documentos").fetch_all(&mut c).await.map_err(danada)?;
    c.close().await.map_err(danada)?;
    Ok((filas, documentos))
}

fn quitar_si_esta(dir: &Path) -> Res<()> {
    match fs::remove_dir_all(dir) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(format!("No se pudo vaciar «{}»: {e}", dir.display())),
        _ => Ok(()),
    }
}

fn inicio(origen: &Path) -> Res<Vec<u8>> {
    let mut v = Vec::new();
    File::open(origen).and_then(|f| f.take(16).read_to_end(&mut v)).map_err(|e| format!("No se pudo abrir la copia: {e}"))?;
    Ok(v)
}

/// Deja la copia sacada y comprobada en la carpeta de trabajo. No toca los datos.
async fn revisar(s: &Sitio, origen: PathBuf, contrasena: Contrasena) -> Res<(Preparada, Resumen)> {
    recuperar(s)?;
    let dir = s.revisada();
    quitar_si_esta(&dir)?;
    let r = revisar_en(&dir, origen, contrasena).await;
    if r.is_err() {
        let _ = quitar_si_esta(&dir);
    }
    r
}

async fn revisar_en(dir: &Path, origen: PathBuf, contrasena: Contrasena) -> Res<(Preparada, Resumen)> {
    fs::create_dir_all(dir).map_err(texto)?;
    let destino = dir.to_path_buf();
    let (manifiesto, cifrada) = en_segundo_plano(move || {
        let cabeza = inicio(&origen)?;
        if cabeza.starts_with(b"SQLite format 3\0") {
            // Copia diaria de la versión 1.0: solo la base de datos.
            fs::copy(&origen, destino.join(ARCHIVO_DB)).map_err(|e| format!("No se pudo abrir la copia: {e}"))?;
            return Ok((None, false));
        }
        let f = File::open(&origen).map_err(|e| format!("No se pudo abrir la copia: {e}"))?;
        let cifrada = esta_cifrado(&cabeza);
        let fuente: Box<dyn Fuente> = if cifrada {
            let c = contrasena.ok_or("Escribe la contraseña de la copia.")?;
            Box::new(Descifrador::nuevo(f, &c).map_err(texto)?)
        } else {
            Box::new(f)
        };
        Ok((Some(extraer(fuente, &destino)?), cifrada))
    })
    .await?;

    let (filas, documentos) = preparar_db(&dir.join(ARCHIVO_DB)).await?;
    let Some(m) = manifiesto else {
        return Ok((Preparada { completa: false, con_archivos: false }, Resumen { filas, ..Default::default() }));
    };
    let resumen = Resumen {
        creada_en: Some(m.creada_en),
        version: Some(m.version),
        completa: m.completa,
        con_archivos: true,
        cifrada,
        filas,
        archivos: m.archivos.len() - 1,
        bytes: m.archivos.iter().filter(|a| a.ruta != ARCHIVO_DB).map(|a| a.bytes).sum(),
        omitidos: m.omitidos,
        sin_archivo: documentos.iter().filter(|r| !ruta_valida(r) || !dir.join("archivos").join(r).is_file()).count(),
    };
    Ok((Preparada { completa: m.completa, con_archivos: true }, resumen))
}

// ---------------------------------------------------------------- restaurar

/// Mueve una carpeta. El antivirus puede tenerla cogida un momento: lo intenta varias veces.
fn mover(de: &Path, a: &Path) -> Res<()> {
    let mut intento = 0;
    loop {
        match fs::rename(de, a) {
            Ok(()) => return Ok(()),
            Err(_) if intento < 5 => {
                intento += 1;
                thread::sleep(Duration::from_millis(200));
            }
            Err(e) => {
                return Err(format!(
                    "No se pudieron cambiar los archivos. Cierra los programas que tengan abiertos archivos de Mi Gestión y vuelve a intentarlo ({e})."
                ));
            }
        }
    }
}

/// Si una restauración se quedó a medias, devuelve las carpetas de antes a su sitio.
/// Se llama también al arrancar, y se puede repetir.
fn recuperar(s: &Sitio) -> Res<()> {
    let viejo = s.viejo();
    if !viejo.exists() {
        return Ok(());
    }
    if !s.terminada().exists() {
        for p in partes(true) {
            let antes = viejo.join(p);
            if !antes.exists() {
                continue;
            }
            let ahora = s.archivos.join(p);
            if ahora.exists() {
                // Es la de la copia: se aparta hasta que la buena esté en su sitio.
                mover(&ahora, &s.trabajo.join(nombre_libre(&s.trabajo, &format!("apartada-{p}"), true)))?;
            }
            mover(&antes, &ahora)?;
        }
    }
    // Con la marca, se borra la última para que un borrado a medias no parezca una restauración cortada.
    for p in partes(true) {
        quitar_si_esta(&viejo.join(p))?;
    }
    quitar_si_esta(&viejo)
}

/// Pone las carpetas de la copia y guarda las de antes en `viejo`.
fn cambiar_carpetas(s: &Sitio, completa: bool) -> Res<()> {
    let nuevas = s.revisada().join("archivos");
    for p in partes(completa) {
        fs::create_dir_all(nuevas.join(p)).map_err(texto)?;
        fs::create_dir_all(s.archivos.join(p)).map_err(texto)?;
    }
    fs::create_dir_all(s.viejo()).map_err(texto)?;
    for p in partes(completa) {
        mover(&s.archivos.join(p), &s.viejo().join(p))?;
        mover(&nuevas.join(p), &s.archivos.join(p))?;
    }
    Ok(())
}

fn entre_comillas(nombre: &str) -> String {
    format!("\"{}\"", nombre.replace('"', "\"\""))
}

/// Sustituye todas las filas por las de la copia, en una transacción. La app sigue
/// con su archivo abierto, por eso no se cambia el archivo entero.
async fn volcar_db(db: &Path, copia: &Path) -> Res<()> {
    let fallo = |e: sqlx::Error| format!("No se restauró nada: {e}");
    let mut c = conectar(db).await?;
    sqlx::query("PRAGMA foreign_keys = OFF").execute(&mut c).await.map_err(fallo)?;
    sqlx::query("ATTACH DATABASE ? AS copia").bind(copia.display().to_string()).execute(&mut c).await.map_err(fallo)?;
    let mut tx = c.begin().await.map_err(fallo)?;
    // La configuración de las copias es de este ordenador: con la de la copia se
    // podría dejar de cifrar sin querer, o copiar en una carpeta que no existe.
    // Lo mismo el permiso para Claude: restaurar una copia no lo da ni lo quita.
    let mia = sqlx::query(
        "SELECT carpeta_copias, ultima_copia, cifrar_copias, claude_activo, claude_documentos, cambios_externos FROM main.ajustes WHERE id = 1",
    )
        .fetch_optional(&mut *tx)
        .await
        .map_err(fallo)?;
    let tablas: Vec<String> =
        sqlx::query_scalar("SELECT name FROM main.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' AND name <> '_sqlx_migrations'")
            .fetch_all(&mut *tx)
            .await
            .map_err(fallo)?;
    for t in &tablas {
        let columnas: Vec<String> =
            sqlx::query_scalar("SELECT name FROM pragma_table_info(?, 'main')").bind(t).fetch_all(&mut *tx).await.map_err(fallo)?;
        let columnas = columnas.iter().map(|x| entre_comillas(x)).collect::<Vec<_>>().join(", ");
        let t = entre_comillas(t);
        // Nombres sacados de nuestra propia base de datos, no de la copia.
        let sql = format!("DELETE FROM main.{t}; INSERT INTO main.{t} ({columnas}) SELECT {columnas} FROM copia.{t};");
        sqlx::raw_sql(sqlx::AssertSqlSafe(sql)).execute(&mut *tx).await.map_err(fallo)?;
    }
    sqlx::query("INSERT INTO main.ajustes (id) VALUES (1) ON CONFLICT DO NOTHING").execute(&mut *tx).await.map_err(fallo)?;
    if let Some(m) = mia {
        sqlx::query(
            "UPDATE main.ajustes SET carpeta_copias = ?, ultima_copia = ?, cifrar_copias = ?, claude_activo = ?, claude_documentos = ?, cambios_externos = ? WHERE id = 1",
        )
            .bind(m.get::<Option<String>, _>(0))
            .bind(m.get::<Option<String>, _>(1))
            .bind(m.get::<i64, _>(2))
            .bind(m.get::<i64, _>(3))
            .bind(m.get::<i64, _>(4))
            .bind(m.get::<i64, _>(5))
            .execute(&mut *tx)
            .await
            .map_err(fallo)?;
    }
    if !sqlx::query("PRAGMA main.foreign_key_check").fetch_all(&mut *tx).await.map_err(fallo)?.is_empty() {
        return Err("No se restauró nada: los datos de la copia no son coherentes.".into());
    }
    tx.commit().await.map_err(fallo)?;
    let _ = c.close().await;
    Ok(())
}

/// Deja solo las últimas copias previas, que pueden ocupar mucho.
fn limpiar_seguridad(dir: &Path) {
    let Ok(lista) = fs::read_dir(dir) else { return };
    let mut copias: Vec<(SystemTime, PathBuf)> = lista
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with(SEGURIDAD))
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .collect();
    copias.sort();
    for (_, p) in copias.iter().rev().skip(SEGURIDAD_A_CONSERVAR) {
        let _ = fs::remove_file(p);
    }
}

/// Pone los datos de la copia revisada. Devuelve la ruta de la copia de lo que había.
async fn restaurar(s: &Sitio, p: &Preparada, ahora: &str) -> Res<String> {
    recuperar(s)?;
    let nueva = s.revisada().join(ARCHIVO_DB);
    if !nueva.is_file() {
        return Err("La copia revisada ya no está. Vuelve a elegirla.".into());
    }
    let marca: String = ahora.chars().map(|c| if c.is_ascii_digit() { c } else { '-' }).collect();
    let nombre = nombre_libre(&s.seguridad, &format!("{SEGURIDAD}{marca}.zip"), false);
    let encargo = Encargo { destino: s.seguridad.join(nombre), completa: p.completa, contrasena: None, estricta: true, ahora: ahora.into() };
    let previa =
        crear(s, encargo).await.map_err(|e| format!("No se ha cambiado nada: no se pudo guardar antes una copia de lo que tienes. {e}"))?;

    let cambio = async {
        if p.con_archivos {
            let (s, completa) = (s.clone(), p.completa);
            en_segundo_plano(move || cambiar_carpetas(&s, completa)).await?;
        }
        volcar_db(&s.db, &nueva).await
    }
    .await;
    if let Err(e) = cambio {
        recuperar(s).map_err(|r| format!("{e} Además, los archivos de antes no han vuelto a su sitio: {r} Se reintentará al abrir la app."))?;
        return Err(e);
    }
    if p.con_archivos {
        fs::write(s.terminada(), "").map_err(texto)?;
        let _ = recuperar(s); // ya solo borra lo viejo; si no puede, se borra al arrancar
    }
    limpiar_seguridad(&s.seguridad);
    Ok(previa.ruta)
}

/// Al arrancar: deshace una restauración cortada y borra los temporales.
pub fn al_arrancar(app: &AppHandle) {
    let Ok(_turno) = TURNO.try_lock() else { return };
    let Ok(s) = Sitio::de(app) else { return };
    let Ok(_candado) = s.candado() else { return };
    match recuperar(&s) {
        Ok(()) => drop(quitar_si_esta(&s.trabajo)),
        // No se borra nada: ahí siguen los archivos del usuario. Se vuelve a intentar la próxima vez.
        Err(e) => eprintln!("No se pudo deshacer la restauración: {e}"),
    }
}

// ---------------------------------------------------------------- copias de la carpeta

/// Fecha y extensión de una copia diaria: `mi-gestion-aaaa-mm-dd.zip` (.migestion si va cifrada, .db en la 1.0).
fn copia_diaria(nombre: &str) -> Option<(&str, &str)> {
    let resto = nombre.strip_prefix("mi-gestion-")?;
    let (fecha, ext) = (resto.get(..10)?, resto.get(10..)?.strip_prefix('.')?);
    let es_fecha = fecha.bytes().enumerate().all(|(i, c)| if i == 4 || i == 7 { c == b'-' } else { c.is_ascii_digit() });
    es_fecha.then_some((fecha, ext))
}

fn archivos_de(dir: &Path) -> Res<Vec<String>> {
    Ok(fs::read_dir(dir)
        .map_err(texto)?
        .flatten()
        .filter(|e| e.file_type().is_ok_and(|t| t.is_file()))
        .filter_map(|e| e.file_name().into_string().ok())
        .collect())
}

/// Deja las copias de los `conservar` días más recientes y quita los temporales de
/// copias cortadas. Solo toca archivos con el nombre exacto de las copias.
fn limpiar(dir: &Path, conservar: usize) -> Res<usize> {
    let nombres = archivos_de(dir)?;
    let con = |exts: &[&str]| -> Vec<(&str, &String)> {
        nombres.iter().filter_map(|n| copia_diaria(n).filter(|(_, e)| exts.contains(e)).map(|(f, _)| (f, n))).collect()
    };
    let copias = con(&["zip", CIFRADA, "db"]);
    let mut fechas: Vec<&str> = copias.iter().map(|(f, _)| *f).collect();
    fechas.sort();
    fechas.dedup();
    let sobran = &fechas[..fechas.len().saturating_sub(conservar)];
    let mut borradas = 0;
    for (_, n) in copias.iter().filter(|(f, _)| sobran.contains(f)) {
        fs::remove_file(dir.join(n)).map_err(|e| format!("La copia está hecha, pero no se pudo borrar la antigua «{n}»: {e}"))?;
        borradas += 1;
    }
    for (_, n) in con(&["zip.tmp", "migestion.tmp", "db.tmp"]) {
        let _ = fs::remove_file(dir.join(n));
    }
    Ok(borradas)
}

fn sin_cifrar(dir: &Path) -> Res<Vec<PathBuf>> {
    Ok(archivos_de(dir)?.into_iter().filter(|n| copia_diaria(n).is_some_and(|(_, e)| e == "zip" || e == "db")).map(|n| dir.join(n)).collect())
}

fn medir(dir: &Path) -> u64 {
    let mut c = Contenido::default();
    if dir.exists() {
        recorrer(dir, "x", &mut c);
    }
    c.archivos.iter().filter_map(|(_, p)| fs::metadata(p).ok()).map(|m| m.len()).sum()
}

// ---------------------------------------------------------------- comandos

/// Con `cifrar`, usa la contraseña guardada en Windows. Si no está, no hay copia:
/// nunca se hace una sin cifrar por su cuenta.
#[tauri::command]
pub async fn crear_copia(app: AppHandle, destino: String, completa: bool, cifrar: bool, ahora: String) -> Res<Hecha> {
    let destino = PathBuf::from(destino);
    let ext = if cifrar { CIFRADA } else { "zip" };
    if destino.extension().is_none_or(|e| e != ext) {
        return Err(format!("El nombre de la copia debe acabar en .{ext}."));
    }
    let contrasena = if cifrar {
        Some(contrasena::leer(&app)?.ok_or("Este ordenador no tiene la contraseña de las copias. Ponla en Ajustes → Copias de seguridad.")?)
    } else {
        None
    };
    let _turno = TURNO.lock().await;
    let s = Sitio::de(&app)?;
    let _candado = s.candado()?;
    crear(&s, Encargo { destino, completa, contrasena, estricta: false, ahora }).await
}

/// Sin `contrasena` prueba con la guardada en este ordenador y, si no abre, la pide.
#[tauri::command]
pub async fn revisar_copia(app: AppHandle, origen: String, contrasena: Option<String>) -> Res<Revision> {
    let origen = PathBuf::from(origen);
    if !app.fs_scope().is_allowed(&origen) {
        return Err("Sin permiso para leer ese archivo. Elígelo con el botón.".into());
    }
    let mut turno = TURNO.lock().await;
    *turno = None;
    let mut clave = contrasena.map(Zeroizing::new);
    if clave.is_none() && esta_cifrado(&inicio(&origen)?) {
        let guardada = contrasena::leer(&app).ok().flatten();
        let (o, g) = (origen.clone(), guardada.clone());
        let abre = en_segundo_plano(move || Ok(g.is_some_and(|c| File::open(o).is_ok_and(|f| Descifrador::nuevo(f, &c).is_ok())))).await?;
        if !abre {
            return Ok(Revision::Contrasena);
        }
        clave = guardada;
    }
    let s = Sitio::de(&app)?;
    let _candado = s.candado()?;
    let (preparada, resumen) = revisar(&s, origen, clave).await?;
    *turno = Some(preparada);
    Ok(Revision::Lista { resumen })
}

#[tauri::command]
pub async fn descartar_copia(app: AppHandle) -> Res<()> {
    let mut turno = TURNO.lock().await;
    *turno = None;
    quitar_si_esta(&Sitio::de(&app)?.revisada())
}

/// Restaura la última copia revisada.
#[tauri::command]
pub async fn restaurar_copia(app: AppHandle, ahora: String) -> Res<String> {
    let mut turno = TURNO.lock().await;
    let p = turno.as_ref().ok_or("Elige primero la copia que quieres restaurar.")?;
    let s = Sitio::de(&app)?;
    let _candado = s.candado()?;
    let previa = restaurar(&s, p, &ahora).await?;
    *turno = None;
    let _ = quitar_si_esta(&s.revisada());
    Ok(previa)
}

#[tauri::command(async)]
pub fn limpiar_copias(carpeta: String, conservar: usize) -> Res<usize> {
    limpiar(Path::new(&carpeta), conservar.max(1))
}

#[tauri::command(async)]
pub fn contar_copias_sin_cifrar(carpeta: String) -> Res<usize> {
    Ok(sin_cifrar(Path::new(&carpeta))?.len())
}

#[tauri::command(async)]
pub fn retirar_copias_sin_cifrar(carpeta: String) -> Res<()> {
    trash::delete_all(sin_cifrar(Path::new(&carpeta))?).map_err(|e| format!("No se pudieron enviar a la Papelera: {e}"))
}

#[derive(Serialize)]
pub struct Tamanos {
    siempre: u64,
    proyectos: u64,
}

/// Lo que ocupan los archivos de la copia diaria y los que añade la completa.
#[tauri::command(async)]
pub fn medir_copias(app: AppHandle) -> Res<Tamanos> {
    let a = archivos_app(&app)?;
    Ok(Tamanos { siempre: SIEMPRE.iter().map(|p| medir(&a.join(p))).sum(), proyectos: medir(&a.join(PROYECTOS)) })
}

#[cfg(test)]
mod tests;
