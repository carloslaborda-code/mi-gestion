-- Migración 3: fase de tareas.

-- Cuándo se marcó como hecha (para la revisión semanal del panel).
ALTER TABLE tareas ADD COLUMN completada_en TEXT;
-- Cuándo se creó (SQLite no admite un valor por defecto dinámico en ADD COLUMN;
-- lo rellena la app al crear).
ALTER TABLE tareas ADD COLUMN creado_en TEXT;

CREATE INDEX idx_tareas_estado ON tareas (estado);
CREATE INDEX idx_tareas_mes ON tareas (mes);
CREATE INDEX idx_tareas_cliente ON tareas (cliente_id);
