/**
 * Base de datos SQLite en memoria para tests de integración.
 * Aplica las migraciones reales de src-tauri/migrations y expone la misma
 * interfaz que @tauri-apps/plugin-sql (select / execute con $1, $2…).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const CARPETA = join(process.cwd(), "src-tauri", "migrations");

export function crearDbPrueba() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  // Igual que sqlx: registra cada migración aplicada.
  db.exec(
    "CREATE TABLE _sqlx_migrations (version INTEGER PRIMARY KEY, description TEXT NOT NULL, " +
      "installed_on TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, success INTEGER NOT NULL)",
  );
  for (const f of readdirSync(CARPETA).filter((n) => n.endsWith(".sql")).sort()) {
    db.exec(readFileSync(join(CARPETA, f), "utf8"));
    const [, version, descripcion] = /^(\d+)_(.+)\.sql$/.exec(f) ?? [];
    db.prepare("INSERT INTO _sqlx_migrations (version, description, success) VALUES (?, ?, 1)").run(Number(version), descripcion);
  }
  // El plugin usa $1, $2…; en SQLite equivalen a ?1, ?2… posicionales.
  const sql = (q: string) => q.replace(/\$(\d+)/g, "?$1");
  return {
    async select<T>(q: string, params: unknown[] = []): Promise<T> {
      return db.prepare(sql(q)).all(...(params as never[])) as T;
    },
    async execute(q: string, params: unknown[] = []) {
      const r = db.prepare(sql(q)).run(...(params as never[]));
      return { rowsAffected: Number(r.changes), lastInsertId: Number(r.lastInsertRowid) };
    },
    raw: db,
  };
}

export type DbPrueba = ReturnType<typeof crearDbPrueba>;
