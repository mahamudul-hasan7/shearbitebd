import { existsSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { loadDatabaseEnv } from "./database-env.mjs";
loadDatabaseEnv();
let local = !process.env.DATABASE_URL;
if (!local && existsSync(".local-postgres/credentials.json")) {
  const config = JSON.parse(readFileSync(".local-postgres/credentials.json", "utf8"));
  const url = new URL(process.env.DATABASE_URL);
  local = url.hostname === "127.0.0.1" && decodeURIComponent(url.username) === config.user && decodeURIComponent(url.password) === config.password && url.pathname === "/sharebite_bd";
}
const reset = process.argv.includes("--reset");
const commands = [
  ["scripts/ensure-secrets.mjs"],
  ["node_modules/prisma/build/index.js", "generate"],
  ...(local ? [["scripts/local-postgres.mjs", "start"]] : []),
  ["scripts/db-command.mjs", "migrate", "deploy"],
  ["node_modules/tsx/dist/cli.mjs", "prisma/seed.ts"],
  ["node_modules/tsx/dist/cli.mjs", "scripts/setup-local-admin.ts"],
  ["node_modules/tsx/dist/cli.mjs", "scripts/seed-showcase.ts", ...(reset ? ["--reset"] : [])],
  ...(local ? [["scripts/database-setup-state.mjs", "mark"]] : []),
];
for (const args of commands) {
  const child = spawn(process.execPath, args, { stdio: "inherit", windowsHide: true });
  const [code] = await once(child, "exit");
  if (code !== 0) { process.exitCode = code ?? 1; break; }
}
