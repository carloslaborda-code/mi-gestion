-- Migración 1: esquema inicial de Mi Gestión.
-- Convenciones:
--   * Importes en céntimos (INTEGER) para evitar errores de coma flotante.
--   * Fechas en texto ISO 8601 ('2027-01-15' o '2027-01-15T10:30:00').
--   * Booleanos como INTEGER 0/1.
-- Nunca modifiques esta migración una vez publicada: añade una nueva (0002_...).

CREATE TABLE clientes (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre_negocio        TEXT    NOT NULL,
  sector                TEXT    NOT NULL DEFAULT 'otro'
                        CHECK (sector IN ('bar', 'restaurante', 'comercio', 'club_nautico', 'otro')),
  zona                  TEXT,
  persona_contacto      TEXT,
  telefono              TEXT,
  email                 TEXT,
  instagram             TEXT,
  web_actual            TEXT,
  problema_detectado    TEXT,
  origen                TEXT    NOT NULL DEFAULT 'otro'
                        CHECK (origen IN ('google_maps', 'red_cercana', 'alianza', 'visita', 'web_redes', 'otro')),
  estado                TEXT    NOT NULL DEFAULT 'por_contactar'
                        CHECK (estado IN ('por_contactar', 'contactado', 'respondio', 'demo_reunion',
                                          'presupuesto_enviado', 'ganado', 'perdido')),
  valor_estimado_cent   INTEGER NOT NULL DEFAULT 0,
  proxima_accion        TEXT,
  fecha_proxima_accion  TEXT,
  notas                 TEXT,
  archivado             INTEGER NOT NULL DEFAULT 0,
  creado_en             TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  actualizado_en        TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX idx_clientes_estado ON clientes (estado);
CREATE INDEX idx_clientes_proxima ON clientes (fecha_proxima_accion);

CREATE TABLE interacciones (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id  INTEGER NOT NULL REFERENCES clientes (id) ON DELETE CASCADE,
  fecha       TEXT    NOT NULL,
  tipo        TEXT    NOT NULL
              CHECK (tipo IN ('visita', 'llamada', 'whatsapp', 'email', 'demo', 'reunion')),
  resumen     TEXT,
  resultado   TEXT
);
CREATE INDEX idx_interacciones_cliente ON interacciones (cliente_id);
CREATE INDEX idx_interacciones_fecha ON interacciones (fecha);

CREATE TABLE servicios (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre            TEXT    NOT NULL,
  descripcion       TEXT,
  precio_base_cent  INTEGER NOT NULL DEFAULT 0,
  tipo              TEXT    NOT NULL CHECK (tipo IN ('unico', 'mensual')),
  activo            INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE presupuestos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  numero        TEXT    NOT NULL UNIQUE,
  cliente_id    INTEGER NOT NULL REFERENCES clientes (id),
  fecha         TEXT    NOT NULL,
  validez_dias  INTEGER NOT NULL DEFAULT 30,
  estado        TEXT    NOT NULL DEFAULT 'borrador'
                CHECK (estado IN ('borrador', 'enviado', 'aceptado', 'rechazado', 'caducado')),
  retencion_pct REAL    NOT NULL DEFAULT 0 CHECK (retencion_pct IN (0, 7, 15)),
  notas         TEXT,
  condiciones   TEXT
);

CREATE TABLE presupuesto_lineas (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  presupuesto_id        INTEGER NOT NULL REFERENCES presupuestos (id) ON DELETE CASCADE,
  servicio_id           INTEGER REFERENCES servicios (id) ON DELETE SET NULL,
  concepto              TEXT    NOT NULL,
  cantidad              REAL    NOT NULL DEFAULT 1,
  precio_unitario_cent  INTEGER NOT NULL DEFAULT 0,
  descuento_pct         REAL    NOT NULL DEFAULT 0,
  tipo                  TEXT    NOT NULL CHECK (tipo IN ('unico', 'mensual')),
  orden                 INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_lineas_presupuesto ON presupuesto_lineas (presupuesto_id);

CREATE TABLE recurrentes (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id            INTEGER NOT NULL REFERENCES clientes (id),
  concepto              TEXT    NOT NULL,
  importe_mensual_cent  INTEGER NOT NULL,
  dia_cobro             INTEGER NOT NULL DEFAULT 1 CHECK (dia_cobro BETWEEN 1 AND 28),
  fecha_inicio          TEXT    NOT NULL,
  fecha_fin             TEXT,
  activo                INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE facturas (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  numero          TEXT    NOT NULL UNIQUE,
  cliente_id      INTEGER NOT NULL REFERENCES clientes (id),
  presupuesto_id  INTEGER REFERENCES presupuestos (id),
  recurrente_id   INTEGER REFERENCES recurrentes (id),
  fecha           TEXT    NOT NULL,
  concepto        TEXT,
  base_cent       INTEGER NOT NULL DEFAULT 0,
  iva_pct         REAL    NOT NULL DEFAULT 21,
  retencion_pct   REAL    NOT NULL DEFAULT 0 CHECK (retencion_pct IN (0, 7, 15)),
  total_cent      INTEGER NOT NULL DEFAULT 0,
  estado          TEXT    NOT NULL DEFAULT 'pendiente'
                  CHECK (estado IN ('borrador', 'pendiente', 'cobrada', 'vencida')),
  fecha_cobro     TEXT
);
CREATE INDEX idx_facturas_cliente ON facturas (cliente_id);
CREATE INDEX idx_facturas_fecha ON facturas (fecha);

CREATE TABLE proyectos (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre      TEXT    NOT NULL,
  cliente_id  INTEGER REFERENCES clientes (id),
  estado      TEXT    NOT NULL DEFAULT 'activo'
              CHECK (estado IN ('activo', 'en_pausa', 'terminado')),
  color       TEXT    NOT NULL DEFAULT '#6366f1'
);

CREATE TABLE tareas (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id   INTEGER NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  cliente_id    INTEGER REFERENCES clientes (id),
  titulo        TEXT    NOT NULL,
  descripcion   TEXT,
  mes           TEXT,   -- 'aaaa-mm'
  fecha_limite  TEXT,
  prioridad     TEXT    NOT NULL DEFAULT 'media' CHECK (prioridad IN ('alta', 'media', 'baja')),
  estado        TEXT    NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'en_curso', 'hecha')),
  orden         INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_tareas_proyecto ON tareas (proyecto_id);
CREATE INDEX idx_tareas_fecha ON tareas (fecha_limite);

-- Ajustes: una única fila (id = 1).
CREATE TABLE ajustes (
  id                              INTEGER PRIMARY KEY CHECK (id = 1),
  nombre                          TEXT,
  nif                             TEXT,
  direccion                       TEXT,
  email                           TEXT,
  telefono                        TEXT,
  logo                            TEXT,   -- imagen en data URL
  iban                            TEXT,
  texto_pie_presupuesto           TEXT,
  objetivo_contactos_semana       INTEGER NOT NULL DEFAULT 20,
  objetivo_demos_semana           INTEGER NOT NULL DEFAULT 3,
  objetivo_presupuestos_mes       INTEGER NOT NULL DEFAULT 4,
  objetivo_facturacion_mes_cent   INTEGER NOT NULL DEFAULT 150000,
  objetivo_mrr_cent               INTEGER NOT NULL DEFAULT 30000,
  carpeta_copias                  TEXT,
  ultima_copia                    TEXT
);
INSERT INTO ajustes (id) VALUES (1);
