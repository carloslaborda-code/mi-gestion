// Lanza Vitest normalizando la letra de unidad en Windows.
// Si la terminal abre en "c:\..." (minúscula), Vitest carga sus módulos dos
// veces y falla con "Cannot read properties of undefined (reading 'config')".
import { spawnSync } from "node:child_process";
import process from "node:process";

const cwd = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
const args = process.argv.slice(2);
const r = spawnSync("npx", ["vitest", ...(args.length ? args : ["run"])], {
  cwd,
  stdio: "inherit",
  shell: true,
});
process.exit(r.status ?? 1);
