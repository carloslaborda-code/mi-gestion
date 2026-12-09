//! Parámetros de las herramientas. Los comentarios `///` son lo que Claude lee
//! para saber qué poner: claros y en español.
use schemars::JsonSchema;
use serde::Deserialize;

/// Catálogo de valores fijos, con el mismo texto que guarda la app.
macro_rules! valores {
    ($(#[$m:meta])* $nombre:ident { $($v:ident = $s:literal),* $(,)? }) => {
        $(#[$m])*
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, JsonSchema)]
        pub enum $nombre { $(#[serde(rename = $s)] $v),* }
        #[allow(dead_code)]
        impl $nombre {
            pub fn valor(self) -> &'static str {
                match self { $(Self::$v => $s),* }
            }
        }
    };
}

valores!(
    /// Estado del cliente en el embudo de ventas.
    EstadoCliente {
        PorContactar = "por_contactar",
        Contactado = "contactado",
        Respondio = "respondio",
        DemoReunion = "demo_reunion",
        PresupuestoEnviado = "presupuesto_enviado",
        Ganado = "ganado",
        Perdido = "perdido",
    }
);
valores!(
    /// Sector del negocio.
    Sector { Bar = "bar", Restaurante = "restaurante", Comercio = "comercio", ClubNautico = "club_nautico", Otro = "otro" }
);
valores!(
    /// Cómo llegó el cliente.
    Origen {
        GoogleMaps = "google_maps",
        RedCercana = "red_cercana",
        Alianza = "alianza",
        Visita = "visita",
        WebRedes = "web_redes",
        Otro = "otro",
    }
);
valores!(
    /// Tipo de contacto con el cliente.
    TipoInteraccion { Visita = "visita", Llamada = "llamada", Whatsapp = "whatsapp", Email = "email", Demo = "demo", Reunion = "reunion" }
);
valores!(
    /// Prioridad de la tarea.
    Prioridad { Alta = "alta", Media = "media", Baja = "baja" }
);
valores!(
    /// Estado de la tarea. "hecha" la marca como terminada.
    EstadoTarea { Pendiente = "pendiente", EnCurso = "en_curso", Hecha = "hecha" }
);
valores!(
    /// Estado del proyecto.
    EstadoProyecto { Activo = "activo", EnPausa = "en_pausa", Terminado = "terminado" }
);
valores!(
    /// Qué proyectos listar. "abiertos" = activos y en pausa.
    FiltroProyectos { Abiertos = "abiertos", Activo = "activo", EnPausa = "en_pausa", Terminado = "terminado", Todos = "todos" }
);
valores!(
    /// Qué tareas listar. "hoy": para hoy y atrasadas; "semana": hasta el domingo, atrasadas incluidas;
    /// "atrasadas": con la fecha límite pasada; "pendientes": todas las no hechas; "todas": también las hechas.
    CuandoTareas { Hoy = "hoy", Semana = "semana", Atrasadas = "atrasadas", Pendientes = "pendientes", Todas = "todas" }
);
valores!(
    /// Estado del presupuesto.
    EstadoPresupuesto { Borrador = "borrador", Enviado = "enviado", Aceptado = "aceptado", Rechazado = "rechazado", Caducado = "caducado" }
);
valores!(
    /// Qué facturas listar. "sin_cobrar" = pendientes y vencidas.
    FiltroFacturas { SinCobrar = "sin_cobrar", Pendiente = "pendiente", Vencida = "vencida", Cobrada = "cobrada", Borrador = "borrador" }
);
valores!(
    /// Pago único o cuota mensual.
    TipoCobro { Unico = "unico", Mensual = "mensual" }
);

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct Buscar {
    /// Texto a buscar (nombre, contacto, teléfono, número de presupuesto o factura…). Sin distinguir tildes ni mayúsculas.
    pub texto: String,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct Id {
    /// Id numérico (sale en los listados y en buscar).
    pub id: i64,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct ListarClientes {
    pub estado: Option<EstadoCliente>,
    pub sector: Option<Sector>,
    /// Parte del nombre de la zona.
    pub zona: Option<String>,
    /// Solo los que tienen la próxima acción para hoy o atrasada.
    #[serde(default)]
    pub accion_pendiente: bool,
    /// true: solo los archivados. Por defecto, solo los no archivados.
    #[serde(default)]
    pub archivados: bool,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct ListarTareas {
    /// Por defecto "pendientes".
    pub cuando: Option<CuandoTareas>,
    pub proyecto_id: Option<i64>,
    pub cliente_id: Option<i64>,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct ListarProyectos {
    /// Por defecto "abiertos".
    pub estado: Option<FiltroProyectos>,
    pub cliente_id: Option<i64>,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct ListarPresupuestos {
    pub cliente_id: Option<i64>,
    pub estado: Option<EstadoPresupuesto>,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct VerPresupuesto {
    /// Id del presupuesto. O bien su número.
    pub id: Option<i64>,
    /// Número, como "P-2027-004".
    pub numero: Option<String>,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct ListarFacturas {
    pub estado: Option<FiltroFacturas>,
    /// Mes de la fecha de la factura, "aaaa-mm".
    pub mes: Option<String>,
    pub cliente_id: Option<i64>,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct CrearCliente {
    /// Nombre del negocio (obligatorio).
    pub nombre_negocio: String,
    /// Si no se sabe, "otro".
    pub sector: Option<Sector>,
    pub zona: Option<String>,
    pub persona_contacto: Option<String>,
    /// Teléfono español (9 cifras, empieza por 6, 7, 8 o 9). Se admite con espacios o +34.
    pub telefono: Option<String>,
    pub email: Option<String>,
    /// Usuario de Instagram, con o sin @.
    pub instagram: Option<String>,
    pub web_actual: Option<String>,
    /// Qué problema o necesidad tiene el negocio.
    pub problema_detectado: Option<String>,
    /// Si no se sabe, "otro".
    pub origen: Option<Origen>,
    /// Por defecto "por_contactar".
    pub estado: Option<EstadoCliente>,
    /// Valor estimado en euros, con punto decimal (1234.56).
    pub valor_estimado: Option<f64>,
    /// Qué hay que hacer después con este cliente. Si se pone, hace falta fecha_proxima_accion.
    pub proxima_accion: Option<String>,
    /// "aaaa-mm-dd".
    pub fecha_proxima_accion: Option<String>,
    pub notas: Option<String>,
    /// true para crearlo aunque se haya avisado de que ya hay uno parecido.
    #[serde(default)]
    pub forzar: bool,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct ActualizarCliente {
    pub id: i64,
    /// Solo se cambian los campos que se envían. Un texto vacío ("") borra ese campo.
    pub nombre_negocio: Option<String>,
    pub sector: Option<Sector>,
    pub zona: Option<String>,
    pub persona_contacto: Option<String>,
    pub telefono: Option<String>,
    pub email: Option<String>,
    pub instagram: Option<String>,
    pub web_actual: Option<String>,
    pub problema_detectado: Option<String>,
    pub origen: Option<Origen>,
    /// Cambia el estado sin registrar contacto. Si hubo contacto, mejor registrar_interaccion con nuevo_estado.
    pub estado: Option<EstadoCliente>,
    /// Euros, con punto decimal.
    pub valor_estimado: Option<f64>,
    pub proxima_accion: Option<String>,
    /// "aaaa-mm-dd". "" la quita.
    pub fecha_proxima_accion: Option<String>,
    /// Sustituye las notas. Para añadir, envía las anteriores más lo nuevo.
    pub notas: Option<String>,
    /// Archivar (true) o sacar del archivo (false).
    pub archivado: Option<bool>,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct RegistrarInteraccion {
    pub cliente_id: i64,
    pub tipo: Option<TipoInteraccion>,
    /// "aaaa-mm-dd" o "aaaa-mm-dd hh:mm". Por defecto, ahora. No puede ser futura.
    pub fecha: Option<String>,
    /// Qué se habló.
    pub resumen: Option<String>,
    /// En qué quedó.
    pub resultado: Option<String>,
    /// Nuevo estado del cliente tras este contacto, si cambia.
    pub nuevo_estado: Option<EstadoCliente>,
    /// Si el cliente estaba "por_contactar", pasa a "contactado" (como en la app). Por defecto true.
    pub pasar_a_contactado: Option<bool>,
    /// Próximo paso con el cliente, que aparece en el Panel el día indicado.
    pub proxima_accion: Option<String>,
    /// "aaaa-mm-dd".
    pub fecha_proxima_accion: Option<String>,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct CrearTarea {
    pub titulo: String,
    /// Proyecto al que pertenece (obligatorio en la app). Ver listar_proyectos.
    pub proyecto_id: Option<i64>,
    pub cliente_id: Option<i64>,
    pub descripcion: Option<String>,
    /// "aaaa-mm-dd".
    pub fecha_limite: Option<String>,
    /// Mes del plan, "aaaa-mm". Si no se indica, el de la fecha límite.
    pub mes: Option<String>,
    /// Por defecto "media".
    pub prioridad: Option<Prioridad>,
    /// Por defecto "pendiente".
    pub estado: Option<EstadoTarea>,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct ActualizarTarea {
    pub id: i64,
    /// Solo se cambian los campos que se envían. Un texto vacío ("") borra ese campo.
    pub titulo: Option<String>,
    pub proyecto_id: Option<i64>,
    /// 0 para desvincular el cliente.
    pub cliente_id: Option<i64>,
    pub descripcion: Option<String>,
    pub fecha_limite: Option<String>,
    pub mes: Option<String>,
    pub prioridad: Option<Prioridad>,
    pub estado: Option<EstadoTarea>,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct CrearProyecto {
    pub nombre: String,
    pub cliente_id: Option<i64>,
    /// Tipo libre: web, branding, vídeo…
    pub tipo: Option<String>,
    pub descripcion: Option<String>,
    /// "aaaa-mm-dd".
    pub fecha_inicio: Option<String>,
    /// "aaaa-mm-dd".
    pub fecha_entrega: Option<String>,
    /// Por defecto "activo".
    pub estado: Option<EstadoProyecto>,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct LineaNueva {
    /// Servicio del catálogo: rellena concepto, precio y tipo (se pueden cambiar).
    pub servicio_id: Option<i64>,
    /// Obligatorio si no hay servicio_id.
    pub concepto: Option<String>,
    /// Por defecto 1.
    pub cantidad: Option<f64>,
    /// Precio unitario en euros sin IVA, con punto decimal. Obligatorio si no hay servicio_id.
    pub precio: Option<f64>,
    /// De 0 a 100. Por defecto 0.
    pub descuento_pct: Option<f64>,
    /// Por defecto el del servicio, o "unico".
    pub tipo: Option<TipoCobro>,
}

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct CrearPresupuesto {
    pub cliente_id: i64,
    /// "aaaa-mm-dd". Por defecto, hoy. Su año decide la numeración.
    pub fecha: Option<String>,
    /// Por defecto, los del último presupuesto (o 30).
    pub validez_dias: Option<i64>,
    /// Retención de IRPF: 0, 7 o 15. Por defecto, la del último presupuesto.
    pub retencion_pct: Option<f64>,
    pub notas: Option<String>,
    /// Condiciones de pago. Por defecto, las del último presupuesto.
    pub condiciones: Option<String>,
    pub proyecto_id: Option<i64>,
    /// Al menos una línea.
    pub lineas: Vec<LineaNueva>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn los_valores_son_los_de_la_app() {
        let e: EstadoCliente = serde_json::from_str("\"demo_reunion\"").unwrap();
        assert_eq!(e.valor(), "demo_reunion");
        assert!(serde_json::from_str::<EstadoCliente>("\"DemoReunion\"").is_err());
        let esquema = serde_json::to_value(schemars::schema_for!(CrearCliente)).unwrap().to_string();
        assert!(esquema.contains("club_nautico") && esquema.contains("google_maps"));
    }
}
