-- Migración 8: archivo de documentos.

CREATE TABLE documentos (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo            TEXT    NOT NULL,
  categoria         TEXT    NOT NULL,
  ruta              TEXT    NOT NULL UNIQUE,  -- relativa a archivos/: documentos/<categoria>/<nombre>
  nombre_original   TEXT    NOT NULL,
  mime              TEXT    NOT NULL,
  bytes             INTEGER NOT NULL,
  sha256            TEXT    NOT NULL,
  fecha_documento   TEXT    NOT NULL,
  fecha_caducidad   TEXT,
  avisar_caducidad  INTEGER NOT NULL DEFAULT 1 CHECK (avisar_caducidad IN (0, 1)),
  etiquetas         TEXT    NOT NULL DEFAULT '[]',  -- lista JSON
  cliente_id        INTEGER REFERENCES clientes (id) ON DELETE SET NULL,
  proyecto_id       INTEGER REFERENCES proyectos (id) ON DELETE SET NULL,
  notas             TEXT,
  creado_en         TEXT    NOT NULL,
  actualizado_en    TEXT    NOT NULL
);
CREATE INDEX idx_documentos_sha256 ON documentos (sha256);
CREATE INDEX idx_documentos_cliente ON documentos (cliente_id);
CREATE INDEX idx_documentos_proyecto ON documentos (proyecto_id);

-- Lista JSON. NULL = las de serie.
ALTER TABLE ajustes ADD COLUMN categorias_documento TEXT;
