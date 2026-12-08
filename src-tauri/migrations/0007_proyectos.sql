-- Migración 7: proyectos con carpeta, enlaces e índice de archivos.

ALTER TABLE proyectos ADD COLUMN tipo TEXT;
ALTER TABLE proyectos ADD COLUMN descripcion TEXT;
ALTER TABLE proyectos ADD COLUMN fecha_inicio TEXT;
ALTER TABLE proyectos ADD COLUMN fecha_entrega TEXT;
ALTER TABLE proyectos ADD COLUMN etiquetas TEXT NOT NULL DEFAULT '[]';  -- lista JSON
-- 'app': carpeta_ruta es relativa a archivos/ (proyectos/<id>-<slug>).
-- 'externa': ruta completa de una carpeta vinculada. NULL: aún sin carpeta.
ALTER TABLE proyectos ADD COLUMN carpeta_modo TEXT CHECK (carpeta_modo IN ('app', 'externa'));
ALTER TABLE proyectos ADD COLUMN carpeta_ruta TEXT;
ALTER TABLE proyectos ADD COLUMN creado_en TEXT;
ALTER TABLE proyectos ADD COLUMN actualizado_en TEXT;
CREATE INDEX idx_proyectos_cliente ON proyectos (cliente_id);

CREATE TABLE proyecto_enlaces (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id  INTEGER NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  titulo       TEXT    NOT NULL,
  url          TEXT    NOT NULL,
  tipo         TEXT    NOT NULL DEFAULT 'otro' CHECK (tipo IN ('figma', 'github', 'web', 'drive', 'otro'))
);
CREATE INDEX idx_enlaces_proyecto ON proyecto_enlaces (proyecto_id);

-- Índice para buscar por nombre. Se rehace al escanear la carpeta: no se exporta.
CREATE TABLE proyecto_archivos (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  proyecto_id    INTEGER NOT NULL REFERENCES proyectos (id) ON DELETE CASCADE,
  ruta_relativa  TEXT    NOT NULL,  -- desde la carpeta del proyecto, con "/"
  nombre         TEXT    NOT NULL,
  nombre_busqueda TEXT   NOT NULL,  -- en minúsculas y sin tildes
  extension      TEXT    NOT NULL,
  bytes          INTEGER NOT NULL,
  modificado_en  TEXT,
  UNIQUE (proyecto_id, ruta_relativa)
);

ALTER TABLE presupuestos ADD COLUMN proyecto_id INTEGER REFERENCES proyectos (id) ON DELETE SET NULL;
ALTER TABLE facturas ADD COLUMN proyecto_id INTEGER REFERENCES proyectos (id) ON DELETE SET NULL;
CREATE INDEX idx_presupuestos_proyecto ON presupuestos (proyecto_id);
CREATE INDEX idx_facturas_proyecto ON facturas (proyecto_id);

-- Listas JSON editables en Ajustes. NULL = las de serie.
ALTER TABLE ajustes ADD COLUMN tipos_proyecto TEXT;
ALTER TABLE ajustes ADD COLUMN carpetas_proyecto TEXT;
