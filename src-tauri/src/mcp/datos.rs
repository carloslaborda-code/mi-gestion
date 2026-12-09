//! Lo que hace cada herramienta, contra el mismo `mi-gestion.db` que la app.
//! Lee lo que la app enseña y escribe igual que ella (mismos estados, números y
//! totales). Cada escritura va en una transacción con su línea en
//! `registro_claude` y sube `ajustes.cambios_externos` para que la app recargue.
use super::args::*;
use super::reglas::{self, Linea};
use serde_json::{Map, Value, json};
use sqlx::sqlite::{Sqlite, SqliteArguments, SqliteConnectOptions, SqlitePool, SqlitePoolOptions, SqliteRow};
use sqlx::{AssertSqlSafe, Column, Executor, Row, TypeInfo, ValueRef};
use std::collections::HashSet;
use std::path::PathBuf;
use std::time::Duration;

pub type Res<T> = Result<T, String>;

pub const INACTIVA: &str =
    "Mi Gestión no tiene activada la conexión con Claude. Se activa en la app, en Ajustes › Conectar con Claude.";
const SIN_DATOS: &str = "No encuentro los datos de Mi Gestión en este ordenador. Abre la app una vez y activa la conexión en Ajustes › Conectar con Claude.";
const SIN_ACTUALIZAR: &str = "Mi Gestión se ha actualizado y aún no se ha abierto. Abre la app una vez y activa la conexión en Ajustes › Conectar con Claude.";
const CONDICIONES_INICIALES: &str = "50 % al aceptar el presupuesto y 50 % a la entrega.";
const COLORES_PROYECTO: [&str; 8] = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#8b5cf6", "#64748b"];
const DIAS_VENCIMIENTO: i64 = 30;
const DIAS_AVISO_DOCUMENTOS: i64 = 30;
const REGISTRO_MAXIMO: i64 = 500;
const MAX_NOMBRE: usize = 200;
const MAX_TEXTO: usize = 5_000;
const MAX_NOTAS: usize = 20_000;
const MAX_LINEAS: usize = 100;
const MAX_EUROS: f64 = 10_000_000.0;
const ETAPAS: [&str; 6] = ["por_contactar", "contactado", "respondio", "demo_reunion", "presupuesto_enviado", "ganado"];

// ---------------------------------------------------------------- consultas

#[derive(Clone, Debug)]
pub enum P {
    I(i64),
    F(f64),
    T(String),
    N,
}
impl From<i64> for P {
    fn from(v: i64) -> Self {
        P::I(v)
    }
}
impl From<f64> for P {
    fn from(v: f64) -> Self {
        P::F(v)
    }
}
impl From<&str> for P {
    fn from(v: &str) -> Self {
        P::T(v.into())
    }
}
impl From<&String> for P {
    fn from(v: &String) -> Self {
        P::T(v.clone())
    }
}
impl From<String> for P {
    fn from(v: String) -> Self {
        P::T(v)
    }
}
impl<T: Into<P>> From<Option<T>> for P {
    fn from(v: Option<T>) -> Self {
        v.map_or(P::N, Into::into)
    }
}

macro_rules! p {
    ($($x:expr),* $(,)?) => { vec![$(P::from($x)),*] };
}

fn consulta(sql: &str, ps: Vec<P>) -> sqlx::query::Query<'static, Sqlite, SqliteArguments> {
    // El SQL es siempre nuestro; los datos van como parámetros.
    let mut q = sqlx::query(AssertSqlSafe(sql.to_string()));
    for v in ps {
        q = match v {
            P::I(x) => q.bind(x),
            P::F(x) => q.bind(x),
            P::T(x) => q.bind(x),
            P::N => q.bind(None::<String>),
        };
    }
    q
}

fn error_db(e: sqlx::Error) -> String {
    let t = e.to_string();
    if t.contains("database is locked") || t.contains("busy") {
        "Mi Gestión está guardando otra cosa en este momento. Vuelve a intentarlo en unos segundos.".into()
    } else {
        format!("Error de la base de datos de Mi Gestión: {t}")
    }
}

/// Fila → objeto JSON, sin los campos vacíos.
fn fila_json(r: &SqliteRow) -> Value {
    let mut m = Map::new();
    for (i, c) in r.columns().iter().enumerate() {
        let Ok(raw) = r.try_get_raw(i) else { continue };
        if raw.is_null() {
            continue;
        }
        let v = match raw.type_info().name() {
            "INTEGER" => r.try_get::<i64, _>(i).map(Value::from).ok(),
            "REAL" => r.try_get::<f64, _>(i).map(Value::from).ok(),
            "TEXT" => r.try_get::<String, _>(i).map(Value::from).ok(),
            _ => None,
        };
        if let Some(v) = v {
            m.insert(c.name().to_string(), v);
        }
    }
    Value::Object(m)
}

async fn filas<'e, E: Executor<'e, Database = Sqlite>>(e: E, sql: &str, ps: Vec<P>) -> Res<Vec<Value>> {
    Ok(consulta(sql, ps).fetch_all(e).await.map_err(error_db)?.iter().map(fila_json).collect())
}

async fn fila<'e, E: Executor<'e, Database = Sqlite>>(e: E, sql: &str, ps: Vec<P>) -> Res<Option<Value>> {
    Ok(consulta(sql, ps).fetch_optional(e).await.map_err(error_db)?.as_ref().map(fila_json))
}

async fn numero<'e, E: Executor<'e, Database = Sqlite>>(e: E, sql: &str, ps: Vec<P>) -> Res<i64> {
    let r = consulta(sql, ps).fetch_one(e).await.map_err(error_db)?;
    Ok(r.try_get::<Option<i64>, _>(0).map_err(error_db)?.unwrap_or(0))
}

async fn textos<'e, E: Executor<'e, Database = Sqlite>>(e: E, sql: &str, ps: Vec<P>) -> Res<Vec<String>> {
    let rs = consulta(sql, ps).fetch_all(e).await.map_err(error_db)?;
    rs.iter().map(|r| r.try_get::<String, _>(0).map_err(error_db)).collect()
}

async fn ejecutar<'e, E: Executor<'e, Database = Sqlite>>(e: E, sql: &str, ps: Vec<P>) -> Res<i64> {
    Ok(consulta(sql, ps).execute(e).await.map_err(error_db)?.last_insert_rowid())
}

fn texto_de(v: &Value, campo: &str) -> String {
    v.get(campo).and_then(Value::as_str).unwrap_or_default().to_string()
}

fn entero_de(v: &Value, campo: &str) -> i64 {
    v.get(campo).and_then(Value::as_i64).unwrap_or_default()
}

// ---------------------------------------------------------------- validación de entradas

/// Texto recortado; vacío = sin valor. Error claro si es demasiado largo.
fn texto(campo: &str, v: Option<&str>, max: usize) -> Res<Option<String>> {
    let Some(t) = v.map(str::trim).filter(|t| !t.is_empty()) else { return Ok(None) };
    if t.chars().count() > max {
        return Err(format!("«{campo}» es demasiado largo: como mucho {max} caracteres."));
    }
    Ok(Some(t.to_string()))
}

fn obligatorio(campo: &str, v: &str, max: usize) -> Res<String> {
    texto(campo, Some(v), max)?.ok_or_else(|| format!("Falta «{campo}»."))
}

fn fecha(campo: &str, v: Option<&str>) -> Res<Option<String>> {
    match v.map(str::trim).filter(|t| !t.is_empty()) {
        None => Ok(None),
        Some(f) if reglas::parse_fecha(f).is_some() => Ok(Some(f.to_string())),
        Some(f) => Err(format!("«{campo}»: «{f}» no es una fecha válida. Usa aaaa-mm-dd, por ejemplo 2027-01-15.")),
    }
}

fn mes(v: Option<&str>) -> Res<Option<String>> {
    match v.map(str::trim).filter(|t| !t.is_empty()) {
        None => Ok(None),
        Some(m) if reglas::es_mes_valido(m) => Ok(Some(m.to_string())),
        Some(m) => Err(format!("«mes»: «{m}» no es válido. Usa aaaa-mm, por ejemplo 2027-01.")),
    }
}

fn importe(campo: &str, euros: f64) -> Res<i64> {
    if !euros.is_finite() || euros < 0.0 || euros > MAX_EUROS {
        return Err(format!("«{campo}»: {euros} no es un importe válido (euros, de 0 a 10.000.000)."));
    }
    Ok(reglas::euros_a_centimos(euros))
}

fn telefono(v: Option<&str>) -> Res<Option<String>> {
    let Some(t) = texto("telefono", v, 40)? else { return Ok(None) };
    reglas::normalizar_telefono(&t)
        .map(Some)
        .ok_or_else(|| format!("Teléfono español no válido: «{t}» (9 cifras, empieza por 6, 7, 8 o 9)."))
}

fn email(v: Option<&str>) -> Res<Option<String>> {
    let Some(e) = texto("email", v, MAX_NOMBRE)? else { return Ok(None) };
    if !reglas::es_email_valido(&e) {
        return Err(format!("El email no es válido: «{e}»."));
    }
    Ok(Some(e.to_lowercase()))
}

fn instagram(v: Option<&str>) -> Res<Option<String>> {
    Ok(texto("instagram", v, MAX_NOMBRE)?.map(|i| i.trim_start_matches('@').to_string()).filter(|i| !i.is_empty()))
}

// ---------------------------------------------------------------- base de datos

pub struct Db {
    ruta: PathBuf,
    pool: SqlitePool,
    hoy_fijo: Option<String>,
}

pub struct Permisos {
    pub documentos: bool,
}

/// Totales de un presupuesto, separados por pago único y mensual.
fn totales_json(lineas: &[Linea], retencion_pct: f64, iva_pct: f64) -> Value {
    let parte = |tipo: &str| {
        let t = reglas::totales_de(lineas, tipo, retencion_pct, iva_pct);
        json!({
            "base": reglas::euros(t.base_cent),
            "iva": reglas::euros(t.iva_cent),
            "retencion": reglas::euros(t.retencion_cent),
            "total": reglas::euros(t.total_cent),
        })
    };
    let mut m = Map::new();
    if lineas.iter().any(|l| l.tipo == "unico") {
        m.insert("pago_unico".into(), parte("unico"));
    }
    if lineas.iter().any(|l| l.tipo == "mensual") {
        m.insert("cuota_mensual".into(), parte("mensual"));
    }
    Value::Object(m)
}

impl Db {
    /// No abre nada todavía: el servidor arranca aunque la app no se haya usado.
    pub fn abrir(ruta: PathBuf) -> Self {
        let opciones = SqliteConnectOptions::new()
            .filename(&ruta)
            .foreign_keys(true)
            .busy_timeout(Duration::from_secs(10))
            .create_if_missing(false);
        let pool = SqlitePoolOptions::new().max_connections(4).connect_lazy_with(opciones);
        Self { ruta, pool, hoy_fijo: None }
    }

    #[cfg(test)]
    pub fn con_hoy(mut self, hoy: &str) -> Self {
        self.hoy_fijo = Some(hoy.into());
        self
    }

    #[cfg(test)]
    pub async fn cerrar(&self) {
        self.pool.close().await;
    }

    async fn hoy(&self) -> Res<String> {
        if let Some(h) = &self.hoy_fijo {
            return Ok(h.clone());
        }
        textos(&self.pool, "SELECT date('now', 'localtime')", p![]).await?.pop().ok_or_else(|| "Sin fecha.".into())
    }

    /// "aaaa-mm-dd hh:mm", como `fechaHoraLocal` de la app.
    async fn ahora(&self) -> Res<String> {
        if let Some(h) = &self.hoy_fijo {
            return Ok(format!("{h} 10:00"));
        }
        textos(&self.pool, "SELECT strftime('%Y-%m-%d %H:%M', 'now', 'localtime')", p![]).await?.pop().ok_or_else(|| "Sin fecha.".into())
    }

    /// Comprueba en cada llamada que la conexión sigue activada en la app.
    pub async fn permisos(&self) -> Res<Permisos> {
        if !self.ruta.is_file() {
            return Err(SIN_DATOS.into());
        }
        let r = sqlx::query("SELECT claude_activo, claude_documentos FROM ajustes WHERE id = 1").fetch_optional(&self.pool).await;
        let fila = match r {
            Ok(Some(f)) => f,
            Ok(None) => return Err(INACTIVA.into()),
            Err(e) if e.to_string().contains("no such column") || e.to_string().contains("no such table") => return Err(SIN_ACTUALIZAR.into()),
            Err(e) => return Err(error_db(e)),
        };
        if fila.try_get::<i64, _>(0).unwrap_or(0) != 1 {
            return Err(INACTIVA.into());
        }
        Ok(Permisos { documentos: fila.try_get::<i64, _>(1).unwrap_or(0) == 1 })
    }

    /// Deja constancia de lo escrito y avisa a la app. Dentro de la transacción.
    /// `ahora` se calcula antes de abrir la transacción, para no pedir otra conexión con ella abierta.
    async fn anotar(&self, c: &mut sqlx::SqliteConnection, ahora: &str, herramienta: &str, resumen: &str) -> Res<()> {
        ejecutar(&mut *c, "INSERT INTO registro_claude (fecha, herramienta, resumen) VALUES (?, ?, ?)", p![ahora, herramienta, resumen]).await?;
        ejecutar(&mut *c, "DELETE FROM registro_claude WHERE id <= (SELECT MAX(id) FROM registro_claude) - ?", p![REGISTRO_MAXIMO]).await?;
        ejecutar(&mut *c, "UPDATE ajustes SET cambios_externos = cambios_externos + 1 WHERE id = 1", p![]).await?;
        Ok(())
    }

    /// Transacción que reserva la escritura desde el principio (para que dos
    /// presupuestos a la vez no cojan el mismo número).
    async fn transaccion(&self) -> Res<sqlx::Transaction<'static, Sqlite>> {
        self.pool.begin_with("BEGIN IMMEDIATE").await.map_err(error_db)
    }

    async fn existe(&self, tabla: &'static str, id: i64) -> Res<Value> {
        let (sql, que) = match tabla {
            "clientes" => ("SELECT id, nombre_negocio AS nombre, estado, archivado FROM clientes WHERE id = ?", "ningún cliente"),
            "proyectos" => ("SELECT id, nombre, estado FROM proyectos WHERE id = ?", "ningún proyecto"),
            "tareas" => ("SELECT * FROM tareas WHERE id = ?", "ninguna tarea"),
            _ => ("SELECT id FROM servicios WHERE id = ?", "ningún servicio"),
        };
        fila(&self.pool, sql, p![id]).await?.ok_or_else(|| format!("No hay {que} con id {id}. Búscalo antes con buscar o con los listados."))
    }

    // ---------------------------------------------------------------- consultar

    async fn lineas_de(&self, presupuesto_id: i64) -> Res<Vec<Linea>> {
        let rs = consulta(
            "SELECT concepto, cantidad, precio_unitario_cent, descuento_pct, tipo FROM presupuesto_lineas WHERE presupuesto_id = ? ORDER BY orden, id",
            p![presupuesto_id],
        )
        .fetch_all(&self.pool)
        .await
        .map_err(error_db)?;
        Ok(rs
            .iter()
            .map(|r| Linea {
                concepto: r.get(0),
                cantidad: r.get(1),
                precio_unitario_cent: r.get(2),
                descuento_pct: r.get(3),
                tipo: r.get(4),
            })
            .collect())
    }

    /// Presupuestos con su estado de hoy (los enviados que pasaron su validez,
    /// caducados) y sus totales.
    async fn presupuestos(&self, filtro: &str, ps: Vec<P>) -> Res<Vec<Value>> {
        let hoy = self.hoy().await?;
        let sql = format!(
            "SELECT p.id, p.numero, p.fecha, p.validez_dias, date(p.fecha, '+' || p.validez_dias || ' days') AS valido_hasta,
                    p.estado, p.retencion_pct, p.iva_pct, p.cliente_id, c.nombre_negocio AS cliente, p.proyecto_id, p.enviado_en
             FROM presupuestos p JOIN clientes c ON c.id = p.cliente_id {filtro}
             ORDER BY p.fecha DESC, p.numero DESC LIMIT 200"
        );
        let mut lista = filas(&self.pool, &sql, ps).await?;
        for p in &mut lista {
            if texto_de(p, "estado") == "enviado" && texto_de(p, "valido_hasta") < hoy {
                p["estado"] = "caducado".into();
            }
            let lineas = self.lineas_de(entero_de(p, "id")).await?;
            let ret = p["retencion_pct"].as_f64().unwrap_or(0.0);
            let iva = p["iva_pct"].as_f64().unwrap_or(reglas::IVA_GENERAL);
            p["totales"] = totales_json(&lineas, ret, iva);
        }
        Ok(lista)
    }

    /// Facturas con su estado de hoy: las pendientes vencen a los 30 días.
    async fn facturas(&self, filtro: &str, ps: Vec<P>) -> Res<Vec<Value>> {
        let hoy = self.hoy().await?;
        let sql = format!(
            "SELECT f.id, f.numero, f.fecha, f.cliente_id, c.nombre_negocio AS cliente, f.concepto,
                    f.base_cent / 100.0 AS base, f.total_cent / 100.0 AS total, f.total_cent, f.estado, f.fecha_cobro,
                    f.proyecto_id, f.periodo
             FROM facturas f JOIN clientes c ON c.id = f.cliente_id {filtro}
             ORDER BY f.fecha DESC, f.id DESC LIMIT 300"
        );
        let mut lista = filas(&self.pool, &sql, ps).await?;
        for f in &mut lista {
            let estado = texto_de(f, "estado");
            if estado == "pendiente" || estado == "vencida" {
                let vence = reglas::sumar_dias(&texto_de(f, "fecha"), DIAS_VENCIMIENTO);
                f["vence_el"] = vence.clone().into();
                f["estado"] = if vence < hoy { "vencida" } else { "pendiente" }.into();
            }
        }
        Ok(lista)
    }

    async fn objetivos(&self) -> Res<Value> {
        fila(
            &self.pool,
            "SELECT objetivo_contactos_semana, objetivo_demos_semana, objetivo_presupuestos_mes,
                    objetivo_facturacion_mes_cent, objetivo_mrr_cent FROM ajustes WHERE id = 1",
            p![],
        )
        .await
        .map(Option::unwrap_or_default)
    }

    /// Indicadores del Panel: (título, periodo, valor, objetivo, en euros).
    async fn indicadores(&self, hoy: &str) -> Res<Vec<(&'static str, &'static str, i64, i64, bool)>> {
        let (lunes, domingo) = (reglas::inicio_semana(hoy), reglas::fin_semana(hoy));
        let (mes_ini, mes_fin) = reglas::limites_mes(hoy);
        let o = self.objetivos().await?;
        let db = &self.pool;
        let contactos = numero(
            db,
            "SELECT COUNT(DISTINCT cliente_id) FROM interacciones WHERE estado_cliente = 'por_contactar' AND substr(fecha, 1, 10) BETWEEN ? AND ?",
            p![&lunes, &domingo],
        )
        .await?;
        let demos = numero(
            db,
            "SELECT COUNT(*) FROM interacciones WHERE tipo IN ('demo', 'reunion') AND substr(fecha, 1, 10) BETWEEN ? AND ?",
            p![&lunes, &domingo],
        )
        .await?;
        let presupuestos = numero(
            db,
            "SELECT COUNT(*) FROM presupuestos WHERE estado <> 'borrador' AND substr(COALESCE(enviado_en, fecha), 1, 10) BETWEEN ? AND ?",
            p![&mes_ini, &mes_fin],
        )
        .await?;
        let facturacion = numero(
            db,
            "SELECT SUM(base_cent) FROM facturas WHERE estado <> 'borrador' AND substr(fecha, 1, 10) BETWEEN ? AND ?",
            p![&mes_ini, &mes_fin],
        )
        .await?;
        let mrr = numero(
            db,
            "SELECT SUM(importe_mensual_cent) FROM recurrentes
             WHERE activo = 1 AND substr(fecha_inicio, 1, 10) <= ? AND (fecha_fin IS NULL OR substr(fecha_fin, 1, 10) >= ?)",
            p![hoy, hoy],
        )
        .await?;
        Ok(vec![
            ("Contactos nuevos", "esta semana", contactos, entero_de(&o, "objetivo_contactos_semana"), false),
            ("Demos o reuniones", "esta semana", demos, entero_de(&o, "objetivo_demos_semana"), false),
            ("Presupuestos enviados", "este mes", presupuestos, entero_de(&o, "objetivo_presupuestos_mes"), false),
            ("Facturación", "este mes · base imponible", facturacion, entero_de(&o, "objetivo_facturacion_mes_cent"), true),
            ("Ingresos recurrentes", "MRR · cuotas activas", mrr, entero_de(&o, "objetivo_mrr_cent"), true),
        ])
    }

    async fn embudo(&self) -> Res<(Vec<(String, i64)>, i64, i64)> {
        let cuentas = filas(&self.pool, "SELECT estado, COUNT(*) AS n FROM clientes WHERE archivado = 0 GROUP BY estado", p![]).await?;
        let de = |e: &str| cuentas.iter().find(|c| texto_de(c, "estado") == e).map_or(0, |c| entero_de(c, "n"));
        let total = cuentas.iter().map(|c| entero_de(c, "n")).sum();
        Ok((ETAPAS.iter().map(|e| (e.to_string(), de(e))).collect(), de("perdido"), total))
    }

    /// Tareas sin hacer de proyectos no terminados, con fecha límite hasta `hasta`.
    async fn tareas_hasta(&self, hasta: &str) -> Res<Vec<Value>> {
        filas(
            &self.pool,
            "SELECT t.id, t.titulo, t.fecha_limite, t.prioridad, t.estado, p.nombre AS proyecto, c.nombre_negocio AS cliente
             FROM tareas t JOIN proyectos p ON p.id = t.proyecto_id LEFT JOIN clientes c ON c.id = t.cliente_id
             WHERE t.estado <> 'hecha' AND p.estado <> 'terminado' AND t.fecha_limite IS NOT NULL AND t.fecha_limite <= ?
             ORDER BY t.fecha_limite, t.orden",
            p![hasta],
        )
        .await
    }

    pub async fn resumen(&self) -> Res<Value> {
        let permisos = self.permisos().await?;
        let hoy = self.hoy().await?;
        let indicadores: Vec<Value> = self
            .indicadores(&hoy)
            .await?
            .into_iter()
            .map(|(titulo, periodo, valor, objetivo, en_euros)| {
                let (v, o) = if en_euros { (json!(reglas::euros(valor)), json!(reglas::euros(objetivo))) } else { (json!(valor), json!(objetivo)) };
                json!({ "indicador": titulo, "periodo": periodo, "valor": v, "objetivo": o, "en_euros": en_euros })
            })
            .collect();
        let (etapas, perdidos, total) = self.embudo().await?;
        let mut embudo: Map<String, Value> = etapas.into_iter().map(|(e, n)| (e, n.into())).collect();
        embudo.insert("perdido".into(), perdidos.into());
        embudo.insert("total_clientes".into(), total.into());
        let acciones = filas(
            &self.pool,
            "SELECT id AS cliente_id, nombre_negocio AS cliente, proxima_accion, fecha_proxima_accion FROM clientes
             WHERE archivado = 0 AND fecha_proxima_accion IS NOT NULL AND substr(fecha_proxima_accion, 1, 10) <= ?
             ORDER BY fecha_proxima_accion",
            p![&hoy],
        )
        .await?;
        let proximas = filas(
            &self.pool,
            "SELECT id AS cliente_id, nombre_negocio AS cliente, proxima_accion, fecha_proxima_accion FROM clientes
             WHERE archivado = 0 AND substr(fecha_proxima_accion, 1, 10) > ? AND substr(fecha_proxima_accion, 1, 10) <= ?
             ORDER BY fecha_proxima_accion",
            p![&hoy, reglas::sumar_dias(&hoy, 7)],
        )
        .await?;
        let tareas = self.tareas_hasta(&hoy).await?;
        let cobros = self.cobros(&hoy).await?;
        let entregas = filas(
            &self.pool,
            "SELECT p.id, p.nombre, p.fecha_entrega, c.nombre_negocio AS cliente FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id
             WHERE p.estado = 'activo' AND p.fecha_entrega IS NOT NULL AND p.fecha_entrega <= ? ORDER BY p.fecha_entrega",
            p![reglas::sumar_dias(&hoy, 7)],
        )
        .await?;
        let mut r = json!({
            "hoy": hoy,
            "semana": { "desde": reglas::inicio_semana(&hoy), "hasta": reglas::fin_semana(&hoy) },
            "indicadores": indicadores,
            "embudo": embudo,
            "acciones_de_clientes_para_hoy_o_atrasadas": acciones,
            "acciones_de_clientes_proximos_7_dias": proximas,
            "tareas_para_hoy_o_atrasadas": tareas,
            "cobros_pendientes": cobros,
            "entregas_en_7_dias_o_pasadas": entregas,
        });
        if permisos.documentos {
            r["documentos_que_caducan"] = filas(
                &self.pool,
                "SELECT titulo, categoria, fecha_caducidad, fecha_caducidad < ? AS ya_caducado FROM documentos
                 WHERE avisar_caducidad = 1 AND fecha_caducidad IS NOT NULL AND fecha_caducidad <= ? ORDER BY fecha_caducidad",
                p![&hoy, reglas::sumar_dias(&hoy, DIAS_AVISO_DOCUMENTOS)],
            )
            .await?
            .into();
        }
        Ok(r)
    }

    /// Facturas sin cobrar, de la más antigua a la más reciente.
    async fn cobros(&self, hoy: &str) -> Res<Vec<Value>> {
        let mut lista = self.facturas("WHERE f.estado IN ('pendiente', 'vencida')", p![]).await?;
        lista.reverse();
        for f in &mut lista {
            f["dias"] = reglas::dias_entre(&texto_de(f, "fecha"), hoy).into();
        }
        Ok(lista)
    }

    pub async fn buscar(&self, a: Buscar) -> Res<Value> {
        let permisos = self.permisos().await?;
        let q = reglas::normalizar_texto(&a.texto);
        if q.chars().count() < 2 {
            return Err("Escribe al menos 2 letras para buscar.".into());
        }
        let digitos: String = q.chars().filter(char::is_ascii_digit).collect();
        let casa = |v: &Value, campos: &[&str]| {
            campos.iter().any(|c| {
                let t = texto_de(v, c);
                reglas::normalizar_texto(&t).contains(&q)
                    || (*c == "telefono" && digitos.len() >= 3 && t.chars().filter(char::is_ascii_digit).collect::<String>().contains(&digitos))
            })
        };
        let buscar_en = async |sql: &str, campos: &[&str]| -> Res<Vec<Value>> {
            let todas = filas(&self.pool, sql, p![]).await?;
            Ok(todas.into_iter().filter(|v| casa(v, campos)).take(10).collect())
        };
        let mut r = json!({
            "clientes": buscar_en(
                "SELECT id, nombre_negocio, persona_contacto, zona, telefono, email, estado, archivado FROM clientes ORDER BY archivado, nombre_negocio COLLATE NOCASE",
                &["nombre_negocio", "persona_contacto", "zona", "telefono", "email"],
            ).await?,
            "proyectos": buscar_en(
                "SELECT p.id, p.nombre, p.estado, c.nombre_negocio AS cliente FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id ORDER BY p.estado = 'terminado', p.nombre COLLATE NOCASE",
                &["nombre", "cliente"],
            ).await?,
            "tareas": buscar_en(
                "SELECT t.id, t.titulo, t.estado, t.fecha_limite, p.nombre AS proyecto FROM tareas t JOIN proyectos p ON p.id = t.proyecto_id ORDER BY t.estado = 'hecha', t.fecha_limite",
                &["titulo"],
            ).await?,
            "presupuestos": buscar_en(
                "SELECT p.id, p.numero, p.fecha, p.estado, c.nombre_negocio AS cliente FROM presupuestos p JOIN clientes c ON c.id = p.cliente_id ORDER BY p.fecha DESC",
                &["numero", "cliente"],
            ).await?,
            "facturas": buscar_en(
                "SELECT f.id, f.numero, f.fecha, f.estado, f.concepto, c.nombre_negocio AS cliente FROM facturas f JOIN clientes c ON c.id = f.cliente_id ORDER BY f.fecha DESC",
                &["numero", "concepto", "cliente"],
            ).await?,
        });
        if permisos.documentos {
            r["documentos"] = buscar_en(
                "SELECT titulo, categoria, fecha_caducidad FROM documentos ORDER BY titulo COLLATE NOCASE",
                &["titulo", "categoria"],
            )
            .await?
            .into();
        }
        Ok(r)
    }

    pub async fn ver_cliente(&self, a: Id) -> Res<Value> {
        self.permisos().await?;
        let mut c = fila(
            &self.pool,
            "SELECT id, nombre_negocio, sector, zona, persona_contacto, telefono, email, instagram, web_actual, problema_detectado,
                    origen, estado, valor_estimado_cent / 100.0 AS valor_estimado, proxima_accion, fecha_proxima_accion, notas,
                    archivado, creado_en, actualizado_en
             FROM clientes WHERE id = ?",
            p![a.id],
        )
        .await?
        .ok_or_else(|| format!("No hay ningún cliente con id {}.", a.id))?;
        c["interacciones"] = filas(
            &self.pool,
            "SELECT id, fecha, tipo, resumen, resultado, estado_cliente AS estado_antes FROM interacciones WHERE cliente_id = ? ORDER BY fecha DESC, id DESC LIMIT 50",
            p![a.id],
        )
        .await?
        .into();
        c["proyectos"] = filas(&self.pool, "SELECT id, nombre, estado, tipo, fecha_entrega FROM proyectos WHERE cliente_id = ? ORDER BY estado = 'terminado', nombre", p![a.id])
            .await?
            .into();
        c["tareas"] = filas(
            &self.pool,
            "SELECT t.id, t.titulo, t.estado, t.prioridad, t.fecha_limite, p.nombre AS proyecto FROM tareas t JOIN proyectos p ON p.id = t.proyecto_id
             WHERE t.cliente_id = ? ORDER BY t.estado = 'hecha', t.fecha_limite",
            p![a.id],
        )
        .await?
        .into();
        c["presupuestos"] = self.presupuestos("WHERE p.cliente_id = ?", p![a.id]).await?.into();
        c["facturas"] = self.facturas("WHERE f.cliente_id = ?", p![a.id]).await?.into();
        Ok(c)
    }

    pub async fn listar_clientes(&self, a: ListarClientes) -> Res<Value> {
        self.permisos().await?;
        let hoy = self.hoy().await?;
        let mut donde = vec!["archivado = ?".to_string()];
        let mut ps = p![i64::from(a.archivados)];
        if let Some(e) = a.estado {
            donde.push("estado = ?".into());
            ps.push(e.valor().into());
        }
        if let Some(s) = a.sector {
            donde.push("sector = ?".into());
            ps.push(s.valor().into());
        }
        if a.accion_pendiente {
            donde.push("fecha_proxima_accion IS NOT NULL AND substr(fecha_proxima_accion, 1, 10) <= ?".into());
            ps.push(hoy.into());
        }
        let sql = format!(
            "SELECT id, nombre_negocio, sector, zona, persona_contacto, telefono, estado, valor_estimado_cent / 100.0 AS valor_estimado,
                    proxima_accion, fecha_proxima_accion
             FROM clientes WHERE {} ORDER BY nombre_negocio COLLATE NOCASE",
            donde.join(" AND ")
        );
        let mut lista = filas(&self.pool, &sql, ps).await?;
        if let Some(z) = a.zona.as_deref().map(reglas::normalizar_texto).filter(|z| !z.is_empty()) {
            lista.retain(|c| reglas::normalizar_texto(&texto_de(c, "zona")).contains(&z));
        }
        let total = lista.len();
        lista.truncate(200);
        Ok(json!({ "total": total, "clientes": lista }))
    }

    pub async fn listar_tareas(&self, a: ListarTareas) -> Res<Value> {
        self.permisos().await?;
        let hoy = self.hoy().await?;
        let cuando = a.cuando.unwrap_or(CuandoTareas::Pendientes);
        let mut donde: Vec<String> = vec![];
        let mut ps: Vec<P> = vec![];
        match cuando {
            CuandoTareas::Hoy | CuandoTareas::Semana | CuandoTareas::Atrasadas => {
                let (op, limite) = match cuando {
                    CuandoTareas::Hoy => ("<=", hoy.clone()),
                    CuandoTareas::Semana => ("<=", reglas::fin_semana(&hoy)),
                    _ => ("<", hoy.clone()),
                };
                donde.push(format!("t.estado <> 'hecha' AND p.estado <> 'terminado' AND t.fecha_limite IS NOT NULL AND t.fecha_limite {op} ?"));
                ps.push(limite.into());
            }
            CuandoTareas::Pendientes => donde.push("t.estado <> 'hecha'".into()),
            CuandoTareas::Todas => {}
        }
        if let Some(id) = a.proyecto_id {
            donde.push("t.proyecto_id = ?".into());
            ps.push(id.into());
        }
        if let Some(id) = a.cliente_id {
            donde.push("t.cliente_id = ?".into());
            ps.push(id.into());
        }
        let filtro = if donde.is_empty() { String::new() } else { format!("WHERE {}", donde.join(" AND ")) };
        let sql = format!(
            "SELECT t.id, t.titulo, t.descripcion, t.estado, t.prioridad, t.fecha_limite, t.mes, t.completada_en,
                    t.proyecto_id, p.nombre AS proyecto, t.cliente_id, c.nombre_negocio AS cliente
             FROM tareas t JOIN proyectos p ON p.id = t.proyecto_id LEFT JOIN clientes c ON c.id = t.cliente_id {filtro}
             ORDER BY t.estado = 'hecha', t.fecha_limite IS NULL, t.fecha_limite,
                      CASE t.prioridad WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END, t.orden
             LIMIT 300"
        );
        let lista = filas(&self.pool, &sql, ps).await?;
        Ok(json!({ "hoy": hoy, "tareas": lista }))
    }

    pub async fn listar_proyectos(&self, a: ListarProyectos) -> Res<Value> {
        self.permisos().await?;
        let mut donde = vec![match a.estado.unwrap_or(FiltroProyectos::Abiertos) {
            FiltroProyectos::Abiertos => "p.estado <> 'terminado'".to_string(),
            FiltroProyectos::Todos => "1 = 1".into(),
            otro => format!("p.estado = '{}'", otro.valor()),
        }];
        let mut ps = vec![];
        if let Some(id) = a.cliente_id {
            donde.push("p.cliente_id = ?".into());
            ps.push(P::I(id));
        }
        let sql = format!(
            "SELECT p.id, p.nombre, p.estado, p.tipo, p.fecha_inicio, p.fecha_entrega, p.cliente_id, c.nombre_negocio AS cliente,
                    (SELECT COUNT(*) FROM tareas t WHERE t.proyecto_id = p.id AND t.estado <> 'hecha') AS tareas_pendientes,
                    (SELECT COUNT(*) FROM tareas t WHERE t.proyecto_id = p.id) AS tareas_total
             FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE {}
             ORDER BY p.estado = 'terminado', p.nombre COLLATE NOCASE",
            donde.join(" AND ")
        );
        Ok(json!({ "proyectos": filas(&self.pool, &sql, ps).await? }))
    }

    pub async fn ver_proyecto(&self, a: Id) -> Res<Value> {
        self.permisos().await?;
        // Sin la carpeta ni sus archivos: Claude no los lee.
        let mut pr = fila(
            &self.pool,
            "SELECT p.id, p.nombre, p.estado, p.tipo, p.descripcion, p.fecha_inicio, p.fecha_entrega, p.etiquetas,
                    p.cliente_id, c.nombre_negocio AS cliente, p.creado_en
             FROM proyectos p LEFT JOIN clientes c ON c.id = p.cliente_id WHERE p.id = ?",
            p![a.id],
        )
        .await?
        .ok_or_else(|| format!("No hay ningún proyecto con id {}.", a.id))?;
        pr["etiquetas"] = serde_json::from_str(&texto_de(&pr, "etiquetas")).unwrap_or(json!([]));
        pr["enlaces"] = filas(&self.pool, "SELECT titulo, url, tipo FROM proyecto_enlaces WHERE proyecto_id = ? ORDER BY id", p![a.id]).await?.into();
        pr["tareas"] = filas(
            &self.pool,
            "SELECT id, titulo, estado, prioridad, fecha_limite, mes FROM tareas WHERE proyecto_id = ?
             ORDER BY estado = 'hecha', fecha_limite IS NULL, fecha_limite, orden",
            p![a.id],
        )
        .await?
        .into();
        let presupuestos = self.presupuestos("WHERE p.proyecto_id = ?", p![a.id]).await?;
        let facturas = self.facturas("WHERE f.proyecto_id = ?", p![a.id]).await?;
        let suma = |filtro: &dyn Fn(&str) -> bool| -> f64 {
            let cent: i64 = facturas.iter().filter(|f| filtro(&texto_de(f, "estado"))).map(|f| entero_de(f, "total_cent")).sum();
            reglas::euros(cent)
        };
        pr["dinero"] = json!({
            "facturado": suma(&|e| e != "borrador"),
            "cobrado": suma(&|e| e == "cobrada"),
            "pendiente_de_cobro": suma(&|e| e == "pendiente" || e == "vencida"),
        });
        pr["presupuestos"] = presupuestos.into();
        pr["facturas"] = facturas.into();
        Ok(pr)
    }

    pub async fn listar_presupuestos(&self, a: ListarPresupuestos) -> Res<Value> {
        self.permisos().await?;
        let mut lista = match a.cliente_id {
            Some(id) => self.presupuestos("WHERE p.cliente_id = ?", p![id]).await?,
            None => self.presupuestos("", p![]).await?,
        };
        if let Some(e) = a.estado {
            lista.retain(|p| texto_de(p, "estado") == e.valor());
        }
        Ok(json!({ "presupuestos": lista }))
    }

    pub async fn ver_presupuesto(&self, a: VerPresupuesto) -> Res<Value> {
        self.permisos().await?;
        let mut lista = match (a.id, a.numero.as_deref().map(str::trim)) {
            (Some(id), _) => self.presupuestos("WHERE p.id = ?", p![id]).await?,
            (None, Some(n)) if !n.is_empty() => self.presupuestos("WHERE p.numero = ? COLLATE NOCASE", p![n]).await?,
            _ => return Err("Indica el id o el número del presupuesto.".into()),
        };
        let mut p = lista.pop().ok_or("No hay ningún presupuesto con ese id o número.")?;
        let id = entero_de(&p, "id");
        let extra = fila(&self.pool, "SELECT notas, condiciones FROM presupuestos WHERE id = ?", p![id]).await?.unwrap_or_default();
        for campo in ["notas", "condiciones"] {
            if let Some(v) = extra.get(campo) {
                p[campo] = v.clone();
            }
        }
        let mut lineas = filas(
            &self.pool,
            "SELECT concepto, cantidad, precio_unitario_cent / 100.0 AS precio, descuento_pct, tipo, servicio_id
             FROM presupuesto_lineas WHERE presupuesto_id = ? ORDER BY orden, id",
            p![id],
        )
        .await?;
        for (l, calc) in lineas.iter_mut().zip(self.lineas_de(id).await?) {
            l["importe"] = reglas::euros(reglas::importe_linea(calc.cantidad, calc.precio_unitario_cent, calc.descuento_pct)).into();
        }
        p["lineas"] = lineas.into();
        Ok(p)
    }

    pub async fn listar_facturas(&self, a: ListarFacturas) -> Res<Value> {
        self.permisos().await?;
        let mut donde: Vec<&str> = vec![];
        let mut ps = vec![];
        if let Some(m) = mes(a.mes.as_deref())? {
            donde.push("substr(f.fecha, 1, 7) = ?");
            ps.push(P::T(m));
        }
        if let Some(id) = a.cliente_id {
            donde.push("f.cliente_id = ?");
            ps.push(P::I(id));
        }
        let filtro = if donde.is_empty() { String::new() } else { format!("WHERE {}", donde.join(" AND ")) };
        let mut lista = self.facturas(&filtro, ps).await?;
        if let Some(e) = a.estado {
            lista.retain(|f| {
                let estado = texto_de(f, "estado");
                match e {
                    FiltroFacturas::SinCobrar => estado == "pendiente" || estado == "vencida",
                    otro => estado == otro.valor(),
                }
            });
        }
        let total: i64 = lista.iter().map(|f| entero_de(f, "total_cent")).sum();
        for f in &mut lista {
            f.as_object_mut().map(|o| o.remove("total_cent"));
        }
        Ok(json!({ "suma_total": reglas::euros(total), "facturas": lista }))
    }

    pub async fn catalogo(&self) -> Res<Value> {
        self.permisos().await?;
        let lista = filas(
            &self.pool,
            "SELECT id, nombre, descripcion, precio_base_cent / 100.0 AS precio, tipo FROM servicios WHERE activo = 1 ORDER BY tipo, nombre COLLATE NOCASE",
            p![],
        )
        .await?;
        Ok(json!({ "nota": "Precios en euros sin IVA. tipo: unico (pago único) o mensual (cuota).", "servicios": lista }))
    }

    /// El texto de la «Revisión del viernes» del Panel (`revisionSemanal` de la app).
    pub async fn revision_semanal(&self) -> Res<Value> {
        self.permisos().await?;
        let hoy = self.hoy().await?;
        let db = &self.pool;
        let (inicio, fin) = (reglas::inicio_semana(&hoy), reglas::fin_semana(&hoy));
        let corta = |f: &str| reglas::formato_fecha(f).chars().take(5).collect::<String>();
        let lista = |items: Vec<String>, vacio: &str| {
            if items.is_empty() { vacio.to_string() } else { items.iter().map(|s| format!("  • {s}")).collect::<Vec<_>>().join("\n") }
        };
        let tipo = etiqueta_tipo;

        let ind = self.indicadores(&hoy).await?;
        let mut vistos = HashSet::new();
        let contactos: Vec<Value> = filas(
            db,
            "SELECT i.cliente_id, i.fecha, i.tipo, c.nombre_negocio AS cliente FROM interacciones i JOIN clientes c ON c.id = i.cliente_id
             WHERE i.estado_cliente = 'por_contactar' AND substr(i.fecha, 1, 10) BETWEEN ? AND ? ORDER BY i.fecha",
            p![&inicio, &fin],
        )
        .await?
        .into_iter()
        .filter(|i| vistos.insert(entero_de(i, "cliente_id")))
        .collect();
        let demos = filas(
            db,
            "SELECT i.fecha, i.tipo, c.nombre_negocio AS cliente FROM interacciones i JOIN clientes c ON c.id = i.cliente_id
             WHERE i.tipo IN ('demo', 'reunion') AND substr(i.fecha, 1, 10) BETWEEN ? AND ? ORDER BY i.fecha",
            p![&inicio, &fin],
        )
        .await?;
        let hechas = filas(
            db,
            "SELECT t.titulo, p.nombre AS proyecto FROM tareas t JOIN proyectos p ON p.id = t.proyecto_id
             WHERE t.estado = 'hecha' AND substr(t.completada_en, 1, 10) BETWEEN ? AND ? ORDER BY t.completada_en",
            p![&inicio, &fin],
        )
        .await?;
        let atrasadas: Vec<Value> = self.tareas_hasta(&hoy).await?.into_iter().filter(|t| texto_de(t, "fecha_limite") < hoy).collect();
        let vencidas = filas(
            db,
            "SELECT nombre_negocio, proxima_accion, fecha_proxima_accion FROM clientes
             WHERE archivado = 0 AND fecha_proxima_accion IS NOT NULL AND substr(fecha_proxima_accion, 1, 10) < ? ORDER BY fecha_proxima_accion",
            p![&hoy],
        )
        .await?;
        let (etapas, perdidos, total) = self.embudo().await?;
        let lunes_que_viene = reglas::sumar_dias(&fin, 1);
        let domingo_que_viene = reglas::sumar_dias(&fin, 7);
        let proximas_tareas = filas(
            db,
            "SELECT titulo, fecha_limite FROM tareas WHERE estado <> 'hecha' AND fecha_limite BETWEEN ? AND ? ORDER BY fecha_limite",
            p![&lunes_que_viene, &domingo_que_viene],
        )
        .await?;
        let proximas_acciones = filas(
            db,
            "SELECT nombre_negocio, proxima_accion, fecha_proxima_accion FROM clientes
             WHERE archivado = 0 AND substr(fecha_proxima_accion, 1, 10) BETWEEN ? AND ? ORDER BY fecha_proxima_accion",
            p![&lunes_que_viene, &domingo_que_viene],
        )
        .await?;
        let mes_actual = &hoy[..7];
        let sin_fecha =
            numero(db, "SELECT COUNT(*) FROM tareas WHERE estado <> 'hecha' AND fecha_limite IS NULL AND mes = ?", p![mes_actual]).await?;
        let cobros = self.cobros(&hoy).await?;

        let etiqueta = etiqueta_estado;
        let fmt = |v: i64, euros: bool| if euros { reglas::formato_euros(v) } else { v.to_string() };
        let mut pendiente: Vec<String> = vencidas
            .iter()
            .map(|c| {
                format!(
                    "{}: {} (vencida el {})",
                    texto_de(c, "nombre_negocio"),
                    c.get("proxima_accion").and_then(Value::as_str).unwrap_or("próxima acción"),
                    corta(&texto_de(c, "fecha_proxima_accion"))
                )
            })
            .collect();
        pendiente.extend(atrasadas.iter().map(|t| format!("{} (atrasada desde el {})", texto_de(t, "titulo"), corta(&texto_de(t, "fecha_limite")))));
        pendiente.extend(cobros.iter().map(|c| {
            let vencida = texto_de(c, "estado") == "vencida" || entero_de(c, "dias") > DIAS_VENCIMIENTO;
            format!(
                "Cobrar {} a {}: {}{}",
                texto_de(c, "numero"),
                texto_de(c, "cliente"),
                reglas::formato_euros(entero_de(c, "total_cent")),
                if vencida { " (vencida)" } else { "" }
            )
        }));
        if sin_fecha > 0 {
            pendiente.push(format!("{sin_fecha} tareas de {} sin fecha concreta", nombre_mes(mes_actual).to_lowercase()));
        }
        let mut proximo: Vec<String> = proximas_acciones
            .iter()
            .map(|c| {
                format!(
                    "{} · {}: {}",
                    corta(&texto_de(c, "fecha_proxima_accion")),
                    texto_de(c, "nombre_negocio"),
                    c.get("proxima_accion").and_then(Value::as_str).unwrap_or("próxima acción")
                )
            })
            .collect();
        proximo.extend(proximas_tareas.iter().map(|t| format!("{} · {}", corta(&texto_de(t, "fecha_limite")), texto_de(t, "titulo"))));

        let mut partes = vec![
            format!("REVISIÓN SEMANAL · {} – {}", reglas::formato_fecha(&inicio), reglas::formato_fecha(&fin)),
            String::new(),
            "NÚMEROS".into(),
        ];
        for (titulo, periodo, valor, objetivo, euros) in &ind {
            let pct = if *objetivo > 0 { format!(" ({} %)", ((*valor as f64 / *objetivo as f64) * 100.0).round()) } else { String::new() };
            partes.push(format!("  • {titulo} ({periodo}): {} de {}{pct}", fmt(*valor, *euros), fmt(*objetivo, *euros)));
        }
        partes.extend([
            String::new(),
            format!("EMBUDO ({total} clientes)"),
            format!(
                "  {} · Perdido {perdidos}",
                etapas.iter().map(|(e, n)| format!("{} {n}", etiqueta(e))).collect::<Vec<_>>().join(" · ")
            ),
            String::new(),
            format!("CLIENTES CONTACTADOS POR PRIMERA VEZ ({})", contactos.len()),
            lista(
                contactos
                    .iter()
                    .map(|i| format!("{} ({}, {})", texto_de(i, "cliente"), tipo(&texto_de(i, "tipo")).to_lowercase(), corta(&texto_de(i, "fecha"))))
                    .collect(),
                "  (nada)",
            ),
            String::new(),
            format!("DEMOS Y REUNIONES ({})", demos.len()),
            lista(
                demos.iter().map(|i| format!("{} · {} con {}", corta(&texto_de(i, "fecha")), tipo(&texto_de(i, "tipo")), texto_de(i, "cliente"))).collect(),
                "  (nada)",
            ),
            String::new(),
            format!("TAREAS HECHAS ({})", hechas.len()),
            lista(hechas.iter().map(|t| format!("{} [{}]", texto_de(t, "titulo"), texto_de(t, "proyecto"))).collect(), "  (nada)"),
            String::new(),
            "PENDIENTE".into(),
            lista(pendiente, "  (todo al día)"),
            String::new(),
            format!("SEMANA QUE VIENE ({} – {})", corta(&lunes_que_viene), corta(&domingo_que_viene)),
            lista(proximo, "  (nada)"),
        ]);
        let mes_que_viene = siguiente_mes(mes_actual);
        if lunes_que_viene[..7] == mes_que_viene || domingo_que_viene[..7] == mes_que_viene {
            partes.extend([String::new(), format!("Empieza {}: revisa sus tareas en «Tareas → Por mes».", nombre_mes(&mes_que_viene).to_lowercase())]);
        }
        Ok(Value::String(partes.join("\n")))
    }

    // ---------------------------------------------------------------- apuntar

    /// Clientes con el mismo nombre (sin tildes ni mayúsculas), uno contenido en otro, o el mismo teléfono.
    async fn parecidos(&self, nombre: &str, tel: Option<&str>, excepto: i64) -> Res<Vec<String>> {
        let n = reglas::normalizar_texto(nombre);
        let todos = filas(&self.pool, "SELECT id, nombre_negocio, zona, telefono FROM clientes WHERE id <> ?", p![excepto]).await?;
        Ok(todos
            .iter()
            .filter(|c| {
                let otro = reglas::normalizar_texto(&texto_de(c, "nombre_negocio"));
                let corto = n.chars().count().min(otro.chars().count());
                let mismo_nombre = otro == n || (corto >= 5 && (otro.contains(&n) || n.contains(&otro)));
                let mismo_tel = tel.is_some_and(|t| reglas::normalizar_telefono(&texto_de(c, "telefono")).as_deref() == Some(t));
                mismo_nombre || mismo_tel
            })
            .map(|c| {
                let zona = c.get("zona").and_then(Value::as_str).map(|z| format!(", {z}")).unwrap_or_default();
                format!("«{}» (id {}{zona})", texto_de(c, "nombre_negocio"), entero_de(c, "id"))
            })
            .collect())
    }

    pub async fn crear_cliente(&self, a: CrearCliente) -> Res<Value> {
        self.permisos().await?;
        let nombre = obligatorio("nombre_negocio", &a.nombre_negocio, MAX_NOMBRE)?;
        let tel = telefono(a.telefono.as_deref())?;
        let correo = email(a.email.as_deref())?;
        let valor = a.valor_estimado.map(|v| importe("valor_estimado", v)).transpose()?.unwrap_or(0);
        let accion = texto("proxima_accion", a.proxima_accion.as_deref(), MAX_TEXTO)?;
        let fecha_accion = fecha("fecha_proxima_accion", a.fecha_proxima_accion.as_deref())?;
        if accion.is_some() && fecha_accion.is_none() {
            return Err("Pon una fecha para la próxima acción (fecha_proxima_accion).".into());
        }
        let datos = p![
            &nombre,
            a.sector.unwrap_or(Sector::Otro).valor(),
            texto("zona", a.zona.as_deref(), MAX_NOMBRE)?,
            texto("persona_contacto", a.persona_contacto.as_deref(), MAX_NOMBRE)?,
            tel.clone(),
            correo,
            instagram(a.instagram.as_deref())?,
            texto("web_actual", a.web_actual.as_deref(), MAX_NOMBRE)?,
            texto("problema_detectado", a.problema_detectado.as_deref(), MAX_TEXTO)?,
            a.origen.unwrap_or(Origen::Otro).valor(),
            a.estado.unwrap_or(EstadoCliente::PorContactar).valor(),
            valor,
            accion,
            fecha_accion,
            texto("notas", a.notas.as_deref(), MAX_NOTAS)?,
        ];
        if !a.forzar {
            let parecidos = self.parecidos(&nombre, tel.as_deref(), 0).await?;
            if !parecidos.is_empty() {
                return Err(format!(
                    "No lo he creado: ya hay clientes parecidos: {}. Si es el mismo, usa actualizar_cliente o registrar_interaccion con su id. Si de verdad es otro negocio, vuelve a crearlo con forzar = true.",
                    parecidos.join(", ")
                ));
            }
        }
        let ahora = self.ahora().await?;
        let mut tx = self.transaccion().await?;
        let id = ejecutar(
            &mut *tx,
            "INSERT INTO clientes (nombre_negocio, sector, zona, persona_contacto, telefono, email, instagram, web_actual,
                                   problema_detectado, origen, estado, valor_estimado_cent, proxima_accion, fecha_proxima_accion, notas)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            datos,
        )
        .await?;
        self.anotar(&mut tx, &ahora, "crear_cliente", &format!("Cliente nuevo: {nombre}")).await?;
        tx.commit().await.map_err(error_db)?;
        Ok(json!({ "creado": true, "id": id, "nombre_negocio": nombre }))
    }

    pub async fn actualizar_cliente(&self, a: ActualizarCliente) -> Res<Value> {
        self.permisos().await?;
        let actual = fila(&self.pool, "SELECT * FROM clientes WHERE id = ?", p![a.id])
            .await?
            .ok_or_else(|| format!("No hay ningún cliente con id {}.", a.id))?;
        // Campo a campo: lo que no se envía se queda como está; "" lo borra.
        let mut cambios: Vec<(&str, P)> = vec![];
        if let Some(n) = &a.nombre_negocio {
            cambios.push(("nombre_negocio", obligatorio("nombre_negocio", n, MAX_NOMBRE)?.into()));
        }
        if let Some(s) = a.sector {
            cambios.push(("sector", s.valor().into()));
        }
        if let Some(o) = a.origen {
            cambios.push(("origen", o.valor().into()));
        }
        if let Some(e) = a.estado {
            cambios.push(("estado", e.valor().into()));
        }
        for (campo, v, max) in [
            ("zona", &a.zona, MAX_NOMBRE),
            ("persona_contacto", &a.persona_contacto, MAX_NOMBRE),
            ("web_actual", &a.web_actual, MAX_NOMBRE),
            ("problema_detectado", &a.problema_detectado, MAX_TEXTO),
            ("proxima_accion", &a.proxima_accion, MAX_TEXTO),
            ("notas", &a.notas, MAX_NOTAS),
        ] {
            if let Some(v) = v {
                cambios.push((campo, texto(campo, Some(v), max)?.into()));
            }
        }
        if a.telefono.is_some() {
            cambios.push(("telefono", telefono(a.telefono.as_deref())?.into()));
        }
        if a.email.is_some() {
            cambios.push(("email", email(a.email.as_deref())?.into()));
        }
        if a.instagram.is_some() {
            cambios.push(("instagram", instagram(a.instagram.as_deref())?.into()));
        }
        if a.fecha_proxima_accion.is_some() {
            cambios.push(("fecha_proxima_accion", fecha("fecha_proxima_accion", a.fecha_proxima_accion.as_deref())?.into()));
        }
        if let Some(v) = a.valor_estimado {
            cambios.push(("valor_estimado_cent", importe("valor_estimado", v)?.into()));
        }
        if let Some(ar) = a.archivado {
            cambios.push(("archivado", i64::from(ar).into()));
        }
        if cambios.is_empty() {
            return Err("No has indicado nada que cambiar.".into());
        }
        // Misma regla que la ficha: una próxima acción necesita fecha.
        let valor_final = |campo: &str| -> bool {
            match cambios.iter().find(|(c, _)| *c == campo) {
                Some((_, v)) => !matches!(v, P::N),
                None => actual.get(campo).is_some(),
            }
        };
        if valor_final("proxima_accion") && !valor_final("fecha_proxima_accion") {
            return Err("Pon una fecha para la próxima acción (fecha_proxima_accion).".into());
        }
        let campos: Vec<&str> = cambios.iter().map(|(c, _)| *c).collect();
        let sets = campos.iter().map(|c| format!("{c} = ?")).collect::<Vec<_>>().join(", ");
        let mut ps: Vec<P> = cambios.into_iter().map(|(_, v)| v).collect();
        ps.push(a.id.into());
        let nombre = texto_de(&actual, "nombre_negocio");
        let ahora = self.ahora().await?;
        let mut tx = self.transaccion().await?;
        ejecutar(&mut *tx, &format!("UPDATE clientes SET {sets}, actualizado_en = datetime('now', 'localtime') WHERE id = ?"), ps).await?;
        let legibles = campos.iter().map(|c| c.replace("_cent", "").replace('_', " ")).collect::<Vec<_>>().join(", ");
        self.anotar(&mut tx, &ahora, "actualizar_cliente", &format!("{nombre}: {legibles}")).await?;
        tx.commit().await.map_err(error_db)?;
        Ok(json!({ "actualizado": true, "id": a.id, "campos": campos }))
    }

    pub async fn registrar_interaccion(&self, a: RegistrarInteraccion) -> Res<Value> {
        self.permisos().await?;
        let tipo = a.tipo.ok_or("Indica el tipo: visita, llamada, whatsapp, email, demo o reunion.")?;
        let hoy = self.hoy().await?;
        let ahora = self.ahora().await?;
        let fecha_hora = match a.fecha.as_deref().map(str::trim).filter(|f| !f.is_empty()) {
            None => ahora.clone(),
            Some(f) => {
                let (dia, hora) = f.split_once([' ', 'T']).unwrap_or((f, &ahora[11..16]));
                let hora = hora.get(..5).unwrap_or(hora);
                let hora_valida = hora.len() == 5
                    && hora.as_bytes()[2] == b':'
                    && hora[..2].parse::<u32>().is_ok_and(|h| h < 24)
                    && hora[3..].parse::<u32>().is_ok_and(|m| m < 60);
                if reglas::parse_fecha(dia).is_none() || !hora_valida {
                    return Err(format!("«fecha»: «{f}» no es válida. Usa aaaa-mm-dd o aaaa-mm-dd hh:mm."));
                }
                if dia > hoy.as_str() {
                    return Err("La fecha de un contacto no puede ser futura. Para algo que hay que hacer, usa proxima_accion o crear_tarea.".into());
                }
                format!("{dia} {hora}")
            }
        };
        let resumen = texto("resumen", a.resumen.as_deref(), MAX_TEXTO)?;
        let resultado = texto("resultado", a.resultado.as_deref(), MAX_TEXTO)?;
        let accion = texto("proxima_accion", a.proxima_accion.as_deref(), MAX_TEXTO)?;
        let fecha_accion = fecha("fecha_proxima_accion", a.fecha_proxima_accion.as_deref())?;
        if accion.is_some() && fecha_accion.is_none() {
            return Err("Pon una fecha para la próxima acción (fecha_proxima_accion).".into());
        }

        let mut tx = self.transaccion().await?;
        let cliente = fila(&mut *tx, "SELECT nombre_negocio, estado FROM clientes WHERE id = ?", p![a.cliente_id])
            .await?
            .ok_or_else(|| format!("No hay ningún cliente con id {}. Búscalo con buscar o créalo con crear_cliente.", a.cliente_id))?;
        let antes = texto_de(&cliente, "estado");
        // Como la app: la interacción guarda el estado ANTERIOR (para el Panel).
        let id = ejecutar(
            &mut *tx,
            "INSERT INTO interacciones (cliente_id, fecha, tipo, resumen, resultado, estado_cliente) VALUES (?, ?, ?, ?, ?, ?)",
            p![a.cliente_id, &fecha_hora, tipo.valor(), resumen, resultado, &antes],
        )
        .await?;
        let despues = match a.nuevo_estado {
            Some(e) => e.valor().to_string(),
            None if a.pasar_a_contactado.unwrap_or(true) && antes == "por_contactar" => "contactado".into(),
            None => antes.clone(),
        };
        let mut sets = String::from("estado = ?, actualizado_en = datetime('now', 'localtime')");
        let mut ps = p![&despues];
        if accion.is_some() || fecha_accion.is_some() {
            sets.push_str(", proxima_accion = ?, fecha_proxima_accion = ?");
            ps.extend(p![accion.clone(), fecha_accion.clone()]);
        }
        ps.push(a.cliente_id.into());
        ejecutar(&mut *tx, &format!("UPDATE clientes SET {sets} WHERE id = ?"), ps).await?;
        let nombre = texto_de(&cliente, "nombre_negocio");
        let mut resumen_registro = format!("{} con {nombre} ({})", etiqueta_tipo(tipo.valor()), reglas::formato_fecha(&fecha_hora));
        if despues != antes {
            resumen_registro.push_str(&format!("; estado: {} → {}", etiqueta_estado(&antes), etiqueta_estado(&despues)));
        }
        self.anotar(&mut tx, &ahora, "registrar_interaccion", &resumen_registro).await?;
        tx.commit().await.map_err(error_db)?;
        Ok(json!({
            "registrada": true, "id": id, "cliente": nombre, "fecha": fecha_hora,
            "estado_antes": antes, "estado_ahora": despues,
            "proxima_accion": accion, "fecha_proxima_accion": fecha_accion,
        }))
    }

    async fn proyecto_para_tarea(&self, id: Option<i64>) -> Res<Value> {
        let Some(id) = id else {
            let abiertos = filas(&self.pool, "SELECT id, nombre FROM proyectos WHERE estado <> 'terminado' ORDER BY nombre COLLATE NOCASE LIMIT 30", p![]).await?;
            let lista = abiertos.iter().map(|p| format!("{} «{}»", entero_de(p, "id"), texto_de(p, "nombre"))).collect::<Vec<_>>().join(", ");
            return Err(if lista.is_empty() {
                "Cada tarea va en un proyecto y no hay ninguno abierto. Crea uno con crear_proyecto.".into()
            } else {
                format!("Cada tarea va en un proyecto: indica proyecto_id. Proyectos abiertos: {lista}. O crea uno con crear_proyecto.")
            });
        };
        let p = self.existe("proyectos", id).await?;
        if texto_de(&p, "estado") == "terminado" {
            return Err(format!("El proyecto «{}» está terminado. Elige otro o cámbialo de estado en la app.", texto_de(&p, "nombre")));
        }
        Ok(p)
    }

    pub async fn crear_tarea(&self, a: CrearTarea) -> Res<Value> {
        self.permisos().await?;
        let titulo = obligatorio("titulo", &a.titulo, MAX_NOMBRE)?;
        let descripcion = texto("descripcion", a.descripcion.as_deref(), MAX_TEXTO)?;
        let limite = fecha("fecha_limite", a.fecha_limite.as_deref())?;
        // Como el formulario: al poner fecha, el mes es el de esa fecha.
        let mes = mes(a.mes.as_deref())?.or_else(|| limite.as_ref().map(|f| f[..7].to_string()));
        let proyecto = self.proyecto_para_tarea(a.proyecto_id).await?;
        if let Some(c) = a.cliente_id {
            self.existe("clientes", c).await?;
        }
        let estado = a.estado.unwrap_or(EstadoTarea::Pendiente).valor();
        let ahora = self.ahora().await?;
        let mut tx = self.transaccion().await?;
        let id = ejecutar(
            &mut *tx,
            "INSERT INTO tareas (proyecto_id, cliente_id, titulo, descripcion, mes, fecha_limite, prioridad, estado, orden, creado_en, completada_en)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, (SELECT COALESCE(MAX(orden), -1) + 1 FROM tareas WHERE estado = ?8),
                     datetime('now', 'localtime'), CASE WHEN ?8 = 'hecha' THEN datetime('now', 'localtime') END)",
            p![
                entero_de(&proyecto, "id"),
                a.cliente_id,
                &titulo,
                descripcion,
                mes.clone(),
                limite.clone(),
                a.prioridad.unwrap_or(Prioridad::Media).valor(),
                estado
            ],
        )
        .await?;
        let cuando = limite.as_deref().map(|f| format!(" para el {}", reglas::formato_fecha(f))).unwrap_or_default();
        self.anotar(&mut tx, &ahora, "crear_tarea", &format!("Tarea: {titulo}{cuando} [{}]", texto_de(&proyecto, "nombre"))).await?;
        tx.commit().await.map_err(error_db)?;
        Ok(json!({ "creada": true, "id": id, "titulo": titulo, "proyecto": texto_de(&proyecto, "nombre"), "fecha_limite": limite, "mes": mes, "estado": estado }))
    }

    pub async fn actualizar_tarea(&self, a: ActualizarTarea) -> Res<Value> {
        self.permisos().await?;
        let t = self.existe("tareas", a.id).await?;
        let titulo = match &a.titulo {
            Some(x) => obligatorio("titulo", x, MAX_NOMBRE)?,
            None => texto_de(&t, "titulo"),
        };
        let proyecto_id = match a.proyecto_id {
            Some(id) if id != entero_de(&t, "proyecto_id") => entero_de(&self.proyecto_para_tarea(Some(id)).await?, "id"),
            _ => entero_de(&t, "proyecto_id"),
        };
        let cliente_id = match a.cliente_id {
            Some(0) => None,
            Some(id) => Some(entero_de(&self.existe("clientes", id).await?, "id")),
            None => t.get("cliente_id").and_then(Value::as_i64),
        };
        let descripcion = match &a.descripcion {
            Some(d) => texto("descripcion", Some(d), MAX_TEXTO)?,
            None => t.get("descripcion").and_then(Value::as_str).map(String::from),
        };
        let limite = match &a.fecha_limite {
            Some(f) => fecha("fecha_limite", Some(f))?,
            None => t.get("fecha_limite").and_then(Value::as_str).map(String::from),
        };
        let mes = match (&a.mes, &a.fecha_limite, &limite) {
            (Some(m), _, _) => mes(Some(m))?,
            (None, Some(_), Some(f)) => Some(f[..7].to_string()),
            _ => t.get("mes").and_then(Value::as_str).map(String::from),
        };
        let prioridad = a.prioridad.map_or_else(|| texto_de(&t, "prioridad"), |p| p.valor().into());
        let estado = a.estado.map_or_else(|| texto_de(&t, "estado"), |e| e.valor().into());
        let ahora = self.ahora().await?;
        let mut tx = self.transaccion().await?;
        // Mismo SQL que `actualizarTarea` de la app: al cambiar de columna va al final y
        // `completada_en` se fija al pasar a hecha (y se borra al salir).
        ejecutar(
            &mut *tx,
            "UPDATE tareas SET proyecto_id = ?1, cliente_id = ?2, titulo = ?3, descripcion = ?4, mes = ?5, fecha_limite = ?6, prioridad = ?7,
               orden = CASE WHEN estado = ?8 THEN orden ELSE (SELECT COALESCE(MAX(orden), -1) + 1 FROM tareas WHERE estado = ?8) END,
               estado = ?8,
               completada_en = CASE WHEN ?8 = 'hecha' THEN COALESCE(completada_en, datetime('now', 'localtime')) ELSE NULL END
             WHERE id = ?9",
            p![proyecto_id, cliente_id, &titulo, descripcion, mes, limite, &prioridad, &estado, a.id],
        )
        .await?;
        let que = if estado == "hecha" && texto_de(&t, "estado") != "hecha" { "marcada como hecha".to_string() } else { "cambiada".into() };
        self.anotar(&mut tx, &ahora, "actualizar_tarea", &format!("Tarea {que}: {titulo}")).await?;
        tx.commit().await.map_err(error_db)?;
        Ok(json!({ "actualizada": true, "id": a.id, "titulo": titulo, "estado": estado }))
    }

    pub async fn crear_proyecto(&self, a: CrearProyecto) -> Res<Value> {
        self.permisos().await?;
        let nombre = obligatorio("nombre", &a.nombre, MAX_NOMBRE)?;
        let inicio = fecha("fecha_inicio", a.fecha_inicio.as_deref())?;
        let entrega = fecha("fecha_entrega", a.fecha_entrega.as_deref())?;
        if let (Some(i), Some(e)) = (&inicio, &entrega)
            && e < i
        {
            return Err("La fecha de entrega es anterior a la de inicio.".into());
        }
        if let Some(c) = a.cliente_id {
            self.existe("clientes", c).await?;
        }
        // Sin distinguir tildes ni mayúsculas (COLLATE NOCASE no sabe de «Ñ» ni de «Á»).
        let clave = reglas::normalizar_texto(&nombre);
        let todos = filas(&self.pool, "SELECT id, nombre FROM proyectos", p![]).await?;
        if let Some(p) = todos.iter().find(|p| reglas::normalizar_texto(&texto_de(p, "nombre")) == clave) {
            return Err(format!("Ya existe un proyecto llamado «{}» (id {}).", texto_de(p, "nombre"), entero_de(p, "id")));
        }
        let ahora = self.ahora().await?;
        let mut tx = self.transaccion().await?;
        let cuantos = numero(&mut *tx, "SELECT COUNT(*) FROM proyectos", p![]).await?;
        let color = COLORES_PROYECTO[(cuantos as usize) % COLORES_PROYECTO.len()];
        let id = ejecutar(
            &mut *tx,
            "INSERT INTO proyectos (nombre, cliente_id, estado, color, tipo, descripcion, fecha_inicio, fecha_entrega, etiquetas, creado_en, actualizado_en)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, '[]', ?9, ?9)",
            p![
                &nombre,
                a.cliente_id,
                a.estado.unwrap_or(EstadoProyecto::Activo).valor(),
                color,
                texto("tipo", a.tipo.as_deref(), MAX_NOMBRE)?,
                texto("descripcion", a.descripcion.as_deref(), MAX_TEXTO)?,
                inicio,
                entrega,
                &ahora
            ],
        )
        .await?;
        self.anotar(&mut tx, &ahora, "crear_proyecto", &format!("Proyecto nuevo: {nombre}")).await?;
        tx.commit().await.map_err(error_db)?;
        Ok(json!({ "creado": true, "id": id, "nombre": nombre, "nota": "Sin carpeta: se crea o vincula desde la app si hace falta." }))
    }

    pub async fn crear_presupuesto(&self, a: CrearPresupuesto) -> Res<Value> {
        self.permisos().await?;
        let hoy = self.hoy().await?;
        let fecha = fecha("fecha", a.fecha.as_deref())?.unwrap_or(hoy);
        let cliente = self.existe("clientes", a.cliente_id).await?;
        if let Some(p) = a.proyecto_id {
            self.existe("proyectos", p).await?;
        }
        if a.lineas.is_empty() {
            return Err("Añade al menos una línea (un servicio del catálogo o un concepto con precio).".into());
        }
        if a.lineas.len() > MAX_LINEAS {
            return Err(format!("Demasiadas líneas: como mucho {MAX_LINEAS}."));
        }
        let mut lineas: Vec<(Option<i64>, Linea)> = vec![];
        for (i, l) in a.lineas.iter().enumerate() {
            let n = i + 1;
            let servicio = match l.servicio_id {
                Some(id) => Some(
                    fila(&self.pool, "SELECT id, nombre, descripcion, precio_base_cent, tipo FROM servicios WHERE id = ?", p![id])
                        .await?
                        .ok_or_else(|| format!("Línea {n}: no hay ningún servicio con id {id}. Míralos con catalogo."))?,
                ),
                None => None,
            };
            // Como el editor: del catálogo, el concepto es «nombre: descripción».
            let concepto = match (texto(&format!("lineas[{n}].concepto"), l.concepto.as_deref(), MAX_TEXTO)?, &servicio) {
                (Some(c), _) => c,
                (None, Some(s)) => match s.get("descripcion").and_then(Value::as_str) {
                    Some(d) => format!("{}: {d}", texto_de(s, "nombre")),
                    None => texto_de(s, "nombre"),
                },
                (None, None) => return Err(format!("Línea {n}: falta el concepto (o un servicio_id del catálogo).")),
            };
            let precio = match (l.precio, &servicio) {
                (Some(e), _) => importe(&format!("lineas[{n}].precio"), e)?,
                (None, Some(s)) => entero_de(s, "precio_base_cent"),
                (None, None) => return Err(format!("Línea {n}: falta el precio en euros (o un servicio_id del catálogo).")),
            };
            let tipo = match (l.tipo, &servicio) {
                (Some(t), _) => t.valor().to_string(),
                (None, Some(s)) => texto_de(s, "tipo"),
                (None, None) => "unico".into(),
            };
            let linea = Linea { concepto, cantidad: l.cantidad.unwrap_or(1.0), precio_unitario_cent: precio, descuento_pct: l.descuento_pct.unwrap_or(0.0), tipo };
            if let Some(e) = reglas::validar_linea(&linea) {
                return Err(format!("Línea {n}: {e}"));
            }
            if linea.cantidad > 1_000_000.0 {
                return Err(format!("Línea {n}: la cantidad es demasiado grande."));
            }
            lineas.push((servicio.as_ref().map(|s| entero_de(s, "id")), linea));
        }
        let notas = texto("notas", a.notas.as_deref(), MAX_NOTAS)?;
        let condiciones_dadas = texto("condiciones", a.condiciones.as_deref(), MAX_TEXTO)?;

        let ahora = self.ahora().await?;
        let mut tx = self.transaccion().await?;
        // Por defecto, lo mismo que pone el editor: los valores del último presupuesto.
        let ultimo = fila(&mut *tx, "SELECT condiciones, retencion_pct, validez_dias FROM presupuestos ORDER BY id DESC LIMIT 1", p![]).await?;
        let validez = a.validez_dias.or_else(|| ultimo.as_ref().map(|u| entero_de(u, "validez_dias"))).unwrap_or(30);
        if !(0..=3650).contains(&validez) {
            return Err("Días de validez no válidos (de 0 a 3650).".into());
        }
        let retencion = a.retencion_pct.or_else(|| ultimo.as_ref().and_then(|u| u["retencion_pct"].as_f64())).unwrap_or(0.0);
        if !reglas::RETENCIONES.contains(&retencion) {
            return Err("Retención no válida: 0, 7 o 15.".into());
        }
        let condiciones = match (condiciones_dadas, &ultimo) {
            (Some(c), _) => Some(c),
            (None, Some(u)) => u.get("condiciones").and_then(Value::as_str).map(String::from),
            (None, None) => Some(CONDICIONES_INICIALES.into()),
        };
        let anio: i32 = fecha[..4].parse().map_err(|_| "Fecha no válida.")?;
        let usados = textos(&mut *tx, "SELECT numero FROM presupuestos", p![]).await?;
        let numero = reglas::siguiente_numero(usados.iter().map(String::as_str), 'P', anio);
        let id = ejecutar(
            &mut *tx,
            "INSERT INTO presupuestos (numero, cliente_id, fecha, validez_dias, estado, retencion_pct, notas, condiciones, creado_en, proyecto_id)
             VALUES (?, ?, ?, ?, 'borrador', ?, ?, ?, ?, ?)",
            p![&numero, a.cliente_id, &fecha, validez, retencion, notas.clone(), condiciones.clone(), &ahora, a.proyecto_id],
        )
        .await?;
        for (orden, (servicio_id, l)) in lineas.iter().enumerate() {
            ejecutar(
                &mut *tx,
                "INSERT INTO presupuesto_lineas (presupuesto_id, servicio_id, concepto, cantidad, precio_unitario_cent, descuento_pct, tipo, orden)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                p![id, *servicio_id, &l.concepto, l.cantidad, l.precio_unitario_cent, l.descuento_pct, &l.tipo, orden as i64],
            )
            .await?;
        }
        let solo: Vec<Linea> = lineas.into_iter().map(|(_, l)| l).collect();
        let totales = totales_json(&solo, retencion, reglas::IVA_GENERAL);
        let cliente_nombre = texto_de(&cliente, "nombre");
        self.anotar(&mut tx, &ahora, "crear_presupuesto", &format!("Presupuesto {numero} (borrador) para {cliente_nombre}")).await?;
        tx.commit().await.map_err(error_db)?;
        Ok(json!({
            "creado": true, "id": id, "numero": numero, "estado": "borrador", "cliente": cliente_nombre, "fecha": fecha,
            "validez_dias": validez, "retencion_pct": retencion, "condiciones": condiciones, "notas": notas, "totales": totales,
            "nota": "Está en borrador: revísalo y envíalo desde la app (Presupuestos).",
        }))
    }
}

/// Etiquetas de la app (`TIPOS_INTERACCION` y `ESTADOS_CLIENTE` en `src/types`).
fn etiqueta_tipo(t: &str) -> &'static str {
    match t {
        "visita" => "Visita",
        "llamada" => "Llamada",
        "whatsapp" => "WhatsApp",
        "email" => "Email",
        "demo" => "Demo",
        _ => "Reunión",
    }
}

fn etiqueta_estado(e: &str) -> &'static str {
    match e {
        "por_contactar" => "Por contactar",
        "contactado" => "Contactado",
        "respondio" => "Respondió",
        "demo_reunion" => "Demo/Reunión",
        "presupuesto_enviado" => "Presupuesto enviado",
        "ganado" => "Ganado",
        _ => "Perdido",
    }
}

fn nombre_mes(mes: &str) -> String {
    const MESES: [&str; 12] =
        ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    let m: usize = mes[5..7].parse().unwrap_or(1);
    format!("{} {}", MESES[(m - 1).min(11)], &mes[..4])
}

fn siguiente_mes(mes: &str) -> String {
    let (a, m): (i32, u32) = (mes[..4].parse().unwrap_or(2000), mes[5..7].parse().unwrap_or(1));
    if m == 12 { format!("{:04}-01", a + 1) } else { format!("{a:04}-{:02}", m + 1) }
}
