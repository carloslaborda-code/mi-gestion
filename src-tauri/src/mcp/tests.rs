//! Cada herramienta contra una base de datos con las migraciones de verdad: lo
//! que escribe Claude debe quedar igual que si lo hubiera hecho la app, y lo que
//! no vale debe dar un error claro sin dejar nada a medias.
use super::args::*;
use super::datos::{Db, INACTIVA};
use crate::proyectos::tests::Temporal;
use crate::respaldo::conectar;
use serde_json::Value;
use sqlx::{Connection, Row};
use std::path::{Path, PathBuf};

/// Miércoles.
const HOY: &str = "2027-01-13";

async fn crear_db(db: &Path, hasta: i64) {
    std::fs::write(db, "").unwrap();
    let mut c = conectar(db).await.unwrap();
    sqlx::raw_sql("CREATE TABLE _sqlx_migrations (version BIGINT PRIMARY KEY, success BOOLEAN NOT NULL)").execute(&mut c).await.unwrap();
    for m in crate::migraciones().into_iter().filter(|m| m.version <= hasta) {
        sqlx::raw_sql(m.sql).execute(&mut c).await.unwrap();
        sqlx::query("INSERT INTO _sqlx_migrations VALUES (?, 1)").bind(m.version).execute(&mut c).await.unwrap();
    }
    c.close().await.unwrap();
}

async fn sql(db: &Path, sql: &str) {
    let mut c = conectar(db).await.unwrap();
    sqlx::raw_sql(sqlx::AssertSqlSafe(sql.to_string())).execute(&mut c).await.unwrap();
    c.close().await.unwrap();
}

async fn valor(db: &Path, consulta: &str) -> Option<String> {
    let mut c = conectar(db).await.unwrap();
    let r = sqlx::query(sqlx::AssertSqlSafe(consulta.to_string())).fetch_one(&mut c).await.unwrap();
    let raw: Option<String> = r.try_get::<Option<String>, _>(0).ok().flatten().or_else(|| r.try_get::<Option<i64>, _>(0).ok().flatten().map(|n| n.to_string()));
    c.close().await.unwrap();
    raw
}

async fn cuenta(db: &Path, tabla: &str) -> i64 {
    valor(db, &format!("SELECT COUNT(*) FROM {tabla}")).await.unwrap().parse().unwrap()
}

/// Base de datos con datos de ejemplo y la conexión activada.
struct Caso {
    _t: Temporal,
    ruta: PathBuf,
    db: Db,
}

async fn caso(nombre: &str) -> Caso {
    let t = Temporal::nueva(&format!("mcp-{nombre}"));
    let ruta = t.0.join("mi-gestion.db");
    crear_db(&ruta, i64::MAX).await;
    sql(
        &ruta,
        "UPDATE ajustes SET claude_activo = 1, nif = '12345678Z', iban = 'ES9121000418450200051332';
         INSERT INTO clientes (id, nombre_negocio, sector, zona, telefono, estado, origen) VALUES
           (1, 'Panadería Ñu', 'comercio', 'Centro', '612345678', 'por_contactar', 'visita'),
           (2, 'Bar Pepe', 'bar', 'Puerto', '698765432', 'respondio', 'google_maps');
         INSERT INTO clientes (id, nombre_negocio, archivado, estado) VALUES (3, 'Viejo Café', 1, 'perdido');
         INSERT INTO proyectos (id, nombre, cliente_id, estado, carpeta_modo, carpeta_ruta) VALUES
           (1, 'Captación', NULL, 'activo', 'externa', 'C:\\secreto\\captacion'),
           (2, 'Web Bar Pepe', 2, 'activo', NULL, NULL),
           (3, 'Antiguo', NULL, 'terminado', NULL, NULL);
         INSERT INTO proyecto_archivos (proyecto_id, ruta_relativa, nombre, nombre_busqueda, extension, bytes) VALUES
           (1, 'contrato.pdf', 'contrato.pdf', 'contrato.pdf', 'pdf', 10);
         INSERT INTO servicios (id, nombre, descripcion, precio_base_cent, tipo, activo) VALUES
           (1, 'Web de 5 páginas', 'diseño y maquetación', 90000, 'unico', 1),
           (2, 'Mantenimiento del catálogo', NULL, 4500, 'mensual', 1),
           (3, 'Servicio antiguo', NULL, 100, 'unico', 0);
         INSERT INTO presupuestos (id, numero, cliente_id, fecha, validez_dias, estado, retencion_pct, condiciones) VALUES
           (1, 'P-2026-005', 2, '2026-11-02', 15, 'enviado', 15, 'Pago a 30 días.'),
           (2, 'P-2027-001', 2, '2027-01-02', 15, 'enviado', 15, 'Pago a 30 días.');
         INSERT INTO presupuesto_lineas (presupuesto_id, concepto, cantidad, precio_unitario_cent, descuento_pct, tipo) VALUES
           (2, 'Web', 1, 90000, 10, 'unico'), (2, 'Cuota', 1, 4500, 0, 'mensual');
         INSERT INTO facturas (numero, cliente_id, fecha, concepto, base_cent, total_cent, estado, proyecto_id) VALUES
           ('F-2026-001', 2, '2026-11-20', 'Logo', 10000, 12100, 'pendiente', 2),
           ('F-2027-001', 2, '2027-01-05', 'Web', 50000, 60500, 'pendiente', 2),
           ('F-2026-002', 2, '2026-10-01', 'Fotos', 20000, 24200, 'cobrada', 2);
         INSERT INTO documentos (titulo, categoria, ruta, nombre_original, mime, bytes, sha256, fecha_documento, fecha_caducidad, creado_en, actualizado_en)
           VALUES ('DNI de Carlos', 'Personal', 'documentos/Personal/dni.pdf', 'dni.pdf', 'application/pdf', 1, 'x', '2020-01-01', '2027-02-01', '', '');",
    )
    .await;
    let db = Db::abrir(ruta.clone()).con_hoy(HOY);
    Caso { _t: t, ruta, db }
}

fn texto(v: &Value) -> String {
    v.to_string()
}

// ---------------------------------------------------------------- permisos

#[tokio::test]
async fn sin_activar_no_hace_nada() {
    let c = caso("inactiva").await;
    sql(&c.ruta, "UPDATE ajustes SET claude_activo = 0").await;
    assert_eq!(c.db.resumen().await.unwrap_err(), INACTIVA);
    assert_eq!(c.db.buscar(Buscar { texto: "bar".into() }).await.unwrap_err(), INACTIVA);
    let r = c.db.crear_cliente(CrearCliente { nombre_negocio: "Nuevo".into(), ..Default::default() }).await;
    assert_eq!(r.unwrap_err(), INACTIVA);
    assert_eq!(cuenta(&c.ruta, "clientes").await, 3);
    assert_eq!(cuenta(&c.ruta, "registro_claude").await, 0);
    c.db.cerrar().await;
}

#[tokio::test]
async fn sin_datos_o_sin_actualizar_lo_explica() {
    let t = Temporal::nueva("mcp-sin-datos");
    let db = Db::abrir(t.0.join("no-existe.db"));
    assert!(db.resumen().await.unwrap_err().contains("Abre la app una vez"));
    let ruta = t.0.join("vieja.db");
    crear_db(&ruta, 9).await;
    let db = Db::abrir(ruta);
    assert!(db.catalogo().await.unwrap_err().contains("se ha actualizado"));
    db.cerrar().await;
}

// ---------------------------------------------------------------- consultar

#[tokio::test]
async fn resumen_como_el_panel() {
    let c = caso("resumen").await;
    sql(&c.ruta, "INSERT INTO interacciones (cliente_id, fecha, tipo, estado_cliente) VALUES (1, '2027-01-12 10:00', 'visita', 'por_contactar'), (2, '2027-01-11 10:00', 'demo', 'respondio');
                  UPDATE clientes SET proxima_accion = 'Llamar', fecha_proxima_accion = '2027-01-10' WHERE id = 2;
                  INSERT INTO tareas (proyecto_id, titulo, fecha_limite, estado) VALUES (1, 'Atrasada', '2027-01-12', 'pendiente'), (3, 'De proyecto terminado', '2027-01-12', 'pendiente');")
        .await;
    let r = c.db.resumen().await.unwrap();
    assert_eq!(r["hoy"], HOY);
    assert_eq!(r["semana"]["desde"], "2027-01-11");
    let ind = &r["indicadores"];
    assert_eq!(ind[0]["valor"], 1, "un contacto nuevo esta semana");
    assert_eq!(ind[1]["valor"], 1, "una demo");
    assert_eq!(ind[2]["valor"], 1, "P-2027-001 enviado este mes");
    assert_eq!(ind[3]["valor"], 500.0, "facturación del mes en euros (base)");
    assert_eq!(ind[3]["objetivo"], 1500.0);
    assert_eq!(r["embudo"]["por_contactar"], 1);
    assert_eq!(r["embudo"]["total_clientes"], 2, "sin archivados");
    assert_eq!(r["acciones_de_clientes_para_hoy_o_atrasadas"][0]["cliente"], "Bar Pepe");
    let tareas = r["tareas_para_hoy_o_atrasadas"].as_array().unwrap();
    assert_eq!(tareas.len(), 1, "las de proyectos terminados no cuentan");
    let cobros = r["cobros_pendientes"].as_array().unwrap();
    assert_eq!(cobros[0]["numero"], "F-2026-001", "de la más antigua a la más reciente");
    assert_eq!(cobros[0]["estado"], "vencida", "más de 30 días");
    assert_eq!(cobros[1]["estado"], "pendiente");
    assert!(r.get("documentos_que_caducan").is_none(), "documentos ocultos por defecto");
    assert!(!texto(&r).contains("12345678Z") && !texto(&r).contains("ES91"), "ni NIF ni IBAN");

    sql(&c.ruta, "UPDATE ajustes SET claude_documentos = 1").await;
    let r = c.db.resumen().await.unwrap();
    assert_eq!(r["documentos_que_caducan"][0]["titulo"], "DNI de Carlos");
    assert!(!texto(&r).contains("dni.pdf"), "nunca la ruta del archivo");
    c.db.cerrar().await;
}

#[tokio::test]
async fn buscar_sin_tildes_y_documentos_solo_si_se_permite() {
    let c = caso("buscar").await;
    let r = c.db.buscar(Buscar { texto: "panaderia nu".into() }).await.unwrap();
    assert_eq!(r["clientes"][0]["id"], 1);
    let r = c.db.buscar(Buscar { texto: "698 76".into() }).await.unwrap();
    assert_eq!(r["clientes"][0]["nombre_negocio"], "Bar Pepe", "por teléfono, con espacios");
    let r = c.db.buscar(Buscar { texto: "P-2027".into() }).await.unwrap();
    assert_eq!(r["presupuestos"].as_array().unwrap().len(), 1);
    let r = c.db.buscar(Buscar { texto: "dni".into() }).await.unwrap();
    assert!(r.get("documentos").is_none());
    sql(&c.ruta, "UPDATE ajustes SET claude_documentos = 1").await;
    let r = c.db.buscar(Buscar { texto: "dni".into() }).await.unwrap();
    assert_eq!(r["documentos"][0]["categoria"], "Personal");
    assert!(c.db.buscar(Buscar { texto: " a ".into() }).await.is_err());
    c.db.cerrar().await;
}

#[tokio::test]
async fn fichas_y_listados() {
    let c = caso("fichas").await;
    let cliente = c.db.ver_cliente(Id { id: 2 }).await.unwrap();
    assert_eq!(cliente["nombre_negocio"], "Bar Pepe");
    assert_eq!(cliente["presupuestos"].as_array().unwrap().len(), 2);
    assert_eq!(cliente["presupuestos"][1]["estado"], "caducado", "enviado y fuera de validez");
    assert!(c.db.ver_cliente(Id { id: 99 }).await.unwrap_err().contains("id 99"));

    let l = c.db.listar_clientes(ListarClientes::default()).await.unwrap();
    assert_eq!(l["total"], 2);
    let l = c.db.listar_clientes(ListarClientes { archivados: true, ..Default::default() }).await.unwrap();
    assert_eq!(l["clientes"][0]["nombre_negocio"], "Viejo Café");
    let l = c.db.listar_clientes(ListarClientes { zona: Some("puer".into()), ..Default::default() }).await.unwrap();
    assert_eq!(l["total"], 1);
    let l = c.db.listar_clientes(ListarClientes { sector: Some(Sector::Comercio), ..Default::default() }).await.unwrap();
    assert_eq!(l["clientes"][0]["id"], 1);

    let p = c.db.ver_proyecto(Id { id: 1 }).await.unwrap();
    assert!(!texto(&p).contains("secreto") && !texto(&p).contains("contrato.pdf"), "ni carpeta ni archivos");
    let p = c.db.ver_proyecto(Id { id: 2 }).await.unwrap();
    assert_eq!(p["dinero"]["facturado"], 968.0);
    assert_eq!(p["dinero"]["cobrado"], 242.0);
    assert_eq!(p["dinero"]["pendiente_de_cobro"], 726.0);
    let l = c.db.listar_proyectos(ListarProyectos::default()).await.unwrap();
    assert_eq!(l["proyectos"].as_array().unwrap().len(), 2, "abiertos");

    let pr = c.db.ver_presupuesto(VerPresupuesto { numero: Some("p-2027-001".into()), ..Default::default() }).await.unwrap();
    // Mismos totales que la app: 900 € −10 % = 810 € + IVA − 15 %.
    assert_eq!(pr["totales"]["pago_unico"]["base"], 810.0);
    assert_eq!(pr["totales"]["pago_unico"]["total"], 858.6);
    assert_eq!(pr["totales"]["cuota_mensual"]["total"], 47.7);
    assert_eq!(pr["lineas"][0]["importe"], 810.0);
    assert_eq!(pr["condiciones"], "Pago a 30 días.");

    let f = c.db.listar_facturas(ListarFacturas { estado: Some(FiltroFacturas::SinCobrar), ..Default::default() }).await.unwrap();
    assert_eq!(f["suma_total"], 726.0);
    let f = c.db.listar_facturas(ListarFacturas { estado: Some(FiltroFacturas::Vencida), ..Default::default() }).await.unwrap();
    assert_eq!(f["facturas"].as_array().unwrap().len(), 1);
    let f = c.db.listar_facturas(ListarFacturas { mes: Some("2027-01".into()), ..Default::default() }).await.unwrap();
    assert_eq!(f["facturas"][0]["numero"], "F-2027-001");
    assert!(c.db.listar_facturas(ListarFacturas { mes: Some("enero".into()), ..Default::default() }).await.unwrap_err().contains("aaaa-mm"));
    assert_eq!(valor(&c.ruta, "SELECT estado FROM facturas WHERE numero = 'F-2026-001'").await.unwrap(), "pendiente", "leer no cambia nada");

    let cat = c.db.catalogo().await.unwrap();
    assert_eq!(cat["servicios"].as_array().unwrap().len(), 2, "solo activos");
    assert_eq!(cat["servicios"][1]["precio"], 900.0);
    c.db.cerrar().await;
}

#[tokio::test]
async fn tareas_por_periodo() {
    let c = caso("listar-tareas").await;
    sql(&c.ruta, "INSERT INTO tareas (proyecto_id, cliente_id, titulo, fecha_limite, estado, prioridad) VALUES
                    (1, NULL, 'Ayer', '2027-01-12', 'pendiente', 'media'),
                    (1, NULL, 'Hoy', '2027-01-13', 'en_curso', 'alta'),
                    (2, 2, 'Domingo', '2027-01-17', 'pendiente', 'baja'),
                    (2, 2, 'Lunes que viene', '2027-01-18', 'pendiente', 'media'),
                    (1, NULL, 'Hecha', '2027-01-12', 'hecha', 'media'),
                    (1, NULL, 'Sin fecha', NULL, 'pendiente', 'media');")
        .await;
    let titulos = async |cuando, proyecto_id, cliente_id| -> Vec<String> {
        let r = c.db.listar_tareas(ListarTareas { cuando, proyecto_id, cliente_id }).await.unwrap();
        r["tareas"].as_array().unwrap().iter().map(|t| t["titulo"].as_str().unwrap().to_string()).collect()
    };
    assert_eq!(titulos(Some(CuandoTareas::Hoy), None, None).await, ["Ayer", "Hoy"]);
    assert_eq!(titulos(Some(CuandoTareas::Atrasadas), None, None).await, ["Ayer"]);
    assert_eq!(titulos(Some(CuandoTareas::Semana), None, None).await, ["Ayer", "Hoy", "Domingo"]);
    assert_eq!(titulos(None, None, Some(2)).await, ["Domingo", "Lunes que viene"]);
    assert_eq!(titulos(Some(CuandoTareas::Todas), Some(1), None).await.len(), 4);
    c.db.cerrar().await;
}

// Mismo caso que «revisión semanal» de src/features/panel/logic.test.ts.
#[tokio::test]
async fn revision_semanal_como_la_app() {
    let t = Temporal::nueva("mcp-revision");
    let ruta = t.0.join("mi-gestion.db");
    crear_db(&ruta, i64::MAX).await;
    sql(
        &ruta,
        "UPDATE ajustes SET claude_activo = 1;
         INSERT INTO clientes (id, nombre_negocio, proxima_accion, fecha_proxima_accion) VALUES (1, 'Bar Sol', 'Enviar demo', '2026-12-15'), (2, 'Café Luna', NULL, NULL);
         INSERT INTO interacciones (cliente_id, fecha, tipo, estado_cliente) VALUES (1, '2026-12-08 11:00', 'whatsapp', 'por_contactar'), (2, '2026-12-09 17:00', 'demo', 'respondio');
         INSERT INTO proyectos (id, nombre) VALUES (1, 'Plan');
         INSERT INTO tareas (proyecto_id, titulo, estado, completada_en, fecha_limite) VALUES (1, 'Portfolio', 'hecha', '2026-12-08 18:00:00', NULL), (1, 'Atrasada', 'pendiente', NULL, '2026-12-02');",
    )
    .await;
    let db = Db::abrir(ruta).con_hoy("2026-12-09");
    let texto = db.revision_semanal().await.unwrap();
    let texto = texto.as_str().unwrap();
    for esperado in [
        "REVISIÓN SEMANAL · 07/12/2026 – 13/12/2026",
        "Contactos nuevos (esta semana): 1 de 20 (5 %)",
        "Facturación (este mes · base imponible): 0,00 € de 1.500,00 €",
        "CLIENTES CONTACTADOS POR PRIMERA VEZ (1)\n  • Bar Sol (whatsapp, 08/12)",
        "09/12 · Demo con Café Luna",
        "TAREAS HECHAS (1)\n  • Portfolio [Plan]",
        "Atrasada (atrasada desde el 02/12)",
        "15/12 · Bar Sol: Enviar demo",
    ] {
        assert!(texto.contains(esperado), "falta «{esperado}» en:\n{texto}");
    }
    db.cerrar().await;
}

// ---------------------------------------------------------------- apuntar

#[tokio::test]
async fn crear_cliente_como_la_ficha() {
    let c = caso("crear-cliente").await;
    let r = c
        .db
        .crear_cliente(CrearCliente {
            nombre_negocio: "  Floristería Lila ".into(),
            telefono: Some("+34 655 11 22 33".into()),
            email: Some("Hola@Lila.ES".into()),
            instagram: Some("@floreslila".into()),
            valor_estimado: Some(1234.56),
            proxima_accion: Some("Enviar propuesta".into()),
            fecha_proxima_accion: Some("2027-01-15".into()),
            ..Default::default()
        })
        .await
        .unwrap();
    let id = r["id"].as_i64().unwrap();
    let fila = |campo: &str| format!("SELECT {campo} FROM clientes WHERE id = {id}");
    assert_eq!(valor(&c.ruta, &fila("nombre_negocio")).await.unwrap(), "Floristería Lila");
    assert_eq!(valor(&c.ruta, &fila("telefono")).await.unwrap(), "655112233");
    assert_eq!(valor(&c.ruta, &fila("email")).await.unwrap(), "hola@lila.es");
    assert_eq!(valor(&c.ruta, &fila("instagram")).await.unwrap(), "floreslila");
    assert_eq!(valor(&c.ruta, &fila("valor_estimado_cent")).await.unwrap(), "123456");
    assert_eq!(valor(&c.ruta, &fila("estado")).await.unwrap(), "por_contactar");
    assert_eq!(valor(&c.ruta, "SELECT cambios_externos FROM ajustes").await.unwrap(), "1");
    assert_eq!(valor(&c.ruta, "SELECT resumen FROM registro_claude").await.unwrap(), "Cliente nuevo: Floristería Lila");
    assert_eq!(valor(&c.ruta, "SELECT herramienta || ' ' || fecha FROM registro_claude").await.unwrap(), "crear_cliente 2027-01-13 10:00");

    // Duplicados: mismo nombre sin tildes, nombre contenido o mismo teléfono.
    for (nombre, tel) in [("panaderia ñu", None), ("La Panadería Ñu del centro", None), ("Otro", Some("612 34 56 78"))] {
        let e = c.db.crear_cliente(CrearCliente { nombre_negocio: nombre.into(), telefono: tel.map(String::from), ..Default::default() }).await.unwrap_err();
        assert!(e.contains("Panadería Ñu") && e.contains("forzar"), "{e}");
    }
    assert_eq!(cuenta(&c.ruta, "clientes").await, 4);
    c.db.crear_cliente(CrearCliente { nombre_negocio: "panaderia ñu".into(), forzar: true, ..Default::default() }).await.unwrap();
    assert_eq!(cuenta(&c.ruta, "clientes").await, 5);

    // Entradas que no valen: error claro y nada guardado.
    let malos = [
        CrearCliente { nombre_negocio: "  ".into(), ..Default::default() },
        CrearCliente { nombre_negocio: "x".repeat(201), ..Default::default() },
        CrearCliente { nombre_negocio: "Tel".into(), telefono: Some("12345".into()), ..Default::default() },
        CrearCliente { nombre_negocio: "Mail".into(), email: Some("hola@bar".into()), ..Default::default() },
        CrearCliente { nombre_negocio: "Valor".into(), valor_estimado: Some(-5.0), ..Default::default() },
        CrearCliente { nombre_negocio: "Valor".into(), valor_estimado: Some(f64::INFINITY), ..Default::default() },
        CrearCliente { nombre_negocio: "Acción".into(), proxima_accion: Some("Llamar".into()), ..Default::default() },
        CrearCliente { nombre_negocio: "Fecha".into(), proxima_accion: Some("Llamar".into()), fecha_proxima_accion: Some("2027-02-30".into()), ..Default::default() },
        CrearCliente { nombre_negocio: "Notas".into(), notas: Some("n".repeat(20_001)), ..Default::default() },
    ];
    for m in malos {
        let e = c.db.crear_cliente(m).await.unwrap_err();
        assert!(!e.is_empty() && !e.contains("sqlx"), "{e}");
    }
    assert_eq!(cuenta(&c.ruta, "clientes").await, 5);
    assert_eq!(cuenta(&c.ruta, "registro_claude").await, 2);
    c.db.cerrar().await;
}

#[tokio::test]
async fn actualizar_cliente_solo_lo_enviado() {
    let c = caso("actualizar-cliente").await;
    c.db.actualizar_cliente(ActualizarCliente {
        id: 1,
        zona: Some("".into()),
        estado: Some(EstadoCliente::DemoReunion),
        proxima_accion: Some("Demo".into()),
        fecha_proxima_accion: Some("2027-01-20".into()),
        ..Default::default()
    })
    .await
    .unwrap();
    assert_eq!(valor(&c.ruta, "SELECT zona FROM clientes WHERE id = 1").await, None, "\"\" borra");
    assert_eq!(valor(&c.ruta, "SELECT telefono || estado || sector FROM clientes WHERE id = 1").await.unwrap(), "612345678demo_reunioncomercio");
    assert_eq!(cuenta(&c.ruta, "interacciones").await, 0, "cambiar el estado sin más no apunta contacto");
    // Quitar la fecha dejando la acción no vale, como en la ficha.
    let e = c.db.actualizar_cliente(ActualizarCliente { id: 1, fecha_proxima_accion: Some("".into()), ..Default::default() }).await.unwrap_err();
    assert!(e.contains("fecha"), "{e}");
    c.db.actualizar_cliente(ActualizarCliente { id: 1, proxima_accion: Some("".into()), fecha_proxima_accion: Some("".into()), ..Default::default() }).await.unwrap();
    assert!(c.db.actualizar_cliente(ActualizarCliente { id: 1, ..Default::default() }).await.unwrap_err().contains("nada"));
    assert!(c.db.actualizar_cliente(ActualizarCliente { id: 42, zona: Some("x".into()), ..Default::default() }).await.unwrap_err().contains("42"));
    assert!(c.db.actualizar_cliente(ActualizarCliente { id: 1, nombre_negocio: Some(" ".into()), ..Default::default() }).await.is_err());
    c.db.actualizar_cliente(ActualizarCliente { id: 1, archivado: Some(true), ..Default::default() }).await.unwrap();
    assert_eq!(valor(&c.ruta, "SELECT archivado FROM clientes WHERE id = 1").await.unwrap(), "1");
    assert_eq!(valor(&c.ruta, "SELECT cambios_externos FROM ajustes").await.unwrap(), "3");
    c.db.cerrar().await;
}

#[tokio::test]
async fn interacciones_mueven_el_estado_como_la_app() {
    let c = caso("interacciones").await;
    // «Ayer llamé a Panadería Ñu…»: estaba por contactar → contactado, y la interacción guarda el estado anterior.
    let r = c
        .db
        .registrar_interaccion(RegistrarInteraccion {
            cliente_id: 1,
            tipo: Some(TipoInteraccion::Llamada),
            fecha: Some("2027-01-12".into()),
            resumen: Some("Quieren la web para enero".into()),
            proxima_accion: Some("Enviar presupuesto".into()),
            fecha_proxima_accion: Some("2027-01-15".into()),
            ..Default::default()
        })
        .await
        .unwrap();
    assert_eq!(r["estado_antes"], "por_contactar");
    assert_eq!(r["estado_ahora"], "contactado");
    assert_eq!(valor(&c.ruta, "SELECT fecha || '|' || estado_cliente FROM interacciones").await.unwrap(), "2027-01-12 10:00|por_contactar");
    assert_eq!(valor(&c.ruta, "SELECT estado || '|' || proxima_accion || '|' || fecha_proxima_accion FROM clientes WHERE id = 1").await.unwrap(), "contactado|Enviar presupuesto|2027-01-15");
    // Cuenta como contacto nuevo en el Panel.
    assert_eq!(c.db.resumen().await.unwrap()["indicadores"][0]["valor"], 1);
    assert_eq!(
        valor(&c.ruta, "SELECT resumen FROM registro_claude").await.unwrap(),
        "Llamada con Panadería Ñu (12/01/2027); estado: Por contactar → Contactado"
    );

    let r = c
        .db
        .registrar_interaccion(RegistrarInteraccion { cliente_id: 2, tipo: Some(TipoInteraccion::Demo), fecha: Some("2027-01-13 17:30".into()), nuevo_estado: Some(EstadoCliente::DemoReunion), ..Default::default() })
        .await
        .unwrap();
    assert_eq!((r["estado_antes"].as_str(), r["estado_ahora"].as_str()), (Some("respondio"), Some("demo_reunion")));
    assert_eq!(valor(&c.ruta, "SELECT fecha FROM interacciones WHERE cliente_id = 2").await.unwrap(), "2027-01-13 17:30");

    sql(&c.ruta, "UPDATE clientes SET estado = 'por_contactar' WHERE id = 1").await;
    c.db.registrar_interaccion(RegistrarInteraccion { cliente_id: 1, tipo: Some(TipoInteraccion::Email), pasar_a_contactado: Some(false), ..Default::default() })
        .await
        .unwrap();
    assert_eq!(valor(&c.ruta, "SELECT estado FROM clientes WHERE id = 1").await.unwrap(), "por_contactar");

    let antes = cuenta(&c.ruta, "interacciones").await;
    for (fecha, tipo, id) in [
        (Some("2027-01-14"), Some(TipoInteraccion::Visita), 1),
        (Some("2027-02-30"), Some(TipoInteraccion::Visita), 1),
        (Some("2027-01-12 25:00"), Some(TipoInteraccion::Visita), 1),
        (Some("ayer"), Some(TipoInteraccion::Visita), 1),
        (None, None, 1),
        (None, Some(TipoInteraccion::Visita), 77),
    ] {
        let e = c.db.registrar_interaccion(RegistrarInteraccion { cliente_id: id, tipo, fecha: fecha.map(String::from), ..Default::default() }).await.unwrap_err();
        assert!(!e.is_empty(), "{fecha:?}");
    }
    assert_eq!(cuenta(&c.ruta, "interacciones").await, antes);
    c.db.cerrar().await;
}

#[tokio::test]
async fn tareas_como_el_kanban() {
    let c = caso("tareas").await;
    sql(&c.ruta, "INSERT INTO tareas (proyecto_id, titulo, estado, orden) VALUES (1, 'Una', 'pendiente', 4), (1, 'Otra', 'hecha', 7)").await;
    let e = c.db.crear_tarea(CrearTarea { titulo: "Sin proyecto".into(), ..Default::default() }).await.unwrap_err();
    assert!(e.contains("1 «Captación»") && e.contains("2 «Web Bar Pepe»") && !e.contains("Antiguo"), "{e}");
    assert!(c.db.crear_tarea(CrearTarea { titulo: "x".into(), proyecto_id: Some(3), ..Default::default() }).await.unwrap_err().contains("terminado"));
    assert!(c.db.crear_tarea(CrearTarea { titulo: "x".into(), proyecto_id: Some(1), cliente_id: Some(9), ..Default::default() }).await.is_err());
    assert!(c.db.crear_tarea(CrearTarea { titulo: "x".into(), proyecto_id: Some(1), fecha_limite: Some("15/01/2027".into()), ..Default::default() }).await.is_err());
    assert!(c.db.crear_tarea(CrearTarea { titulo: "x".into(), proyecto_id: Some(1), mes: Some("2027-13".into()), ..Default::default() }).await.is_err());

    let r = c
        .db
        .crear_tarea(CrearTarea {
            titulo: "Enviar presupuesto a Panadería Ñu".into(),
            proyecto_id: Some(1),
            cliente_id: Some(1),
            fecha_limite: Some("2027-01-15".into()),
            prioridad: Some(Prioridad::Alta),
            ..Default::default()
        })
        .await
        .unwrap();
    let id = r["id"].as_i64().unwrap();
    assert_eq!(
        valor(&c.ruta, &format!("SELECT mes || '|' || orden || '|' || estado || '|' || prioridad || '|' || IFNULL(completada_en, '-') FROM tareas WHERE id = {id}")).await.unwrap(),
        "2027-01|5|pendiente|alta|-",
        "mes de la fecha y al final de su columna"
    );
    assert!(valor(&c.ruta, &format!("SELECT creado_en FROM tareas WHERE id = {id}")).await.is_some());

    c.db.actualizar_tarea(ActualizarTarea { id, estado: Some(EstadoTarea::Hecha), ..Default::default() }).await.unwrap();
    assert_eq!(valor(&c.ruta, &format!("SELECT orden FROM tareas WHERE id = {id}")).await.unwrap(), "8", "al final de Hecha");
    assert!(valor(&c.ruta, &format!("SELECT completada_en FROM tareas WHERE id = {id}")).await.is_some());
    assert_eq!(valor(&c.ruta, "SELECT resumen FROM registro_claude ORDER BY id DESC LIMIT 1").await.unwrap(), "Tarea marcada como hecha: Enviar presupuesto a Panadería Ñu");
    c.db.actualizar_tarea(ActualizarTarea { id, estado: Some(EstadoTarea::Pendiente), cliente_id: Some(0), fecha_limite: Some("2027-02-03".into()), ..Default::default() })
        .await
        .unwrap();
    assert_eq!(
        valor(&c.ruta, &format!("SELECT IFNULL(completada_en, '-') || '|' || IFNULL(cliente_id, '-') || '|' || mes || '|' || titulo FROM tareas WHERE id = {id}")).await.unwrap(),
        "-|-|2027-02|Enviar presupuesto a Panadería Ñu"
    );
    let hecha = c.db.crear_tarea(CrearTarea { titulo: "Ya hecha".into(), proyecto_id: Some(2), estado: Some(EstadoTarea::Hecha), ..Default::default() }).await.unwrap();
    assert!(valor(&c.ruta, &format!("SELECT completada_en FROM tareas WHERE id = {}", hecha["id"])).await.is_some());
    assert!(c.db.actualizar_tarea(ActualizarTarea { id: 999, ..Default::default() }).await.is_err());
    assert!(c.db.actualizar_tarea(ActualizarTarea { id, proyecto_id: Some(3), ..Default::default() }).await.is_err());
    c.db.cerrar().await;
}

#[tokio::test]
async fn proyectos_sin_carpeta() {
    let c = caso("proyectos").await;
    let r = c
        .db
        .crear_proyecto(CrearProyecto {
            nombre: "Web Panadería Ñu".into(),
            cliente_id: Some(1),
            tipo: Some("web".into()),
            fecha_inicio: Some("2027-01-15".into()),
            fecha_entrega: Some("2027-02-28".into()),
            ..Default::default()
        })
        .await
        .unwrap();
    let id = &r["id"];
    assert_eq!(
        valor(&c.ruta, &format!("SELECT estado || '|' || etiquetas || '|' || IFNULL(carpeta_modo, '-') || '|' || color FROM proyectos WHERE id = {id}")).await.unwrap(),
        "activo|[]|-|#f59e0b"
    );
    assert!(c.db.crear_proyecto(CrearProyecto { nombre: "web panadería ñu".into(), ..Default::default() }).await.unwrap_err().contains("Ya existe"));
    let e = c.db.crear_proyecto(CrearProyecto { nombre: "Fechas".into(), fecha_inicio: Some("2027-03-01".into()), fecha_entrega: Some("2027-02-01".into()), ..Default::default() }).await;
    assert!(e.unwrap_err().contains("anterior"));
    assert_eq!(cuenta(&c.ruta, "proyectos").await, 4);
    c.db.cerrar().await;
}

#[tokio::test]
async fn presupuesto_con_el_numero_siguiente_y_los_totales_de_la_app() {
    let c = caso("presupuestos").await;
    // «Web de 5 páginas y el mantenimiento mensual del catálogo» para Bar Pepe.
    let r = c
        .db
        .crear_presupuesto(CrearPresupuesto {
            cliente_id: 2,
            lineas: vec![
                LineaNueva { servicio_id: Some(1), ..Default::default() },
                LineaNueva { servicio_id: Some(2), ..Default::default() },
                LineaNueva { concepto: Some("Fotos de la carta".into()), precio: Some(120.5), cantidad: Some(2.0), descuento_pct: Some(10.0), ..Default::default() },
            ],
            ..Default::default()
        })
        .await
        .unwrap();
    assert_eq!(r["numero"], "P-2027-002");
    assert_eq!(r["estado"], "borrador");
    // Por defecto, como el editor: validez, retención y condiciones del último presupuesto.
    assert_eq!((r["validez_dias"].as_i64(), r["retencion_pct"].as_f64()), (Some(15), Some(15.0)));
    let id = r["id"].as_i64().unwrap();
    let datos = valor(&c.ruta, &format!("SELECT fecha || '|' || estado || '|' || condiciones || '|' || iva_pct || '|' || creado_en FROM presupuestos WHERE id = {id}")).await.unwrap();
    assert_eq!(datos, "2027-01-13|borrador|Pago a 30 días.|21.0|2027-01-13 10:00");
    let lineas = valor(&c.ruta, &format!("SELECT group_concat(concepto || '·' || precio_unitario_cent || '·' || tipo || '·' || IFNULL(servicio_id, '-') || '·' || orden, ' / ') FROM presupuesto_lineas WHERE presupuesto_id = {id}")).await.unwrap();
    assert_eq!(lineas, "Web de 5 páginas: diseño y maquetación·90000·unico·1·0 / Mantenimiento del catálogo·4500·mensual·2·1 / Fotos de la carta·12050·unico·-·2");
    // 900 + 2 × 120,50 − 10 % = 1.116,90 € de base; IVA 234,55; retención 167,54 (15 %).
    assert_eq!(r["totales"]["pago_unico"]["base"], 1116.9);
    assert_eq!(r["totales"]["pago_unico"]["iva"], 234.55);
    assert_eq!(r["totales"]["pago_unico"]["retencion"], 167.54);
    assert_eq!(r["totales"]["pago_unico"]["total"], 1183.91);
    assert_eq!(r["totales"]["cuota_mensual"]["total"], 47.7);
    // Lo mismo que leerlo después (los totales no se guardan: se calculan de las líneas).
    let leido = c.db.ver_presupuesto(VerPresupuesto { id: Some(id), ..Default::default() }).await.unwrap();
    assert_eq!(leido["totales"], r["totales"]);
    assert_eq!(valor(&c.ruta, "SELECT estado FROM clientes WHERE id = 2").await.unwrap(), "respondio", "un borrador no mueve el embudo");

    let r = c.db.crear_presupuesto(CrearPresupuesto { cliente_id: 1, fecha: Some("2028-01-02".into()), retencion_pct: Some(0.0), lineas: vec![LineaNueva { servicio_id: Some(1), ..Default::default() }], ..Default::default() }).await.unwrap();
    assert_eq!(r["numero"], "P-2028-001", "el año de la fecha decide la serie");
    let r = c.db.crear_presupuesto(CrearPresupuesto { cliente_id: 1, lineas: vec![LineaNueva { servicio_id: Some(2), precio: Some(50.0), ..Default::default() }], ..Default::default() }).await.unwrap();
    assert_eq!(r["numero"], "P-2027-003");
    assert_eq!(r["totales"]["cuota_mensual"]["base"], 50.0, "el precio indicado manda sobre el del catálogo");

    let n = cuenta(&c.ruta, "presupuestos").await;
    let lineas_antes = cuenta(&c.ruta, "presupuesto_lineas").await;
    let malos = [
        CrearPresupuesto { cliente_id: 2, lineas: vec![], ..Default::default() },
        CrearPresupuesto { cliente_id: 99, lineas: vec![LineaNueva { servicio_id: Some(1), ..Default::default() }], ..Default::default() },
        CrearPresupuesto { cliente_id: 2, lineas: vec![LineaNueva { servicio_id: Some(50), ..Default::default() }], ..Default::default() },
        CrearPresupuesto { cliente_id: 2, lineas: vec![LineaNueva { concepto: Some("Sin precio".into()), ..Default::default() }], ..Default::default() },
        CrearPresupuesto { cliente_id: 2, lineas: vec![LineaNueva { precio: Some(10.0), ..Default::default() }], ..Default::default() },
        CrearPresupuesto { cliente_id: 2, lineas: vec![LineaNueva { servicio_id: Some(1), precio: Some(-1.0), ..Default::default() }], ..Default::default() },
        CrearPresupuesto { cliente_id: 2, lineas: vec![LineaNueva { servicio_id: Some(1), cantidad: Some(0.0), ..Default::default() }], ..Default::default() },
        CrearPresupuesto { cliente_id: 2, lineas: vec![LineaNueva { servicio_id: Some(1), descuento_pct: Some(150.0), ..Default::default() }], ..Default::default() },
        CrearPresupuesto { cliente_id: 2, retencion_pct: Some(10.0), lineas: vec![LineaNueva { servicio_id: Some(1), ..Default::default() }], ..Default::default() },
        CrearPresupuesto { cliente_id: 2, validez_dias: Some(-3), lineas: vec![LineaNueva { servicio_id: Some(1), ..Default::default() }], ..Default::default() },
        CrearPresupuesto { cliente_id: 2, fecha: Some("2027-02-29".into()), lineas: vec![LineaNueva { servicio_id: Some(1), ..Default::default() }], ..Default::default() },
        CrearPresupuesto { cliente_id: 2, proyecto_id: Some(88), lineas: vec![LineaNueva { servicio_id: Some(1), ..Default::default() }], ..Default::default() },
        CrearPresupuesto { cliente_id: 2, lineas: (0..101).map(|_| LineaNueva { servicio_id: Some(1), ..Default::default() }).collect(), ..Default::default() },
        CrearPresupuesto { cliente_id: 2, lineas: vec![LineaNueva { concepto: Some("x".repeat(6000)), precio: Some(1.0), ..Default::default() }], ..Default::default() },
    ];
    for (i, m) in malos.into_iter().enumerate() {
        let e = c.db.crear_presupuesto(m).await.unwrap_err();
        assert!(!e.is_empty(), "caso {i}");
    }
    assert_eq!(cuenta(&c.ruta, "presupuestos").await, n, "nada a medias");
    assert_eq!(cuenta(&c.ruta, "presupuesto_lineas").await, lineas_antes);
    c.db.cerrar().await;
}

#[tokio::test]
async fn sin_presupuestos_previos_usa_los_valores_del_editor() {
    let c = caso("presupuesto-primero").await;
    sql(&c.ruta, "DELETE FROM presupuesto_lineas; DELETE FROM presupuestos;").await;
    let r = c.db.crear_presupuesto(CrearPresupuesto { cliente_id: 1, lineas: vec![LineaNueva { servicio_id: Some(2), ..Default::default() }], ..Default::default() }).await.unwrap();
    assert_eq!(r["numero"], "P-2027-001");
    assert_eq!((r["validez_dias"].as_i64(), r["retencion_pct"].as_f64()), (Some(30), Some(0.0)));
    assert_eq!(valor(&c.ruta, "SELECT condiciones FROM presupuestos").await.unwrap(), "50 % al aceptar el presupuesto y 50 % a la entrega.");
    assert_eq!(r["condiciones"], "50 % al aceptar el presupuesto y 50 % a la entrega.", "Claude sabe qué condiciones ha puesto");
    c.db.cerrar().await;
}

#[tokio::test]
async fn dos_presupuestos_a_la_vez_no_repiten_numero() {
    let c = caso("a-la-vez").await;
    let otra = Db::abrir(c.ruta.clone()).con_hoy(HOY);
    let nuevo = || CrearPresupuesto { cliente_id: 2, lineas: vec![LineaNueva { servicio_id: Some(1), ..Default::default() }], ..Default::default() };
    let (a, b) = tokio::join!(c.db.crear_presupuesto(nuevo()), otra.crear_presupuesto(nuevo()));
    let mut numeros = [a.unwrap()["numero"].as_str().unwrap().to_string(), b.unwrap()["numero"].as_str().unwrap().to_string()];
    numeros.sort();
    assert_eq!(numeros, ["P-2027-002", "P-2027-003"]);
    otra.cerrar().await;
    c.db.cerrar().await;
}

#[tokio::test]
async fn el_registro_no_crece_sin_fin() {
    let c = caso("registro").await;
    sql(&c.ruta, "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 600)
                  INSERT INTO registro_claude (fecha, herramienta, resumen) SELECT '2026-01-01 10:00', 'x', 'viejo' FROM n;")
        .await;
    c.db.crear_proyecto(CrearProyecto { nombre: "Uno más".into(), ..Default::default() }).await.unwrap();
    assert_eq!(cuenta(&c.ruta, "registro_claude").await, 500);
    assert_eq!(valor(&c.ruta, "SELECT resumen FROM registro_claude ORDER BY id DESC LIMIT 1").await.unwrap(), "Proyecto nuevo: Uno más");
    c.db.cerrar().await;
}
