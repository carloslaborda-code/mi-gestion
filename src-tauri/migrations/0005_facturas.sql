-- Fase 5: facturas y recurrentes.
-- Los borradores no tienen número (se asigna al emitir), así que "numero"
-- pasa a admitir NULL. SQLite no cambia restricciones con ALTER: se rehace la tabla.
CREATE TABLE facturas_nueva (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  numero          TEXT    UNIQUE,
  cliente_id      INTEGER NOT NULL REFERENCES clientes (id),
  presupuesto_id  INTEGER REFERENCES presupuestos (id),
  recurrente_id   INTEGER REFERENCES recurrentes (id),
  periodo         TEXT,   -- aaaa-mm de la cuota, en facturas de recurrentes
  fecha           TEXT    NOT NULL,
  concepto        TEXT,
  base_cent       INTEGER NOT NULL DEFAULT 0,
  iva_pct         REAL    NOT NULL DEFAULT 21,
  retencion_pct   REAL    NOT NULL DEFAULT 0 CHECK (retencion_pct IN (0, 7, 15)),
  total_cent      INTEGER NOT NULL DEFAULT 0,
  estado          TEXT    NOT NULL DEFAULT 'pendiente'
                  CHECK (estado IN ('borrador', 'pendiente', 'cobrada', 'vencida')),
  fecha_cobro     TEXT,
  creado_en       TEXT,
  CHECK (estado = 'borrador' OR numero IS NOT NULL)
);
INSERT INTO facturas_nueva (id, numero, cliente_id, presupuesto_id, recurrente_id, fecha, concepto,
                            base_cent, iva_pct, retencion_pct, total_cent, estado, fecha_cobro)
  SELECT id, numero, cliente_id, presupuesto_id, recurrente_id, fecha, concepto,
         base_cent, iva_pct, retencion_pct, total_cent, estado, fecha_cobro
  FROM facturas;
DROP TABLE facturas;
ALTER TABLE facturas_nueva RENAME TO facturas;
CREATE INDEX idx_facturas_cliente ON facturas (cliente_id);
CREATE INDEX idx_facturas_fecha ON facturas (fecha);
CREATE INDEX idx_facturas_presupuesto ON facturas (presupuesto_id);
CREATE UNIQUE INDEX idx_facturas_cuota ON facturas (recurrente_id, periodo);

ALTER TABLE recurrentes ADD COLUMN iva_pct REAL NOT NULL DEFAULT 21;
ALTER TABLE recurrentes ADD COLUMN retencion_pct REAL NOT NULL DEFAULT 0 CHECK (retencion_pct IN (0, 7, 15));
ALTER TABLE recurrentes ADD COLUMN presupuesto_id INTEGER REFERENCES presupuestos (id);
ALTER TABLE recurrentes ADD COLUMN creado_en TEXT;
CREATE INDEX idx_recurrentes_cliente ON recurrentes (cliente_id);
