use super::*;
use crate::proyectos::tests::Temporal;
use tauri::async_runtime::block_on;

const AHORA: &str = "2027-01-31 10:00";

fn clave(c: &str) -> Contrasena {
    Some(Zeroizing::new(c.into()))
}

async fn ejecutar(db: &Path, sql: &'static str) {
    let mut c = conectar(db).await.unwrap();
    sqlx::raw_sql(sql).execute(&mut c).await.unwrap();
    c.close().await.unwrap();
}

async fn uno(db: &Path, sql: &'static str) -> String {
    let mut c = conectar(db).await.unwrap();
    let r: String = sqlx::query_scalar(sql).fetch_one(&mut c).await.unwrap();
    c.close().await.unwrap();
    r
}

/// Base de datos con las migraciones de verdad hasta `hasta`.
async fn crear_db(db: &Path, hasta: i64) {
    fs::create_dir_all(db.parent().unwrap()).unwrap();
    fs::write(db, "").unwrap();
    let mut c = conectar(db).await.unwrap();
    sqlx::raw_sql("CREATE TABLE _sqlx_migrations (version BIGINT PRIMARY KEY, success BOOLEAN NOT NULL)").execute(&mut c).await.unwrap();
    for m in crate::migraciones().into_iter().filter(|m| m.version <= hasta) {
        sqlx::raw_sql(m.sql).execute(&mut c).await.unwrap();
        sqlx::query("INSERT INTO _sqlx_migrations VALUES (?, 1)").bind(m.version).execute(&mut c).await.unwrap();
    }
    c.close().await.unwrap();
}

fn sitio(t: &Temporal, nombre: &str) -> Sitio {
    let base = t.0.join(nombre);
    Sitio { db: base.join(ARCHIVO_DB), archivos: base.join("archivos"), trabajo: base.join("copias-trabajo"), seguridad: base.join("copias") }
}

/// Un cliente, un proyecto con carpeta y un documento con su archivo.
async fn con_datos(t: &Temporal, nombre: &str) -> Sitio {
    let s = sitio(t, nombre);
    crear_db(&s.db, i64::MAX).await;
    ejecutar(
        &s.db,
        "INSERT INTO clientes (id, nombre_negocio, estado) VALUES (7, 'Panadería Ñu', 'contactado');
         INSERT INTO proyectos (id, nombre, cliente_id, carpeta_modo, carpeta_ruta) VALUES (70, 'Web', 7, 'app', 'proyectos/70-web');
         INSERT INTO documentos (titulo, categoria, ruta, nombre_original, mime, bytes, sha256, fecha_documento, cliente_id, proyecto_id, creado_en, actualizado_en)
         VALUES ('Póliza', 'Seguros', 'documentos/seguros/poliza.pdf', 'Póliza.pdf', 'application/pdf', 6, 'x', '2027-01-01', 7, 70, 'x', 'x');
         UPDATE ajustes SET nombre = 'Ana', carpeta_copias = 'D:\\Copias', cifrar_copias = 1, claude_activo = 1, claude_documentos = 1 WHERE id = 1;",
    )
    .await;
    let a = format!("{nombre}/archivos");
    t.con(&format!("{a}/documentos/seguros/poliza.pdf"), "poliza");
    t.con(&format!("{a}/recursos/logo.png"), "logo");
    t.con(&format!("{a}/proyectos/70-web/01 Brief/Guión ñ.txt"), &"guion ".repeat(1000));
    t.con(&format!("{a}/proyectos/70-web/a medias.mp4.copiando"), "x");
    fs::create_dir_all(s.archivos.join("proyectos/70-web/02 Diseño")).unwrap();
    s
}

/// Archivos (con su contenido) y carpetas.
fn arbol(dir: &Path) -> BTreeMap<String, Option<Vec<u8>>> {
    let mut c = Contenido::default();
    recorrer(dir, "a", &mut c);
    assert!(c.omitidos.is_empty());
    c.carpetas.into_iter().map(|r| (r, None)).chain(c.archivos.into_iter().map(|(r, p)| (r, Some(fs::read(p).unwrap())))).collect()
}

async fn copiar(s: &Sitio, destino: &Path, completa: bool, contrasena: Contrasena) -> Res<Hecha> {
    crear(s, Encargo { destino: destino.into(), completa, contrasena, estricta: false, ahora: AHORA.into() }).await
}

async fn estropear(s: &Sitio) {
    ejecutar(
        &s.db,
        "DELETE FROM documentos; DELETE FROM proyectos; DELETE FROM clientes;
         INSERT INTO clientes (id, nombre_negocio, estado) VALUES (99, 'Otro', 'contactado');
         UPDATE ajustes SET nombre = 'Cambiado', carpeta_copias = 'E:\\Otra', claude_activo = 0, cambios_externos = 7 WHERE id = 1;",
    )
    .await;
    fs::remove_dir_all(&s.archivos).unwrap();
    fs::create_dir_all(s.archivos.join("documentos/otros")).unwrap();
    fs::write(s.archivos.join("documentos/otros/nuevo.pdf"), "nuevo").unwrap();
}

#[test]
fn copiar_borrar_y_restaurar_lo_deja_todo_igual() {
    block_on(async {
        for (n, contrasena) in [("plana", None), ("cifrada", clave("una contraseña"))] {
            let t = Temporal::nueva(&format!("copia-{n}"));
            let s = con_datos(&t, "app").await;
            let antes = arbol(&s.archivos);
            let copia = t.0.join("fuera").join("copia.zip");
            let hecha = copiar(&s, &copia, true, contrasena.clone()).await.unwrap();
            assert!(hecha.omitidos.is_empty() && hecha.bytes > 0);
            assert_eq!(fs::read_dir(copia.parent().unwrap()).unwrap().count(), 1, "sin temporales");
            assert_eq!(esta_cifrado(&inicio(&copia).unwrap()), contrasena.is_some());

            estropear(&s).await;
            let (p, r) = revisar(&s, copia.clone(), contrasena).await.unwrap();
            assert_eq!((r.filas["clientes"], r.filas["proyectos"], r.filas["documentos"]), (1, 1, 1));
            assert_eq!((r.archivos, r.completa, r.sin_archivo, r.creada_en.as_deref()), (3, true, 0, Some(AHORA)));
            assert_eq!(uno(&s.db, "SELECT nombre_negocio FROM clientes").await, "Otro", "revisar no cambia nada");

            let previa = restaurar(&s, &p, AHORA).await.unwrap();
            assert_eq!(
                uno(&s.db, "SELECT d.titulo || d.ruta || c.nombre_negocio || p.nombre FROM documentos d JOIN clientes c ON c.id = d.cliente_id JOIN proyectos p ON p.id = d.proyecto_id").await,
                "Pólizadocumentos/seguros/poliza.pdfPanadería ÑuWeb"
            );
            assert_eq!(uno(&s.db, "SELECT COUNT(*) || '' FROM clientes").await, "1");
            assert_eq!(uno(&s.db, "SELECT nombre || carpeta_copias || cifrar_copias FROM ajustes").await, "AnaE:\\Otra1", "las copias se configuran en cada ordenador");
            assert_eq!(
                uno(&s.db, "SELECT claude_activo || claude_documentos || cambios_externos FROM ajustes").await,
                "017",
                "restaurar no da ni quita permiso a Claude"
            );
            let mut esperado = antes;
            esperado.remove("a/proyectos/70-web/a medias.mp4.copiando");
            assert_eq!(arbol(&s.archivos), esperado);
            assert!(!s.viejo().exists());

            // La copia de lo que había sirve para deshacer.
            let (p, _) = revisar(&s, previa.into(), None).await.unwrap();
            restaurar(&s, &p, AHORA).await.unwrap();
            assert_eq!(uno(&s.db, "SELECT nombre_negocio FROM clientes").await, "Otro");
            assert!(s.archivos.join("documentos/otros/nuevo.pdf").exists());
            assert!(!s.archivos.join("documentos/seguros").exists());
        }
    });
}

#[test]
fn la_diaria_no_lleva_ni_toca_los_proyectos() {
    block_on(async {
        let t = Temporal::nueva("copia-diaria");
        let s = con_datos(&t, "app").await;
        let copia = t.0.join("d.zip");
        copiar(&s, &copia, false, None).await.unwrap();
        t.con("app/archivos/proyectos/70-web/posterior.txt", "sigue");
        let (p, r) = revisar(&s, copia, None).await.unwrap();
        assert_eq!((r.archivos, r.completa), (2, false));
        restaurar(&s, &p, AHORA).await.unwrap();
        assert!(s.archivos.join("proyectos/70-web/posterior.txt").exists());
        assert!(s.archivos.join("documentos/seguros/poliza.pdf").exists());
    });
}

#[test]
fn en_otro_ordenador_y_con_fechas() {
    block_on(async {
        let t = Temporal::nueva("copia-otro");
        let s = con_datos(&t, "app").await;
        let ayer = SystemTime::now() - Duration::from_secs(86_400);
        File::options().write(true).open(s.archivos.join("recursos/logo.png")).unwrap().set_modified(ayer).unwrap();
        let copia = t.0.join("d.zip");
        copiar(&s, &copia, true, None).await.unwrap();
        let nuevo = sitio(&t, "nuevo");
        crear_db(&nuevo.db, i64::MAX).await;
        let (p, _) = revisar(&nuevo, copia, None).await.unwrap();
        restaurar(&nuevo, &p, AHORA).await.unwrap();
        let m = fs::metadata(nuevo.archivos.join("recursos/logo.png")).unwrap().modified().unwrap();
        assert!(m.duration_since(ayer).unwrap_or_default() < Duration::from_secs(2));
        assert_eq!(uno(&nuevo.db, "SELECT nombre || IFNULL(carpeta_copias, '-') || cifrar_copias FROM ajustes").await, "Ana-0");
        assert_eq!(uno(&nuevo.db, "SELECT claude_activo || claude_documentos FROM ajustes").await, "00");
    });
}

#[test]
fn una_copia_db_de_la_1_0_se_pone_al_dia() {
    block_on(async {
        let t = Temporal::nueva("copia-db");
        let s = con_datos(&t, "app").await;
        let vieja = t.0.join("mi-gestion-2026-12-05.db");
        crear_db(&vieja, 5).await;
        ejecutar(&vieja, "INSERT INTO clientes (nombre_negocio, estado) VALUES ('De la 1.0', 'contactado')").await;
        let (p, r) = revisar(&s, vieja.clone(), None).await.unwrap();
        assert!(!r.con_archivos);
        restaurar(&s, &p, AHORA).await.unwrap();
        assert_eq!(uno(&s.db, "SELECT nombre_negocio FROM clientes").await, "De la 1.0");
        assert!(s.archivos.join("documentos/seguros/poliza.pdf").exists(), "no lleva archivos: no toca los que hay");

        ejecutar(&vieja, "INSERT INTO _sqlx_migrations VALUES (999, 1)").await;
        assert_eq!(revisar(&s, vieja, None).await.err().unwrap(), MAS_NUEVA);
        let ajena = t.0.join("ajena.db");
        fs::write(&ajena, "").unwrap();
        ejecutar(&ajena, "CREATE TABLE x (y)").await;
        assert_eq!(revisar(&s, ajena, None).await.err().unwrap(), NO_ES);
        assert!(!s.revisada().exists());
    });
}

/// Rehace un zip cambiando su manifiesto o sus archivos.
fn rehacer(origen: &Path, destino: &Path, cambiar: impl Fn(&str, Vec<u8>) -> Vec<(String, Vec<u8>)>) {
    let mut z = ZipArchive::new(File::open(origen).unwrap()).unwrap();
    let mut w = ZipWriter::new(File::create(destino).unwrap());
    for i in 0..z.len() {
        let mut f = z.by_index(i).unwrap();
        let nombre = f.name().unwrap().to_string();
        let mut v = Vec::new();
        f.read_to_end(&mut v).unwrap();
        for (n, v) in cambiar(&nombre, v) {
            w.start_file(n, SimpleFileOptions::default()).unwrap();
            w.write_all(&v).unwrap();
        }
    }
    w.finish().unwrap();
}

#[test]
fn una_copia_danada_o_manipulada_no_cambia_nada() {
    block_on(async {
        let t = Temporal::nueva("copia-mala");
        let s = con_datos(&t, "app").await;
        let buena = t.0.join("buena.zip");
        copiar(&s, &buena, true, None).await.unwrap();
        let antes = arbol(&s.archivos);
        let mala = t.0.join("mala.zip");

        rehacer(&buena, &mala, |n, v| vec![(n.into(), if n.ends_with("poliza.pdf") { b"POLIZA".to_vec() } else { v })]);
        assert!(revisar(&s, mala.clone(), None).await.err().unwrap().contains("huella"));
        rehacer(&buena, &mala, |n, v| if n.ends_with("poliza.pdf") { vec![] } else { vec![(n.into(), v)] });
        assert!(revisar(&s, mala.clone(), None).await.err().unwrap().contains("lista"));
        // Rutas que intentan salir de la carpeta.
        for r in ["../../fuera.txt", "archivos/../../fuera.txt", "archivos/documentos/..\\\\..\\\\fuera.txt", "C:/fuera.txt", "archivos/otra/x.txt", "archivos/documentos/NUL"] {
            rehacer(&buena, &mala, |n, v| match n {
                MANIFIESTO => vec![(n.into(), String::from_utf8(v).unwrap().replace("archivos/documentos/seguros/poliza.pdf", r).into_bytes())],
                _ if n.ends_with("poliza.pdf") => vec![(r.replace("\\\\", "\\"), v)],
                _ => vec![(n.into(), v)],
            });
            assert!(revisar(&s, mala.clone(), None).await.is_err(), "{r}");
        }
        let bytes = fs::read(&buena).unwrap();
        fs::write(&mala, &bytes[..bytes.len() / 2]).unwrap();
        assert_eq!(revisar(&s, mala.clone(), None).await.err().unwrap(), NO_ES);
        fs::write(&mala, "hola").unwrap();
        assert_eq!(revisar(&s, mala, None).await.err().unwrap(), NO_ES);

        let cifrada = t.0.join("c.migestion");
        copiar(&s, &cifrada, true, clave("la buena")).await.unwrap();
        assert!(revisar(&s, cifrada.clone(), clave("la mala")).await.err().unwrap().contains("contraseña"));
        assert!(revisar(&s, cifrada, None).await.is_err());

        assert_eq!(arbol(&s.archivos), antes);
        assert!(!t.0.join("fuera.txt").exists() && !s.revisada().exists());
    });
}

#[test]
fn si_falla_a_medias_todo_vuelve_a_su_sitio() {
    block_on(async {
        let t = Temporal::nueva("copia-atras");
        let s = con_datos(&t, "app").await;
        let copia = t.0.join("d.zip");
        copiar(&s, &copia, true, None).await.unwrap();
        estropear(&s).await;
        let antes = arbol(&s.archivos);

        // La base de datos falla cuando las carpetas ya están cambiadas.
        let (p, _) = revisar(&s, copia.clone(), None).await.unwrap();
        ejecutar(&s.revisada().join(ARCHIVO_DB), "PRAGMA foreign_keys = OFF; UPDATE documentos SET cliente_id = 12345;").await;
        assert!(restaurar(&s, &p, AHORA).await.err().unwrap().contains("coherentes"));
        let sin_vacias = |mut a: BTreeMap<String, Option<Vec<u8>>>| {
            a.retain(|r, v| v.is_some() || !["a/recursos", "a/proyectos"].contains(&r.as_str()));
            a
        };
        assert_eq!(sin_vacias(arbol(&s.archivos)), antes);
        assert_eq!(uno(&s.db, "SELECT nombre_negocio FROM clientes").await, "Otro");

        // Se va la luz: con una carpeta cambiada, y con todas.
        revisar(&s, copia.clone(), None).await.unwrap();
        fs::create_dir_all(s.viejo()).unwrap();
        fs::rename(s.archivos.join("documentos"), s.viejo().join("documentos")).unwrap();
        recuperar(&s).unwrap();
        assert_eq!(sin_vacias(arbol(&s.archivos)), antes);
        revisar(&s, copia.clone(), None).await.unwrap();
        cambiar_carpetas(&s, true).unwrap();
        assert!(s.archivos.join("documentos/seguros/poliza.pdf").exists());
        recuperar(&s).unwrap();
        recuperar(&s).unwrap();
        assert_eq!(sin_vacias(arbol(&s.archivos)), antes);

        // Y con la base de datos ya cambiada, se queda lo restaurado.
        revisar(&s, copia, None).await.unwrap();
        cambiar_carpetas(&s, true).unwrap();
        fs::write(s.terminada(), "").unwrap();
        recuperar(&s).unwrap();
        assert!(s.archivos.join("documentos/seguros/poliza.pdf").exists() && !s.viejo().exists());
    });
}

#[cfg(windows)]
#[test]
fn un_archivo_bloqueado_se_avisa_y_no_deja_restaurar() {
    use std::os::windows::fs::OpenOptionsExt;
    block_on(async {
        let t = Temporal::nueva("copia-bloqueo");
        let s = con_datos(&t, "app").await;
        let copia = t.0.join("d.zip");
        copiar(&s, &copia, false, None).await.unwrap();
        let abierto = File::options().read(true).share_mode(0).open(s.archivos.join("documentos/seguros/poliza.pdf")).unwrap();
        let hecha = copiar(&s, &t.0.join("e.zip"), false, None).await.unwrap();
        assert_eq!(hecha.omitidos, ["documentos/seguros/poliza.pdf"]);
        let (_, r) = revisar(&s, t.0.join("e.zip"), None).await.unwrap();
        assert_eq!((r.sin_archivo, r.omitidos.len()), (1, 1));
        let (p, _) = revisar(&s, copia, None).await.unwrap();
        assert!(restaurar(&s, &p, AHORA).await.err().unwrap().contains("poliza.pdf"));
        drop(abierto);
        restaurar(&s, &p, AHORA).await.unwrap();
    });
}

#[test]
fn no_se_copia_dentro_de_si_misma_ni_dos_a_la_vez() {
    block_on(async {
        let t = Temporal::nueva("copia-dentro");
        let s = con_datos(&t, "app").await;
        assert!(copiar(&s, &s.archivos.join("proyectos/70-web/c.zip"), true, None).await.is_err());
        let c = s.candado().unwrap();
        assert!(s.candado().is_err());
        drop(c);
        s.candado().unwrap();
    });
}

#[test]
fn limpia_las_antiguas_y_respeta_lo_demas() {
    let t = Temporal::nueva("copia-limpiar");
    let todas = [
        "mi-gestion-2027-01-01.db",
        "mi-gestion-2027-01-02.zip",
        "mi-gestion-2027-01-03.migestion",
        "mi-gestion-2027-01-03.zip",
        "mi-gestion-2027-01-04.migestion",
        "mi-gestion-2027-01-02.zip.tmp",
        "mi-gestion-completa-2026-01-01.zip",
        "mi-gestion-2026-01-01.json",
        "mi-gestion-2026-01-01 (1).zip",
        "mi-gestion.db",
        "notas.txt",
    ];
    for n in todas {
        t.con(n, "x");
    }
    assert_eq!(limpiar(&t.0, 2).unwrap(), 2);
    let mut quedan = archivos_de(&t.0).unwrap();
    quedan.sort();
    let mut esperadas: Vec<&str> = todas[2..5].iter().chain(&todas[6..]).copied().collect();
    esperadas.sort();
    assert_eq!(quedan, esperadas);
    assert_eq!(sin_cifrar(&t.0).unwrap(), [t.0.join("mi-gestion-2027-01-03.zip")]);
}
