-- Migración 6: plantillas de diseño de presupuestos y recursos en disco.

-- Archivos de archivos/recursos/ (logos, fondos, fotos). Aquí solo va la ficha.
CREATE TABLE recursos (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  ruta             TEXT    NOT NULL UNIQUE,  -- relativa a archivos/, con "/"
  nombre_original  TEXT    NOT NULL,
  mime             TEXT    NOT NULL,
  bytes            INTEGER NOT NULL,
  sha256           TEXT    NOT NULL,
  ancho_px         INTEGER,
  alto_px          INTEGER,
  creado_en        TEXT    NOT NULL
);
CREATE INDEX idx_recursos_sha256 ON recursos (sha256);

-- Las plantillas de serie las crea la app la primera vez (necesitan el JSON validado).
CREATE TABLE plantillas_presupuesto (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre             TEXT    NOT NULL,
  serie              TEXT    UNIQUE,         -- estudio | editorial | minimal; NULL en las propias
  es_predeterminada  INTEGER NOT NULL DEFAULT 0 CHECK (es_predeterminada IN (0, 1)),
  miniatura_ruta     TEXT,
  diseno_json        TEXT    NOT NULL,
  creada_en          TEXT    NOT NULL,
  actualizada_en     TEXT    NOT NULL
);

-- plantilla_id NULL = la predeterminada.
ALTER TABLE presupuestos ADD COLUMN plantilla_id INTEGER REFERENCES plantillas_presupuesto (id) ON DELETE SET NULL;
ALTER TABLE presupuestos ADD COLUMN portada_imagen_ruta TEXT;
ALTER TABLE presupuestos ADD COLUMN intro TEXT;
ALTER TABLE presupuestos ADD COLUMN paginas_json TEXT;

-- El logo pasa a un archivo. `logo` (data URL) se convierte al leer los ajustes
-- por primera vez y se sigue usando para traer el logo en las copias JSON.
ALTER TABLE ajustes ADD COLUMN logo_ruta TEXT;
ALTER TABLE ajustes ADD COLUMN color_primario TEXT NOT NULL DEFAULT '#4338ca';
ALTER TABLE ajustes ADD COLUMN color_secundario TEXT NOT NULL DEFAULT '#ea580c';
