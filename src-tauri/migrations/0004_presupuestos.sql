-- Migración 4: fase de presupuestos.

-- IVA aplicado (se guarda para que un presupuesto antiguo no cambie si cambia el tipo).
ALTER TABLE presupuestos ADD COLUMN iva_pct REAL NOT NULL DEFAULT 21;
-- Cuándo se marcó como enviado (para el indicador "presupuestos enviados este mes").
ALTER TABLE presupuestos ADD COLUMN enviado_en TEXT;
ALTER TABLE presupuestos ADD COLUMN creado_en TEXT;

CREATE INDEX idx_presupuestos_cliente ON presupuestos (cliente_id);
CREATE INDEX idx_presupuestos_fecha ON presupuestos (fecha);
