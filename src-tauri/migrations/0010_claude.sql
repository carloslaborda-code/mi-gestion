-- Migración 10: conexión con Claude (servidor MCP local).
-- Apagada por defecto: Claude no ve nada hasta que se activa en Ajustes.
ALTER TABLE ajustes ADD COLUMN claude_activo INTEGER NOT NULL DEFAULT 0 CHECK (claude_activo IN (0, 1));
-- Los documentos (DNI, pólizas…) solo si se permite aparte, y nunca sus archivos.
ALTER TABLE ajustes ADD COLUMN claude_documentos INTEGER NOT NULL DEFAULT 0 CHECK (claude_documentos IN (0, 1));
-- Sube con cada cambio hecho desde Claude; la app lo vigila para recargar la pantalla.
ALTER TABLE ajustes ADD COLUMN cambios_externos INTEGER NOT NULL DEFAULT 0;

-- Lo que Claude ha escrito, para verlo en Ajustes.
CREATE TABLE registro_claude (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha        TEXT    NOT NULL,
  herramienta  TEXT    NOT NULL,
  resumen      TEXT    NOT NULL
);
CREATE INDEX idx_registro_claude_fecha ON registro_claude (fecha);
