-- Migración 9: cifrado de las copias. La contraseña no está aquí: la guarda Windows.
ALTER TABLE ajustes ADD COLUMN cifrar_copias INTEGER NOT NULL DEFAULT 0 CHECK (cifrar_copias IN (0, 1));
