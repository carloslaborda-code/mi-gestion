//! Reglas de la app que también necesita el servidor de Claude. Son copia de las
//! de TypeScript (`src/lib/numeracion.ts`, `src/lib/validacion.ts`,
//! `src/features/presupuestos/calculos.ts`, `src/lib/fechas.ts`) y se prueban
//! con los mismos casos que Vitest, para que no se separen.

// ---------------------------------------------------------------- numeración

/// Lee "P-2027-042" → ('P', 2027, 42).
pub fn parse_numero(numero: &str) -> Option<(char, i32, u32)> {
    let mut partes = numero.splitn(3, '-');
    let serie = partes.next()?;
    let anio = partes.next()?;
    let n = partes.next()?;
    let mut letras = serie.chars();
    let letra = letras.next().filter(|c| c.is_ascii_uppercase())?;
    let solo_digitos = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit());
    if letras.next().is_some() || anio.len() != 4 || !solo_digitos(anio) || n.len() < 3 || !solo_digitos(n) {
        return None;
    }
    Some((letra, anio.parse().ok()?, n.parse().ok()?))
}

pub fn format_numero(serie: char, anio: i32, n: u32) -> String {
    format!("{serie}-{anio}-{n:03}")
}

/// Siguiente número de la serie para el año: el mayor usado + 1, sin huecos.
pub fn siguiente_numero<'a>(usados: impl IntoIterator<Item = &'a str>, serie: char, anio: i32) -> String {
    let max = usados
        .into_iter()
        .filter_map(parse_numero)
        .filter(|&(s, a, _)| s == serie && a == anio)
        .map(|(_, _, n)| n)
        .max()
        .unwrap_or(0);
    format_numero(serie, anio, max + 1)
}

// ---------------------------------------------------------------- importes

/// Redondeo a céntimos, «half up» y sin errores de coma flotante (1,005 → 1,01).
pub fn redondear(cent: f64) -> i64 {
    (cent.signum() * (cent.abs() + 1e-9).round()) as i64
}

/// Euros con decimales → céntimos (1234.56 → 123456).
pub fn euros_a_centimos(euros: f64) -> i64 {
    ((euros + euros.signum() * f64::EPSILON * euros.abs()) * 100.0).round() as i64
}

/// Céntimos → euros para responder a Claude (123456 → 1234.56).
pub fn euros(cent: i64) -> f64 {
    cent as f64 / 100.0
}

pub const IVA_GENERAL: f64 = 21.0;
pub const RETENCIONES: [f64; 3] = [0.0, 7.0, 15.0];

#[derive(Clone, Debug, PartialEq)]
pub struct Linea {
    pub concepto: String,
    pub cantidad: f64,
    pub precio_unitario_cent: i64,
    pub descuento_pct: f64,
    /// "unico" o "mensual".
    pub tipo: String,
}

pub fn importe_linea(cantidad: f64, precio_unitario_cent: i64, descuento_pct: f64) -> i64 {
    redondear(cantidad * precio_unitario_cent as f64 * (100.0 - descuento_pct) / 100.0)
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Totales {
    pub base_cent: i64,
    pub iva_cent: i64,
    pub retencion_cent: i64,
    pub total_cent: i64,
}

pub fn totales_de_base(base_cent: i64, retencion_pct: f64, iva_pct: f64) -> Totales {
    let iva_cent = redondear(base_cent as f64 * iva_pct / 100.0);
    let retencion_cent = redondear(base_cent as f64 * retencion_pct / 100.0);
    Totales { base_cent, iva_cent, retencion_cent, total_cent: base_cent + iva_cent - retencion_cent }
}

/// Totales de las líneas de un tipo ("unico" o "mensual"), por separado.
pub fn totales_de(lineas: &[Linea], tipo: &str, retencion_pct: f64, iva_pct: f64) -> Totales {
    let base = lineas
        .iter()
        .filter(|l| l.tipo == tipo)
        .map(|l| importe_linea(l.cantidad, l.precio_unitario_cent, l.descuento_pct))
        .sum();
    totales_de_base(base, retencion_pct, iva_pct)
}

/// Mismo mensaje que `validarLinea` de la app.
pub fn validar_linea(l: &Linea) -> Option<&'static str> {
    if l.concepto.trim().is_empty() {
        Some("Falta el concepto.")
    } else if !l.cantidad.is_finite() || l.cantidad <= 0.0 {
        Some("La cantidad debe ser mayor que 0.")
    } else if l.precio_unitario_cent < 0 {
        Some("Precio no válido.")
    } else if !l.descuento_pct.is_finite() || !(0.0..=100.0).contains(&l.descuento_pct) {
        Some("El descuento va de 0 a 100 %.")
    } else {
        None
    }
}

// ---------------------------------------------------------------- contacto

/// Normaliza un teléfono español a sus 9 cifras, o `None` si no lo es.
pub fn normalizar_telefono(telefono: &str) -> Option<String> {
    let mut d: String = telefono.chars().filter(|c| !matches!(c, ' ' | '.' | '-' | '(' | ')' | '/') && !c.is_whitespace()).collect();
    if let Some(r) = d.strip_prefix('+') {
        d = r.to_string();
    }
    if d.is_empty() || !d.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    if let Some(r) = d.strip_prefix("0034") {
        d = r.to_string();
    } else if d.len() == 11 && d.starts_with("34") {
        d = d[2..].to_string();
    }
    (d.len() == 9 && matches!(d.as_bytes()[0], b'6'..=b'9')).then_some(d)
}

/// Igual que la expresión de la app: `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$`.
pub fn es_email_valido(email: &str) -> bool {
    let e = email.trim();
    if e.chars().any(char::is_whitespace) {
        return false;
    }
    let Some((usuario, dominio)) = e.split_once('@') else { return false };
    if usuario.is_empty() || dominio.contains('@') {
        return false;
    }
    // Algún punto que deje al menos un carácter antes y dos después.
    dominio.char_indices().any(|(i, c)| c == '.' && i > 0 && dominio[i + 1..].chars().count() >= 2)
}

/// Minúsculas y sin tildes, para comparar y buscar.
pub fn normalizar_texto(texto: &str) -> String {
    texto
        .trim()
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'ä' | 'â' | 'Á' | 'À' | 'Ä' | 'Â' => 'a',
            'é' | 'è' | 'ë' | 'ê' | 'É' | 'È' | 'Ë' | 'Ê' => 'e',
            'í' | 'ì' | 'ï' | 'î' | 'Í' | 'Ì' | 'Ï' | 'Î' => 'i',
            'ó' | 'ò' | 'ö' | 'ô' | 'Ó' | 'Ò' | 'Ö' | 'Ô' => 'o',
            'ú' | 'ù' | 'ü' | 'û' | 'Ú' | 'Ù' | 'Ü' | 'Û' => 'u',
            'ñ' | 'Ñ' => 'n',
            'ç' | 'Ç' => 'c',
            c => c,
        })
        .flat_map(char::to_lowercase)
        .collect()
}

// ---------------------------------------------------------------- fechas

/// "aaaa-mm-dd" de un día que existe.
pub fn parse_fecha(s: &str) -> Option<(i32, u32, u32)> {
    let b = s.as_bytes();
    if b.len() != 10 || b[4] != b'-' || b[7] != b'-' {
        return None;
    }
    let anio: i32 = s[0..4].parse().ok()?;
    let mes: u32 = s[5..7].parse().ok()?;
    let dia: u32 = s[8..10].parse().ok()?;
    if !s[0..4].bytes().chain(s[5..7].bytes()).chain(s[8..10].bytes()).all(|c| c.is_ascii_digit()) {
        return None;
    }
    (anio >= 1900 && (1..=12).contains(&mes) && dia >= 1 && dia <= dias_del_mes(anio, mes)).then_some((anio, mes, dia))
}

pub fn es_mes_valido(s: &str) -> bool {
    s.len() == 7 && parse_fecha(&format!("{s}-01")).is_some()
}

fn bisiesto(a: i32) -> bool {
    (a % 4 == 0 && a % 100 != 0) || a % 400 == 0
}

pub fn dias_del_mes(anio: i32, mes: u32) -> u32 {
    match mes {
        2 if bisiesto(anio) => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}

/// Días desde el 1970-01-01 (algoritmo de Howard Hinnant).
fn a_dias(anio: i32, mes: u32, dia: u32) -> i64 {
    let y = i64::from(anio) - i64::from(mes <= 2);
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let m = i64::from(mes);
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + i64::from(dia) - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn de_dias(z: i64) -> String {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02}")
}

/// Una fecha guardada que no se entiende cuenta como 1970-01-01: mejor un dato raro que parar el servidor.
fn dias_de(fecha: &str) -> i64 {
    let (a, m, d) = fecha.get(..10).and_then(parse_fecha).unwrap_or((1970, 1, 1));
    a_dias(a, m, d)
}

pub fn sumar_dias(fecha: &str, n: i64) -> String {
    de_dias(dias_de(fecha) + n)
}

pub fn dias_entre(desde: &str, hasta: &str) -> i64 {
    dias_de(hasta) - dias_de(desde)
}

/// Lunes de la semana de `fecha`.
pub fn inicio_semana(fecha: &str) -> String {
    let z = dias_de(fecha);
    // 1970-01-01 fue jueves: 0 = lunes.
    let dia_semana = (z + 3).rem_euclid(7);
    de_dias(z - dia_semana)
}

pub fn fin_semana(fecha: &str) -> String {
    sumar_dias(&inicio_semana(fecha), 6)
}

/// Primer y último día del mes de `fecha`.
pub fn limites_mes(fecha: &str) -> (String, String) {
    let (a, m, _) = fecha.get(..10).and_then(parse_fecha).unwrap_or((1970, 1, 1));
    (format!("{a:04}-{m:02}-01"), format!("{a:04}-{m:02}-{:02}", dias_del_mes(a, m)))
}

/// "2027-01-15" → "15/01/2027".
pub fn formato_fecha(fecha: &str) -> String {
    match fecha.get(..10).and_then(parse_fecha) {
        Some((a, m, d)) => format!("{d:02}/{m:02}/{a:04}"),
        None => fecha.to_string(),
    }
}

/// 123456 → "1.234,56 €".
pub fn formato_euros(cent: i64) -> String {
    let signo = if cent < 0 { "-" } else { "" };
    let c = cent.unsigned_abs();
    let enteros = (c / 100).to_string();
    let mut con_puntos = String::new();
    for (i, ch) in enteros.chars().enumerate() {
        if i > 0 && (enteros.len() - i).is_multiple_of(3) {
            con_puntos.push('.');
        }
        con_puntos.push(ch);
    }
    format!("{signo}{con_puntos},{:02} €", c % 100)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn linea(cantidad: f64, precio: i64, descuento: f64, tipo: &str) -> Linea {
        Linea { concepto: "Web".into(), cantidad, precio_unitario_cent: precio, descuento_pct: descuento, tipo: tipo.into() }
    }

    // Mismos casos que src/lib/numeracion.test.ts
    #[test]
    fn numeracion_correlativa_por_anio() {
        assert_eq!(format_numero('P', 2027, 1), "P-2027-001");
        assert_eq!(format_numero('F', 2027, 1234), "F-2027-1234");
        assert_eq!(parse_numero("P-2027-042"), Some(('P', 2027, 42)));
        assert_eq!(parse_numero("P-27-1"), None);
        assert_eq!(parse_numero("p-2027-001"), None);
        assert_eq!(siguiente_numero([], 'P', 2027), "P-2027-001");
        let usados = ["P-2026-007", "P-2027-001", "P-2027-002", "F-2027-009"];
        assert_eq!(siguiente_numero(usados, 'P', 2027), "P-2027-003");
        assert_eq!(siguiente_numero(usados, 'P', 2026), "P-2026-008");
        assert_eq!(siguiente_numero(usados, 'F', 2027), "F-2027-010");
        assert_eq!(siguiente_numero(usados, 'P', 2028), "P-2028-001");
        assert_eq!(siguiente_numero(["P-2027-999"], 'P', 2027), "P-2027-1000");
    }

    // Mismos casos que src/features/presupuestos/calculos.test.ts
    #[test]
    fn redondeo_e_importes() {
        assert_eq!(redondear(100.5), 101);
        assert_eq!(redondear(100.49), 100);
        assert_eq!(redondear(-100.5), -101);
        assert_eq!(redondear(1.005 * 100.0), 101);
        assert_eq!(importe_linea(2.0, 4500, 0.0), 9000);
        assert_eq!(importe_linea(1.0, 90000, 10.0), 81000);
        assert_eq!(importe_linea(3.0, 3333, 15.0), 8499);
        assert_eq!(importe_linea(1.5, 4555, 0.0), 6833);
        assert_eq!(importe_linea(1.0, 20000, 100.0), 0);
    }

    #[test]
    fn totales() {
        assert_eq!(totales_de_base(90000, 0.0, 21.0), Totales { base_cent: 90000, iva_cent: 18900, retencion_cent: 0, total_cent: 108900 });
        let t = totales_de_base(90000, 15.0, 21.0);
        assert_eq!((t.iva_cent, t.retencion_cent, t.total_cent), (18900, 13500, 95400));
        let t = totales_de_base(4500, 7.0, 21.0);
        assert_eq!((t.iva_cent, t.retencion_cent, t.total_cent), (945, 315, 5130));
        let t = totales_de_base(3333, 15.0, 21.0);
        assert_eq!((t.iva_cent, t.retencion_cent, t.total_cent), (700, 500, 3533));
        let lineas = [
            linea(1.0, 90000, 10.0, "unico"),
            linea(1.0, 20000, 0.0, "unico"),
            linea(1.0, 4500, 0.0, "mensual"),
            linea(1.0, 5900, 0.0, "mensual"),
        ];
        let u = totales_de(&lineas, "unico", 0.0, 21.0);
        assert_eq!((u.base_cent, u.iva_cent, u.total_cent), (101000, 21210, 122210));
        let m = totales_de(&lineas, "mensual", 0.0, 21.0);
        assert_eq!((m.base_cent, m.iva_cent, m.total_cent), (10400, 2184, 12584));
        assert_eq!(totales_de(&[linea(1.0, 1000, 0.0, "unico")], "mensual", 15.0, 21.0).total_cent, 0);
    }

    #[test]
    fn euros_y_centimos() {
        assert_eq!(euros_a_centimos(1234.56), 123456);
        assert_eq!(euros_a_centimos(1.005), 101);
        assert_eq!(euros_a_centimos(0.1 + 0.2), 30);
        assert_eq!(euros(123456), 1234.56);
        assert_eq!(formato_euros(123456), "1.234,56 €");
        assert_eq!(formato_euros(5), "0,05 €");
        assert_eq!(formato_euros(100000000), "1.000.000,00 €");
    }

    #[test]
    fn lineas_invalidas() {
        assert_eq!(validar_linea(&linea(1.0, 100, 0.0, "unico")), None);
        assert_eq!(validar_linea(&Linea { concepto: " ".into(), ..linea(1.0, 100, 0.0, "unico") }), Some("Falta el concepto."));
        assert_eq!(validar_linea(&linea(0.0, 100, 0.0, "unico")), Some("La cantidad debe ser mayor que 0."));
        assert_eq!(validar_linea(&linea(f64::NAN, 100, 0.0, "unico")), Some("La cantidad debe ser mayor que 0."));
        assert_eq!(validar_linea(&linea(1.0, -1, 0.0, "unico")), Some("Precio no válido."));
        assert_eq!(validar_linea(&linea(1.0, 100, 101.0, "unico")), Some("El descuento va de 0 a 100 %."));
    }

    // Mismos casos que src/lib/validacion.test.ts
    #[test]
    fn telefonos() {
        assert_eq!(normalizar_telefono("612 345 678").as_deref(), Some("612345678"));
        assert_eq!(normalizar_telefono("+34 612-34-56-78").as_deref(), Some("612345678"));
        assert_eq!(normalizar_telefono("0034612345678").as_deref(), Some("612345678"));
        assert_eq!(normalizar_telefono("34612345678").as_deref(), Some("612345678"));
        assert_eq!(normalizar_telefono("(965) 12.34.56").as_deref(), Some("965123456"));
        assert_eq!(normalizar_telefono("12345678"), None);
        assert_eq!(normalizar_telefono("512345678"), None);
        assert_eq!(normalizar_telefono("+44 7911 123456"), None);
        assert_eq!(normalizar_telefono("teléfono"), None);
    }

    #[test]
    fn emails_y_textos() {
        assert!(es_email_valido("hola@bar.es"));
        assert!(es_email_valido(" hola@bar.es "));
        assert!(!es_email_valido("hola@bar"));
        assert!(!es_email_valido("hola bar@x.es"));
        assert!(!es_email_valido("hola@bar.e"));
        assert!(!es_email_valido("@bar.es"));
        assert_eq!(normalizar_texto("  Cafetería ÁNGEL "), "cafeteria angel");
        assert_eq!(normalizar_texto("Panadería Ñu"), "panaderia nu");
    }

    #[test]
    fn fechas() {
        assert_eq!(parse_fecha("2027-02-28"), Some((2027, 2, 28)));
        assert_eq!(parse_fecha("2027-02-29"), None);
        assert_eq!(parse_fecha("2028-02-29"), Some((2028, 2, 29)));
        assert_eq!(parse_fecha("2027-13-01"), None);
        assert_eq!(parse_fecha("2027-1-01"), None);
        assert_eq!(parse_fecha("27-01-2027"), None);
        assert_eq!(parse_fecha("2027-04-31"), None);
        assert!(es_mes_valido("2027-12"));
        assert!(!es_mes_valido("2027-13"));
        assert_eq!(sumar_dias("2027-01-31", 1), "2027-02-01");
        assert_eq!(sumar_dias("2027-03-01", -1), "2027-02-28");
        assert_eq!(sumar_dias("2027-12-31 10:00", 1), "2028-01-01");
        assert_eq!(dias_entre("2027-01-01", "2027-03-01"), 59);
        // 2027-01-13 es miércoles.
        assert_eq!(inicio_semana("2027-01-13"), "2027-01-11");
        assert_eq!(fin_semana("2027-01-13"), "2027-01-17");
        assert_eq!(inicio_semana("2027-01-17"), "2027-01-11");
        assert_eq!(inicio_semana("2027-01-11"), "2027-01-11");
        assert_eq!(limites_mes("2028-02-10"), ("2028-02-01".into(), "2028-02-29".into()));
        assert_eq!(formato_fecha("2027-01-05 10:30"), "05/01/2027");
        assert_eq!(formato_fecha("raro"), "raro");
        assert_eq!(sumar_dias("ñ", 1), "1970-01-02");
        assert_eq!(dias_entre("", "2027-01-01"), 20819);
    }
}
