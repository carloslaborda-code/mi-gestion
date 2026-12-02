-- Migración 2: fase de clientes.

-- Estado en que estaba el cliente al registrar la interacción. Permite contar
-- en el panel los "contactos nuevos" (interacciones con clientes que estaban
-- en 'por_contactar') aunque el cliente haya avanzado después.
ALTER TABLE interacciones ADD COLUMN estado_cliente TEXT;

-- Plantillas de mensaje con variables: {negocio}, {problema}, {contacto},
-- {zona} y {mi_nombre} (nombre de Ajustes).
CREATE TABLE plantillas (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre  TEXT    NOT NULL,
  texto   TEXT    NOT NULL,
  orden   INTEGER NOT NULL DEFAULT 0
);

INSERT INTO plantillas (nombre, texto, orden) VALUES (
  'Primer contacto',
  'Hola, soy {mi_nombre}. He visto que {problema} y creo que os puedo ayudar. ¿Os lo cuento en 5 minutos?',
  0
);

CREATE INDEX idx_clientes_nombre ON clientes (nombre_negocio COLLATE NOCASE);
